"""Supabase access with local JSON fallback when Supabase is unreachable."""
import json
import os
from functools import lru_cache
from pathlib import Path

from supabase import Client, create_client

FALLBACK_FILE = Path(__file__).parent / "local_fallback.json"


def _read_fallback() -> dict:
    if FALLBACK_FILE.exists():
        try:
            return json.loads(FALLBACK_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _write_fallback(key: str, value) -> None:
    try:
        data = _read_fallback()
        data[key] = value
        FALLBACK_FILE.write_text(json.dumps(data, default=str, indent=2), encoding="utf-8")
    except Exception:
        pass


@lru_cache
def get_client() -> Client:
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.")
    return create_client(url, key)


def get_player() -> dict:
    try:
        res = get_client().table("players").select("*").order("created_at").limit(1).execute()
        if not res.data:
            raise LookupError("No player found. Run supabase/schema.sql first.")
        _write_fallback("player", res.data[0])
        return res.data[0]
    except LookupError:
        raise
    except Exception:
        cached = _read_fallback().get("player")
        if cached:
            return cached
        raise


def all_games(player_id: str) -> list[dict]:
    try:
        res = (get_client().table("game_statistics").select("*").eq("player_id", player_id)
               .order("game_date").limit(5000).execute())
        rows = res.data or []
        _write_fallback(f"games_{player_id}", rows)
        return rows
    except Exception:
        cached = _read_fallback().get(f"games_{player_id}")
        if cached is not None:
            return cached
        raise
