import os
from datetime import date, datetime, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from . import db  # noqa: E402
from .schemas import ActualResultIn, GameImport, GameIn, PredictIn  # noqa: E402
from .services import ols  # noqa: E402

app = FastAPI(title="CURRY PREDICT API", version="1.0.0",
              description="Matrix-based OLS next-game points prediction for Stephen Curry.")

origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_origin_regex=os.environ.get("CORS_ORIGIN_REGEX"),
                   allow_methods=["*"], allow_headers=["*"])

AVG_FIELDS = ["points", "rebounds", "assists", "minutes_played", "shooting_percentage"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _player() -> dict:
    try:
        return db.get_player()
    except LookupError as e:
        raise HTTPException(404, str(e))
    except RuntimeError as e:
        raise HTTPException(503, str(e))


def _games(player_id: str) -> list[dict]:
    return db.all_games(player_id)


def _model_version(games: list[dict]) -> str:
    ordered = sorted(games, key=lambda g: g["game_date"])
    return f"ols-v1-n{len(ordered)}-{ordered[-1]['game_date']}"


def _game_payload(g: GameIn, player_id: str) -> dict:
    d = g.model_dump(mode="json")
    d["player_id"] = player_id
    return d


@app.get("/health")
def health():
    try:
        db.get_client().table("players").select("id").limit(1).execute()
        return {"status": "ok", "database": "connected"}
    except Exception as e:  # noqa: BLE001
        return {"status": "degraded", "database": "unreachable", "detail": type(e).__name__}


@app.get("/players")
def players():
    return db.get_client().table("players").select("*").execute().data


# ---------- games ----------
@app.get("/games")
def list_games(
    search: Optional[str] = None, date_from: Optional[date] = None, date_to: Optional[date] = None,
    sort: str = "game_date", order: str = Query("desc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
):
    allowed = {"game_date", "opponent", "home_away", *AVG_FIELDS}
    if sort not in allowed:
        raise HTTPException(422, f"sort must be one of {sorted(allowed)}")
    p = _player()
    q = db.get_client().table("game_statistics").select("*", count="exact").eq("player_id", p["id"])
    if search:
        q = q.ilike("opponent", f"%{search.replace('%', '').replace(',', ' ')}%")
    if date_from:
        q = q.gte("game_date", date_from.isoformat())
    if date_to:
        q = q.lte("game_date", date_to.isoformat())
    start = (page - 1) * page_size
    res = q.order(sort, desc=order == "desc").range(start, start + page_size - 1).execute()
    return {"data": res.data, "total": res.count or 0, "page": page, "page_size": page_size}


@app.post("/games", status_code=201)
def create_game(g: GameIn):
    p = _player()
    dup = (db.get_client().table("game_statistics").select("id").eq("player_id", p["id"])
           .eq("game_date", g.game_date.isoformat()).execute().data)
    if dup:
        raise HTTPException(409, f"A game on {g.game_date} already exists.")
    return db.get_client().table("game_statistics").insert(_game_payload(g, p["id"])).execute().data[0]


@app.post("/games/import")
def import_games(body: GameImport):
    p = _player()
    existing = {r["game_date"] for r in db.get_client().table("game_statistics").select("game_date")
                .eq("player_id", p["id"]).execute().data}
    seen, rows, skipped = set(), [], []
    for g in body.games:
        key = g.game_date.isoformat()
        if key in existing or key in seen:
            skipped.append(key)
            continue
        seen.add(key)
        rows.append(_game_payload(g, p["id"]))
    if rows:
        db.get_client().table("game_statistics").insert(rows).execute()
    return {"inserted": len(rows), "skipped_duplicates": skipped}


@app.put("/games/{game_id}")
def update_game(game_id: str, g: GameIn):
    p = _player()
    clash = (db.get_client().table("game_statistics").select("id").eq("player_id", p["id"])
             .eq("game_date", g.game_date.isoformat()).neq("id", game_id).execute().data)
    if clash:
        raise HTTPException(409, f"Another game on {g.game_date} already exists.")
    payload = _game_payload(g, p["id"])
    payload["updated_at"] = _now()
    res = db.get_client().table("game_statistics").update(payload).eq("id", game_id).execute()
    if not res.data:
        raise HTTPException(404, "Game not found.")
    return res.data[0]


@app.delete("/games/{game_id}")
def delete_game(game_id: str):
    res = db.get_client().table("game_statistics").delete().eq("id", game_id).execute()
    if not res.data:
        raise HTTPException(404, "Game not found.")
    return {"deleted": game_id}


# ---------- statistics ----------
@app.get("/statistics")
def statistics(recent: Optional[int] = Query(None, ge=1, le=1000),
               date_from: Optional[date] = None, date_to: Optional[date] = None):
    p = _player()
    games = _games(p["id"])
    if date_from:
        games = [g for g in games if g["game_date"] >= date_from.isoformat()]
    if date_to:
        games = [g for g in games if g["game_date"] <= date_to.isoformat()]
    if recent:
        games = games[-recent:]
    n = len(games)
    out = {"player": p, "total_games": n, "games": games, "averages": None, "highest": None, "lowest": None}
    if n:
        out["averages"] = {f: round(sum(float(g[f]) for g in games) / n, 2) for f in AVG_FIELDS}
        out["highest"] = max(games, key=lambda g: g["points"])
        out["lowest"] = min(games, key=lambda g: g["points"])
    return out


# ---------- model ----------
@app.get("/model/status")
def model_status():
    p = _player()
    games = _games(p["id"])
    rows = max(len(games) - 1, 0)
    ev = (db.get_client().table("model_evaluations").select("*").order("created_at", desc=True)
          .limit(1).execute().data)
    return {
        "model_name": ols.MODEL_NAME, "games": len(games), "training_rows": rows,
        "ready": rows >= ols.MIN_ROWS,
        "model_version": _model_version(games) if games else None,
        "last_evaluation": ev[0] if ev else None,
        "message": None if rows >= ols.MIN_ROWS else
        f"Need at least {ols.MIN_ROWS + 1} games to fit the model; {len(games)} recorded.",
    }


@app.get("/model/matrix-details")
def matrix_details():
    p = _player()
    try:
        return ols.matrix_details(_games(p["id"]))
    except ols.InsufficientDataError as e:
        raise HTTPException(422, str(e))


@app.get("/model/evaluation")
def model_evaluation():
    """Computed live from current data with a chronological split (not stored numbers)."""
    p = _player()
    games = _games(p["id"])
    try:
        ev = ols.evaluate(games)
    except ols.InsufficientDataError as e:
        raise HTTPException(422, str(e))
    ev["evaluation_date"] = _now()
    ev["total_games"] = len(games)
    ev["feature_labels"] = ols.FEATURE_LABELS
    return ev


@app.post("/model/train")
def train():
    """Re-fits on all games, evaluates chronologically, and stores coefficients + metrics."""
    p = _player()
    games = _games(p["id"])
    try:
        ev = ols.evaluate(games)
        X, Y, _ = ols.build_dataset(games)
        sol = ols.fit(X, Y)
    except ols.InsufficientDataError as e:
        raise HTTPException(422, str(e))
    version = _model_version(games)
    c = db.get_client()
    c.table("model_coefficients").delete().eq("model_version", version).execute()
    c.table("model_coefficients").insert([
        {"model_version": version, "variable_name": f, "coefficient_value": float(t)}
        for f, t in zip(ols.FEATURES, sol["theta"].ravel())]).execute()
    row = {
        "model_name": ols.MODEL_NAME, "mae": ev["test"]["mae"], "rmse": ev["test"]["rmse"],
        "r_squared": ev["test"]["r_squared"], "training_samples": ev["training_samples"],
        "testing_samples": ev["testing_samples"], "evaluation_date": _now(),
    }
    c.table("model_evaluations").insert(row).execute()
    return {"model_version": version, "evaluation": row, "coefficients": [float(t) for t in sol["theta"].ravel()]}


# ---------- predictions ----------
@app.post("/predict", status_code=201)
def predict(body: PredictIn):
    p = _player()
    games = _games(p["id"])
    try:
        X, Y, _ = ols.build_dataset(games)
        sol = ols.fit(X, Y)
    except ols.InsufficientDataError as e:
        raise HTTPException(422, f"Cannot predict reliably: {e}")
    x_new = [getattr(body, f) for f in ols.FEATURES]
    value = round(ols.predict(sol["theta"], x_new), 2)
    version = _model_version(games)
    result = {
        "player_name": p["player_name"], "opponent": body.opponent, "home_away": body.home_away,
        "predicted_points": value, "prediction_date": _now(), "model_version": version,
        "model_name": ols.MODEL_NAME, "method": sol["method"],
        "input_statistics": dict(zip(ols.FEATURES, x_new)),
        "coefficients": dict(zip(ols.FEATURES, [float(t) for t in sol["theta"].ravel()])),
        "training_rows": int(X.shape[0]),
        "warnings": ols._warnings(int(X.shape[0]), 0, sol)[:1] + (
            [] if sol["invertible"] else ["Poorly conditioned matrix; lstsq solution used."]),
        "saved": None,
    }
    if body.save:
        row = {"player_id": p["id"], "opponent": body.opponent, "home_away": body.home_away,
               "predicted_points": value, "prediction_date": result["prediction_date"],
               "input_statistics": result["input_statistics"], "model_version": version,
               "status": "Pending"}
        result["saved"] = db.get_client().table("predictions").insert(row).execute().data[0]
    return result


@app.get("/predictions")
def predictions(search: Optional[str] = None, date_from: Optional[date] = None,
                date_to: Optional[date] = None, status: Optional[str] = Query(None, pattern="^(Pending|Completed)$")):
    p = _player()
    q = db.get_client().table("predictions").select("*").eq("player_id", p["id"])
    if search:
        q = q.ilike("opponent", f"%{search.replace('%', '').replace(',', ' ')}%")
    if date_from:
        q = q.gte("prediction_date", date_from.isoformat())
    if date_to:
        q = q.lte("prediction_date", f"{date_to.isoformat()}T23:59:59Z")
    if status:
        q = q.eq("status", status)
    return q.order("prediction_date", desc=True).limit(500).execute().data


@app.put("/predictions/{pred_id}/actual-result")
def set_actual(pred_id: str, body: ActualResultIn):
    c = db.get_client()
    cur = c.table("predictions").select("*").eq("id", pred_id).execute().data
    if not cur:
        raise HTTPException(404, "Prediction not found.")
    predicted = float(cur[0]["predicted_points"])
    if body.actual_points is None:  # clearing the result returns it to Pending
        upd = {"actual_points": None, "prediction_error": None, "status": "Pending"}
    else:
        upd = {"actual_points": body.actual_points,
               "prediction_error": round(abs(body.actual_points - predicted), 2), "status": "Completed"}
    upd["updated_at"] = _now()
    return c.table("predictions").update(upd).eq("id", pred_id).execute().data[0]
