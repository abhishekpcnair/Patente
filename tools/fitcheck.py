#!/usr/bin/env python3
"""Fit gate for the question-risk model (docs/EVALUATION-MODEL.md, "Final decision", Stage 1).

Answers two questions from a db.json export:
  1. How good is the risk the app logged with each own answer (log-loss, AUC, calibration, reliability)?
  2. Once there are 500 own non-mock answers: does a refitted model beat the fixed one in a rolling-origin backtest?

Events: db["log"][day]["events"] = [qid, ok, ms, changed, mode, ts, sessionId, risk?]
  mode "sd" = SIDA import (history only; school sheets "SIDA-S-*" are left out), "x" = mock (history, not scored).

Usage: python tools/fitcheck.py <db.json> [--json]
       python tools/fitcheck.py --selftest
Stdlib only, Python 3.11+.
"""
from __future__ import annotations

import json
import math
import random
import sys
import time
from datetime import datetime, timezone

GATE_N = 500          # own non-mock answers before the gate opens
WARMUP_N = 300        # answers before the first backtest day
HALF_HIST = 21.0      # days, history fading in questionRisk
EXAM_N = 30
SEPT_PRIOR = (18.9, 71.1)
THETA_DEFAULT = 0.21
FIXED = (None, 1.0, 1.2, -1.3)   # intercept = logit(theta); sd miss; faded own wrong; faded own right
LAMBDA = 1.0
DAY_MS = 864e5


def logit(p: float) -> float:
    p = min(1 - 1e-9, max(1e-9, p))
    return math.log(p / (1 - p))


def sigm(x: float) -> float:
    if x >= 0:
        return 1 / (1 + math.exp(-x))
    z = math.exp(x)
    return z / (1 + z)


# ---------------------------------------------------------------- metrics
def log_loss(ps, ys):
    if not ps:
        return None
    s = 0.0
    for p, y in zip(ps, ys):
        p = min(1 - 1e-9, max(1e-9, p))
        s -= math.log(p) if y else math.log(1 - p)
    return s / len(ps)


def auc(ps, ys):
    """Mann-Whitney AUC for y=1 (wrong) with tied ranks; None if one class is missing."""
    n1 = sum(ys)
    n0 = len(ys) - n1
    if not n1 or not n0:
        return None
    order = sorted(range(len(ps)), key=lambda i: ps[i])
    ranks = [0.0] * len(ps)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and ps[order[j + 1]] == ps[order[i]]:
            j += 1
        r = (i + j) / 2 + 1
        for k in range(i, j + 1):
            ranks[order[k]] = r
        i = j + 1
    s1 = sum(r for r, y in zip(ranks, ys) if y)
    return (s1 - n1 * (n1 + 1) / 2) / (n1 * n0)


def solve(A, b):
    """Gaussian elimination with partial pivoting for a small dense system."""
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(M[r][c]))
        if abs(M[p][c]) < 1e-12:
            return None
        M[c], M[p] = M[p], M[c]
        for r in range(n):
            if r != c:
                f = M[r][c] / M[c][c]
                for k in range(c, n + 1):
                    M[r][k] -= f * M[c][k]
    return [M[i][n] / M[i][i] for i in range(n)]


def logreg(X, ys, prior=None, lam=0.0, iters=50):
    """Newton-Raphson logistic regression; optional L2 penalty lam/2*||b-prior||^2 (all coefficients)."""
    k = len(X[0])
    prior = prior or [0.0] * k
    b = list(prior) if lam else [0.0] * k

    def objective(bb):
        s = 0.5 * lam * sum((u - v) ** 2 for u, v in zip(bb, prior))
        for x, y in zip(X, ys):
            z = sum(u * v for u, v in zip(bb, x))
            s += math.log1p(math.exp(-abs(z))) + max(z, 0.0) - y * z   # log(1+e^z) - y*z, stable
        return s

    for _ in range(iters):
        g = [lam * (b[j] - prior[j]) for j in range(k)]
        H = [[lam if i == j else 0.0 for j in range(k)] for i in range(k)]
        for x, y in zip(X, ys):
            p = sigm(sum(bj * xj for bj, xj in zip(b, x)))
            w = p * (1 - p)
            for i in range(k):
                g[i] += (p - y) * x[i]
                wi = w * x[i]
                for j in range(i, k):
                    H[i][j] += wi * x[j]
        for i in range(k):
            for j in range(i):
                H[i][j] = H[j][i]
        step = solve(H, g)
        if step is None:
            break
        f0 = objective(b)
        t = 1.0
        while True:   # step halving keeps Newton from overshooting when predictions saturate
            nb = [bj - t * sj for bj, sj in zip(b, step)]
            if objective(nb) <= f0 + 1e-12 or t < 1e-6:
                break
            t /= 2
        moved = max(abs(x - y) for x, y in zip(nb, b))
        b = nb
        if moved < 1e-8:
            break
    return b


