"""Buy Now / Wait / Insufficient Data recommendation service."""

from sqlalchemy.orm import Session

from backend.app.models.entities import Product, Recommendation
from backend.app.schemas.api import RecommendationOut
from backend.app.services.historical_service import compute_product_analytics
from backend.app.services.ml_forecasting_service import run_product_forecast
from backend.app.services.price_aggregation_service import compare_product_offers
from ml.recommendation.engine import generate_recommendation


def get_product_recommendation(
    db: Session,
    product: Product,
    persist_snapshot: bool = True,
) -> RecommendationOut:
    comparison = compare_product_offers(db, product)
    analytics = compute_product_analytics(db, product.id)
    forecast_result, _ = run_product_forecast(db, product.id)

    current_price = (
        comparison.cheapest_offer.price if comparison.cheapest_offer is not None else None
    )

    rec = generate_recommendation(
        current_price=current_price,
        analytics=analytics.model_dump(),
        forecast=forecast_result,
        available_offer_count=len(comparison.available_retailers),
        unavailable_retailer_count=len(comparison.unavailable_retailers),
    )

    if persist_snapshot:
        # Store recommendation audit record with uncertainty_pct or null (not arbitrary confidence)
        db_rec = Recommendation(
            product_id=product.id,
            current_price=rec.current_price,
            predicted_price=rec.predicted_price,
            decision=rec.decision,
            confidence=None,
            explanation=rec.explanation,
        )
        db.add(db_rec)
        db.commit()

    return RecommendationOut(
        product_id=product.id,
        decision=rec.decision,
        current_price=rec.current_price,
        predicted_price=rec.predicted_price,
        lowest_observed_price=rec.lowest_observed_price,
        average_price=rec.average_price,
        observations_used=rec.observations_used,
        model_name=rec.model_name,
        model_mae=rec.model_mae,
        model_rmse=rec.model_rmse,
        uncertainty_pct=rec.uncertainty_pct,
        explanation=rec.explanation,
    )
