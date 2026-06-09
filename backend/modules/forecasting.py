"""
forecasting.py — Custom Attention-based Time Series Forecasting.
REFACTORED: No streamlit dependency.
"""

import warnings
warnings.filterwarnings("ignore")

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import PolynomialFeatures


def prepare_monthly_series(rentals: pd.DataFrame):
    df = rentals.copy()
    df["rental_month"] = (
        pd.to_datetime(df["rental_date"])
        .dt.to_period("M")
        .dt.to_timestamp()
    )

    monthly = (
        df.groupby("rental_month")
        .agg(
            revenue    =("amount",      "sum"),
            n_rentals  =("rental_id",   "count"),
            n_customers=("customer_id", "nunique"),
        )
        .reset_index()
        .sort_values("rental_month")
    )
    monthly["revenue"] = monthly["revenue"].fillna(0)

    full_range = pd.date_range(
        monthly["rental_month"].min(),
        monthly["rental_month"].max(),
        freq="MS",
    )
    monthly = (
        monthly.set_index("rental_month")
        .reindex(full_range)
        .interpolate(method="linear")
        .ffill()
        .bfill()
        .reset_index()
        .rename(columns={"index": "rental_month"})
    )

    for col in ["revenue", "n_rentals", "n_customers"]:
        monthly[col] = monthly[col].clip(lower=0)

    return monthly


def softmax(x):
    e_x = np.exp(x - np.max(x))
    return e_x / e_x.sum()


def compute_attention_weights(values: np.ndarray, query_position: int) -> np.ndarray:
    """
    Compute attention weights ala Transformer.
    Q (query): titik prediksi · K (key): pola history · V (value): nilai history
    """
    n = len(values)
    positions = np.arange(n)
    pos_decay = np.exp(-(query_position - positions) / max(n / 3, 1))
    recent_mean = np.mean(values[-min(3, n):])
    similarity = np.exp(-np.abs(values - recent_mean) / (np.std(values) + 1e-8))
    raw_scores = pos_decay * similarity
    return softmax(raw_scores)


def forecast_series(values: list, horizon: int = 3) -> dict:
    """Generate forecast: attention + trend + adaptive fusion."""
    values = np.array(values, dtype=float)
    n = len(values)

    if n < 3:
        return None

    # Attention layer
    forecasts_attn = []
    for h in range(1, horizon + 1):
        weights = compute_attention_weights(values, query_position=n + h - 1)
        forecasts_attn.append(float(np.sum(values * weights)))

    # Trend layer
    x = np.arange(n).reshape(-1, 1)
    degree = 2 if n >= 6 else 1
    poly = PolynomialFeatures(degree=degree)
    X_poly = poly.fit_transform(x)
    trend_model = LinearRegression()
    trend_model.fit(X_poly, values)

    forecasts_trend = []
    for h in range(1, horizon + 1):
        x_future = poly.transform([[n + h - 1]])
        forecasts_trend.append(float(trend_model.predict(x_future)[0]))

    # Adaptive fusion based on R²
    train_pred = trend_model.predict(X_poly)
    ss_res = np.sum((values - train_pred) ** 2)
    ss_tot = np.sum((values - np.mean(values)) ** 2)
    r2 = max(0, 1 - ss_res / (ss_tot + 1e-8))
    trend_weight = 0.4 + 0.4 * r2
    attn_weight = 1 - trend_weight

    final_forecasts = np.array([
        trend_weight * t + attn_weight * a
        for t, a in zip(forecasts_trend, forecasts_attn)
    ])
    final_forecasts = np.maximum(final_forecasts, 0)

    # Confidence band
    residuals = values - train_pred
    std = np.std(residuals)
    band = max(std * 1.5, np.mean(values) * 0.05)

    return {
        "mean":  final_forecasts.tolist(),
        "lower": np.maximum(final_forecasts - band, 0).tolist(),
        "upper": (final_forecasts + band).tolist(),
        "r2":    round(float(r2), 3),
        "model": f"AttentionTrend (poly={degree}, n={n})",
    }


def backtest(values: list) -> dict:
    """Hold-out 3 bulan terakhir."""
    values = np.array(values, dtype=float)
    n = len(values)
    if n < 6:
        return {"mape": None, "rmse": None, "note": "Data terlalu pendek"}

    train = values[:-3]
    val = values[-3:]
    fc = forecast_series(train.tolist(), horizon=3)
    if fc is None:
        return {"mape": None, "rmse": None, "note": "Backtest gagal"}

    pred = np.array(fc["mean"])
    err = np.abs(val - pred)
    mape = float(np.mean(err / (np.abs(val) + 1e-8)) * 100)
    rmse = float(np.sqrt(np.mean(err ** 2)))

    return {
        "mape": round(mape, 1),
        "rmse": round(rmse, 0),
        "note": f"Backtest: {len(train)} bulan training → 3 bulan",
    }


def get_forecast_results(rentals: pd.DataFrame, horizon: int = 3) -> dict:
    """Main entrypoint untuk FastAPI endpoint. horizon = berapa bulan ke depan."""
    monthly_df = prepare_monthly_series(rentals)

    targets = {
        "revenue":     ("Revenue Bulanan ($)", "💰"),
        "n_rentals":   ("Volume Rental",       "🎬"),
        "n_customers": ("Customer Aktif",       "👥"),
    }

    results = {}
    for col, (label, icon) in targets.items():
        values = monthly_df[col].tolist()
        if len(values) < 4:
            results[col] = {"error": f"Data terlalu pendek ({len(values)} bulan)"}
            continue
        try:
            fc = forecast_series(values, horizon=horizon)
            if fc is None:
                results[col] = {"error": "Forecast gagal"}
                continue
            metrics = backtest(values)

            last_date = monthly_df["rental_month"].max()
            future_dates = pd.date_range(
                last_date + pd.DateOffset(months=1),
                periods=horizon, freq="MS",
            )
            fc["dates"] = [str(d)[:7] for d in future_dates]
            fc["last_actual_date"] = str(last_date)[:7]
            fc["last_actual_val"] = float(values[-1])

            results[col] = {
                "label": label,
                "icon": icon,
                "forecast": fc,
                "metrics": metrics,
                "history": {
                    "dates": [str(d)[:7] for d in monthly_df["rental_month"]],
                    "values": values,
                },
            }
        except Exception as e:
            results[col] = {"error": str(e)}

    return results
