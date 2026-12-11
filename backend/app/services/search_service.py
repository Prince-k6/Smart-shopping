"""Search service: queries active connectors concurrently and searches persisted canonical products."""

from typing import Optional

from rapidfuzz import fuzz
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.models.entities import PriceObservation, Product, RetailerListing
from backend.app.schemas.api import ProductSummaryOut, SearchResponse
from backend.app.services.price_aggregation_service import compare_product_offers
from backend.app.services.price_persistence_service import persist_listing_and_observation
from backend.app.services.retailer_service import search_active_connectors, sync_and_list_statuses
from ml.product_matching.attribute_extractor import extract_attributes
from ml.product_matching.normalizer import normalize_text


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
        category=product.category,
        attributes=product.attributes or {},
        lowest_current_price=cheapest.price if cheapest else None,
        cheapest_retailer=cheapest.retailer if cheapest else None,
        offer_count=int(offer_count),
        observation_count=int(obs_count),
        image_url=first_img,
        created_at=product.created_at,
    )


async def search_products(
    db: Session,
    query: str,
    retailer: Optional[str] = None,
    category: Optional[str] = None,
    run_live_connectors: bool = True,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    pincode: Optional[str] = None,
) -> SearchResponse:
    """
    Execute product search:
    1. Concurrently query any ACTIVE live connectors (handling unavailable/error connectors independently).
    2. Normalize, match, and persist any live listings into SQLite.
    3. Search stored canonical products using keyword + fuzzy matching (partial queries supported).
    """
    clean_query = query.strip()
    live_errors: list[dict[str, str]] = []

    if clean_query and run_live_connectors:
        live_listings, live_errors = await search_active_connectors(
            db,
            clean_query,
            retailer_filter=retailer,
            lat=lat,
            lon=lon,
            pincode=pincode,
        )
        for listing in live_listings:
            persist_listing_and_observation(db, listing)

    retailer_statuses = sync_and_list_statuses(db)

    stmt = select(Product)
    if category:
        stmt = stmt.where(func.lower(Product.category) == category.strip().lower())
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

    summaries: list[ProductSummaryOut] = []
    for _, product in scored:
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
    else:
        msg = f"Found {len(summaries)} canonical product(s) from verified/stored listings."

    return SearchResponse(
        query=clean_query,
        results=summaries,
        retailer_statuses=retailer_statuses,
        live_connector_errors=live_errors,
        message=msg,
    )