def calibration(ps, ys):
    """Slope and intercept of y on logit(p); ideal 1 and 0."""
    if len(ps) < 10 or not 0 < sum(ys) < len(ys):
        return None, None
    b = logreg([[1.0, logit(p)] for p in ps], ys)
    return b[1], b[0]


def reliability(ps, ys, bins=10):
    out = []
    for i in range(bins):
        lo, hi = i / bins, (i + 1) / bins
        sel = [(p, y) for p, y in zip(ps, ys) if lo <= p < hi or (i == bins - 1 and p == 1.0)]
        if sel:
            out.append({"bin": f"{lo:.1f}-{hi:.1f}", "n": len(sel),
                        "pred": sum(p for p, _ in sel) / len(sel), "obs": sum(y for _, y in sel) / len(sel)})
    return out


def summary(ps, ys):
    slope, icpt = calibration(ps, ys)
    return {"n": len(ps), "wrong_rate": (sum(ys) / len(ys)) if ys else None,
            "log_loss": log_loss(ps, ys), "auc": auc(ps, ys),
            "cal_slope": slope, "cal_intercept": icpt, "reliability": reliability(ps, ys)}


# ---------------------------------------------------------------- data
def is_school(e):
    return e[4] == "sd" and str(e[6] if len(e) > 6 else "").startswith("SIDA-S-")


def load_events(db):
    ev = []
    for doc in (db.get("log") or {}).values():
        dkey = doc.get("day")
        for e in doc.get("events") or []:
            if len(e) < 6 or e[0] is None:
                continue
            day = dkey or datetime.fromtimestamp(e[5] / 1000, timezone.utc).strftime("%Y-%m-%d")
            ev.append((e, day))
    ev.sort(key=lambda t: t[0][5])
    return ev


def mock_list(tests):
    out = []
    for t in (tests or {}).values():
        if not str(t.get("id", "")).startswith("MOCK-") or t.get("aided"):
            continue
        try:
            err = float(t.get("errors"))
            ts = datetime.strptime(t.get("date", ""), "%Y-%m-%d").replace(hour=12, tzinfo=timezone.utc).timestamp() * 1000
        except (TypeError, ValueError):
            continue
        out.append((ts, max(0.0, min(EXAM_N, err))))
    return sorted(out)


def theta_at(mocks, now):
    """readiness() theta from app mocks taken before `now`; 0.21 when there are none."""
    ms = [m for m in mocks if m[0] <= now]
    if not ms:
        return THETA_DEFAULT
    wp = max(0.0, 3 - 0.6 * len(ms)) / 3
    a, b = SEPT_PRIOR[0] * wp, SEPT_PRIOR[1] * wp
    for ts, e in ms:
        w = 0.5 ** (max(0.0, (now - ts) / DAY_MS) / 14)
        a += w * e
        b += w * (EXAM_N - e)
    a, b = max(a, 0.5), max(b, 0.5)
    return a / (a + b)


def build_rows(ev, mocks):
    """One row per own non-mock answer: features from history strictly before it (as questionRisk sees it live)."""
    hist = {}   # qid -> list of events seen so far
    rows = []
    for e, day in ev:
        qid, ok, mode, ts = e[0], bool(e[1]), e[4], e[5]
        if mode == "sd" and is_school(e):
            continue
        if mode not in ("sd", "x"):
            h = hist.get(qid, [])
            sd = 1.0 if any(x[4] == "sd" and not x[1] for x in h) else 0.0
            ww = wr = 0.0
            for x in h:
                if x[4] == "sd":
                    continue
                w = 0.5 ** ((ts - x[5]) / DAY_MS / HALF_HIST)
                if x[1]:
                    wr += w
                else:
                    ww += w
            risk = e[7] if len(e) > 7 and isinstance(e[7], (int, float)) else None
            rows.append({"day": day, "y": 0 if ok else 1, "th": theta_at(mocks, ts),
                         "x": (sd, ww, wr), "risk": risk})
        hist.setdefault(qid, []).append(e)
    return rows


def fixed_p(r):
    sd, ww, wr = r["x"]
    return sigm(logit(r["th"]) + FIXED[1] * sd + FIXED[2] * ww + FIXED[3] * wr)


def design(r):
    return [1.0, *r["x"]]


