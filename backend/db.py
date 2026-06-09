"""
db.py — PostgreSQL connection untuk dvdrental database.

Prioritas konfigurasi (dari tertinggi ke terendah):
  1. .streamlit/secrets.toml  (untuk Streamlit Cloud / production)
  2. File .env                (untuk development lokal)
  3. Environment variables    (untuk server / Docker)
  4. Default hardcode         (fallback terakhir)
"""

import os
import psycopg2
from psycopg2.extensions import new_type, register_type, DECIMAL
import pandas as pd


# ── REGISTER DECIMAL → FLOAT GLOBAL ───────────────────────
# Penting! Tanpa ini, kolom numeric dari PostgreSQL akan jadi
# Decimal objects yang tidak compatible dengan numpy/pandas math operations.
# Cast ALL Decimal columns dari PostgreSQL otomatis ke float.
DEC2FLOAT = new_type(
    DECIMAL.values,
    "DEC2FLOAT",
    lambda value, curs: float(value) if value is not None else None,
)
register_type(DEC2FLOAT)


# ── Load .env file kalau ada ──────────────────────────────
try:
    from dotenv import load_dotenv
    _env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    load_dotenv(_env_path)
except ImportError:
    pass  # python-dotenv belum install, skip


# ── Ambil config (prioritas: secrets.toml > .env > env var > default) ──
def _get_cfg(key: str, default: str = "") -> str:
    """Ambil config dari env var (.env atau system env)."""
    return str(os.getenv(key, default))


DB_CONFIG = {
    "host":     _get_cfg("DB_HOST",     "localhost"),
    "port":     int(_get_cfg("DB_PORT", "5432")),
    "database": _get_cfg("DB_NAME",     "dvdrental"),
    "user":     _get_cfg("DB_USER",     "postgres"),
    "password": _get_cfg("DB_PASSWORD", "natasya01"),
}


def get_connection():
    """Buat koneksi ke PostgreSQL."""
    return psycopg2.connect(**DB_CONFIG)


def query(sql: str, params=None) -> pd.DataFrame:
    """Jalankan SELECT query dan return sebagai DataFrame."""
    from decimal import Decimal
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            cols = [desc[0] for desc in cur.description]
            rows = cur.fetchall()
        df = pd.DataFrame(rows, columns=cols)
        # Convert Decimal columns → float (numpy/pandas tidak support Decimal)
        for col in df.columns:
            if len(df) > 0 and isinstance(df[col].iloc[0], Decimal):
                df[col] = df[col].astype(float)
        return df


def test_connection():
    """
    Cek apakah koneksi berhasil.
    Return: True  jika sukses
            (False, error_message)  jika gagal
    """
    try:
        conn = get_connection()
        conn.close()
        return True
    except psycopg2.OperationalError as e:
        err = str(e).strip()
        if "password authentication" in err:
            return False, f"❌ Password salah untuk user '{DB_CONFIG['user']}'. Cek DB_PASSWORD di .env"
        elif "does not exist" in err and DB_CONFIG['database'] in err:
            return False, f"❌ Database '{DB_CONFIG['database']}' tidak ada. Sudah restore dvdrental.tar?"
        elif "Connection refused" in err or "could not connect" in err:
            return False, f"❌ PostgreSQL tidak jalan di {DB_CONFIG['host']}:{DB_CONFIG['port']}. Jalankan service PostgreSQL dulu."
        elif "role" in err and "does not exist" in err:
            return False, f"❌ User '{DB_CONFIG['user']}' tidak ada. Cek DB_USER di .env"
        return False, err
    except Exception as e:
        return False, str(e)
