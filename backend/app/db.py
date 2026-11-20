"""Supabase access. Uses the SERVICE ROLE key, so this module must only run on the backend."""
import os
from functools import lru_cache

from supabase import Client, create_client


@lru_cache
def get_client() -> Client:
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.")
    return create_client(url, key)


def get_player() -> dict:
    res = get_client().table("players").select("*").order("created_at").limit(1).execute()
    if not res.data:
        raise LookupError("No player found. Run supabase/schema.sql first.")
    return res.data[0]


def all_games(player_id: str) -> list[dict]:
    res = (get_client().table("game_statistics").select("*").eq("player_id", player_id)
           .order("game_date").limit(5000).execute())
    return res.data or []
