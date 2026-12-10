"""Time-series price forecasting using Moving Average baseline, Linear Regression, and Random Forest."""

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression

from ml.evaluation.metrics import ModelEvaluation, evaluate_predictions
from ml.preprocessing.pipeline import preprocess_observations

FEATURE_COLUMNS = [
    "lag_1",
    "lag_2",
    "lag_3",
    "lag_7",
    "rolling_mean_7",
    "rolling_std_7",
    "rolling_mean_30",
    "pct_change_1",
    "day_of_week",
    "month",
    "day_of_month",
    "days_since_start",
]

MIN_OBSERVATIONS_FOR_FORECAST = 10
MIN_TRAIN_FOR_RANDOM_FOREST = 15
RETRAIN_NEW_OBS_DELTA = 5


@dataclass
class ForecastResult:
    status: str  # "AVAILABLE" | "INSUFFICIENT_DATA"
    predicted_price: Optional[float]
    horizon_days: int
    selected_model: Optional[str]
    mae: Optional[float]
    rmse: Optional[float]
    baseline_mae: Optional[float]
    baseline_rmse: Optional[float]
    observations_used: int
    anomaly_count: int
    uncertainty_pct: Optional[float]
    retrained: bool
    model_evaluations: list[dict]
    message: str


class PriceForecaster:
    """Chronologically trained price forecaster with local joblib persistence."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = Path(models_dir)
        self.models_dir.mkdir(parents=True, exist_ok=True)

    def _artifact_path(self, product_id: int) -> Path:
        return self.models_dir / f"product_{product_id}_forecaster.joblib"

    def _build_next_step_features(self, raw_df: pd.DataFrame, feature_df: pd.DataFrame) -> pd.DataFrame:
        """Construct next-step feature vector from the latest actual observations (no future info)."""
        last_row = feature_df.iloc[-1]
        # Build next observation's lag features using the most recent known prices
        prices = raw_df[~raw_df["is_anomaly"]]["price"]
        if prices.empty:
            prices = raw_df["price"]

        p_list = prices.tolist()
        lag_1 = p_list[-1]
        lag_2 = p_list[-2] if len(p_list) >= 2 else lag_1
        lag_3 = p_list[-3] if len(p_list) >= 3 else lag_2
        lag_7 = p_list[-7] if len(p_list) >= 7 else p_list[0]

        recent_7 = p_list[-7:]
        recent_30 = p_list[-30:]
        rolling_mean_7 = float(np.mean(recent_7))
        rolling_std_7 = float(np.std(recent_7, ddof=1)) if len(recent_7) > 1 else 0.0
        rolling_mean_30 = float(np.mean(recent_30))
        pct_change_1 = ((lag_1 - lag_2) / lag_2) if lag_2 else 0.0

        next_ts = pd.to_datetime(last_row["timestamp"], utc=True) + pd.Timedelta(days=1)
        start_ts = pd.to_datetime(raw_df["collected_at"].iloc[0], utc=True)
        days_since_start = (next_ts - start_ts).total_seconds() / 86400.0

        row = {
            "lag_1": lag_1,
            "lag_2": lag_2,
            "lag_3": lag_3,
            "lag_7": lag_7,
            "rolling_mean_7": rolling_mean_7,
            "rolling_std_7": rolling_std_7,
            "rolling_mean_30": rolling_mean_30,
            "pct_change_1": pct_change_1,
            "day_of_week": int(next_ts.day_of_week),
            "month": int(next_ts.month),
            "day_of_month": int(next_ts.day),
            "days_since_start": float(days_since_start),
        }
        return pd.DataFrame([row], columns=FEATURE_COLUMNS)

    def forecast(
        self,
        product_id: int,
        observations: Iterable[dict],
        horizon_days: int = 7,
        force_retrain: bool = False,
    ) -> ForecastResult:
        prep = preprocess_observations(observations)
        n_obs = prep.valid_observation_count

        if n_obs < MIN_OBSERVATIONS_FOR_FORECAST or len(prep.feature_df) < 6:
            return ForecastResult(
                status="INSUFFICIENT_DATA",
                predicted_price=None,
                horizon_days=horizon_days,
                selected_model=None,
                mae=None,
                rmse=None,
                baseline_mae=None,
                baseline_rmse=None,
                observations_used=n_obs,
                anomaly_count=prep.anomaly_count,
                uncertainty_pct=None,
                retrained=False,
                model_evaluations=[],
                message=(
                    f"Insufficient historical data for ML forecasting: {n_obs} valid observations "
                    f"recorded (minimum {MIN_OBSERVATIONS_FOR_FORECAST} required)."
                ),
            )

        artifact_path = self._artifact_path(product_id)
        cached = None
        if artifact_path.exists() and not force_retrain:
            try:
                cached = joblib.load(artifact_path)
            except Exception:
                cached = None

        need_train = (
            cached is None
            or force_retrain
            or (n_obs - int(cached.get("observations_used", 0))) >= RETRAIN_NEW_OBS_DELTA
        )

        feature_df = prep.feature_df
        X = feature_df[FEATURE_COLUMNS].astype(float)
        y = feature_df["target_price"].astype(float).to_numpy()

        if need_train:
            split_idx = max(4, int(len(feature_df) * 0.75))
            if split_idx >= len(feature_df):
                split_idx = len(feature_df) - 2

            X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
            y_train, y_test = y[:split_idx], y[split_idx:]

            # 1. Moving Average Baseline (7-point rolling mean)
            ma_preds = X_test["rolling_mean_7"].to_numpy()
            ma_eval = evaluate_predictions("MovingAverageBaseline", y_test, ma_preds, len(X_train))

            evaluations: list[ModelEvaluation] = [ma_eval]
            candidates: list[tuple[str, object, ModelEvaluation]] = []

            # 2. Linear Regression
            lr = LinearRegression()
            lr.fit(X_train, y_train)
            lr_preds = lr.predict(X_test)
            lr_eval = evaluate_predictions("LinearRegression", y_test, lr_preds, len(X_train))
            evaluations.append(lr_eval)
            candidates.append(("LinearRegression", lr, lr_eval))

            # 3. Random Forest Regressor when sufficient training rows exist
            if len(X_train) >= MIN_TRAIN_FOR_RANDOM_FOREST:
                rf = RandomForestRegressor(
                    n_estimators=100,
                    max_depth=6,
                    min_samples_leaf=2,
                    random_state=42,
                )
                rf.fit(X_train, y_train)
                rf_preds = rf.predict(X_test)
                rf_eval = evaluate_predictions("RandomForestRegressor", y_test, rf_preds, len(X_train))
                evaluations.append(rf_eval)
                candidates.append(("RandomForestRegressor", rf, rf_eval))

            # Pick best model by lowest test MAE (fall back to MovingAverage if ML doesn't beat baseline)
            best_name = "MovingAverageBaseline"
            best_model: object = None
            best_eval = ma_eval
            for name, model_obj, ev in candidates:
                if ev.mae <= best_eval.mae:
                    best_name = name
                    best_model = model_obj
                    best_eval = ev

            # Refit selected parametric/tree model on full available history for next-step prediction
            if best_name == "LinearRegression":
                final_model = LinearRegression()
                final_model.fit(X, y)
            elif best_name == "RandomForestRegressor":
                final_model = RandomForestRegressor(
                    n_estimators=100,
                    max_depth=6,
                    min_samples_leaf=2,
                    random_state=42,
                )
                final_model.fit(X, y)
            else:
                final_model = None

            payload = {
                "product_id": product_id,
                "selected_model": best_name,
                "model": final_model,
                "best_mae": best_eval.mae,
                "best_rmse": best_eval.rmse,
                "baseline_mae": ma_eval.mae,
                "baseline_rmse": ma_eval.rmse,
                "evaluations": [asdict(e) for e in evaluations],
                "observations_used": n_obs,
                "trained_at": datetime.now(timezone.utc).isoformat(),
            }
            joblib.dump(payload, artifact_path)
            cached = payload
            retrained = True
        else:
            retrained = False

        next_X = self._build_next_step_features(prep.raw_df, feature_df)
        selected_model = cached["selected_model"]
        if cached["model"] is not None:
            predicted_val = float(cached["model"].predict(next_X)[0])
        else:
            predicted_val = float(next_X["rolling_mean_7"].iloc[0])

        # Clamp predicted price strictly to positive sensible value
        predicted_val = round(max(1.0, predicted_val), 2)
        latest_price = float(prep.raw_df["price"].iloc[-1])
        uncertainty_pct = round((cached["best_mae"] / latest_price) * 100.0, 2) if latest_price > 0 else None

        return ForecastResult(
            status="AVAILABLE",
            predicted_price=predicted_val,
            horizon_days=horizon_days,
            selected_model=selected_model,
            mae=cached["best_mae"],
            rmse=cached["best_rmse"],
            baseline_mae=cached["baseline_mae"],
            baseline_rmse=cached["baseline_rmse"],
            observations_used=n_obs,
            anomaly_count=prep.anomaly_count,
            uncertainty_pct=uncertainty_pct,
            retrained=retrained,
            model_evaluations=cached["evaluations"],
            message=(
                f"Trained {selected_model} on {n_obs} real historical observations "
                f"(chronological split MAE: ₹{cached['best_mae']}, RMSE: ₹{cached['best_rmse']})."
            ),
        )
