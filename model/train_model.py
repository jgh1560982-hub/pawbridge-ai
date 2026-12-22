#!/usr/bin/env python3
"""
PawBridge Lite — synthetic data generator + model trainer (reproducible, numpy only).

Produces:
  * model/pawbridge_synthetic_campaigns.csv   (6,000 synthetic campaigns, documented DGP)
  * model/metrics.json                        (held-out validation metrics, calibration, baselines)
  * app/model_weights.js                      (weights + standardization stats embedded for the browser)

Why synthetic?  No real PawBridge campaign log exists yet, and the competition forbids
scraping live PetFinder.my.  The data-generating process below is documented, plausible and
fully reproducible; it is the single biggest limitation and is disclosed in the Writeup.

Run:  python3 model/train_model.py
"""
from __future__ import annotations

import csv
import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MODEL_DIR = ROOT / "model"
APP_DIR = ROOT / "app"
SEED = 20270228
N = 6000
TRAIN_FRAC = 0.80

BINARY = [
    "micro_unit",     # campaign shows micro-unit prices (e.g. RM1 = 1 meal)
    "photo_face",     # cover photo shows the animal's face / eye contact
    "verified",       # verified shelter / rescuer account
    "match_fund",     # a sponsor match pool is active on the campaign
    "has_story",      # story was generated / written (>= 40 words)
    "share_plan",     # rescuer commits to share into 3 chats / groups
    "is_cat",
    "first_timer",    # rescuer's first ever campaign
    "evening_post",   # launched between 6-10 pm local time
]
NUMERIC = ["log_goal", "days"]
FEATURES = NUMERIC + ["urgency"] + BINARY


# ----------------------------------------------------------------------------- helpers
def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def roc_auc(y, s):
    """Rank-based ROC-AUC with tie handling (no sklearn)."""
    y = np.asarray(y)
    s = np.asarray(s, dtype=float)
    order = np.argsort(s, kind="mergesort")
    s_sorted = s[order]
    ranks = np.empty(len(s), dtype=float)
    i = 0
    while i < len(s):
        j = i
        while j + 1 < len(s) and s_sorted[j + 1] == s_sorted[i]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1.0
        ranks[order[i:j + 1]] = avg_rank
        i = j + 1
    n1 = float((y == 1).sum())
    n0 = float((y == 0).sum())
    return float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2.0) / (n1 * n0))


def brier(y, p):
    return float(np.mean((p - y) ** 2))


def log_loss(y, p):
    p = np.clip(p, 1e-12, 1 - 1e-12)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def r2(y, pred):
    y = np.asarray(y, float)
    pred = np.asarray(pred, float)
    ss_res = np.sum((y - pred) ** 2)
    ss_tot = np.sum((y - np.mean(y)) ** 2)
    return float(1.0 - ss_res / ss_tot)


def ridge_fit(X, y, lam=1.0):
    """Closed-form ridge with intercept (X assumed already standardized for penalised cols)."""
    n, d = X.shape
    Xa = np.hstack([np.ones((n, 1)), X])
    P = np.eye(d + 1) * lam
    P[0, 0] = 0.0
    beta = np.linalg.solve(Xa.T @ Xa + P, Xa.T @ y)
    return beta[0], beta[1:]


def fit_logistic(X, y, l2=1e-3, lr=0.5, iters=6000, tol=1e-9):
    n, d = X.shape
    base = np.clip(y.mean(), 1e-6, 1 - 1e-6)
    w = np.zeros(d)
    b = math.log(base / (1 - base))
    prev = None
    for it in range(iters):
        p = sigmoid(X @ w + b)
        gw = X.T @ (p - y) / n + l2 * w
        gb = float(np.mean(p - y))
        w -= lr * gw
        b -= lr * gb
        loss = -np.mean(y * np.log(np.clip(p, 1e-12, 1)) + (1 - y) * np.log(np.clip(1 - p, 1e-12, 1))) + 0.5 * l2 * float(w @ w)
        if prev is not None and abs(prev - loss) < tol:
            break
        prev = loss
    return float(b), w, it + 1, float(loss)


