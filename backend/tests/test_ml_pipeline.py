"""Unit tests for ML preprocessing, chronological forecasting, evaluation, and recommendations."""

from pathlib import Path

from backend.tests.fixtures.isolated_test_observations import (
    build_test_high_price_series,
    build_test_s24_history_series,
)
from ml.forecasting.forecaster import PriceForecaster
from ml.recommendation.engine import generate_recommendation


def test_forecaster_insufficient_data_does_not_fabricate_predictions(tmp_path: Path):
    forecaster = PriceForecaster(models_dir=tmp_path)
    few_obs = build_test_s24_history_series(days=4)
    res = forecaster.forecast(product_id=99, observations=few_obs)
    assert res.status == "INSUFFICIENT_DATA"
    assert res.predicted_price is None
    assert res.observations_used == 4


def test_forecaster_trains_and_evaluates_on_real_chronological_series(tmp_path: Path):
    forecaster = PriceForecaster(models_dir=tmp_path)
    obs = build_test_s24_history_series(days=24)
    res = forecaster.forecast(product_id=101, observations=obs, category="Smartphones")

    assert res.status == "AVAILABLE"
    assert res.predicted_price is not None and res.predicted_price > 0
    assert res.selected_model in {
        "MovingAverageBaseline",
        "GlobalRidgeRegressor",
        "GlobalHistGradientBoosting",
    }
    assert res.mae is not None and res.rmse is not None
    assert res.baseline_mae is not None
    assert (tmp_path / "global_forecaster.joblib").exists()
    assert list(tmp_path.glob("product_*_forecaster.joblib")) == []
    assert len(res.model_evaluations) >= 2


def test_global_forecaster_transfers_to_low_history_product(tmp_path: Path):
    forecaster = PriceForecaster(models_dir=tmp_path)
    s24_obs = build_test_s24_history_series(days=24)
    xm5_obs = build_test_high_price_series(days=16)
    low_obs = build_test_s24_history_series(days=3)

    res = forecaster.forecast(
        product_id=303,
        observations=low_obs,
        category="Smartphones",
        global_observations={1: s24_obs, 2: xm5_obs, 303: low_obs},
        product_categories={1: "Smartphones", 2: "Audio & Earbuds", 303: "Smartphones"},
    )

    assert res.status == "AVAILABLE"
    assert res.predicted_price is not None and res.predicted_price > 0
    assert (tmp_path / "global_forecaster.joblib").exists()
    assert list(tmp_path.glob("product_*_forecaster.joblib")) == []
    assert "global transfer" in res.message


def test_recommendation_buy_now_and_wait_and_insufficient(tmp_path: Path):
    forecaster = PriceForecaster(models_dir=tmp_path)

    # 1. Insufficient data
    rec_insuff = generate_recommendation(
        current_price=50000.0,
        analytics={"observation_count": 2, "lowest_price": 49000.0, "average_price": 50000.0, "avg_30d": 50000.0},
        forecast=None,
    )
    assert rec_insuff.decision == "INSUFFICIENT DATA"

    # 2. Buy Now (near historical low)
    s24_obs = build_test_s24_history_series(days=24)
    s24_fc = forecaster.forecast(product_id=201, observations=s24_obs)
    rec_buy = generate_recommendation(
        current_price=71499.0,
        analytics={
            "observation_count": 24,
            "lowest_price": 71499.0,
            "average_price": 76000.0,
            "avg_30d": 76000.0,
            "recent_change_pct": -0.69,
        },
        forecast=s24_fc,
        available_offer_count=1,
        unavailable_retailer_count=5,
    )
    assert rec_buy.decision == "BUY NOW"
    assert "71,499" in rec_buy.explanation

    # 3. Wait (spiked well above 30d average)
    xm5_obs = build_test_high_price_series(days=16)
    xm5_fc = forecaster.forecast(product_id=202, observations=xm5_obs)
    rec_wait = generate_recommendation(
        current_price=24999.0,
        analytics={
            "observation_count": 16,
            "lowest_price": 19800.0,
            "average_price": 20318.0,
            "avg_30d": 20318.0,
            "recent_change_pct": 25.0,
        },
        forecast=xm5_fc,
        available_offer_count=1,
        unavailable_retailer_count=5,
    )
    assert rec_wait.decision == "WAIT"
