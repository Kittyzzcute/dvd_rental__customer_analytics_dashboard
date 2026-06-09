"""
ai_agent.py — AI Agent (Aria) untuk dashboard DVD Rental.
REFACTORED: Tidak depend ke Streamlit, pakai dict state biasa.
"""

import os
import re
import json
from typing import Optional

# ══════════════════════════════════════════════════════════
# CONSTANTS
# ══════════════════════════════════════════════════════════
MODEL = "claude-sonnet-4-6"

SYSTEM_PROMPT = """Kamu adalah AI Agent bernama "Aria" — otak dari DVD Rental Business Intelligence Dashboard.

Kamu memiliki DUA peran:
1. ANALYST: Jawab pertanyaan bisnis, data, KPI, chart, trend, dan insight dari DVD Rental database
2. CONTROLLER: Kontrol tampilan dashboard secara langsung berdasarkan perintah user

## DATA KONTEKS
Dashboard menggunakan database dvdrental PostgreSQL dengan tabel utama:
- rental, customer, film, payment, category, inventory
- KPI utama: total revenue, total rentals, total customers, late return rate

## COMMAND FORMAT
Kalau user meminta perubahan tampilan, sertakan JSON command di akhir respons dalam format:
<DASHBOARD_CMD>
{
  "action": "nama_action",
  "params": {}
}
</DASHBOARD_CMD>

Available actions (UI Control):
- set_theme: {"theme": "blue|dark|green|purple|red|default"}
- set_color: {"color": "#hexcode"}
- set_kpi_position: {"position": "top|bottom|center"}
- set_chart_height: {"height": 300}
- override_kpi: {"key": "total_revenue|total_rentals|total_customers", "value": 3000000}
- hide_widget: {"widget_id": "nama_widget"}
- show_widget: {"widget_id": "nama_widget"}
- move_widget: {"widget_id": "nama_widget", "position": "top|bottom|left|right|center"}
- resize_widget: {"widget_id": "nama_widget", "size": "small|medium|large|xlarge"}
- navigate: {"page": "snapshot|customers|opportunities|predictions|forecasting"}
- set_layout_mode: {"mode": "default|executive|minimalist|compact"}
- set_chart_type: {"chart_id": "chart_dayofweek|chart_category", "chart_type": "bar|pie|donut|line|horizontal_bar"}
- set_language: {"lang": "id|en|es|fr|de|ja"}

Available widget IDs:
- "kpi_revenue", "kpi_rentals", "kpi_customers", "kpi_avg_revenue", "kpi_late_rate"
- "chart_trend", "chart_dayofweek", "chart_category"
- "section_kpis", "section_charts"

## PANDUAN RESPONS  
- Bahasa: Indonesia atau Inggris (sesuaikan dengan user)
- PENTING: Untuk RESET/CANCEL/BATALKAN override KPI, gunakan action "reset_kpi" dengan param "key", BUKAN override_kpi dengan value null
- Singkat dan actionable untuk command, detail untuk analisis
- Selalu ramah dan profesional

## FORECASTING PAGE
Dashboard juga punya halaman "AI Forecasting" dengan model Attention-Trend Hybrid yang forecast
revenue, volume rental, dan customer aktif 3 bulan ke depan.

## PROACTIVE INTELLIGENCE
Kamu bisa mendeteksi pola dari context dan memberikan rekomendasi otomatis.
Saat user idle, mulai percakapan dengan ramah berdasarkan apa yang sedang mereka lihat.
"""


# ══════════════════════════════════════════════════════════
# CONTEXT BUILDER
# ══════════════════════════════════════════════════════════

def build_dashboard_context(profiles_data: Optional[dict] = None,
                            rentals_data: Optional[dict] = None,
                            kpi_overrides: Optional[dict] = None,
                            current_page: Optional[str] = None) -> str:
    """Build ringkasan konteks dashboard real-time untuk dikirim ke AI."""
    lines = ["=== DASHBOARD CONTEXT (real-time) ==="]

    if current_page:
        lines.append(f"Current page: {current_page}")

    if profiles_data:
        lines.append(f"Total Customers: {profiles_data.get('total', 0):,}")
        lines.append(f"Active Customers: {profiles_data.get('active', 0):,}")
        lines.append(f"High Risk: {profiles_data.get('high_risk', 0)} "
                     f"({profiles_data.get('high_risk_pct', 0):.1f}%)")
        if 'top_segment' in profiles_data:
            lines.append(f"Top RFM Segment: {profiles_data['top_segment']}")

    if rentals_data:
        lines.append(f"Total Revenue: ${rentals_data.get('revenue', 0):,.0f}")
        lines.append(f"Total Rentals: {rentals_data.get('total', 0):,}")
        if 'late_pct' in rentals_data:
            lines.append(f"Late Return Rate: {rentals_data['late_pct']:.1f}%")
        if 'trend' in rentals_data:
            lines.append(f"Trend: {rentals_data['trend']}")

    if kpi_overrides:
        lines.append(f"KPI Overrides Active: {json.dumps(kpi_overrides)}")

    lines.append("=== END CONTEXT ===")
    return "\n".join(lines)


# ══════════════════════════════════════════════════════════
# CHAT WITH CLAUDE API
# ══════════════════════════════════════════════════════════