# ----------------------------------------------------------------------------- synthetic data
def generate(n, rng):
    # Campaign mix roughly mirrors a busy PetFinder.my shelter/rescuer feed
    goal = np.clip(np.round(np.exp(rng.normal(5.6, 0.62, n)) / 10.0) * 10.0, 60, 3000)
    days = rng.choice([7, 10, 14, 21, 30], size=n, p=[0.14, 0.16, 0.40, 0.16, 0.14]).astype(float)
    urgency = rng.choice([0, 1, 2], size=n, p=[0.34, 0.41, 0.25]).astype(float)
    b = lambda p: rng.binomial(1, p, n).astype(float)
    micro_unit = b(0.35)
    photo_face = b(0.60)
    verified = b(0.50)
    match_fund = b(0.22)
    has_story = b(0.75)
    share_plan = b(0.40)
    is_cat = b(0.55)
    first_timer = b(0.45)
    evening_post = b(0.45)

    log_goal = np.log(goal)
    z_log_goal = (log_goal - log_goal.mean()) / log_goal.std()
    z_days = (days - days.mean()) / days.std()

    # ---- Latent success process (documented DGP) ----
    # Calibrated so that a typical small campaign sits around 40-65%, boosters visibly move
    # the needle, and a bare-bones campaign is genuinely unlikely to succeed.
    eta = (
        -1.85
        - 0.775 * z_log_goal
        - 0.341 * z_days
        + 0.403 * urgency
        + 0.620 * micro_unit
        + 0.341 * photo_face
        + 0.620 * verified
        + 0.713 * match_fund
        + 0.434 * has_story
        + 0.527 * share_plan
        + 0.093 * is_cat
        - 0.620 * first_timer
        + 0.341 * evening_post
    )
    unobserved = rng.normal(0, 1.45, n)      # everything the features do not capture
    success = (eta + unobserved > 0).astype(int)

    # ---- Amount raised conditional on success / failure ----
    completion = np.clip(1.0 + np.abs(rng.normal(0, 0.12, n)), 1.0, 1.8)       # successful campaigns overshoot a little
    fraction = np.clip(rng.normal(0.44, 0.20, n), 0.02, 0.94)                    # stalled campaigns stall
    raised = np.where(success == 1, goal * completion, goal * fraction)
    raised = np.round(raised)

    # ---- Shares & donation per 100 shares ----
    shares = np.clip(
        np.round(np.exp(rng.normal(math.log(42), 0.70, n)) * (1 + 0.8 * share_plan) * (1 + 0.45 * micro_unit)),
        5, 800,
    )
    log_per100 = (
        math.log(128.0)
        + 0.26 * micro_unit + 0.20 * photo_face + 0.28 * verified + 0.24 * match_fund
        + 0.16 * has_story + 0.14 * urgency + 0.08 * is_cat - 0.14 * first_timer
        + 0.10 * evening_post + rng.normal(0, 0.33, n)
    )
    raised_per_100 = raised / shares * 100.0  # realised outcome, not the DGP line (kept for reference)

    return {
        "goal": goal.astype(int), "days": days.astype(int), "urgency": urgency.astype(int),
        "micro_unit": micro_unit.astype(int), "photo_face": photo_face.astype(int),
        "verified": verified.astype(int), "match_fund": match_fund.astype(int),
        "has_story": has_story.astype(int), "share_plan": share_plan.astype(int),
        "is_cat": is_cat.astype(int), "first_timer": first_timer.astype(int),
        "evening_post": evening_post.astype(int),
        "log_goal": log_goal, "z_log_goal": z_log_goal, "z_days": z_days,
        "success": success, "raised": raised, "shares": shares.astype(int),
        "raised_per_100": raised_per_100,
        "log_per100": log_per100,
    }


def design_matrix(d, mean_goal, std_goal, mean_days, std_days, idx=None):
    """Standardized design matrix in FEATURES order (mean/std taken from TRAIN split only)."""
    sel = slice(None) if idx is None else idx
    cols = [
        (d["log_goal"][sel] - mean_goal) / std_goal,
        (d["days"][sel] - mean_days) / std_days,
        d["urgency"][sel].astype(float),
    ] + [d[k][sel].astype(float) for k in BINARY]
    return np.column_stack(cols)


