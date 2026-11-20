"""Matrix-based OLS engine for CURRY PREDICT.

Model (no intercept, five predictors, as specified by the research method):
    theta = (X^T X)^-1 X^T Y        y_hat = x_new . theta

Alignment: row i of X holds the five stats of game i; Y[i] is the POINTS of
game i+1. With N games there are N-1 rows. A game's own points are never the
target of its own stats row.
"""
from __future__ import annotations

from typing import Any

import numpy as np

FEATURES = ["points", "rebounds", "assists", "minutes_played", "shooting_percentage"]
FEATURE_LABELS = ["Points", "Rebounds", "Assists", "Minutes", "FG%"]
MODEL_NAME = "Matrix OLS (no intercept, 5 predictors)"
COND_LIMIT = 1e10  # above this, X^T X is treated as poorly conditioned
MIN_ROWS = len(FEATURES)  # need at least p rows for full column rank


class InsufficientDataError(ValueError):
    pass


def build_dataset(games: list[dict]) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """games: dicts with game_date + FEATURES. Returns X (n-1 x 5), Y (n-1 x 1), target dates."""
    ordered = sorted(games, key=lambda g: str(g["game_date"]))
    if len(ordered) < 2:
        raise InsufficientDataError("At least 2 games are required to build a dataset.")
    stats = np.array([[float(g[f]) for f in FEATURES] for g in ordered], dtype=float)
    X = stats[:-1]                       # games 1..n-1 (inputs)
    Y = stats[1:, 0].reshape(-1, 1)      # points of games 2..n (targets)
    target_dates = [str(g["game_date"]) for g in ordered[1:]]
    return X, Y, target_dates


def _solve(X: np.ndarray, Y: np.ndarray) -> dict[str, Any]:
    Xt = X.T
    G = Xt @ X
    rank = int(np.linalg.matrix_rank(G))
    det = float(np.linalg.det(G))
    cond = float(np.linalg.cond(G))
    p = G.shape[0]
    invertible = rank == p and np.isfinite(cond) and cond < COND_LIMIT
    XtY = Xt @ Y
    theta_lstsq = np.linalg.lstsq(X, Y, rcond=None)[0]
    inverse = None
    theta_inv = None
    if invertible:
        inverse = np.linalg.inv(G)
        theta_inv = inverse @ XtY
        theta = theta_inv
        method = "inverse"
    else:
        theta = theta_lstsq
        method = "lstsq"
    return {
        "Xt": Xt, "G": G, "XtY": XtY, "rank": rank, "det": det, "cond": cond,
        "invertible": bool(invertible), "inverse": inverse, "theta": theta,
        "theta_inverse": theta_inv, "theta_lstsq": theta_lstsq, "method": method,
    }


def fit(X: np.ndarray, Y: np.ndarray) -> dict[str, Any]:
    if X.shape[0] < MIN_ROWS:
        raise InsufficientDataError(
            f"Need at least {MIN_ROWS} training rows ({MIN_ROWS + 1} games); have {X.shape[0]}."
        )
    return _solve(X, Y)


def predict(theta: np.ndarray, x_new: list[float]) -> float:
    return float((np.asarray(x_new, dtype=float).reshape(1, -1) @ theta.reshape(-1, 1)).item())


def metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float | None]:
    y_true = np.asarray(y_true, dtype=float).ravel()
    y_pred = np.asarray(y_pred, dtype=float).ravel()
    err = y_true - y_pred
    ss_res = float(np.sum(err**2))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    return {
        "mae": float(np.mean(np.abs(err))),
        "rmse": float(np.sqrt(np.mean(err**2))),
        "r_squared": (1.0 - ss_res / ss_tot) if ss_tot > 0 else None,
    }


