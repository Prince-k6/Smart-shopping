"""Search service: queries active connectors concurrently and searches persisted canonical products."""

import asyncio
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional
from weakref import WeakValueDictionary

from rapidfuzz import fuzz
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.models.entities import PriceObservation, Product, RetailerListing, SearchCache
from backend.app.schemas.api import ProductSummaryOut, SearchResponse
from backend.app.services.price_aggregation_service import compare_product_offers
from backend.app.services.price_persistence_service import persist_listing_and_observation
from backend.app.services.retailer_service import (
    get_target_qc_platforms,
    search_active_connectors,
    sync_and_list_statuses,
)
from ml.product_matching.attribute_extractor import extract_attributes, infer_category
from ml.product_matching.normalizer import normalize_text


# Let overlapping requests see each other's committed cache entries.
_query_locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _make_cache_key(norm_query: str, platforms: list[str]) -> str:
    raw = f"{norm_query}|{','.join(sorted(platforms))}|across-india"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:40]


def build_product_summary(db: Session, product: Product) -> ProductSummaryOut:
    comparison = compare_product_offers(db, product)
    cheapest = comparison.cheapest_offer
    obs_count = db.scalar(
        select(func.count(PriceObservation.id))
        .join(RetailerListing, PriceObservation.listing_id == RetailerListing.id)
        .where(RetailerListing.product_id == product.id)
    ) or 0
    offer_count = db.scalar(
        select(func.count(RetailerListing.id)).where(RetailerListing.product_id == product.id)
    ) or 0
    first_img = next((o.image_url for o in [cheapest, *comparison.other_offers] if o and o.image_url), None)

    return ProductSummaryOut(
        id=product.id,
        canonical_name=product.canonical_name,
        brand=product.brand,
        model=product.model,
        variant=product.variant,
        category=infer_category(
            " ".join(
                part
                for part in [product.canonical_name, product.brand or "", product.variant or ""]
                if part
            ),
            product.category,
        ),
        attributes=product.attributes or {},
        lowest_current_price=cheapest.price if cheapest else None,
        cheapest_retailer=cheapest.retailer if cheapest else None,
        offer_count=int(offer_count),
        observation_count=int(obs_count),
        image_url=first_img,
        created_at=product.created_at,
    )


def _category_matches(selected_category: str, product: Product) -> bool:
    selected = selected_category.strip().lower()
    if not selected:
        return True

    title = " ".join(
        part
        for part in [product.canonical_name, product.brand or "", product.variant or ""]
        if part
    )
    effective = infer_category(title, product.category)
    effective_norm = normalize_text(effective, remove_noise=False) if effective else ""
    selected_norm = normalize_text(selected, remove_noise=False)
    if not effective:
        return selected_norm == "other"
    if effective_norm == selected_norm:
        return True

    aliases = {
        "personal care": {"skincare", "beauty", "cosmetics", "personal care"},
        "skincare": {"skincare", "skin care", "beauty", "personal care"},
        "dairy & beverages": {"dairy", "beverages", "drinks", "groceries & essentials", "dairy & beverages"},
        "groceries & essentials": {"grocery", "groceries", "dairy", "beverages", "essentials", "groceries & essentials"},
    }
    if selected_norm in aliases:
        return effective_norm in aliases[selected_norm]
    if effective_norm in aliases:
        return selected_norm in aliases[effective_norm]
    return False