# ----------------------------------------------------------------------------- main
def main():
    rng = np.random.default_rng(SEED)
    d = generate(N, rng)

    n_train = int(N * TRAIN_FRAC)
    perm = rng.permutation(N)
    tr, te = perm[:n_train], perm[n_train:]

    mean_goal = float(np.mean(d["log_goal"][tr]))
    std_goal = float(np.std(d["log_goal"][tr]))
    mean_days = float(np.mean(d["days"][tr]))
    std_days = float(np.std(d["days"][tr]))

    Xtr = design_matrix(d, mean_goal, std_goal, mean_days, std_days, tr)
    Xte = design_matrix(d, mean_goal, std_goal, mean_days, std_days, te)
    ytr = d["success"][tr].astype(float)
    yte = d["success"][te].astype(float)

    # ---- 1) logistic: P(goal reached within `days`) ----
    # Split the training rows into fit (85%) + calibration (15%) and apply Platt scaling
    # (temperature + shift on the logit) so the probabilities are not over-confident.
    n_fit = int(len(tr) * 0.85)
    fit_idx, cal_idx = tr[:n_fit], tr[n_fit:]
    Xfit, Xcal = Xtr[:n_fit], Xtr[n_fit:]
    yfit, ycal = ytr[:n_fit], ytr[n_fit:]
    b_raw, w_raw, iters, final_loss = fit_logistic(Xfit, yfit)
    logit_cal = (Xcal @ w_raw + b_raw).reshape(-1, 1)
    c_shift, a_pair, _, _ = fit_logistic(logit_cal, ycal, l2=0.0, lr=0.5, iters=4000)
    temp = float(a_pair[0])
    b0 = float(temp * b_raw + c_shift)
    w = temp * w_raw
    p_te = sigmoid(Xte @ w + b0)
    p_raw_te = sigmoid(Xte @ w_raw + b_raw)
    p_tr = sigmoid(Xtr @ w + b0)

    # baseline A: constant base rate
    base_rate = float(ytr.mean())
    p_const = np.full(len(yte), base_rate)
    # baseline B: naive logistic using only log_goal, days, urgency (the 3 "obvious" levers)
    b0_small, w_small, _, _ = fit_logistic(Xtr[:, :3], ytr)
    p_small = sigmoid(Xte[:, :3] @ w_small + b0_small)

    # calibration (10 quantile bins on the test set)
    order = np.argsort(p_te)
    bins = np.array_split(order, 10)
    calibration = []
    for ib in bins:
        calibration.append({
            "n": int(len(ib)),
            "predicted": round(float(p_te[ib].mean()), 4),
            "observed": round(float(yte[ib].mean()), 4),
        })

    # ---- 2) ridge: expected raised (log1p RM) ----
    y_raised_tr = np.log1p(d["raised"][tr].astype(float))
    y_raised_te = np.log1p(d["raised"][te].astype(float))
    br0, wr = ridge_fit(Xtr, y_raised_tr, lam=1.0)
    pred_log_raised = Xte @ wr + br0
    # baseline: predict training-median raised for everyone
    median_raised = float(np.median(d["raised"][tr]))
    mae_raised_model = float(np.mean(np.abs(np.expm1(pred_log_raised) - d["raised"][te])))
    mae_raised_const = float(np.mean(np.abs(median_raised - d["raised"][te])))
    # baseline: goal-only ridge
    bg0, wg = ridge_fit(Xtr[:, :1], y_raised_tr, lam=1.0)
    pred_log_raised_goal = Xte[:, :1] @ wg + bg0
    mae_raised_goal = float(np.mean(np.abs(np.expm1(pred_log_raised_goal) - d["raised"][te])))

    # ---- 3) ridge: donation per 100 shares (log1p RM) ----
    y_per_tr = d["log_per100"][tr]
    y_per_te = d["log_per100"][te]
    bp0, wp = ridge_fit(Xtr, y_per_tr, lam=1.0)
    pred_per = Xte @ wp + bp0
    mae_per = float(np.mean(np.abs(np.expm1(pred_per) - np.expm1(y_per_te))))

    metrics = {
        "generated_by": "model/train_model.py",
        "seed": SEED,
        "n_total": N,
        "n_train": int(len(tr)),
        "n_test": int(len(te)),
        "features": FEATURES,
        "binary_features": BINARY,
        "numeric_features": NUMERIC,
        "standardization": {
            "log_goal_mean": mean_goal, "log_goal_std": std_goal,
            "days_mean": mean_days, "days_std": std_days,
        },
        "success_model": {
            "type": "logistic regression (L2=1e-3, full-batch GD) + Platt scaling on a held-out 15% of train",
            "intercept": b0, "weights": dict(zip(FEATURES, [float(x) for x in w])),
            "platt_temperature": temp, "platt_shift": float(c_shift),
            "gd_iterations": iters, "train_loss": final_loss,
            "test_auc": roc_auc(yte, p_te),
            "test_accuracy_at_0_5": float(np.mean((p_te >= 0.5) == (yte == 1))),
            "test_brier": brier(yte, p_te),
            "test_brier_uncalibrated": brier(yte, p_raw_te),
            "test_log_loss": log_loss(yte, p_te),
            "baseline_constant": {
                "rate": base_rate, "test_auc": 0.5, "test_brier": brier(yte, p_const),
            },
            "baseline_goal_days_urgency_only": {
                "test_auc": roc_auc(yte, p_small), "test_brier": brier(yte, p_small),
            },
            "calibration_deciles": calibration,
            "observed_success_rate_test": float(yte.mean()),
            "mean_predicted_test": float(p_te.mean()),
        },
        "raised_model": {
            "type": "ridge regression on log1p(raised RM), lambda=1.0",
            "intercept": br0, "weights": dict(zip(FEATURES, [float(x) for x in wr])),
            "test_r2_log": r2(y_raised_te, pred_log_raised),
            "test_mae_rm": mae_raised_model,
            "baseline_constant_median_mae_rm": mae_raised_const,
            "baseline_goal_only_mae_rm": mae_raised_goal,
            "median_raised_train_rm": median_raised,
        },
        "per100_model": {
            "type": "ridge regression on log(raised RM per 100 shares), lambda=1.0",
            "intercept": bp0, "weights": dict(zip(FEATURES, [float(x) for x in wp])),
            "test_r2": r2(y_per_te, pred_per),
            "test_mae_rm": mae_per,
            "test_median_actual_rm": float(np.median(np.expm1(y_per_te))),
        },
        "notes": [
            "All rows are synthetic. The DGP is documented in model/train_model.py and in the Writeup.",
            "Mean/std for log_goal and days are computed on the training split only and reused in the browser.",
            "AUC/Brier/MAE are reported on the 20% held-out split never used for fitting.",
        ],
    }

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    APP_DIR.mkdir(parents=True, exist_ok=True)

    # ---- CSV ----
    csv_path = MODEL_DIR / "pawbridge_synthetic_campaigns.csv"
    cols = ["goal", "days", "urgency"] + BINARY + ["success", "raised", "shares", "raised_per_100"]
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        wcsv = csv.writer(f)
        wcsv.writerow(["campaign_id"] + cols)
        for i in range(N):
            row = [f"PB{i + 1:05d}"]
            for k in cols:
                v = d[k][i]
                if isinstance(v, (np.floating,)) or isinstance(v, float):
                    row.append(round(float(v), 2))
                else:
                    row.append(int(v))
            wcsv.writerow(row)

    # ---- metrics.json / app/model_weights.js ----
    metrics_path = MODEL_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")

    js = "// AUTO-GENERATED by model/train_model.py — do not edit by hand.\n"
    js += "// PawBridge Lite v1.0: logistic success model + 2 ridge regressors, trained on 6,000 synthetic campaigns.\n"
    js += "window.PBRIDGE_MODEL = " + json.dumps(metrics, ensure_ascii=False) + ";\n"
    (APP_DIR / "model_weights.js").write_text(js, encoding="utf-8")

    # ---- console report ----
    print(f"train/test: {len(tr)}/{len(te)}  |  GD iterations: {iters}  |  final loss {final_loss:.5f}")
    print(f"[success] AUC {metrics['success_model']['test_auc']:.4f}  "
          f"Brier {metrics['success_model']['test_brier']:.4f}  "
          f"acc@0.5 {metrics['success_model']['test_accuracy_at_0_5']:.3f}  "
          f"logloss {metrics['success_model']['test_log_loss']:.4f}")
    print(f"          baselines: constant AUC 0.500 / Brier {metrics['success_model']['baseline_constant']['test_brier']:.4f} | "
          f"goal+days+urgency AUC {metrics['success_model']['baseline_goal_days_urgency_only']['test_auc']:.4f}")
    print("[calibration deciles] predicted -> observed")
    for c in calibration:
        print(f"   {c['predicted']:.3f} -> {c['observed']:.3f} (n={c['n']})")
    print(f"[raised] R2(log) {metrics['raised_model']['test_r2_log']:.4f}  MAE RM {mae_raised_model:.1f}  "
          f"(const baseline {mae_raised_const:.1f}, goal-only {mae_raised_goal:.1f})")
    print(f"[per-100 shares] R2 {metrics['per100_model']['test_r2']:.4f}  MAE RM {mae_per:.1f}  "
          f"median actual RM {metrics['per100_model']['test_median_actual_rm']:.1f}")
    print("[weights: success logistic]")
    for k, v in zip(FEATURES, w):
        print(f"   {k:14s} {v:+.4f}")
    print("wrote", csv_path.name, metrics_path.name, "app/model_weights.js")


if __name__ == "__main__":
    main()