# ---------------------------------------------------------------- backtest
def backtest(rows):
    days = sorted({r["day"] for r in rows})
    by_day = {d: [r for r in rows if r["day"] == d] for d in days}
    seen = 0
    start = None
    for d in days:
        if seen >= WARMUP_N:
            start = d
            break
        seen += len(by_day[d])
    if start is None:
        return None
    prior = [logit(THETA_DEFAULT), FIXED[1], FIXED[2], FIXED[3]]
    P = {"fixed": [], "refit": [], "base": []}
    Y, D = [], []
    coef = prior
    for d in days:
        if d < start:
            continue
        train = [r for r in rows if r["day"] < d]
        coef = logreg([design(r) for r in train], [r["y"] for r in train], prior=prior, lam=LAMBDA)
        base = sum(r["y"] for r in train) / len(train)
        for r in by_day[d]:
            P["fixed"].append(fixed_p(r))
            P["refit"].append(sigm(sum(b * x for b, x in zip(coef, design(r)))))
            P["base"].append(base)
            Y.append(r["y"])
            D.append(d)
    last7 = set(sorted(set(D))[-7:])
    idx7 = [i for i, d in enumerate(D) if d in last7]
    res = {"start_day": start, "days": len(set(D)), "n": len(Y)}
    for k, ps in P.items():
        res[k] = {"log_loss": log_loss(ps, Y), "auc": auc(ps, Y)}
        ps7, y7 = [ps[i] for i in idx7], [Y[i] for i in idx7]
        s, c = calibration(ps7, y7)
        res[k]["last7"] = {"n": len(y7), "log_loss": log_loss(ps7, y7), "auc": auc(ps7, y7), "cal_slope": s, "cal_intercept": c}
    full = logreg([design(r) for r in rows], [r["y"] for r in rows], prior=prior, lam=LAMBDA)
    res["coefficients"] = dict(zip(["intercept", "sida_miss", "own_wrong", "own_right"], full))
    return res


def decide(n_own, bt):
    if n_own < GATE_N or bt is None:
        return "wait", f"not enough answers: {n_own} of {GATE_N}"
    a, b = bt["fixed"], bt["refit"]
    d_ll = (b["log_loss"] - a["log_loss"]) if None not in (a["log_loss"], b["log_loss"]) else None
    d_auc = (b["auc"] - a["auc"]) if None not in (a["auc"], b["auc"]) else None
    slope = b["last7"]["cal_slope"]
    alert = a["auc"] is not None and a["auc"] < 0.60
    ok = d_ll is not None and d_auc is not None and slope is not None and d_ll <= -0.01 and d_auc >= 0.02 and 0.8 <= slope <= 1.2
    tail = " | ALERT: fixed-model AUC %.3f < 0.60, fall back to fixed queue + Leitner" % a["auc"] if alert else ""
    if ok:
        c = bt["coefficients"]
        return "switch", ("switch to refit: coefficients intercept %.2f, sida_miss %+.2f, own_wrong %+.2f, own_right %+.2f"
                          % (c["intercept"], c["sida_miss"], c["own_wrong"], c["own_right"])) + tail
    return "keep", "keep fixed model" + tail


def analyse(db, today=None):
    ev = load_events(db)
    rows = build_rows(ev, mock_list(db.get("tests")))
    n_own = len(rows)
    logged = [r for r in rows if r["risk"] is not None]
    days = sorted({r["day"] for r in rows})
    last7 = set(days[-7:])
    rep = {"own_non_mock": n_own, "gate_n": GATE_N, "with_logged_risk": len(logged),
           "logged_all": summary([r["risk"] for r in logged], [r["y"] for r in logged]),
           "logged_last7": summary([r["risk"] for r in logged if r["day"] in last7], [r["y"] for r in logged if r["day"] in last7])}
    bt = backtest(rows) if n_own >= GATE_N else None
    rep["backtest"] = bt
    rep["decision"], rep["decision_line"] = decide(n_own, bt)
    return rep


# ---------------------------------------------------------------- output
def f(x, d=3):
    return "-" if x is None else f"{x:.{d}f}"


def print_summary(title, s):
    print(f"{title}: n={s['n']}  wrong={f(s['wrong_rate'])}  log-loss={f(s['log_loss'])}  AUC={f(s['auc'])}  "
          f"cal slope={f(s['cal_slope'], 2)}  intercept={f(s['cal_intercept'], 2)}")
    if s["reliability"]:
        print("  bin       n    pred   obs")
        for b in s["reliability"]:
            print(f"  {b['bin']}  {b['n']:4d}  {b['pred']:.3f}  {b['obs']:.3f}")


