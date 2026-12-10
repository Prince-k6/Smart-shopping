# Machine Learning & Recommendation Methodology

## 1. Data Preprocessing (`ml/preprocessing/pipeline.py`)

- Loads chronological records from `price_observations` for a canonical product.
- Drops null/non-positive prices and invalid timestamps.
- Flags extreme outliers using a `2.5 * IQR` fence when at least 6 observations are present.
- Aggregates observations chronologically and constructs strictly causal features (`lag_1`, `lag_2`, `lag_3`, `lag_7`, shifted `rolling_mean_7`, `rolling_std_7`, `rolling_mean_30`, `pct_change_1`, and calendar features `day_of_week`, `month`, `day_of_month`, `days_since_start`) so no future price leaks into training rows.

## 2. Forecasting Models & Evaluation (`ml/forecasting/forecaster.py`)

- **Minimum Data Gate:** Requires at least **10 valid observations** (and 6 post-lag feature rows). Otherwise returns `INSUFFICIENT_DATA` with `predicted_price = null`.
- **Chronological Split:** First 75% of feature rows for training, final 25% for out-of-time evaluation.
- **Models Evaluated:**
  1. `MovingAverageBaseline` (7-point shifted rolling average)
  2. `LinearRegression` (`sklearn.linear_model.LinearRegression`)
  3. `RandomForestRegressor` (trained when ≥15 training samples exist)
- **Model Selection & Persistence:** Evaluates all models on test MAE and RMSE, selects the model with lowest MAE (defaulting to baseline if parametric/tree models do not improve upon it), refits on full valid history, and saves the artifact to `ml/models/product_<id>_forecaster.joblib`. Retrains only when ≥5 new observations accumulate or when explicitly requested.

## 3. Recommendation Engine (`ml/recommendation/engine.py`)

Outputs `BUY NOW`, `WAIT`, or `INSUFFICIENT DATA`:

- **`INSUFFICIENT DATA`:** Fewer than 5 historical observations, missing current price, or model uncertainty (`MAE / current_price`) exceeds `18%`.
- **`BUY NOW`:** Current price is within `3%` of historical low and ≤ `2%` above 30-day average without a forecasted drop exceeding MAE, or current price is ≥ `3%` below the 30-day average.
- **`WAIT`:** Current price is ≥ `5%` above the 30-day average, or the evaluated ML model predicts a decline exceeding its test MAE, or price sits modestly above average with room to dip toward historical lows.

Arbitrary confidence percentages are never invented or displayed.