async def search_products(
    db: Session,
    query: str,
    retailer: Optional[str] = None,
    category: Optional[str] = None,
    platforms: Optional[list[str]] = None,
    run_live_connectors: bool = True,
    force_refresh: bool = False,
) -> SearchResponse:
    """
    Execute product search:
    1. Check SQLite SearchCache to avoid burning duplicate QuickCommerceAPI credits within TTL.
    2. Concurrently query active live connectors (or only selected platforms) when needed.
    3. Normalize, match, and persist any live listings into SQLite.
    4. Search stored canonical products using keyword + fuzzy matching (partial queries supported).
    """
    settings = get_settings()
    clean_query = query.strip()
    live_errors: list[dict[str, str]] = []
    cache_hit = False
    credits_spent = 0
    cached_at: Optional[datetime] = None
    queried_platforms: list[str] = []

    if clean_query and run_live_connectors:
        norm_q_cache = normalize_text(clean_query)
        target_qc = get_target_qc_platforms(retailer_filter=retailer, platforms=platforms)
        lock = _query_locks.setdefault(norm_q_cache, asyncio.Lock())
        async with lock:
            covered: set[str] = set()
            if target_qc and not force_refresh:
                # A comparison can be covered by several earlier requests.
                rows = db.scalars(
                    select(SearchCache)
                    .where(
                        SearchCache.query == norm_q_cache,
                        SearchCache.pincode == "across-india",
                        SearchCache.expires_at > datetime.now(timezone.utc),
                    )
                    .order_by(SearchCache.created_at.desc())
                )
                for row in rows:
                    stores = set(row.platforms_csv.split(",")).intersection(target_qc)
                    if stores - covered:
                        covered.update(stores)
                        cached_at = _ensure_utc(row.created_at)
                    if len(covered) == len(target_qc):
                        cache_hit = True
                        queried_platforms = target_qc
                        break

            live_listings, live_errors, actual_qc = await search_active_connectors(
                db,
                clean_query,
                retailer_filter=retailer,
                platforms=platforms,
                cached_qc_platforms=covered,
            )
            for listing in live_listings:
                persist_listing_and_observation(db, listing)

            if actual_qc:
                queried_platforms = actual_qc
                failed = {error["retailer"] for error in live_errors}
                successful = [key for key in actual_qc if key not in failed]
                credits_spent = len(successful)
                if successful:
                    key = _make_cache_key(norm_q_cache, successful)
                    entry = db.scalar(select(SearchCache).where(SearchCache.cache_key == key))
                    if entry is None:
                        entry = SearchCache(
                            cache_key=key,
                            query=norm_q_cache,
                            platforms_csv=",".join(sorted(successful)),
                            pincode="across-india",
                        )
                        db.add(entry)
                    now = datetime.now(timezone.utc)
                    entry.credits_cost = credits_spent
                    entry.listings_found = len(live_listings)
                    entry.created_at = now
                    entry.expires_at = now + timedelta(hours=max(1, settings.qc_cache_ttl_hours))
                    db.commit()

    retailer_statuses = sync_and_list_statuses(db)

    stmt = select(Product)
    all_products = db.scalars(stmt.order_by(Product.created_at.desc())).all()

    scored: list[tuple[float, Product]] = []
    if not clean_query:
        scored = [(1.0, p) for p in all_products]
    else:
        norm_q = normalize_text(clean_query)
        q_tokens = norm_q.split()
        q_attrs = extract_attributes(clean_query)
        for p in all_products:
            p_attrs = extract_attributes(
                p.canonical_name,
                explicit_brand=p.brand,
                explicit_model=p.model,
                explicit_variant=p.variant,
            )
            # Respect explicit variant filters in the search query (e.g., searching "256GB" skips "128GB")
            # A different generation must not count as a catalog hit and block a live lookup.
            if (
                q_attrs.product_type == p_attrs.product_type == "device"
                and q_attrs.generation_tokens
                and p_attrs.generation_tokens
                and q_attrs.generation_tokens[0] not in p_attrs.generation_tokens
            ):
                continue
            if q_attrs.storage_gb and p_attrs.storage_gb and q_attrs.storage_gb != p_attrs.storage_gb:
                continue
            if q_attrs.ram_gb and p_attrs.ram_gb and q_attrs.ram_gb != p_attrs.ram_gb:
                continue
            if q_attrs.pack_size and p_attrs.pack_size and q_attrs.pack_size != p_attrs.pack_size:
                continue

            haystack = normalize_text(
                " ".join(
                    part
                    for part in [p.canonical_name, p.brand or "", p.model or "", p.variant or "", p.category or ""]
                    if part
                )
            )
            token_hits = sum(1 for tok in q_tokens if tok in haystack)
            partial_score = fuzz.partial_ratio(norm_q, haystack) / 100.0
            token_score = fuzz.token_set_ratio(norm_q, haystack) / 100.0
            combined = 0.5 * token_score + 0.5 * partial_score
            if token_hits == len(q_tokens) or combined >= 0.62:
                scored.append((combined + (0.2 if token_hits == len(q_tokens) else 0.0), p))
        scored.sort(key=lambda pair: pair[0], reverse=True)

    summaries: list[ProductSummaryOut] = []
    for _, product in scored:
        if category and not _category_matches(category, product):
            continue
        if retailer:
            has_retailer = db.scalar(
                select(RetailerListing.id).where(
                    RetailerListing.product_id == product.id,
                    RetailerListing.retailer == retailer.strip().lower(),
                )
            )
            if has_retailer is None:
                continue
        summaries.append(build_product_summary(db, product))

    # Show priced products before unpriced listings while preserving relevance order
    summaries.sort(key=lambda s: s.lowest_current_price is None)

    # When browsing the catalog without a query/category filter, interleave across categories
    # so the first page shows electronics, fashion, audio, laptops, and essentials instead of one batch.
    if not clean_query and not category and len(summaries) > 1:
        priced = [s for s in summaries if s.lowest_current_price is not None]
        unpriced = [s for s in summaries if s.lowest_current_price is None]
        buckets: dict[str, list[ProductSummaryOut]] = {}
        for item in priced:
            key = item.category or "Other"
            buckets.setdefault(key, []).append(item)
        interleaved: list[ProductSummaryOut] = []
        bucket_lists = list(buckets.values())
        idx = 0
        while True:
            added = False
            for blist in bucket_lists:
                if idx < len(blist):
                    interleaved.append(blist[idx])
                    added = True
            if not added:
                break
            idx += 1
        summaries = interleaved + unpriced

    active_count = sum(1 for s in retailer_statuses if s.status.value == "ACTIVE")
    if not summaries:
        if active_count == len(retailer_statuses):
            availability_note = "All retailer integrations are active, but no verified product was returned for this search."
        else:
            inactive_count = len(retailer_statuses) - active_count
            availability_note = (
                f"{active_count} of {len(retailer_statuses)} retailer integrations are active; "
                f"{inactive_count} are awaiting credentials or unavailable."
            )
        msg = (
            f"No verified products matched '{clean_query}'. {availability_note} "
            "You can record observed prices or import observations directly."
        )
    elif cache_hit:
        msg = f"Found {len(summaries)} product(s) from SQLite cache (0 QuickCommerce credits used)."
    elif credits_spent > 0:
        msg = f"Fetched live prices across {len(queried_platforms)} store(s) ({credits_spent} credit(s) used) — {len(summaries)} product(s) matched."
    else:
        msg = f"Found {len(summaries)} canonical product(s) from verified/stored listings."

    return SearchResponse(
        query=clean_query,
        results=summaries,
        retailer_statuses=retailer_statuses,
        live_connector_errors=live_errors,
        message=msg,
        cache_hit=cache_hit,
        credits_spent=credits_spent,
        cached_at=cached_at,
        queried_platforms=queried_platforms,
    )
