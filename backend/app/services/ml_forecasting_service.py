"""ML price forecasting service wrapping ml.forecasting.forecaster."""

from sqlalchemy.orm import Session

from backend.app.core.config import MODEL_ARTIFACTS_DIR
from backend.app.schemas.api import ForecastOut
from backend.app.services.historical_service import (
    get_external_history_samples,
    get_product_observations,
)
from ml.forecasting.forecaster import ForecastResult, PriceForecaster


def run_product_forecast(
    db: Session,
    product_id: int,
    horizon_days: int = 7,
    force_retrain: bool = False,
) -> tuple[ForecastResult, ForecastOut]:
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

    forecaster = PriceForecaster(models_dir=MODEL_ARTIFACTS_DIR)
    res = forecaster.forecast(
        product_id=product_id,
        observations=obs_dicts,
        horizon_days=horizon_days,
        force_retrain=force_retrain,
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
