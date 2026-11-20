import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services import ols  # noqa: E402


def synthetic(n, seed=0):
    """TEST-ONLY synthetic games (never shipped as app data)."""
    rng = np.random.default_rng(seed)
    return [{
        "game_date": f"2025-01-{i + 1:02d}" if i < 28 else f"2025-02-{i - 27:02d}",
        "points": float(rng.integers(15, 45)), "rebounds": float(rng.integers(1, 9)),
        "assists": float(rng.integers(2, 12)), "minutes_played": float(rng.uniform(26, 38)),
        "shooting_percentage": float(rng.uniform(30, 65)),
    } for i in range(n)]


def test_alignment_15_games():
    g = synthetic(15)
    X, Y, dates = ols.build_dataset(g)
    assert X.shape == (14, 5) and Y.shape == (14, 1)
    assert X[0, 0] == g[0]["points"] and Y[0, 0] == g[1]["points"]  # game1 stats -> game2 pts
    assert Y[-1, 0] == g[14]["points"] and dates[0] == g[1]["game_date"]
    assert not np.array_equal(X[:, 0], Y[:, 0])  # no self-target


def test_unsorted_input_is_sorted():
    g = synthetic(15)
    X1, Y1, _ = ols.build_dataset(g)
    X2, Y2, _ = ols.build_dataset(list(reversed(g)))
    assert np.allclose(X1, X2) and np.allclose(Y1, Y2)


def test_theta_matches_normal_equation_and_lstsq():
    X, Y, _ = ols.build_dataset(synthetic(15))
    s = ols.fit(X, Y)
    assert s["G"].shape == (5, 5) and s["rank"] == 5 and s["invertible"]
    manual = np.linalg.inv(X.T @ X) @ X.T @ Y
    assert np.allclose(s["theta"], manual)
    assert np.allclose(s["theta_inverse"], s["theta_lstsq"], atol=1e-6)


def test_recovers_known_coefficients():
    rng = np.random.default_rng(1)
    X = rng.normal(size=(60, 5)) * 5 + 20
    true = np.array([[0.3], [0.5], [0.2], [0.4], [0.1]])
    s = ols.fit(X, X @ true)
    assert np.allclose(s["theta"], true, atol=1e-6)


def test_prediction_is_dot_product():
    X, Y, _ = ols.build_dataset(synthetic(15))
    th = ols.fit(X, Y)["theta"]
    x = [30, 5, 6, 33, 48]
    assert ols.predict(th, x) == pytest.approx(float(np.dot(x, th.ravel())))


def test_singular_falls_back_to_lstsq():
    rng = np.random.default_rng(2)
    X = rng.normal(size=(12, 5)) + 10
    X[:, 4] = X[:, 3] * 2  # exact collinearity
    s = ols.fit(X, rng.normal(size=(12, 1)))
    assert not s["invertible"] and s["method"] == "lstsq" and s["inverse"] is None


def test_insufficient_data():
    with pytest.raises(ols.InsufficientDataError):
        ols.fit(np.ones((3, 5)), np.ones((3, 1)))
    with pytest.raises(ols.InsufficientDataError):
        ols.evaluate(synthetic(7))  # 6 aligned rows < 5 train + 2 test


def test_evaluate_chronological_no_leakage():
    g = synthetic(30)
    ev = ols.evaluate(g)
    assert ev["training_samples"] + ev["testing_samples"] == 29
    splits = [p["split"] for p in ev["points"]]
    assert splits == sorted(splits, key=lambda s: s == "test")  # all train rows precede test rows
    # changing a TEST-period game must not change coefficients (fit only on earlier rows)
    g2 = [dict(x) for x in g]
    g2[-1]["points"] += 20
    assert ols.evaluate(g2)["coefficients"] == pytest.approx(ev["coefficients"])


def test_metrics_values():
    m = ols.metrics(np.array([10, 20, 30]), np.array([12, 18, 33]))
    assert m["mae"] == pytest.approx(7 / 3)
    assert m["rmse"] == pytest.approx(np.sqrt((4 + 4 + 9) / 3))
    assert m["r_squared"] == pytest.approx(1 - 17 / 200)


def test_matrix_details_dims():
    d = ols.matrix_details(synthetic(15))
    assert d["dims"] == {"X": [14, 5], "Y": [14, 1], "XtX": [5, 5]}
    assert d["method_used"] == "inverse" and len(d["theta"]) == 5
