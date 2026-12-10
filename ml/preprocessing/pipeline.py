"""Preprocessing pipeline for stored historical price observations."""

from dataclasses import dataclass
from typing import Iterable

import numpy as np
import pandas as pd


@dataclass
class PreprocessedSeries:
    raw_df: pd.DataFrame
    feature_df: pd.DataFrame
    anomaly_count: int
    valid_observation_count: int


def preprocess_observations(observations: Iterable[dict]) -> PreprocessedSeries:
    """
    Clean, validate, chronologically sort, flag anomalies, and engineer lag/rolling/date features
    from real stored price observations. Never fabricates DB records.
    """
    rows = list(observations)
    if not rows:
        empty = pd.DataFrame()
        return PreprocessedSeries(
            raw_df=empty,
            feature_df=empty,
            anomaly_count=0,
            valid_observation_count=0,
        )

    df = pd.DataFrame(rows)
    df["collected_at"] = pd.to_datetime(df["collected_at"], utc=True, errors="coerce")
    df["price"] = pd.to_numeric(df["price"], errors="coerce")

    # Remove invalid records
    df = df.dropna(subset=["collected_at", "price"]).copy()
    df = df[df["price"] > 0].copy()
    if df.empty:
        return PreprocessedSeries(
            raw_df=df,
            feature_df=df,
            anomaly_count=0,
            valid_observation_count=0,
        )

    # Sort chronologically
    df = df.sort_values("collected_at").reset_index(drop=True)

    # Aggregate multiple retailer checks on the same date into daily minimum observed market price
    # while keeping full raw chronological observations in raw_df
    df["date"] = df["collected_at"].dt.floor("D")

    # Identify abnormal price records via IQR on raw observations
    anomaly_count = 0
    if len(df) >= 6:
        q1 = df["price"].quantile(0.25)
        q3 = df["price"].quantile(0.75)
        iqr = q3 - q1
        if iqr > 0:
            lower = q1 - 2.5 * iqr
            upper = q3 + 2.5 * iqr
            df["is_anomaly"] = (df["price"] < lower) | (df["price"] > upper)
            anomaly_count = int(df["is_anomaly"].sum())
        else:
            df["is_anomaly"] = False
    else:
        df["is_anomaly"] = False

    clean_df = df[~df["is_anomaly"]].copy()
    if clean_df.empty:
        clean_df = df.copy()

    # Build chronological observation-level series (aggregated per day if multiple observations per day,
    # or sequential points if fewer than 10 distinct days so intraday real observations still work).
    daily = (
        clean_df.groupby("date", as_index=False)
        .agg(
            price=("price", "min"),
            mean_price=("price", "mean"),
            obs_count=("price", "count"),
        )
        .sort_values("date")
        .reset_index(drop=True)
    )

    series_df = daily.rename(columns={"date": "timestamp"})
    if len(series_df) < 10 and len(clean_df) > len(series_df):
        series_df = clean_df[["collected_at", "price"]].rename(columns={"collected_at": "timestamp"}).copy()
        series_df["mean_price"] = series_df["price"]
        series_df["obs_count"] = 1
        series_df = series_df.sort_values("timestamp").reset_index(drop=True)

    # Feature engineering strictly from past observations (no future leakage)
    series_df["lag_1"] = series_df["price"].shift(1)
    series_df["lag_2"] = series_df["price"].shift(2)
    series_df["lag_3"] = series_df["price"].shift(3)

    # Rolling stats shifted by 1 so row t only sees information strictly prior to t
    past_prices = series_df["price"].shift(1)
    series_df["rolling_mean_7"] = past_prices.rolling(window=7, min_periods=1).mean()
    series_df["rolling_std_7"] = past_prices.rolling(window=7, min_periods=1).std().fillna(0.0)
    series_df["rolling_mean_30"] = past_prices.rolling(window=30, min_periods=1).mean()
    series_df["lag_7"] = series_df["price"].shift(7).fillna(series_df["rolling_mean_7"])
    series_df["pct_change_1"] = (series_df["lag_1"] - series_df["lag_2"]) / series_df["lag_2"].replace(0, np.nan)
    series_df["pct_change_1"] = series_df["pct_change_1"].fillna(0.0)

    # Date-based features
    ts = pd.to_datetime(series_df["timestamp"], utc=True)
    series_df["day_of_week"] = ts.dt.day_of_week
    series_df["month"] = ts.dt.month
    series_df["day_of_month"] = ts.dt.day
    series_df["days_since_start"] = (ts - ts.iloc[0]).dt.total_seconds() / 86400.0

    # Target for next-step forecasting: price at t (predicted from lags < t)
    series_df["target_price"] = series_df["price"]

    feature_df = (
        series_df.dropna(subset=["lag_1", "lag_2", "lag_3", "lag_7", "rolling_mean_7"])
        .reset_index(drop=True)
    )

    return PreprocessedSeries(
        raw_df=df,
        feature_df=feature_df,
        anomaly_count=anomaly_count,
        valid_observation_count=int(len(df)),
    )
