"""ML price forecasting service wrapping the single global pooled PriceForecaster."""

from collections import defaultdict
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import MODEL_ARTIFACTS_DIR
from backend.app.models.entities import PriceObservation, Product, RetailerListing
from backend.app.schemas.api import ForecastOut
from backend.app.services.historical_service import (
    get_external_history_samples,
    get_product_observations,
)
from ml.forecasting.forecaster import ForecastResult, PriceForecaster


def _load_global_pool(
    db: Session,
) -> tuple[dict[int, list[dict]], dict[int, Optional[str]]]:
    """Load all persisted observations grouped by product_id in one bulk query."""
    rows = db.execute(
        select(PriceObservation, RetailerListing.product_id, RetailerListing.retailer, Product.category)
        .join(RetailerListing, PriceObservation.listing_id == RetailerListing.id)
        .join(Product, RetailerListing.product_id == Product.id)
        .where(RetailerListing.product_id.is_not(None))
        .order_by(PriceObservation.collected_at.asc(), PriceObservation.id.asc())
    ).all()

    pool: dict[int, list[dict]] = defaultdict(list)
    categories: dict[int, Optional[str]] = {}
    for obs, pid, retailer, category in rows:
        if pid is None:
            continue
        pool[int(pid)].append(
            {
                "price": obs.price,
                "collected_at": obs.collected_at,
                "retailer": retailer,
                "source": obs.source,
            }
        )
        categories[int(pid)] = category
    return dict(pool), categories


def run_product_forecast(
    db: Session,
    product_id: int,
    horizon_days: int = 7,
    force_retrain: bool = False,
) -> tuple[ForecastResult, ForecastOut]:
    product = db.scalar(select(Product).where(Product.id == product_id))
    category = product.category if product else None

    rows = get_product_observations(db, product_id, days=None)
    obs_dicts = [
        {
            "price": obs.price,
            "collected_at": obs.collected_at,
            "retailer": listing.retailer,
            "source": obs.source,
        }
        for obs, listing in rows
    ]
    obs_dicts.extend(get_external_history_samples(db, product_id))

    global_pool, product_categories = _load_global_pool(db)
    if obs_dicts:
        global_pool[product_id] = obs_dicts
    product_categories[product_id] = category

    forecaster = PriceForecaster(models_dir=MODEL_ARTIFACTS_DIR)
    res = forecaster.forecast(
        product_id=product_id,
        observations=obs_dicts,
        horizon_days=horizon_days,
        force_retrain=force_retrain,
        category=category,
        global_observations=global_pool,
        product_categories=product_categories,
    )
    out = ForecastOut(
        product_id=product_id,
        status=res.status,
        predicted_price=res.predicted_price,
        horizon_days=res.horizon_days,
        selected_model=res.selected_model,
        mae=res.mae,
        rmse=res.rmse,
        baseline_mae=res.baseline_mae,
        baseline_rmse=res.baseline_rmse,
        observations_used=res.observations_used,
        anomaly_count=res.anomaly_count,
        uncertainty_pct=res.uncertainty_pct,
        retrained=res.retrained,
        model_evaluations=res.model_evaluations,
        message=res.message,
    )
    return res, out
