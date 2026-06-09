"""
main.py — FastAPI backend untuk DVD Rental AI Dashboard.
"""

import os
import json
import math
from pathlib import Path
from typing import Optional, Any
from contextlib import asynccontextmanager

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from db import test_connection, DB_CONFIG
from data import (
    get_rentals, get_films,
    get_customer_profiles,
    get_customer_rentals, get_customer_timeline, get_genre_preferences,
    get_monthly_trend, get_category_stats, get_dayofweek_stats,
    get_country_genre_pivot, get_country_summary,
    get_genre_transition_matrix,
)
from models import train_all_models, predict_manual, FEATURE_SETS
from modules.ai_agent import (
    chat_with_ai, parse_command, clean_response,
    build_dashboard_context, check_proactive_triggers,
    generate_idle_message,
)
from modules.forecasting import get_forecast_results


# ══════════════════════════════════════════════════════════
# JSON SAFETY HELPER — fix Out of range float values
# ══════════════════════════════════════════════════════════
def _clean(obj: Any) -> Any:
    """Recursively replace NaN/Inf dengan None supaya JSON-safe."""
    if isinstance(obj, dict):
        return {k: _clean(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_clean(x) for x in obj]
    if isinstance(obj, (pd.Timestamp,)):
        return str(obj)
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        f = float(obj)
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    if isinstance(obj, np.ndarray):
        return _clean(obj.tolist())
    if pd.isna(obj) if not isinstance(obj, (list, dict, str, bool)) else False:
        return None
    return obj


def _df_records(df: pd.DataFrame) -> list:
    """DataFrame → list of dicts, JSON-safe (no NaN/Inf)."""
    if df is None or df.empty:
        return []
    # Replace NaN with None at pandas level
    cleaned = df.replace([np.nan, np.inf, -np.inf], None)
    records = cleaned.to_dict(orient="records")
    return _clean(records)


# ══════════════════════════════════════════════════════════
# GLOBAL STATE
# ══════════════════════════════════════════════════════════
class AppState:
    def __init__(self):
        self.rentals: Optional[pd.DataFrame] = None
        self.films: Optional[pd.DataFrame] = None
        self.profiles: Optional[pd.DataFrame] = None
        self.trans_mx: Optional[pd.DataFrame] = None
        self.trained_models: Optional[dict] = None
        self.dashboard_state: dict = {
            "theme": "default",
            "layout_mode": "default",
            "kpi_position": "top",
            "kpi_overrides": {},
            "hidden_widgets": [],
            "widget_positions": {},
            "chat_history": [],
            "chatbot_position": {"x": None, "y": None},
        }
        self.state_file = Path("dashboard_state.json")

    def load_state(self):
        if self.state_file.exists():
            try:
                with open(self.state_file) as f:
                    self.dashboard_state.update(json.load(f))
                print(f"✅ Loaded state from {self.state_file}")
            except Exception as e:
                print(f"⚠️  Failed to load state: {e}")

    def save_state(self):
        try:
            with open(self.state_file, "w") as f:
                json.dump(_clean(self.dashboard_state), f, indent=2, default=str)
        except Exception as e:
            print(f"⚠️  Failed to save state: {e}")


state = AppState()


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("🚀 Starting DVD Rental AI Backend...")
    conn_result = test_connection()
    if conn_result is not True:
        err = conn_result[1] if isinstance(conn_result, tuple) else "Unknown"
        print(f"❌ Database connection failed: {err}")
    else:
        print(f"✅ Database connected: {DB_CONFIG['database']}")
        try:
            print("📊 Loading data from PostgreSQL...")
            state.rentals  = get_rentals()
            state.films    = get_films()
            state.profiles = get_customer_profiles(state.rentals)
            state.trans_mx = get_genre_transition_matrix(state.rentals)
            print(f"   {len(state.rentals):,} rentals · "
                  f"{len(state.films):,} films · "
                  f"{len(state.profiles):,} customers")
            print("🤖 Training ML models...")
            state.trained_models = train_all_models(state.profiles)
            print("✅ All ML models trained")
        except Exception as e:
            print(f"❌ Error loading data: {e}")
            import traceback; traceback.print_exc()

    state.load_state()
    yield
    state.save_state()
    print("👋 Shutting down")


app = FastAPI(title="DVD Rental AI", version="1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


# ══════════════════════════════════════════════════════════
# REQUEST MODELS
# ══════════════════════════════════════════════════════════
class ChatRequest(BaseModel):
    message: str
    page: Optional[str] = "snapshot"

class ProactiveRequest(BaseModel):
    page: Optional[str] = "snapshot"
    idle_seconds: Optional[int] = 30

class DashboardStateUpdate(BaseModel):
    key: str
    value: object

class PredictRiskRequest(BaseModel):
    customer_id: int
    model_name: Optional[str] = None


# ══════════════════════════════════════════════════════════
# CONTEXT BUILDER
# ══════════════════════════════════════════════════════════
def get_context_dict(current_page: str = "snapshot"):
    profiles_data, rentals_data = {}, {}
    if state.profiles is not None and state.rentals is not None:
        p, r = state.profiles, state.rentals
        profiles_data = {
            "total":         len(p),
            "active":        int(p["active"].sum()),
            "high_risk":     int(p["is_high_risk"].sum()),
            "high_risk_pct": float(p["is_high_risk"].mean() * 100),
            "top_segment":   str(p["rfm_segment"].value_counts().idxmax()),
        }
        late_n = int(r["is_late_return"].fillna(False).sum())
        returned = max(int(r["return_date"].notna().sum()), 1)
        rentals_data = {
            "revenue":  float(r["amount"].sum()),
            "total":    len(r),
            "late_pct": float(late_n / returned * 100),
        }
        try:
            monthly = r.groupby("rental_month")["amount"].sum()
            if len(monthly) >= 2:
                last, prev = float(monthly.iloc[-1]), float(monthly.iloc[-2])
                if prev > 0:
                    pct = (last - prev) / prev * 100
                    # CAP extreme values supaya tidak misleading
                    pct = max(-95, min(500, pct))
                    rentals_data["trend"] = "naik" if pct >= 0 else "turun"
                    rentals_data["trend_pct"] = pct
        except Exception:
            pass
    ctx_str = build_dashboard_context(
        profiles_data=profiles_data, rentals_data=rentals_data,
        kpi_overrides=state.dashboard_state.get("kpi_overrides"),
        current_page=current_page,
    )
    return ctx_str, profiles_data, rentals_data


# ══════════════════════════════════════════════════════════
# DATA ENDPOINTS
# ══════════════════════════════════════════════════════════
@app.get("/api/health")
async def health():
    return {
        "ok": True,
        "db_connected": state.rentals is not None,
        "models_ready": state.trained_models is not None,
        "api_key_set":  bool(os.getenv("ANTHROPIC_API_KEY")),
        "stats": {
            "rentals":   len(state.rentals)  if state.rentals  is not None else 0,
            "films":     len(state.films)    if state.films    is not None else 0,
            "customers": len(state.profiles) if state.profiles is not None else 0,
        },
    }


@app.get("/api/snapshot")
async def snapshot():
    """Data untuk halaman Business Snapshot."""
    if state.rentals is None or state.profiles is None:
        raise HTTPException(503, "Data belum loaded")

    try:
        r, p = state.rentals, state.profiles
        monthly = get_monthly_trend()
        cat_df  = get_category_stats()
        dow_df  = get_dayofweek_stats()

        kpi_ov = state.dashboard_state.get("kpi_overrides", {}) or {}
        # Safe parse: kalau override None/invalid, fallback ke real value
        def _safe_num(val, fallback, cast=float):
            if val is None or val == "" or str(val).lower() == "none":
                return cast(fallback)
            try:
                return cast(val)
            except (ValueError, TypeError):
                return cast(fallback)
        total_rev  = _safe_num(kpi_ov.get("total_revenue"), r["amount"].sum(), float)
        total_rent = _safe_num(kpi_ov.get("total_rentals"), len(r), int)
        total_cust = len(p)
        avg_rev    = total_rev / total_cust if total_cust else 0
        late_n     = int(r["is_late_return"].fillna(False).sum())
        returned   = max(int(r["return_date"].notna().sum()), 1)
        late_pct   = late_n / returned * 100

        payload = {
            "kpis": {
                "total_revenue":   total_rev,
                "total_rentals":   total_rent,
                "total_customers": total_cust,
                "avg_revenue":     round(avg_rev, 2),
                "late_pct":        round(late_pct, 1),
                "overrides":       list(kpi_ov.keys()),
            },
            "monthly_trend": _df_records(monthly),
            "categories":    _df_records(cat_df),
            "dayofweek":     _df_records(dow_df),
        }
        return JSONResponse(content=_clean(payload))
    except Exception as e:
        print(f"❌ /api/snapshot ERROR: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, f"Snapshot error: {str(e)}")


@app.get("/api/customers")
async def customers(segment: Optional[str] = None, risk: Optional[str] = None,
                    country: Optional[str] = None, tier: Optional[str] = None,
                    sort_by: Optional[str] = "spending_desc", limit: int = 200):
    if state.profiles is None:
        raise HTTPException(503, "Data belum loaded")
    try:
        p = state.profiles.copy()
        if segment: p = p[p["rfm_segment"].isin(segment.split(","))]
        if risk == "high": p = p[p["is_high_risk"] == True]
        elif risk == "low": p = p[p["is_high_risk"] == False]
        if country: p = p[p["country"].isin(country.split(","))]
        if tier: p = p[p["spending_tier"].isin(tier.split(","))]

        sort_map = {
            "name_asc":      ("full_name", True),
            "name_desc":     ("full_name", False),
            "spending_desc": ("total_spending", False),
            "spending_asc":  ("total_spending", True),
            "rentals_desc":  ("total_rentals", False),
            "rentals_asc":   ("total_rentals", True),
            "risk_desc":     ("risk_score", False),
        }
        sc, asc = sort_map.get(sort_by, ("total_spending", False))
        p = p.sort_values(sc, ascending=asc).reset_index(drop=True)

        seg_summary = {}
        for seg in ["Champions", "Loyal", "At Risk", "Lost"]:
            sp = state.profiles[state.profiles["rfm_segment"] == seg]
            seg_summary[seg] = {
                "count":   len(sp),
                "revenue": float(sp["total_spending"].sum()),
                "pct":     len(sp) / len(state.profiles) * 100,
            }

        payload = {
            "total": len(p),
            "showing": min(limit, len(p)),
            "customers": _df_records(p.head(limit)),
            "segments": seg_summary,
            "all_countries": sorted(state.profiles["country"].dropna().unique().tolist()),
        }
        return JSONResponse(content=_clean(payload))
    except Exception as e:
        print(f"❌ /api/customers: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, str(e))


@app.get("/api/customer/{cid}")
async def customer_detail(cid: int):
    if state.profiles is None:
        raise HTTPException(503, "Data belum loaded")
    try:
        crow = state.profiles[state.profiles["customer_id"] == cid]
        if crow.empty:
            raise HTTPException(404, f"Customer #{cid} tidak ada")
        c = crow.iloc[0].to_dict()
        timeline = get_customer_timeline(cid, state.rentals)
        genres = get_genre_preferences(cid, state.rentals)
        rentals = get_customer_rentals(cid, state.rentals)
        payload = {
            "customer": _clean(c),
            "timeline": _df_records(timeline),
            "genres": _df_records(genres),
            "rentals": _df_records(rentals.head(50)),
            "rental_count": len(rentals),
        }
        return JSONResponse(content=_clean(payload))
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ /api/customer/{cid}: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, str(e))


@app.get("/api/opportunities")
async def opportunities():
    if state.rentals is None or state.profiles is None:
        raise HTTPException(503, "Data belum loaded")
    try:
        r, p = state.rentals, state.profiles
        cust_genres = r.groupby(["customer_id", "category"]).size().reset_index(name="c")
        pivot = cust_genres.pivot_table(index="customer_id", columns="category",
                                         values="c", fill_value=0)
        pivot_bool = (pivot > 0).astype(int)
        gl = list(pivot_bool.columns)
        co_m = pivot_bool.T.dot(pivot_bool).values
        np.fill_diagonal(co_m, 0)
        pairs = []
        for i in range(len(gl)):
            for j in range(i+1, len(gl)):
                pairs.append({"g1": gl[i], "g2": gl[j], "n": int(co_m[i, j])})
        pairs.sort(key=lambda x: -x["n"])
        seg_recency = (p.groupby("rfm_segment")["days_since_last_rental"]
                       .mean().reset_index()
                       .rename(columns={"days_since_last_rental": "avg_days"}))
        seg_spending = (p.groupby("rfm_segment")["total_spending"]
                        .mean().reset_index()
                        .rename(columns={"total_spending": "avg_spending"}))
        payload = {
            "top_bundles": pairs[:10],
            "segment_recency": _df_records(seg_recency),
            "segment_spending": _df_records(seg_spending),
            "country_summary": _df_records(get_country_summary(p)),
        }
        return JSONResponse(content=_clean(payload))
    except Exception as e:
        print(f"❌ /api/opportunities: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, str(e))


@app.get("/api/predictions")
async def predictions_overview():
    if state.profiles is None or state.rentals is None:
        raise HTTPException(503, "Data belum loaded")
    try:
        p = state.profiles
        high_r = int(p["is_high_risk"].sum())
        low_r = len(p) - high_r
        late_n = int(state.rentals["is_late_return"].fillna(False).sum())
        returned = max(int(state.rentals["return_date"].notna().sum()), 1)
        late_pct = late_n / returned * 100

        top_risk = (p[p["is_high_risk"]][[
            "customer_id", "full_name", "city", "country",
            "total_rentals", "late_return_count", "late_return_rate",
            "total_spending", "rfm_segment", "risk_score"
        ]].sort_values("risk_score", ascending=False).head(10))

        p_c = p.copy()
        max_gap = float(p_c["days_since_last_rental"].max())
        p_c["churn_score"] = (
            (p_c["days_since_last_rental"] / max_gap * 0.6) +
            (1 - p_c["total_rentals"] / p_c["total_rentals"].max() * 0.25) +
            (p_c["rfm_segment"].map(
                {"Lost": 1.0, "At Risk": 0.6, "Loyal": 0.2, "Champions": 0.0}
            ) * 0.15)
        ).clip(0, 1).round(3)
        top_churn = (p_c[[
            "customer_id", "full_name", "country", "rfm_segment",
            "days_since_last_rental", "total_spending", "churn_score"
        ]].sort_values("churn_score", ascending=False).head(10))

        model_perf = []
        for mname, mdata in (state.trained_models or {}).items():
            m = mdata["metrics"]
            model_perf.append({
                "name": mname, "features": len(mdata["feature_cols"]),
                "accuracy": round(m["accuracy"], 4),
                "auc": round(m["roc_auc"], 4),
                "f1": round(m["f1"], 4),
            })

        payload = {
            "summary": {
                "high_risk_count": high_r, "low_risk_count": low_r,
                "high_risk_pct": round(high_r / len(p) * 100, 1),
                "late_pct": round(late_pct, 1),
            },
            "top_risk": _df_records(top_risk),
            "top_churn": _df_records(top_churn),
            "models": model_perf,
        }
        return JSONResponse(content=_clean(payload))
    except Exception as e:
        print(f"❌ /api/predictions: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, str(e))


@app.post("/api/predict-risk")
async def predict_risk(req: PredictRiskRequest):
    if state.profiles is None or state.trained_models is None:
        raise HTTPException(503, "Data atau model belum loaded")
    try:
        crow = state.profiles[state.profiles["customer_id"] == req.customer_id]
        if crow.empty:
            raise HTTPException(404, f"Customer #{req.customer_id} tidak ada")
        c = crow.iloc[0]
        cust_genres_n = state.rentals[state.rentals["customer_id"] == req.customer_id]["category"].nunique()
        total_r = int(c.total_rentals)
        genre_div = round(cust_genres_n / total_r, 2) if total_r > 0 else 0
        model_name = req.model_name or list(FEATURE_SETS.keys())[0]
        result = predict_manual(model_name, state.trained_models, {
            "total_rentals": int(c.total_rentals),
            "avg_days_overdue": float(c.avg_days_overdue),
            "late_return_count": int(c.late_return_count),
            "late_return_rate": float(c.late_return_rate),
            "total_spending": float(c.total_spending),
            "avg_rental_gap_days": float(c.avg_rental_gap_days),
            "days_since_last_rental": int(c.days_since_last_rental),
            "genre_diversity": genre_div,
        })
        return {
            "customer_id": req.customer_id,
            "customer_name": c.full_name,
            "model_used": model_name,
            "predicted_risk": bool(result["predicted_risk"]),
            "probability": round(float(result["probability"]) * 100, 2),
            "contributions": {k: round(float(v), 2) for k, v in result["contributions"].items()},
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ /api/predict-risk: {e}")
        raise HTTPException(500, str(e))


@app.get("/api/forecasting")
async def forecasting(horizon: int = 3):
    """Generate forecast. horizon = berapa bulan ke depan (default 3, max 12)."""
    if state.rentals is None:
        raise HTTPException(503, "Data belum loaded")
    horizon = max(1, min(12, horizon))  # clamp 1-12 months
    try:
        results = get_forecast_results(state.rentals, horizon=horizon)
        payload = {"results": results, "model": "AttentionTrend Hybrid", "horizon": horizon}
        return JSONResponse(content=_clean(payload))
    except Exception as e:
        print(f"❌ /api/forecasting: {e}")
        import traceback; traceback.print_exc()
        raise HTTPException(500, f"Forecasting error: {e}")


# ══════════════════════════════════════════════════════════
# AI ENDPOINTS
# ══════════════════════════════════════════════════════════
@app.post("/api/chat")
async def chat(req: ChatRequest):
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(503, "ANTHROPIC_API_KEY belum diset di .env")
    ctx_str, _, _ = get_context_dict(req.page)
    chat_history = state.dashboard_state.get("chat_history", [])
    ai_response = chat_with_ai(
        user_message=req.message, chat_history=chat_history,
        dashboard_context=ctx_str, api_key=api_key,
    )
    cmd = parse_command(ai_response)
    cleaned = clean_response(ai_response)
    cmd_result = None
    if cmd:
        cmd_result = apply_dashboard_command(cmd)
        print(f"🤖 AI Command: {cmd['action']} → {cmd_result}")

    chat_history.append({"role": "user", "content": req.message})
    chat_history.append({"role": "assistant", "content": ai_response})
    state.dashboard_state["chat_history"] = chat_history[-30:]
    state.save_state()
    return {"reply": cleaned, "command": cmd, "cmd_result": cmd_result}


@app.post("/api/proactive-idle")
async def proactive_idle(req: ProactiveRequest):
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        return {"message": "Halo! Ada yang bisa saya bantu?"}
    ctx_str, _, _ = get_context_dict(req.page)
    print(f"💬 Proactive idle triggered (page={req.page})")
    msg = generate_idle_message(
        current_page=req.page, dashboard_context=ctx_str, api_key=api_key,
    )
    return {"message": msg}


@app.get("/api/proactive-triggers")
async def proactive_triggers(page: str = "snapshot"):
    _, profiles_data, rentals_data = get_context_dict(page)
    triggers = check_proactive_triggers(profiles_data, rentals_data)
    return {"triggers": triggers}




@app.post("/api/proactive-page")
async def proactive_page(req: ProactiveRequest):
    """Generate proactive comment saat user buka halaman baru."""
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        return {"message": ""}
    ctx_str, _, _ = get_context_dict(req.page)
    print(f"💡 Proactive page comment for: {req.page}")
    
    page_intros = {
        "snapshot": "User baru buka halaman Business Snapshot (KPI dan trend bulanan).",
        "customers": "User baru buka halaman Customers & Segments.",
        "opportunities": "User baru buka halaman Growth Opportunities.",
        "predictions": "User baru buka halaman Predictions & Risk.",
        "forecasting": "User baru buka halaman AI Forecasting.",
    }
    intro = page_intros.get(req.page, "User membuka halaman dashboard.")
    
    prompt = f"""{intro}

{ctx_str}

Sebagai Aria AI Assistant, kasih comment SINGKAT (1-2 kalimat saja, max 30 kata) tentang highlight 
penting di halaman ini berdasarkan data. Bukan greeting, langsung ke insight.

Contoh nada yang aku mau:
- "Revenue bulan ini turun 15%, terutama di kategori Action."
- "57% pelanggan masuk segmen Champions — fokus retention strategy mereka."
- "Forecast bulan depan menunjukkan kenaikan 12% di volume rental."

Bahasa Indonesia, profesional. Hanya berikan comment, tanpa preamble."""

    try:
        import anthropic
        client = anthropic.Anthropic(api_key=api_key)
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=150,
            messages=[{"role": "user", "content": prompt}],
        )
        return {"message": response.content[0].text.strip()}
    except Exception as e:
        print(f"❌ proactive-page error: {e}")
        return {"message": ""}


# ══════════════════════════════════════════════════════════
# COMMAND APPLICATOR
# ══════════════════════════════════════════════════════════
def apply_dashboard_command(cmd: dict) -> str:
    action = cmd.get("action", "")
    params = cmd.get("params", {})
    ds = state.dashboard_state

    if action == "set_theme":
        theme = params.get("theme", "default").lower()
        valid = ["default", "blue", "dark", "green", "purple", "red"]
        match = next((t for t in valid if t in theme), "default")
        ds["theme"] = match
        state.save_state()
        return f"Tema diubah ke {match}"

    elif action == "set_color":
        color = params.get("color", "#2563eb")
        ds["custom_color"] = color
        state.save_state()
        return f"Warna primary diubah ke {color}"

    elif action == "set_kpi_position":
        pos = params.get("position", "top")
        ds["kpi_position"] = pos
        state.save_state()
        return f"KPI dipindah ke {pos}"

    elif action == "override_kpi":
        key = params.get("key", "")
        val = params.get("value")
        ds.setdefault("kpi_overrides", {})
        if val is None or val == "" or val == "null" or str(val).lower() == "none":
            # DELETE override (reset ke nilai asli)
            ds["kpi_overrides"].pop(key, None)
            state.save_state()
            return f"KPI '{key}' override dibatalkan"
        ds["kpi_overrides"][key] = val
        state.save_state()
        return f"KPI '{key}' diubah jadi {val}"

    elif action == "reset_kpi":
        # Explicit reset command
        key = params.get("key", "")
        ds.setdefault("kpi_overrides", {}).pop(key, None)
        state.save_state()
        return f"KPI '{key}' direset"

    elif action == "set_chart_type":
        chart_id = params.get("chart_id", "")
        chart_type = params.get("chart_type", "bar")
        # Frontend yang handle, kita tinggal pass-through state
        ds.setdefault("widget_positions", {}).setdefault("chart_types", {})[chart_id] = chart_type
        state.save_state()
        return f"Chart '{chart_id}' → {chart_type}"

    elif action == "set_language":
        lang = params.get("lang", "id")
        ds["language"] = lang
        state.save_state()
        return f"Bahasa diubah ke {lang}"

    elif action == "hide_widget":
        wid = params.get("widget_id", "")
        if wid not in ds.get("hidden_widgets", []):
            ds.setdefault("hidden_widgets", []).append(wid)
            state.save_state()
        return f"Widget '{wid}' disembunyikan"

    elif action == "show_widget":
        wid = params.get("widget_id", "")
        if wid in ds.get("hidden_widgets", []):
            ds["hidden_widgets"].remove(wid)
            state.save_state()
        return f"Widget '{wid}' ditampilkan"

    elif action == "navigate":
        page = params.get("page", "snapshot").lower()
        # Normalize page name
        page_map = {
            "snapshot": "snapshot", "business snapshot": "snapshot",
            "customers": "customers", "customers & segments": "customers",
            "opportunities": "opportunities", "growth opportunities": "opportunities",
            "predictions": "predictions", "predictions & risk": "predictions",
            "forecasting": "forecasting", "ai forecasting": "forecasting",
        }
        normalized = page_map.get(page, page)
        return f"NAVIGATE:{normalized}"

    elif action == "set_layout_mode":
        mode = params.get("mode", "default")
        ds["layout_mode"] = mode
        state.save_state()
        return f"Layout mode diubah ke {mode}"

    elif action == "move_widget":
        wid = params.get("widget_id", "")
        pos = params.get("position", "center")
        ds.setdefault("widget_positions", {})[wid] = {"position": pos}
        state.save_state()
        return f"Widget '{wid}' dipindah ke {pos}"

    return f"Unknown command: {action}"


# ══════════════════════════════════════════════════════════
# DASHBOARD STATE PERSISTENCE
# ══════════════════════════════════════════════════════════
@app.get("/api/dashboard-state")
async def get_dashboard_state():
    return JSONResponse(content=_clean(state.dashboard_state))


@app.post("/api/dashboard-state")
async def update_dashboard_state(update: DashboardStateUpdate):
    state.dashboard_state[update.key] = update.value
    state.save_state()
    return {"ok": True, "saved": update.key}


@app.delete("/api/chat-history")
async def clear_chat_history():
    state.dashboard_state["chat_history"] = []
    state.save_state()
    return {"ok": True}



@app.post("/api/reset-state")
async def reset_state():
    """Reset SEMUA dashboard state ke default. Berguna kalau ada bug."""
    state.dashboard_state = {
        "theme": "default",
        "layout_mode": "default",
        "kpi_position": "top",
        "kpi_overrides": {},
        "hidden_widgets": [],
        "widget_positions": {},
        "chat_history": [],
        "chatbot_position": {"x": None, "y": None},
        "language": "id",
    }
    state.save_state()
    print("🔄 Dashboard state RESET to default")
    return {"ok": True, "message": "All state reset"}


# ══════════════════════════════════════════════════════════
# SERVE FRONTEND
# ══════════════════════════════════════════════════════════
FRONTEND_DIR = Path(__file__).parent.parent / "frontend"
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

    @app.get("/", response_class=HTMLResponse)
    async def root():
        index = FRONTEND_DIR / "index.html"
        if index.exists():
            return HTMLResponse(index.read_text(encoding="utf-8"))
        return HTMLResponse("<h1>Frontend not found</h1>")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