def print_report(rep):
    print(f"Own non-mock answers: {rep['own_non_mock']} (gate {rep['gate_n']}); with logged risk: {rep['with_logged_risk']}")
    print_summary("Logged risk, all", rep["logged_all"])
    print_summary("Logged risk, last 7 days", rep["logged_last7"])
    bt = rep["backtest"]
    if bt:
        print(f"Backtest from {bt['start_day']}: {bt['days']} days, {bt['n']} answers")
        for k in ("fixed", "refit", "base"):
            m = bt[k]
            print(f"  {k:5s} log-loss={f(m['log_loss'])} AUC={f(m['auc'])} | last 7 d: log-loss={f(m['last7']['log_loss'])} "
                  f"AUC={f(m['last7']['auc'])} slope={f(m['last7']['cal_slope'], 2)}")
    print(rep["decision_line"])


# ---------------------------------------------------------------- selftest
def synth_db(true_coef, n=1200, per_day=50, seed=1):
    """Fake db: SIDA misses on 30% of a 500-question pool, then `n` own answers drawn from `true_coef`."""
    rng = random.Random(seed)
    pool = [f"q{i:04d}" for i in range(500)]
    t0 = datetime(2026, 9, 1, 12, tzinfo=timezone.utc).timestamp() * 1000
    log = {}
    hist = {}
    sd_ts = t0 - 90 * DAY_MS
    sd_events = []
    for q in pool:
        miss = rng.random() < 0.3
        e = [q, 0 if miss else 1, 0, 0, "sd", sd_ts, "SIDA-T-A*01"]
        sd_ts += 1
        sd_events.append(e)
        hist[q] = [e]
    log["d-sida"] = {"day": "2026-06-01", "events": sd_events}
    for k in range(n):
        day_i = k // per_day
        ts = t0 + day_i * DAY_MS + (k % per_day) * 60000
        day = datetime.fromtimestamp(ts / 1000, timezone.utc).strftime("%Y-%m-%d")
        q = rng.choice(pool[:250]) if rng.random() < 0.6 else rng.choice(pool)   # repeats so history matters
        h = hist[q]
        sd = 1.0 if any(x[4] == "sd" and not x[1] for x in h) else 0.0
        ww = sum(0.5 ** ((ts - x[5]) / DAY_MS / HALF_HIST) for x in h if x[4] != "sd" and not x[1])
        wr = sum(0.5 ** ((ts - x[5]) / DAY_MS / HALF_HIST) for x in h if x[4] != "sd" and x[1])
        x = true_coef[0] + true_coef[1] * sd + true_coef[2] * ww + true_coef[3] * wr
        wrong = rng.random() < sigm(x)
        risk = sigm(logit(THETA_DEFAULT) + FIXED[1] * sd + FIXED[2] * ww + FIXED[3] * wr)
        e = [q, 0 if wrong else 1, 9000, 0, "p", ts, f"s-{day_i}", round(risk, 4)]
        h.append(e)
        log.setdefault("d-" + day, {"day": day, "events": []})["events"].append(e)
    return {"log": log, "tests": {}}


def selftest():
    cases = [("match", (logit(THETA_DEFAULT), 1.0, 1.2, -1.3), "keep"),
             ("differ", (logit(0.30), -0.5, 2.5, 0.3), "switch")]
    ok_all = True
    for name, coef, want in cases:
        t = time.time()
        rep = analyse(synth_db(coef))
        got = rep["decision"]
        bt = rep["backtest"]
        ok = got == want
        ok_all &= ok
        print(f"[{'PASS' if ok else 'FAIL'}] {name}: want {want}, got {got} ({time.time() - t:.1f} s)")
        print(f"   fixed LL {f(bt['fixed']['log_loss'])} AUC {f(bt['fixed']['auc'])} | refit LL {f(bt['refit']['log_loss'])} "
              f"AUC {f(bt['refit']['auc'])} slope7 {f(bt['refit']['last7']['cal_slope'], 2)} | base LL {f(bt['base']['log_loss'])}")
        print("   " + rep["decision_line"])
    print("selftest " + ("passed" if ok_all else "FAILED"))
    return 0 if ok_all else 1


def main(argv):
    if "--selftest" in argv:
        return selftest()
    paths = [a for a in argv if not a.startswith("--")]
    if len(paths) != 1:
        print("usage: python tools/fitcheck.py <db.json> [--json] | --selftest", file=sys.stderr)
        return 2
    with open(paths[0], encoding="utf-8") as fh:
        db = json.load(fh)
    rep = analyse(db)
    if "--json" in argv:
        print(json.dumps(rep, indent=1))
    else:
        print_report(rep)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
