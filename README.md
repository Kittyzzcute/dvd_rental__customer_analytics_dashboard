# DVD Rental AI Operating System

## Business Problem

This project analyzes a DVD rental business dataset containing:

- 16,048 rental transactions
- 599 customers
- 1,000 movies

The objective is to identify:

- High-value customers
- Customer segments
- Revenue trends
- Late return risks
- Product bundling opportunities

The dashboard helps business users make data-driven decisions through interactive analytics and AI-assisted insights.

Full-stack dashboard dengan **FastAPI backend + Vanilla JS/HTML frontend**.

## Arsitektur

```
┌─────────────────────────────────────────────┐
│   Browser (HTML + Vanilla JS + Plotly)      │
│   - Floating draggable chatbot              │
│   - Persistent layout & theme               │
│   - Idle detection & proactive AI           │
└──────────────┬──────────────────────────────┘
               │ JSON API
               ▼
┌─────────────────────────────────────────────┐
│   FastAPI Backend (Python)                  │
│   - /api/chat → Claude Sonnet 4.6          │
│   - /api/forecasting → Attention-Trend     │
│   - /api/snapshot, /api/customers, ...     │
│   - State persistence ke dashboard_state.json │
└──────────────┬──────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────┐
│   PostgreSQL (dvdrental)                    │
└─────────────────────────────────────────────┘
```

## Setup

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Buat `.env` di root folder
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=dvdrental
DB_USER=postgres
DB_PASSWORD=password_postgres_kamu

ANTHROPIC_API_KEY=sk-ant-xxxx
```

### 3. Pastikan PostgreSQL jalan & dvdrental sudah di-restore

### 4. Run server
```bash
cd backend
python main.py
```

Atau:
```bash
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 5. Buka browser
http://localhost:8000

## Fitur AI (untuk presentasi dosen)

### 1. Floating Draggable Chatbot ✨
- Bubble bulat di kanan bawah
- **Drag & drop ke posisi mana saja** (kiri, kanan, atas, bawah)
- Posisi disimpan ke backend, **persist setelah refresh**
- Klik bubble → buka panel chat penuh
- Panel juga bisa di-drag (via header)

### 2. Dashboard Controller via Chat
Coba di chatbot:
- *"Ganti tema ke dark mode"* → tema langsung berubah
- *"Pindahkan KPI ke bawah"* → KPI cards reposition
- *"Sembunyikan chart category"* → widget hilang
- *"Ubah layout jadi mode executive"* → layout transform
- *"Override total revenue jadi 5 juta"* → KPI value diubah

### 3. Proactive AI
- Setelah idle 30 detik, AI **mulai percakapan duluan**
- Pesan kontekstual berdasarkan halaman yang sedang dilihat
- Banner notification untuk anomali (revenue turun, high risk customer, dll)

### 4. Persistent Customization
Semua perubahan disimpan ke `dashboard_state.json`:
- Theme & layout mode
- Posisi chatbot
- KPI overrides
- Hidden widgets
- Chat history

Refresh browser → semua kembali persis seperti sebelumnya.

### 5. Custom Attention Forecasting
Halaman "AI Forecasting" pakai model **Attention-Trend Hybrid**:
- Self-attention mechanism (numpy implementation)
- Adaptive fusion dengan polynomial trend
- Backtest dengan MAPE & RMSE metrics
- Aria bisa kasih insight bisnis dari hasil forecast

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Server + DB status |
| `/api/snapshot` | GET | KPI + monthly trend |
| `/api/customers` | GET | List customers (filterable) |
| `/api/customer/{id}` | GET | Detail customer 360° |
| `/api/opportunities` | GET | Bundle pairs + segment data |
| `/api/predictions` | GET | Risk + churn data |
| `/api/predict-risk` | POST | ML prediction untuk customer |
| `/api/forecasting` | GET | Attention-Trend forecast |
| `/api/chat` | POST | Chat dengan Aria |
| `/api/proactive-idle` | POST | Generate idle message |
| `/api/proactive-triggers` | GET | Cek anomali data |
| `/api/dashboard-state` | GET/POST | Load/save user state |

## Struktur Folder

```
dvd_rental_html/
├── README.md
├── requirements.txt
├── .env.example
├── backend/
│   ├── main.py              ← FastAPI entry
│   ├── db.py                ← PostgreSQL
│   ├── data.py              ← SQL queries
│   ├── models.py            ← ML models
│   └── modules/
│       ├── ai_agent.py      ← Claude API + commands
│       └── forecasting.py   ← Attention-Trend
└── frontend/
    ├── index.html           ← HTML shell
    ├── css/
    │   ├── main.css         ← Layout
    │   ├── themes.css       ← Theme variables
    │   └── chatbot.css      ← Floating bot
    └── js/
        ├── api.js           ← HTTP wrapper
        ├── state.js         ← State management
        ├── theme.js         ← Theme controller
        ├── chatbot.js       ← Chatbot UI
        ├── draggable.js     ← Drag handler
        ├── idle.js          ← Idle detector
        ├── charts.js        ← Plotly factories
        ├── router.js        ← Page navigation
        ├── page_*.js        ← 5 halaman
        └── app.js           ← Bootstrap
```

## Untuk Presentasi ke Dosen

**Pesan kunci:**

> "Saya membangun dashboard ini sebagai **AI Operating System**, bukan sekedar dashboard
> dengan chatbot. Backend FastAPI menyediakan semua data + integrasi Claude API.
> Frontend HTML/JS murni memberikan kontrol penuh atas UX — terutama untuk fitur
> floating draggable chatbot dan persistent customization yang tidak mungkin
> dilakukan di Streamlit. Aria sebagai AI tidak hanya menjawab pertanyaan tapi
> juga **mengontrol seluruh tampilan dashboard** dan **proaktif memulai percakapan**
> saat user terlihat butuh bantuan."

**Demo flow yang aku rekomendasikan:**
1. Buka dashboard → tunjuk database connected, data ter-load
2. Klik bubble chatbot → tunjuk floating yang elegan
3. Drag bubble ke posisi lain → refresh → posisi tetap
4. Chat: "ganti tema ke dark mode" → tema langsung berubah
5. Chat: "pindahkan KPI ke bawah" → KPI reposition
6. Chat: "buka halaman forecasting" → AI navigasi sendiri
7. Di forecasting: tunjuk Attention-Trend model + tombol "Minta Aria Analisis"
8. Idle 30 detik → AI mulai chat duluan
9. Refresh browser → semua tetap persis (theme, layout, chat history, posisi bubble)