def evaluate(games: list[dict], train_fraction: float = 0.7) -> dict[str, Any]:
    """Chronological split: earliest rows train, latest rows test. No shuffling."""
    X, Y, dates = build_dataset(games)
    n = X.shape[0]
    n_train = int(round(n * train_fraction))
    n_train = max(MIN_ROWS, min(n_train, n - 2))
    if n_train < MIN_ROWS or n - n_train < 2:
        raise InsufficientDataError(
            f"Not enough games for a meaningful train/test split ({n} aligned rows; "
            f"need at least {MIN_ROWS + 2}). Add more historical games."
        )
    Xtr, Ytr, Xte, Yte = X[:n_train], Y[:n_train], X[n_train:], Y[n_train:]
    sol = fit(Xtr, Ytr)  # fitted ONLY on earlier rows
    theta = sol["theta"]
    pred_tr, pred_te = Xtr @ theta, Xte @ theta
    rows = []
    for i in range(n):
        pred = float((X[i : i + 1] @ theta).item())
        rows.append({
            "game_date": dates[i], "actual": float(Y[i, 0]), "predicted": pred,
            "residual": float(Y[i, 0]) - pred, "split": "train" if i < n_train else "test",
        })
    return {
        "model_name": MODEL_NAME,
        "train": metrics(Ytr, pred_tr), "test": metrics(Yte, pred_te),
        "training_samples": int(n_train), "testing_samples": int(n - n_train),
        "points": rows, "coefficients": [float(t) for t in theta.ravel()],
        "method": sol["method"],
        "warnings": _warnings(n_train, n - n_train, sol),
    }


def _warnings(n_train: int, n_test: int, sol: dict[str, Any]) -> list[str]:
    w = []
    if n_train < 30:
        w.append(f"Only {n_train} training rows for 5 coefficients: estimates are unstable. Add more games.")
    if n_test < 10:
        w.append(f"Only {n_test} test rows: test metrics are very noisy and should not be over-interpreted.")
    if not sol["invertible"]:
        w.append("X^T X is singular or poorly conditioned; lstsq was used instead of the inverse.")
    return w


def matrix_details(games: list[dict], x_new: list[float] | None = None) -> dict[str, Any]:
    """Full step-by-step computation on ALL aligned rows (real NumPy output)."""
    X, Y, dates = build_dataset(games)
    sol = fit(X, Y)
    theta = sol["theta"]
    if x_new is None:
        ordered = sorted(games, key=lambda g: str(g["game_date"]))
        x_new = [float(ordered[-1][f]) for f in FEATURES]  # latest game predicts the next one
    pred = predict(theta, x_new)
    diff = None
    if sol["theta_inverse"] is not None:
        diff = float(np.max(np.abs(sol["theta_inverse"] - sol["theta_lstsq"])))
    lst = lambda a: None if a is None else np.asarray(a).tolist()
    terms = " + ".join(f"({t:.4f})·{l}" for t, l in zip(theta.ravel(), FEATURE_LABELS))
    return {
        "model_name": MODEL_NAME, "features": FEATURES, "feature_labels": FEATURE_LABELS,
        "target_dates": dates, "n_games": len(games), "dims": {
            "X": list(X.shape), "Y": list(Y.shape), "XtX": list(sol["G"].shape)},
        "X": lst(X), "Y": lst(Y), "Xt": lst(sol["Xt"]), "XtX": lst(sol["G"]),
        "XtY": lst(sol["XtY"]), "determinant": sol["det"], "rank": sol["rank"],
        "condition_number": sol["cond"], "invertible": sol["invertible"],
        "inverse": lst(sol["inverse"]), "theta": lst(theta), "theta_lstsq": lst(sol["theta_lstsq"]),
        "theta_inverse": lst(sol["theta_inverse"]), "max_abs_diff_inverse_vs_lstsq": diff,
        "method_used": sol["method"], "x_new": x_new, "predicted_points": pred,
        "equation": f"ŷ = {terms}",
        "note": None if sol["invertible"] else (
            "X^T X is singular or ill-conditioned (rank "
            f"{sol['rank']}/5, cond {sol['cond']:.3g}); the inverse is not reliable, so the "
            "least-squares solution from numpy.linalg.lstsq is used."),
    }
