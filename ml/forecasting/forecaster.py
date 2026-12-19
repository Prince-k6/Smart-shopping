"""Global pooled time-series price forecaster using scale-free relative features.

Replaces the legacy one-model-per-product design with a single shared artifact
(`global_forecaster.joblib`) trained across all tracked products using
percentage-change targets and normalized ratio features.
"""

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge

from ml.evaluation.metrics import ModelEvaluation, evaluate_predictions
from ml.preprocessing.pipeline import preprocess_observations

GLOBAL_MODEL_FILENAME = "global_forecaster.joblib"

GLOBAL_FEATURE_COLUMNS = [
    "ratio_to_lag_2",
    "ratio_to_lag_3",
    "ratio_to_lag_7",
    "ratio_to_mean_7",
    "ratio_to_mean_30",
    "volatility_7",
    "pct_change_1",
    "day_of_week",
    "month",
    "day_of_month",
    "is_weekend",
    "price_tier",
    "category_code",
]

CATEGORY_CODES: dict[str, int] = {
    "smartphones": 1,
    "laptops": 2,
    "audio & earbuds": 3,
    "electronics & appliances": 4,
    "mobile accessories": 5,
    "fashion & accessories": 6,
    "dairy & beverages": 7,
    "groceries & essentials": 8,
    "personal care": 9,
    "skincare": 10,
    "stationery & books": 11,
}

MIN_OBSERVATIONS_FOR_FORECAST = 10
MIN_GLOBAL_ROWS_TO_TRAIN = 6
MIN_TRAIN_FOR_BOOSTING = 15
RETRAIN_NEW_OBS_DELTA = 5


def _encode_category(category: Optional[str]) -> float:
    if not category:
        return 0.0
    return float(CATEGORY_CODES.get(category.strip().lower(), 0))


def _safe_ratio(num: float, den: float) -> float:
    if den and abs(den) > 1e-6:
        return float(np.clip(num / den, 0.25, 4.0))
    return 1.0


def _build_relative_training_frame(
    feature_df: pd.DataFrame,
    category: Optional[str] = None,
) -> pd.DataFrame:
    """Convert a preprocessed product feature frame into scale-free relative features + pct target."""
    if feature_df.empty:
        return pd.DataFrame(columns=[*GLOBAL_FEATURE_COLUMNS, "target_pct", "timestamp"])

    df = feature_df.copy()
    lag_1 = df["lag_1"].astype(float).clip(lower=1e-6)
    lag_2 = df["lag_2"].astype(float).clip(lower=1e-6)
    lag_3 = df["lag_3"].astype(float).clip(lower=1e-6)
    lag_7 = df["lag_7"].astype(float).clip(lower=1e-6)
    mean_7 = df["rolling_mean_7"].astype(float).clip(lower=1e-6)
    std_7 = df["rolling_std_7"].astype(float).clip(lower=0.0)
    mean_30 = df["rolling_mean_30"].astype(float).clip(lower=1e-6)
    target_price = df["target_price"].astype(float)

    ts = pd.to_datetime(df["timestamp"], utc=True)
    out = pd.DataFrame(
        {
            "ratio_to_lag_2": (lag_1 / lag_2).clip(0.25, 4.0),
            "ratio_to_lag_3": (lag_1 / lag_3).clip(0.25, 4.0),
            "ratio_to_lag_7": (lag_1 / lag_7).clip(0.25, 4.0),
            "ratio_to_mean_7": (lag_1 / mean_7).clip(0.25, 4.0),
            "ratio_to_mean_30": (lag_1 / mean_30).clip(0.25, 4.0),
            "volatility_7": (std_7 / mean_7).clip(0.0, 1.5),
            "pct_change_1": df["pct_change_1"].astype(float).clip(-0.5, 0.5),
            "day_of_week": ts.dt.dayofweek.astype(float),
            "month": ts.dt.month.astype(float),
            "day_of_month": ts.dt.day.astype(float),
            "is_weekend": (ts.dt.dayofweek >= 5).astype(float),
            "price_tier": np.log10(lag_1.clip(lower=1.0)),
            "category_code": _encode_category(category),
            "target_pct": ((target_price - lag_1) / lag_1).clip(-0.35, 0.35),
            "timestamp": ts,
        }
    )
    return out


