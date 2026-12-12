"""Search service: queries active connectors concurrently and searches persisted canonical products."""

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional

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


def build_product_summaries_bulk(
    db: Session,
    products: list[Product],
    category_filter: Optional[str] = None,
    retailer_filter: Optional[str] = None,
) -> list[ProductSummaryOut]:
    """Build ProductSummaryOut list in 2 bulk SQL queries to eliminate N+1 commits during search."""
    if not products:
        return []

    filtered_products: list[tuple[Product, Optional[str]]] = []
    clean_category = category_filter.strip().lower() if category_filter else None

    for product in products:
        effective_category = infer_category(
            " ".join(
                part
                for part in [product.canonical_name, product.brand or "", product.variant or ""]
                if part
            ),
            product.category,
        )
        if clean_category:
            effective_text = (effective_category or "").lower()
            if not (clean_category in effective_text or effective_text in clean_category):
                continue
        filtered_products.append((product, effective_category))

    if not filtered_products:
        return []

    product_ids = [p.id for p, _ in filtered_products]
    listings = db.scalars(
        select(RetailerListing).where(RetailerListing.product_id.in_(product_ids))
    ).all()

    listings_by_pid: dict[int, list[RetailerListing]] = {}
    listing_ids: list[int] = []
    for l in listings:
        if l.product_id is not None:
            listings_by_pid.setdefault(l.product_id, []).append(l)
            listing_ids.append(l.id)

    obs_count_by_lid: dict[int, int] = {}
    latest_obs_by_lid: dict[int, PriceObservation] = {}
    if listing_ids:
        all_obs = db.scalars(
            select(PriceObservation)
            .where(PriceObservation.listing_id.in_(listing_ids))
            .order_by(PriceObservation.collected_at.desc(), PriceObservation.id.desc())
        ).all()
        for o in all_obs:
            obs_count_by_lid[o.listing_id] = obs_count_by_lid.get(o.listing_id, 0) + 1
            if o.listing_id not in latest_obs_by_lid:
                latest_obs_by_lid[o.listing_id] = o

    ret_filter_norm = retailer_filter.strip().lower() if retailer_filter else None
    summaries: list[ProductSummaryOut] = []

    for product, effective_category in filtered_products:
        prod_listings = listings_by_pid.get(product.id, [])
        if ret_filter_norm and not any(l.retailer == ret_filter_norm for l in prod_listings):
            continue

        priced_in_stock: list[tuple[float, float, str, Optional[str]]] = []
        priced_any: list[tuple[float, float, str, Optional[str]]] = []
        total_obs = 0
        first_img: Optional[str] = None

        for l in prod_listings:
            if first_img is None and l.image_url:
                first_img = l.image_url
            total_obs += obs_count_by_lid.get(l.id, 0)
            latest = latest_obs_by_lid.get(l.id)
            if latest and latest.price is not None and latest.price > 0:
                final_p = round(float(latest.price) + float(latest.delivery_charge or 0.0), 2)
                entry = (final_p, float(latest.price), l.retailer, l.image_url)
                priced_any.append(entry)
                if latest.availability != "out_of_stock":
                    priced_in_stock.append(entry)

        ranked = priced_in_stock if priced_in_stock else priced_any
        ranked.sort(key=lambda item: item[0])
        cheapest = ranked[0] if ranked else None
        if first_img is None and cheapest and cheapest[3]:
            first_img = cheapest[3]

        summaries.append(
            ProductSummaryOut(
                id=product.id,
                canonical_name=product.canonical_name,
                brand=product.brand,
                model=product.model,
                variant=product.variant,
                category=effective_category,
                attributes=product.attributes or {},
                lowest_current_price=cheapest[1] if cheapest else None,
                cheapest_retailer=cheapest[2] if cheapest else None,
                offer_count=len(prod_listings),
                observation_count=total_obs,
                image_url=first_img,
                created_at=product.created_at,
            )
        )

    return summaries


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
        cached_qc_platforms: set[str] = set()

        if target_qc and not force_refresh:
            now = datetime.now(timezone.utc)
            candidates = db.scalars(
                select(SearchCache).where(
                    SearchCache.query == norm_q_cache,
                    SearchCache.pincode == "across-india",
                )
            ).all()
            latest_cached_at: Optional[datetime] = None
            for cand in candidates:
                if _ensure_utc(cand.expires_at) > now:
                    cached_qc_platforms.update(
                        p.strip() for p in cand.platforms_csv.split(",") if p.strip()
                    )
                    cand_dt = _ensure_utc(cand.created_at)
                    if latest_cached_at is None or cand_dt > latest_cached_at:
                        latest_cached_at = cand_dt

            if set(target_qc).issubset(cached_qc_platforms):
                cache_hit = True
                cached_at = latest_cached_at
                queried_platforms = target_qc

        live_listings, live_errors, actual_qc = await search_active_connectors(
            db,
            clean_query,
            retailer_filter=retailer,
            platforms=platforms,
            cached_qc_platforms=cached_qc_platforms if not force_refresh else None,
        )
        for listing in live_listings:
            persist_listing_and_observation(db, listing)

        if actual_qc:
            queried_platforms = actual_qc
            failed_qc = {e["retailer"] for e in live_errors}
            # QuickCommerceAPI bills per queried platform; track successful cache entry
            credits_spent = len(actual_qc)
            if len(failed_qc) < len(actual_qc):
                now = datetime.now(timezone.utc)
                succeeded = set(actual_qc) - failed_qc
                covered_platforms = sorted(
                    (cached_qc_platforms | succeeded) if not force_refresh else succeeded
                )
                exact_key = _make_cache_key(norm_q_cache, covered_platforms)
                existing_cache = db.scalar(select(SearchCache).where(SearchCache.cache_key == exact_key))
                expires = now + timedelta(hours=max(1, settings.qc_cache_ttl_hours))
                if existing_cache is None:
                    db.add(
                        SearchCache(
                            cache_key=exact_key,
                            query=norm_q_cache,
                            platforms_csv=",".join(covered_platforms),
                            pincode="across-india",
                            credits_cost=credits_spent,
                            listings_found=len(live_listings),
                            created_at=now,
                            expires_at=expires,
                        )
                    )
                else:
                    existing_cache.pincode = "across-india"
                    existing_cache.credits_cost = credits_spent
                    existing_cache.listings_found = len(live_listings)
                    existing_cache.created_at = now
                    existing_cache.expires_at = expires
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

    matched_products = [product for _, product in scored]
    summaries = build_product_summaries_bulk(
        db,
        matched_products,
        category_filter=category,
        retailer_filter=retailer,
    )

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
