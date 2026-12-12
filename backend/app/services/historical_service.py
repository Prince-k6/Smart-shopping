"""Historical price retrieval and time-window analytics service."""

from datetime import datetime, timedelta, timezone
from typing import Optional

import numpy as np
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from backend.app.models.entities import PriceObservation, RetailerListing
from backend.app.schemas.api import HistoryPoint, ProductAnalyticsOut, ProductHistoryOut
from backend.app.services.pricehistory_external_service import fetch_pricehistory_series


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_product_observations(
    db: Session,
    product_id: int,
    days: Optional[int] = None,
) -> list[tuple[PriceObservation, RetailerListing]]:
    stmt = (
        select(PriceObservation, RetailerListing)
        .join(RetailerListing, PriceObservation.listing_id == RetailerListing.id)
        .where(RetailerListing.product_id == product_id)
        .order_by(asc(PriceObservation.collected_at), asc(PriceObservation.id))
    )
    if days is not None and days > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        stmt = stmt.where(PriceObservation.collected_at >= cutoff)
    return list(db.execute(stmt).all())


def get_external_history_samples(db: Session, product_id: int) -> list[dict]:
    listings = db.scalars(
        select(RetailerListing).where(RetailerListing.product_id == product_id)
    ).all()
    listings = sorted(
        listings,
        key=lambda listing: (listing.retailer != "amazon", listing.retailer),
    )

    samples: list[dict] = []
    seen: set[tuple[str, float]] = set()
    for listing in listings:
        external = fetch_pricehistory_series(listing.product_url)
        if not external:
            continue
        for point in external["points"]:
            key = (
                point["collected_at"].isoformat(),
                float(point["price"]),
            )
            if key in seen:
                continue
            seen.add(key)
            samples.append({
                "price": float(point["price"]),
                "collected_at": point["collected_at"],
                "retailer": "pricehistory",
                "source": "pricehistory.app",
            })
        break
    samples.sort(key=lambda item: item["collected_at"])
    return samples


def get_product_history(
    db: Session,
    product_id: int,
    days: Optional[int] = None,
) -> ProductHistoryOut:
    rows = get_product_observations(db, product_id, days=days)
    cutoff = (
        datetime.now(timezone.utc) - timedelta(days=days)
        if days is not None and days > 0
        else None
    )
    points = [
        HistoryPoint(
            observation_id=obs.id,
            listing_id=listing.id,
            retailer=listing.retailer,
            price=obs.price,
            mrp=obs.mrp,
            availability=obs.availability,
            source=obs.source,
            collected_at=_ensure_utc(obs.collected_at),
        )
        for obs, listing in rows
    ]
    for index, external in enumerate(get_external_history_samples(db, product_id), start=1):
        if cutoff and _ensure_utc(external["collected_at"]) < cutoff:
            continue
        points.append(
            HistoryPoint(
                observation_id=-index,
                listing_id=0,
                retailer="pricehistory",
                price=external["price"],
                mrp=None,
                availability="in_stock",
                source=external["source"],
                collected_at=_ensure_utc(external["collected_at"]),
            )
        )
    points.sort(key=lambda point: point.collected_at)
    retailers = sorted({p.retailer for p in points})
    return ProductHistoryOut(
        product_id=product_id,
        days=days,
        total_points=len(points),
        retailers=retailers,
        points=points,
    )


def compute_product_analytics(db: Session, product_id: int) -> ProductAnalyticsOut:
    rows = get_product_observations(db, product_id, days=None)
    valid = [(obs, listing) for obs, listing in rows if obs.price is not None and obs.price > 0]
    external_valid = [
        sample
        for sample in get_external_history_samples(db, product_id)
        if sample["price"] is not None and sample["price"] > 0
    ]

    if not valid and not external_valid:
        return ProductAnalyticsOut(
            product_id=product_id,
            observation_count=0,
            data_sufficiency="INSUFFICIENT",
            message="No historical price observations recorded yet for this product.",
        )

    prices = np.array(
        [*[obs.price for obs, _ in valid], *[sample["price"] for sample in external_valid]],
        dtype=float,
    )
    min_idx = int(np.argmin(prices))
    if min_idx < len(valid):
        lowest_obs, lowest_listing = valid[min_idx]
        lowest_retailer = lowest_listing.retailer
        lowest_at = _ensure_utc(lowest_obs.collected_at)
    else:
        lowest_external = external_valid[min_idx - len(valid)]
        lowest_retailer = "pricehistory"
        lowest_at = _ensure_utc(lowest_external["collected_at"])

    now = datetime.now(timezone.utc)
    cutoff_7 = now - timedelta(days=7)
    cutoff_30 = now - timedelta(days=30)
    cutoff_90 = now - timedelta(days=90)

    p_7 = [
        *[obs.price for obs, _ in valid if _ensure_utc(obs.collected_at) >= cutoff_7],
        *[sample["price"] for sample in external_valid if _ensure_utc(sample["collected_at"]) >= cutoff_7],
    ]
    p_30 = [
        *[obs.price for obs, _ in valid if _ensure_utc(obs.collected_at) >= cutoff_30],
        *[sample["price"] for sample in external_valid if _ensure_utc(sample["collected_at"]) >= cutoff_30],
    ]
    p_90 = [
        *[obs.price for obs, _ in valid if _ensure_utc(obs.collected_at) >= cutoff_90],
        *[sample["price"] for sample in external_valid if _ensure_utc(sample["collected_at"]) >= cutoff_90],
    ]

    avg_price = float(np.mean(prices))
    vol_std = float(np.std(prices, ddof=1)) if len(prices) > 1 else 0.0
    vol_pct = (vol_std / avg_price) * 100.0 if avg_price > 0 else 0.0

    recent_change_amount: Optional[float] = None
    recent_change_pct: Optional[float] = None
    if len(prices) >= 2:
        prev_p = float(prices[-2])
        curr_p = float(prices[-1])
        recent_change_amount = round(curr_p - prev_p, 2)
        if prev_p > 0:
            recent_change_pct = round(((curr_p - prev_p) / prev_p) * 100.0, 2)

    observation_count = len(valid) + len(external_valid)
    if observation_count < 5:
        sufficiency = "LIMITED"
        msg = (
            f"{observation_count} real observation(s) recorded. At least 5 observations are needed for "
            f"reliable trend comparisons and 10 for ML forecasting."
        )
    elif observation_count < 10:
        sufficiency = "MODERATE"
        msg = (
            f"{observation_count} real observations recorded. Historical stats are available; "
            f"at least 10 observations are required to train ML forecasting models."
        )
    else:
        sufficiency = "SUFFICIENT"
        msg = f"Analytics computed from {observation_count} real stored price observations."

    return ProductAnalyticsOut(
        product_id=product_id,
        observation_count=observation_count,
        lowest_price=round(float(prices[min_idx]), 2),
        lowest_price_retailer=lowest_retailer,
        lowest_price_at=lowest_at,
        highest_price=round(float(np.max(prices)), 2),
        average_price=round(avg_price, 2),
        avg_7d=round(float(np.mean(p_7)), 2) if p_7 else None,
        avg_30d=round(float(np.mean(p_30)), 2) if p_30 else None,
        avg_90d=round(float(np.mean(p_90)), 2) if p_90 else None,
        volatility_std=round(vol_std, 2),
        volatility_pct=round(vol_pct, 2),
        recent_change_amount=recent_change_amount,
        recent_change_pct=recent_change_pct,
        data_sufficiency=sufficiency,
        message=msg,
    )
