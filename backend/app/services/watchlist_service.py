"""Watchlist management service."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.entities import Product, Watchlist
from backend.app.schemas.api import WatchlistItemOut
from backend.app.services.price_aggregation_service import compare_product_offers


def list_watchlist(db: Session, user_id: int) -> list[WatchlistItemOut]:
    rows = db.scalars(
        select(Watchlist)
        .where(Watchlist.user_id == user_id)
        .order_by(Watchlist.created_at.desc())
    ).all()

    items: list[WatchlistItemOut] = []
    for wl in rows:
        product = db.scalar(select(Product).where(Product.id == wl.product_id))
        if product is None:
            continue
        comparison = compare_product_offers(db, product)
        cheapest = comparison.cheapest_offer
        lowest_price = cheapest.price if cheapest else None
        target_met = lowest_price is not None and lowest_price <= wl.target_price
        items.append(
            WatchlistItemOut(
                id=wl.id,
                product_id=product.id,
                canonical_name=product.canonical_name,
                brand=product.brand,
                target_price=wl.target_price,
                current_lowest_price=lowest_price,
                cheapest_retailer=cheapest.retailer if cheapest else None,
                target_met=target_met,
                created_at=wl.created_at,
            )
        )
    return items


def upsert_watchlist_item(
    db: Session,
    user_id: int,
    product_id: int,
    target_price: float,
) -> WatchlistItemOut:
    product = db.scalar(select(Product).where(Product.id == product_id))
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    existing = db.scalar(
        select(Watchlist).where(
            Watchlist.user_id == user_id,
            Watchlist.product_id == product_id,
        )
    )
    if existing is not None:
        existing.target_price = target_price
        db.commit()
        db.refresh(existing)
        wl = existing
    else:
        wl = Watchlist(user_id=user_id, product_id=product_id, target_price=target_price)
        db.add(wl)
        db.commit()
        db.refresh(wl)

    comparison = compare_product_offers(db, product)
    cheapest = comparison.cheapest_offer
    lowest_price = cheapest.price if cheapest else None

    return WatchlistItemOut(
        id=wl.id,
        product_id=product.id,
        canonical_name=product.canonical_name,
        brand=product.brand,
        target_price=wl.target_price,
        current_lowest_price=lowest_price,
        cheapest_retailer=cheapest.retailer if cheapest else None,
        target_met=lowest_price is not None and lowest_price <= wl.target_price,
        created_at=wl.created_at,
    )


def delete_watchlist_item(db: Session, user_id: int, watchlist_id: int) -> bool:
    wl = db.scalar(
        select(Watchlist).where(Watchlist.id == watchlist_id, Watchlist.user_id == user_id)
    )
    if wl is None:
        return False
    db.delete(wl)
    db.commit()
    return True
