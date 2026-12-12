"""Price aggregation and cross-retailer comparison service."""

from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.app.integrations.base import IntegrationState
from backend.app.integrations.registry import registry
from backend.app.models.entities import PriceObservation, Product, RetailerListing
from backend.app.schemas.api import OfferItem, OffersComparisonOut
from backend.app.services.retailer_service import sync_and_list_statuses


def get_product_offers(db: Session, product: Product) -> list[OfferItem]:
    """Return latest verified offers across all matched listings for a canonical product."""
    listings = db.scalars(
        select(RetailerListing).where(RetailerListing.product_id == product.id)
    ).all()

    display_names = {c.retailer_key: c.display_name for c in registry.all()}
    offers: list[OfferItem] = []

    for listing in listings:
        latest_obs = db.scalar(
            select(PriceObservation)
            .where(PriceObservation.listing_id == listing.id)
            .order_by(desc(PriceObservation.collected_at), desc(PriceObservation.id))
            .limit(1)
        )
        price = latest_obs.price if latest_obs else None
        mrp = latest_obs.mrp if latest_obs else None
        delivery_charge = latest_obs.delivery_charge if latest_obs else None
        availability = latest_obs.availability if latest_obs else listing.availability
        location = latest_obs.location if latest_obs else None
        source = latest_obs.source if latest_obs else listing.source
        checked_at = latest_obs.collected_at if latest_obs else listing.last_checked_at

        # Calculate discount strictly when MRP is verified and strictly greater than price
        discount_pct: Optional[float] = None
        if price is not None and mrp is not None and mrp > price and mrp > 0:
            discount_pct = round(((mrp - price) / mrp) * 100.0, 2)

        final_price: Optional[float] = None
        if price is not None:
            final_price = round(price + (delivery_charge or 0.0), 2)

        offers.append(
            OfferItem(
                listing_id=listing.id,
                retailer=listing.retailer,
                retailer_display_name=display_names.get(listing.retailer, listing.retailer.title()),
                title=listing.title,
                product_url=listing.product_url,
                image_url=listing.image_url,
                price=price,
                mrp=mrp,
                discount_pct=discount_pct,
                delivery_charge=delivery_charge,
                final_price=final_price,
                availability=availability,
                location=location,
                source=source,
                last_checked_at=checked_at,
            )
        )

    # Sort offers with valid prices first (ascending), missing prices last
    offers.sort(key=lambda o: (o.final_price is None, o.final_price or float("inf")))
    return offers


def compare_product_offers(
    db: Session,
    product: Product,
    cached_statuses: Optional[list] = None,
) -> OffersComparisonOut:
    """Compare verified offers across retailers and honestly report unavailable platforms."""
    offers = get_product_offers(db, product)
    priced_in_stock = [
        o for o in offers if o.price is not None and o.availability != "out_of_stock"
    ]
    priced_any = [o for o in offers if o.price is not None]
    ranked = priced_in_stock if priced_in_stock else priced_any

    cheapest_offer = ranked[0] if ranked else None
    other_offers = [o for o in offers if cheapest_offer is None or o.listing_id != cheapest_offer.listing_id]

    price_spread: Optional[float] = None
    if len(ranked) >= 2 and ranked[0].final_price is not None and ranked[-1].final_price is not None:
        price_spread = round(ranked[-1].final_price - ranked[0].final_price, 2)

    all_statuses = cached_statuses if cached_statuses is not None else sync_and_list_statuses(db)
    available_retailers = sorted({o.retailer for o in offers})
    unavailable_retailers = [
        s
        for s in all_statuses
        if s.status != IntegrationState.ACTIVE and s.retailer not in available_retailers
    ]

    if not available_retailers:
        coverage_note = (
            "No verified offers recorded for this product yet across the six target platforms."
        )
    elif unavailable_retailers:
        missing_names = ", ".join(s.display_name for s in unavailable_retailers)
        coverage_note = (
            f"Cheapest offer is calculated only across verified available records "
            f"({', '.join(r.title() for r in available_retailers)}). "
            f"Platforms without live/recorded coverage: {missing_names}."
        )
    else:
        coverage_note = "All six target platforms have verified coverage for this comparison."

    return OffersComparisonOut(
        product_id=product.id,
        canonical_name=product.canonical_name,
        cheapest_offer=cheapest_offer,
        other_offers=other_offers,
        price_spread=price_spread,
        available_retailers=available_retailers,
        unavailable_retailers=unavailable_retailers,
        coverage_note=coverage_note,
    )
