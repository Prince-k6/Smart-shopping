"""Price persistence service: appends timestamped observations without overwriting history."""

import hashlib
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.integrations.base import NormalizedListing
from backend.app.models.entities import PriceObservation, RetailerListing
from backend.app.services.matching_service import match_or_create_product
from backend.app.services.notification_service import evaluate_price_alerts


def _derive_external_id(listing: NormalizedListing) -> str:
    if listing.external_product_id:
        return listing.external_product_id.strip()
    digest = hashlib.sha256(f"{listing.retailer}:{listing.product_url}".encode("utf-8")).hexdigest()[:20]
    return f"url-{digest}"


def _derive_collection_event_id(
    listing: NormalizedListing,
    collected_at: datetime,
    explicit_event_id: Optional[str],
) -> str:
    if explicit_event_id:
        return explicit_event_id.strip()
    # Deduplicate identical observations collected within the same second from the same source
    bucket = collected_at.astimezone(timezone.utc).strftime("%Y%m%d%H%M%S")
    raw = f"{bucket}:{listing.source}:{listing.price}:{listing.mrp}:{listing.availability}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def persist_listing_and_observation(
    db: Session,
    listing: NormalizedListing,
    collection_event_id: Optional[str] = None,
    create_if_unmatched: bool = True,
) -> tuple[Optional[int], int, Optional[int], bool, Optional[float], int]:
    """
    Persist a normalized retailer listing and append a timestamped PriceObservation.
    Never overwrites historical observations and deduplicates identical collection events.
    Returns: (product_id, listing_id, observation_id, deduplicated, match_confidence, alerts_triggered)
    """
    ext_id = _derive_external_id(listing)
    collected_at = listing.fetched_at or datetime.now(timezone.utc)

    db_listing = db.scalar(
        select(RetailerListing).where(
            RetailerListing.retailer == listing.retailer.lower().strip(),
            RetailerListing.external_product_id == ext_id,
        )
    )

    match_confidence: Optional[float] = None
    if db_listing is None:
        product, match_result = match_or_create_product(
            db, listing, create_if_unmatched=create_if_unmatched
        )
        match_confidence = match_result.confidence
        db_listing = RetailerListing(
            product_id=product.id if product else None,
            retailer=listing.retailer.lower().strip(),
            external_product_id=ext_id,
            product_url=listing.product_url,
            title=listing.product_name,
            image_url=listing.image_url,
            availability=listing.availability,
            source=listing.source,
            match_confidence=match_confidence,
            last_checked_at=collected_at,
        )
        db.add(db_listing)
        db.flush()
    else:
        match_confidence = db_listing.match_confidence
        db_listing.title = listing.product_name
        db_listing.product_url = listing.product_url
        if listing.image_url:
            db_listing.image_url = listing.image_url
        db_listing.availability = listing.availability
        db_listing.source = listing.source
        db_listing.last_checked_at = collected_at
        if db_listing.product_id is None:
            product, match_result = match_or_create_product(
                db, listing, create_if_unmatched=create_if_unmatched
            )
            if product is not None:
                db_listing.product_id = product.id
                db_listing.match_confidence = match_result.confidence
                match_confidence = match_result.confidence

    observation_id: Optional[int] = None
    deduplicated = False
    alerts_triggered = 0

    if listing.price is not None and listing.price > 0:
        event_id = _derive_collection_event_id(listing, collected_at, collection_event_id)
        existing_obs = db.scalar(
            select(PriceObservation).where(
                PriceObservation.listing_id == db_listing.id,
                PriceObservation.collection_event_id == event_id,
            )
        )
        if existing_obs is not None:
            observation_id = existing_obs.id
            deduplicated = True
        else:
            obs = PriceObservation(
                listing_id=db_listing.id,
                price=float(listing.price),
                mrp=float(listing.mrp) if listing.mrp is not None else None,
                delivery_charge=(
                    float(listing.delivery_charge) if listing.delivery_charge is not None else None
                ),
                availability=listing.availability,
                location=listing.location,
                source=listing.source,
                collection_event_id=event_id,
                collected_at=collected_at,
            )
            db.add(obs)
            db.flush()
            observation_id = obs.id

            if db_listing.product_id is not None:
                alerts_triggered = evaluate_price_alerts(
                    db=db,
                    product_id=db_listing.product_id,
                    listing_id=db_listing.id,
                    retailer=db_listing.retailer,
                    observed_price=float(listing.price),
                    availability=listing.availability,
                )

    db.commit()
    return (
        db_listing.product_id,
        db_listing.id,
        observation_id,
        deduplicated,
        match_confidence,
        alerts_triggered,
    )