def _build_next_step_relative_features(
    raw_df: pd.DataFrame,
    category: Optional[str] = None,
) -> pd.DataFrame:
    """Build a single scale-free feature row from the latest valid observations."""
    clean = raw_df[~raw_df["is_anomaly"]] if "is_anomaly" in raw_df.columns else raw_df
    prices_df = clean if not clean.empty else raw_df
    p_list = prices_df["price"].astype(float).tolist()

    lag_1 = max(1e-6, p_list[-1])
    lag_2 = p_list[-2] if len(p_list) >= 2 else lag_1
    lag_3 = p_list[-3] if len(p_list) >= 3 else lag_2
    lag_7 = p_list[-7] if len(p_list) >= 7 else p_list[0]

    recent_7 = p_list[-7:]
    recent_30 = p_list[-30:]
    mean_7 = float(np.mean(recent_7))
    std_7 = float(np.std(recent_7, ddof=1)) if len(recent_7) > 1 else 0.0
    mean_30 = float(np.mean(recent_30))
    pct_change_1 = float(np.clip((lag_1 - lag_2) / lag_2, -0.5, 0.5)) if lag_2 else 0.0

    last_ts = pd.to_datetime(prices_df["collected_at"].iloc[-1], utc=True)
    next_ts = last_ts + pd.Timedelta(days=1)

    row = {
        "ratio_to_lag_2": _safe_ratio(lag_1, lag_2),
        "ratio_to_lag_3": _safe_ratio(lag_1, lag_3),
        "ratio_to_lag_7": _safe_ratio(lag_1, lag_7),
        "ratio_to_mean_7": _safe_ratio(lag_1, mean_7),
        "ratio_to_mean_30": _safe_ratio(lag_1, mean_30),
        "volatility_7": float(np.clip(std_7 / mean_7, 0.0, 1.5)) if mean_7 > 0 else 0.0,
        "pct_change_1": pct_change_1,
        "day_of_week": float(next_ts.day_of_week),
        "month": float(next_ts.month),
        "day_of_month": float(next_ts.day),
        "is_weekend": float(next_ts.day_of_week >= 5),
        "price_tier": float(np.log10(max(1.0, lag_1))),
        "category_code": _encode_category(category),
    }
    return pd.DataFrame([row], columns=GLOBAL_FEATURE_COLUMNS)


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
    """Single global pooled price forecaster persisted to `global_forecaster.joblib`."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = Path(models_dir)
        self.models_dir.mkdir(parents=True, exist_ok=True)

    def _artifact_path(self) -> Path:
        return self.models_dir / GLOBAL_MODEL_FILENAME

    def _load_cached(self) -> Optional[dict]:
        path = self._artifact_path()
        if not path.exists():
            return None
        try:
            payload = joblib.load(path)
            if payload.get("schema_version") == "global_v1":
                return payload
        except Exception:
            return None
        return None

    def train_global(
        self,
        observations_by_product: dict[int, Iterable[dict]],
        product_categories: Optional[dict[int, Optional[str]]] = None,
    ) -> Optional[dict]:
        """Pool all product series into one chronological dataset and train one shared model."""
        product_categories = product_categories or {}
        frames: list[pd.DataFrame] = []
        products_used = 0
        total_obs = 0

        for pid, obs in observations_by_product.items():
            prep = preprocess_observations(obs)
            if prep.valid_observation_count < 3 or prep.feature_df.empty:
                continue
            rel = _build_relative_training_frame(prep.feature_df, product_categories.get(pid))
            if not rel.empty:
                frames.append(rel)
                products_used += 1
                total_obs += prep.valid_observation_count

        if not frames:
            return None

        pooled = pd.concat(frames, ignore_index=True).sort_values("timestamp").reset_index(drop=True)
        if len(pooled) < MIN_GLOBAL_ROWS_TO_TRAIN:
            return None

        X = pooled[GLOBAL_FEATURE_COLUMNS].astype(float)
        y = pooled["target_pct"].astype(float).to_numpy()

        split_idx = max(4, int(len(pooled) * 0.75))
        if split_idx >= len(pooled):
            split_idx = len(pooled) - 2

        X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
        y_train, y_test = y[:split_idx], y[split_idx:]

        # 1. Moving Average Baseline in relative pct-change space: (mean_7 / lag_1) - 1
        ma_preds = ((1.0 / X_test["ratio_to_mean_7"].clip(lower=1e-6)) - 1.0).clip(-0.35, 0.35).to_numpy()
        ma_eval = evaluate_predictions("MovingAverageBaseline", y_test, ma_preds, len(X_train))
        evaluations: list[ModelEvaluation] = [ma_eval]
        candidates: list[tuple[str, object, ModelEvaluation]] = []

        # 2. Regularized Linear Model (Ridge)
        ridge = Ridge(alpha=1.0)
        ridge.fit(X_train, y_train)
        ridge_preds = np.clip(ridge.predict(X_test), -0.35, 0.35)
        ridge_eval = evaluate_predictions("GlobalRidgeRegressor", y_test, ridge_preds, len(X_train))
        evaluations.append(ridge_eval)
        candidates.append(("GlobalRidgeRegressor", ridge, ridge_eval))

        # 3. HistGradientBoostingRegressor (LightGBM-style pooled model)
        if len(X_train) >= MIN_TRAIN_FOR_BOOSTING:
            hgb = HistGradientBoostingRegressor(
                max_depth=5,
                max_iter=120,
                learning_rate=0.06,
                min_samples_leaf=4,
                random_state=42,
            )
            hgb.fit(X_train, y_train)
            hgb_preds = np.clip(hgb.predict(X_test), -0.35, 0.35)
            hgb_eval = evaluate_predictions("GlobalHistGradientBoosting", y_test, hgb_preds, len(X_train))
            evaluations.append(hgb_eval)
            candidates.append(("GlobalHistGradientBoosting", hgb, hgb_eval))

        best_name = "MovingAverageBaseline"
        best_eval = ma_eval
        for name, _model_obj, ev in candidates:
            if ev.mae <= best_eval.mae:
                best_name = name
                best_eval = ev

        final_model: object = None
        if best_name == "GlobalRidgeRegressor":
            final_model = Ridge(alpha=1.0)
            final_model.fit(X, y)
        elif best_name == "GlobalHistGradientBoosting":
            final_model = HistGradientBoostingRegressor(
                max_depth=5,
                max_iter=120,
                learning_rate=0.06,
                min_samples_leaf=4,
                random_state=42,
            )
            final_model.fit(X, y)

        payload = {
            "schema_version": "global_v1",
            "selected_model": best_name,
            "model": final_model,
            "best_mae_pct": float(best_eval.mae),
            "best_rmse_pct": float(best_eval.rmse),
            "baseline_mae_pct": float(ma_eval.mae),
            "baseline_rmse_pct": float(ma_eval.rmse),
            "evaluations": [asdict(e) for e in evaluations],
            "total_observations_used": total_obs,
            "products_used": products_used,
            "trained_at": datetime.now(timezone.utc).isoformat(),
        }
        joblib.dump(payload, self._artifact_path())
        return payload

    def forecast(
        self,
        product_id: int,
        observations: Iterable[dict],
        horizon_days: int = 7,
        force_retrain: bool = False,
        category: Optional[str] = None,
        global_observations: Optional[dict[int, Iterable[dict]]] = None,
        product_categories: Optional[dict[int, Optional[str]]] = None,
    ) -> ForecastResult:
        obs_list = list(observations)
        prep = preprocess_observations(obs_list)
        n_obs = prep.valid_observation_count

        cached = None if force_retrain else self._load_cached()

        # Tier 1: No observations at all or too little data without a pooled model
        has_pooled_pool = bool(global_observations) and len(global_observations) > 1
        if n_obs < 2 or (n_obs < MIN_OBSERVATIONS_FOR_FORECAST and not has_pooled_pool and cached is None):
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
                    f"recorded (minimum {MIN_OBSERVATIONS_FOR_FORECAST} required when no global pool is trained)."
                ),
            )

        # Build training pool (use all products when supplied, otherwise fall back to this product's history)
        pool = global_observations if global_observations else {product_id: obs_list}
        cats = product_categories if product_categories is not None else {product_id: category}
        pool_total_obs = sum(len(list(v)) for v in pool.values()) if global_observations else n_obs

        need_train = (
            cached is None
            or force_retrain
            or (pool_total_obs - int(cached.get("total_observations_used", 0))) >= RETRAIN_NEW_OBS_DELTA
        )

        retrained = False
        if need_train:
            trained = self.train_global(pool, cats)
            if trained is not None:
                cached = trained
                retrained = True

        if cached is None:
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
                    f"Insufficient pooled historical data for global ML forecasting "
                    f"({n_obs} observations for this product)."
                ),
            )

        next_X = _build_next_step_relative_features(prep.raw_df, category=category)
        selected_model = cached["selected_model"]
        latest_price = float(prep.raw_df["price"].iloc[-1])

        if cached["model"] is not None:
            pred_pct = float(np.clip(cached["model"].predict(next_X)[0], -0.35, 0.35))
        else:
            pred_pct = float(np.clip((1.0 / next_X["ratio_to_mean_7"].iloc[0]) - 1.0, -0.35, 0.35))

        predicted_val = round(max(1.0, latest_price * (1.0 + pred_pct)), 2)
        mae_rs = round(max(0.0, latest_price * float(cached["best_mae_pct"])), 2)
        rmse_rs = round(max(0.0, latest_price * float(cached["best_rmse_pct"])), 2)
        base_mae_rs = round(max(0.0, latest_price * float(cached["baseline_mae_pct"])), 2)
        base_rmse_rs = round(max(0.0, latest_price * float(cached["baseline_rmse_pct"])), 2)
        uncertainty_pct = round(float(cached["best_mae_pct"]) * 100.0, 2)

        products_used = int(cached.get("products_used", 1))
        total_obs_used = int(cached.get("total_observations_used", n_obs))
        tier_note = (
            f"product history ({n_obs} obs)"
            if n_obs >= MIN_OBSERVATIONS_FOR_FORECAST
            else f"global transfer ({n_obs} product obs)"
        )

        return ForecastResult(
            status="AVAILABLE",
            predicted_price=predicted_val,
            horizon_days=horizon_days,
            selected_model=selected_model,
            mae=mae_rs,
            rmse=rmse_rs,
            baseline_mae=base_mae_rs,
            baseline_rmse=base_rmse_rs,
            observations_used=n_obs,
            anomaly_count=prep.anomaly_count,
            uncertainty_pct=uncertainty_pct,
            retrained=retrained,
            model_evaluations=cached["evaluations"],
            message=(
                f"Global {selected_model} trained across {products_used} product(s) "
                f"({total_obs_used} pooled obs), serving via {tier_note} "
                f"(est. MAE: ₹{mae_rs}, RMSE: ₹{rmse_rs})."
            ),
        )
