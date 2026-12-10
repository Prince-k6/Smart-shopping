"""Transparent Buy Now / Wait / Insufficient Data recommendation engine."""

from dataclasses import dataclass
from typing import Optional

from ml.forecasting.forecaster import ForecastResult

MIN_OBS_FOR_RECOMMENDATION = 5
HIGH_UNCERTAINTY_PCT_THRESHOLD = 18.0


@dataclass
class RecommendationResult:
    decision: str  # "BUY NOW" | "WAIT" | "INSUFFICIENT DATA"
    current_price: Optional[float]
    predicted_price: Optional[float]
    lowest_observed_price: Optional[float]
    average_price: Optional[float]
    observations_used: int
    model_name: Optional[str]
    model_mae: Optional[float]
    model_rmse: Optional[float]
    uncertainty_pct: Optional[float]
    explanation: str


def generate_recommendation(
    current_price: Optional[float],
    analytics: dict,
    forecast: Optional[ForecastResult],
    available_offer_count: int = 0,
    unavailable_retailer_count: int = 0,
) -> RecommendationResult:
    """
    Produce an explainable BUY NOW / WAIT / INSUFFICIENT DATA recommendation.
    Never invents confidence percentages or forces a recommendation under high uncertainty.
    """
    obs_count = int(analytics.get("observation_count", 0))
    lowest_price = analytics.get("lowest_price")
    avg_price = analytics.get("average_price")
    avg_30d = analytics.get("avg_30d") or avg_price
    recent_change_pct = analytics.get("recent_change_pct")

    if current_price is None or obs_count < MIN_OBS_FOR_RECOMMENDATION or lowest_price is None or avg_30d is None:
        return RecommendationResult(
            decision="INSUFFICIENT DATA",
            current_price=current_price,
            predicted_price=forecast.predicted_price if forecast else None,
            lowest_observed_price=lowest_price,
            average_price=avg_price,
            observations_used=obs_count,
            model_name=forecast.selected_model if forecast else None,
            model_mae=forecast.mae if forecast else None,
            model_rmse=forecast.rmse if forecast else None,
            uncertainty_pct=forecast.uncertainty_pct if forecast else None,
            explanation=(
                f"Only {obs_count} genuine historical price observation(s) available "
                f"(at least {MIN_OBS_FOR_RECOMMENDATION} required for historical comparison and "
                f"10 for ML forecasting). Collect more observations before relying on a recommendation."
            ),
        )

    predicted_price = forecast.predicted_price if (forecast and forecast.status == "AVAILABLE") else None
    uncertainty_pct = forecast.uncertainty_pct if forecast else None
    model_name = forecast.selected_model if forecast else None
    model_mae = forecast.mae if forecast else None
    model_rmse = forecast.rmse if forecast else None

    # Suppress recommendation if ML model uncertainty is excessively high relative to price
    if uncertainty_pct is not None and uncertainty_pct > HIGH_UNCERTAINTY_PCT_THRESHOLD:
        return RecommendationResult(
            decision="INSUFFICIENT DATA",
            current_price=current_price,
            predicted_price=predicted_price,
            lowest_observed_price=lowest_price,
            average_price=avg_price,
            observations_used=obs_count,
            model_name=model_name,
            model_mae=model_mae,
            model_rmse=model_rmse,
            uncertainty_pct=uncertainty_pct,
            explanation=(
                f"Forecast uncertainty is too high (MAE is {uncertainty_pct:.1f}% of current price ₹{current_price:,.2f} "
                f"across {obs_count} observations). Suppressing Buy/Wait recommendation to avoid misleading guidance."
            ),
        )

    pct_above_low = ((current_price - lowest_price) / lowest_price) * 100.0 if lowest_price > 0 else 0.0
    pct_vs_avg30 = ((current_price - avg_30d) / avg_30d) * 100.0 if avg_30d > 0 else 0.0
    forecast_delta_pct = (
        ((predicted_price - current_price) / current_price) * 100.0
        if predicted_price is not None and current_price > 0
        else None
    )

    coverage_note = ""
    if unavailable_retailer_count > 0:
        coverage_note = (
            f" Note: {unavailable_retailer_count} target platform(s) are currently unavailable or awaiting "
            f"API approval, so comparison covers {available_offer_count} active/recorded retailer listing(s)."
        )

    # Decision rule 1: BUY NOW if near historical low (<= 3% above lowest) and not above 30d average,
    # OR below 30d average by >= 4% without a clear forecasted drop exceeding MAE.
    forecast_drop_significant = (
        predicted_price is not None
        and model_mae is not None
        and (current_price - predicted_price) > max(model_mae, current_price * 0.02)
    )

    if pct_above_low <= 3.0 and pct_vs_avg30 <= 2.0 and not forecast_drop_significant:
        forecast_clause = (
            f" {model_name} forecasts ₹{predicted_price:,.2f} (MAE ₹{model_mae:,.2f})."
            if predicted_price is not None
            else ""
        )
        return RecommendationResult(
            decision="BUY NOW",
            current_price=current_price,
            predicted_price=predicted_price,
            lowest_observed_price=lowest_price,
            average_price=avg_price,
            observations_used=obs_count,
            model_name=model_name,
            model_mae=model_mae,
            model_rmse=model_rmse,
            uncertainty_pct=uncertainty_pct,
            explanation=(
                f"Current verified price ₹{current_price:,.2f} is within {pct_above_low:.1f}% of the lowest "
                f"recorded price (₹{lowest_price:,.2f}) and {abs(pct_vs_avg30):.1f}% "
                f"{'below' if pct_vs_avg30 <= 0 else 'above'} the 30-day average (₹{avg_30d:,.2f}) "
                f"across {obs_count} historical observations.{forecast_clause}{coverage_note}"
            ),
        )

    # Decision rule 2: WAIT if substantially above recent average (>= 5%) OR forecast indicates drop exceeding MAE
    if pct_vs_avg30 >= 5.0 or forecast_drop_significant:
        reasons = []
        if pct_vs_avg30 >= 5.0:
            reasons.append(
                f"current price (₹{current_price:,.2f}) is {pct_vs_avg30:.1f}% above the 30-day average (₹{avg_30d:,.2f})"
            )
        if forecast_drop_significant and predicted_price is not None:
            reasons.append(
                f"{model_name} forecasts a decline toward ₹{predicted_price:,.2f} (exceeding test MAE of ₹{model_mae:,.2f})"
            )
        if pct_above_low > 3.0:
            reasons.append(f"lowest observed price was ₹{lowest_price:,.2f} ({pct_above_low:.1f}% lower)")

        return RecommendationResult(
            decision="WAIT",
            current_price=current_price,
            predicted_price=predicted_price,
            lowest_observed_price=lowest_price,
            average_price=avg_price,
            observations_used=obs_count,
            model_name=model_name,
            model_mae=model_mae,
            model_rmse=model_rmse,
            uncertainty_pct=uncertainty_pct,
            explanation=(
                f"Waiting is advised based on {obs_count} historical observations: "
                + "; ".join(reasons)
                + f".{coverage_note}"
            ),
        )

    # Decision rule 3: Attractive compared to average (below 30d avg and no expected drop) -> BUY NOW
    if pct_vs_avg30 <= -3.0:
        return RecommendationResult(
            decision="BUY NOW",
            current_price=current_price,
            predicted_price=predicted_price,
            lowest_observed_price=lowest_price,
            average_price=avg_price,
            observations_used=obs_count,
            model_name=model_name,
            model_mae=model_mae,
            model_rmse=model_rmse,
            uncertainty_pct=uncertainty_pct,
            explanation=(
                f"Current price ₹{current_price:,.2f} is {abs(pct_vs_avg30):.1f}% below the 30-day average "
                f"(₹{avg_30d:,.2f}) across {obs_count} observations, with no significant drop forecasted "
                f"(lowest recorded: ₹{lowest_price:,.2f}).{coverage_note}"
            ),
        )

    # Neutral / mixed signals without strong edge
    trend_desc = f"recent change {recent_change_pct:+.1f}%" if recent_change_pct is not None else "stable recent trend"
    return RecommendationResult(
        decision="WAIT",
        current_price=current_price,
        predicted_price=predicted_price,
        lowest_observed_price=lowest_price,
        average_price=avg_price,
        observations_used=obs_count,
        model_name=model_name,
        model_mae=model_mae,
        model_rmse=model_rmse,
        uncertainty_pct=uncertainty_pct,
        explanation=(
            f"Current price ₹{current_price:,.2f} is close to the 30-day average (₹{avg_30d:,.2f}) "
            f"but {pct_above_low:.1f}% above the historical low (₹{lowest_price:,.2f}) with {trend_desc} "
            f"across {obs_count} observations. Waiting for a dip closer to ₹{lowest_price:,.2f} may yield better value."
            f"{coverage_note}"
        ),
    )