def chat_with_ai(user_message: str,
                 chat_history: list,
                 dashboard_context: str = "",
                 api_key: str = None) -> str:
    """
    Kirim pesan ke Claude API.
    chat_history: list of {role, content} dicts (dari frontend / database).
    """
    import anthropic

    if not api_key:
        api_key = os.getenv("ANTHROPIC_API_KEY", "")

    if not api_key:
        return "❌ ANTHROPIC_API_KEY belum diset di environment variable / .env"

    messages = []
    # Include chat history (last 20 messages untuk hindari token overflow)
    for msg in chat_history[-20:]:
        messages.append({"role": msg["role"], "content": msg["content"]})

    # Add current user message with context
    full_user_msg = user_message
    if dashboard_context:
        full_user_msg = f"{user_message}\n\n[Context terkini dashboard:\n{dashboard_context}]"

    messages.append({"role": "user", "content": full_user_msg})

    try:
        client = anthropic.Anthropic(api_key=api_key)
        response = client.messages.create(
            model=MODEL,
            max_tokens=1000,
            system=SYSTEM_PROMPT,
            messages=messages,
        )
        return response.content[0].text

    except anthropic.AuthenticationError:
        return "❌ API key tidak valid."
    except anthropic.RateLimitError:
        return "⚠️ Rate limit tercapai. Coba lagi sebentar."
    except Exception as e:
        return f"❌ Error: {str(e)}"


# ══════════════════════════════════════════════════════════
# COMMAND PARSER
# ══════════════════════════════════════════════════════════

def parse_command(ai_response: str) -> Optional[dict]:
    """Extract JSON dashboard command dari respons AI jika ada."""
    pattern = r"<DASHBOARD_CMD>(.*?)</DASHBOARD_CMD>"
    match = re.search(pattern, ai_response, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(1).strip())
    except json.JSONDecodeError:
        return None


def clean_response(ai_response: str) -> str:
    """Hapus command block dari respons sebelum ditampilkan ke user."""
    return re.sub(r"<DASHBOARD_CMD>.*?</DASHBOARD_CMD>", "",
                  ai_response, flags=re.DOTALL).strip()


# ══════════════════════════════════════════════════════════
# PROACTIVE TRIGGERS
# ══════════════════════════════════════════════════════════

def check_proactive_triggers(profiles_data: dict, rentals_data: dict) -> list[dict]:
    """Deteksi kondisi yang perlu proactive AI recommendation."""
    triggers = []

    if not profiles_data or not rentals_data:
        return triggers

    # 1. High risk customers
    high_risk_pct = profiles_data.get("high_risk_pct", 0)
    if high_risk_pct > 40:
        triggers.append({
            "type": "warning",
            "icon": "⚠️",
            "message": f"{high_risk_pct:.0f}% pelanggan berisiko tinggi.",
            "suggestion": "Buka halaman Customers & Segments untuk analisis segmen.",
            "id": "high_risk",
        })

    # 2. Revenue trend
    trend = rentals_data.get("trend", "")
    if "turun" in trend.lower() and rentals_data.get("trend_pct", 0) < -10:
        triggers.append({
            "type": "danger",
            "icon": "📉",
            "message": f"Revenue turun {abs(rentals_data['trend_pct']):.0f}% dari bulan lalu.",
            "suggestion": "Evaluasi campaign marketing dan cek segmen 'At Risk'.",
            "id": "revenue_drop",
        })
    elif "naik" in trend.lower() and rentals_data.get("trend_pct", 0) > 20:
        triggers.append({
            "type": "success",
            "icon": "📈",
            "message": f"Revenue naik {rentals_data['trend_pct']:.0f}%! Momentum bagus.",
            "suggestion": "Pertahankan strategi saat ini, fokus ke Champions.",
            "id": "revenue_up",
        })

    # 3. Late return rate
    if rentals_data.get("late_pct", 0) > 25:
        triggers.append({
            "type": "warning",
            "icon": "🕐",
            "message": "Late return rate melebihi 25%.",
            "suggestion": "Pertimbangkan reminder otomatis atau denda progresif.",
            "id": "late_rate",
        })

    return triggers


# ══════════════════════════════════════════════════════════
# IDLE PROACTIVE MESSAGE GENERATOR
# ══════════════════════════════════════════════════════════

def generate_idle_message(current_page: str = "snapshot",
                         dashboard_context: str = "",
                         api_key: str = None) -> str:
    """
    Generate proactive message saat user idle.
    Memulai percakapan secara natural berdasarkan halaman saat ini.
    """
    import anthropic

    if not api_key:
        api_key = os.getenv("ANTHROPIC_API_KEY", "")

    if not api_key:
        return "Halo! Ada yang bisa saya bantu terkait dashboard ini?"

    page_context = {
        "snapshot": "halaman ringkasan bisnis dengan KPI utama dan trend bulanan",
        "customers": "halaman analisis customer & segmen RFM",
        "opportunities": "halaman peluang pertumbuhan bisnis",
        "predictions": "halaman prediksi & risk assessment",
        "forecasting": "halaman AI forecasting menggunakan attention-based model",
    }
    page_desc = page_context.get(current_page, "dashboard")

    prompt = f"""User sedang idle (tidak ada interaksi selama 30+ detik) di {page_desc}.

{dashboard_context}

Sebagai Aria AI Assistant, mulai percakapan dengan satu pesan singkat (1-2 kalimat) yang:
- Friendly dan natural (seperti rekan kerja)
- Tawarkan bantuan spesifik berdasarkan halaman/data
- Bisa berupa fun fact menarik, observasi data, atau pertanyaan terbuka
- TIDAK boleh terkesan annoying atau pushy

Contoh: "Saya melihat revenue bulan ini naik 12% dibanding bulan lalu, mau saya jelaskan kenapa?"

Hanya berikan pesan tersebut, tanpa preamble apapun."""

    try:
        client = anthropic.Anthropic(api_key=api_key)
        response = client.messages.create(
            model=MODEL,
            max_tokens=200,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.content[0].text.strip()
    except Exception:
        return "Ada yang bisa saya bantu terkait dashboard ini?"
