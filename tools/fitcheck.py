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
import operator
import os
import random
import sys
import time
from datetime import datetime, timezone

GATE_N = 500          # own non-mock answers before the gate opens
WARMUP_N = 300        # answers before the first backtest day
HALF_HIST = 21.0      # days, history fading in questionRisk
EXAM_N = 30
SEPT_PRIOR = (18.9, 71.1)   # fallback when the log has no SIDA mock
PRIOR_MOCKS, PRIOR_HALF, PRIOR_FLOOR = 3.0, 14.0, 1 / 3   # sidaPrior in js/model.js
GATE_DAYS = 7         # backtest days before the switch rule may say switch (docs/EVALUATION-MODEL.md)
GATE_BT_N = 900       # held-out answers before the switch rule may say switch
THETA_DEFAULT = 0.21
FIXED = (None, 1.0, 1.2, -1.3)   # intercept = logit(theta); sd miss; faded own wrong; faded own right
LAMBDA = 1.0
DAY_MS = 864e5
CH_NEED = 40          # own answers in a chapter before its own rate counts (chapterRates in js/model.js)
CH_K = 40.0           # shrink of the chapter rate toward theta
REVIEW_MODES = {"r", "s", "k"}   # left out of chapter rates, as in js/model.js
BANK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "bank", "quiz.json")
_BANK_CH = {}
_DAY_FITS = {}   # training-set fingerprint -> refit coefficients: past days do not change, so a server reuses them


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


def logreg(X, ys, prior=None, lam=0.0, iters=50, start=None, offs=None):
    """Newton-Raphson logistic regression; optional L2 penalty lam/2*||b-prior||^2 (all coefficients).

    `start` warm-starts the search (same optimum, fewer passes): the backtest refits day after day.
    One pass over the data gives the objective, gradient and Hessian together, so a step that is
    accepted by the line search is not computed twice. `offs` is a fixed per-row offset added to z."""
    k = len(X[0])
    prior = prior or [0.0] * k
    b = list(start) if start else (list(prior) if lam else [0.0] * k)
    pairs = [(i, j) for i in range(k) for j in range(i, k)]
    # per row: x, y, offset and the products x_i*x_j the Hessian needs (computed once, not once per pass)
    data = [(x, y, o, [x[i] * x[j] for i, j in pairs])
            for x, y, o in zip(X, ys, offs if offs is not None else [0.0] * len(ys))]
    exp, log1p, mul = math.exp, math.log1p, operator.mul

    def full_pass(bb):
        s = 0.5 * lam * sum((u - v) ** 2 for u, v in zip(bb, prior))
        g = [lam * (bb[j] - prior[j]) for j in range(k)]
        h = [0.0] * len(pairs)
        for x, y, o, xx in data:
            z = o + sum(map(mul, bb, x))
            ez = exp(-z if z >= 0 else z)
            s += log1p(ez) + (z if z > 0 else 0.0) - y * z   # log(1+e^z) - y*z, stable
            p = 1 / (1 + ez) if z >= 0 else ez / (1 + ez)
            w = p * (1 - p)
            r = p - y
            g = [gi + r * xi for gi, xi in zip(g, x)]
            h = [hn + w * v for hn, v in zip(h, xx)]
        H = [[lam if i == j else 0.0 for j in range(k)] for i in range(k)]
        for n, (i, j) in enumerate(pairs):
            H[i][j] += h[n]
            if i != j:
                H[j][i] += h[n]
        return s, g, H

    f0, g, H = full_pass(b)
    for _ in range(iters):
        step = solve(H, g)
        if step is None:
            break
        t = 1.0
        while True:   # step halving keeps Newton from overshooting when predictions saturate
            nb = [bj - t * sj for bj, sj in zip(b, step)]
            f1, g1, H1 = full_pass(nb)
            if f1 <= f0 + 1e-12 or t < 1e-6:
                break
            t /= 2
        moved = max(abs(x - y) for x, y in zip(nb, b))
        b, f0, g, H = nb, f1, g1, H1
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


def mock_starts(db):
    """test id -> time of the first answer of its session (readiness ages a mock from it, as js/model.js buildModel)."""
    first, out = {}, {}
    for doc in (db.get("log") or {}).values():
        for e in doc.get("events") or []:
            if len(e) > 6 and e[6] and (e[6] not in first or e[5] < first[e[6]]):
                first[e[6]] = e[5]
    for doc in (db.get("log") or {}).values():
        for sid, se in (doc.get("sessions") or {}).items():
            tid = se.get("testId")
            t0 = first.get(se.get("id", sid), se.get("start"))
            if tid and isinstance(t0, (int, float)) and (tid not in out or t0 < out[tid]):
                out[tid] = t0
    return out


def mock_list(tests, starts=None):
    out = []
    starts = starts or {}
    for t in (tests or {}).values():
        if not str(t.get("id", "")).startswith("MOCK-") or t.get("aided"):
            continue
        try:
            err = float(t.get("errors"))
            ts = starts.get(t.get("id")) or datetime.strptime(t.get("date", ""), "%Y-%m-%d").replace(hour=12, tzinfo=timezone.utc).timestamp() * 1000
        except (TypeError, ValueError):
            continue
        out.append((ts, max(0.0, min(EXAM_N, err))))
    return sorted(out)


def sida_mocks(ev):
    """SIDA mocks in the log as (first ts, answers, wrong): SIDA-M-X merged into SIDA-X, topic and school sheets left out."""
    by = {}
    for e, _ in ev:
        s = str(e[6] if len(e) > 6 else "")
        if e[4] != "sd" or not s.startswith("SIDA-") or s.startswith(("SIDA-T-", "SIDA-S-")):
            continue
        k = "SIDA-" + s[7:] if s.startswith("SIDA-M-") else s
        x = by.setdefault(k, [math.inf, 0, 0])
        x[0] = min(x[0], e[5])
        x[1] += 1
        x[2] += 0 if e[1] else 1
    return sorted(tuple(x) for x in by.values())


def sida_prior(sm, now):
    """sidaPrior in js/model.js: (a, b) from SIDA mocks before `now`, full mocks only (23+ answers)."""
    ms = [x for x in sm if x[0] < now and x[1] >= 23]
    if not ms:
        return SEPT_PRIOR
    last = max(x[0] for x in ms)
    sw = se = 0.0
    for ts, n, w in ms:
        k = 0.5 ** ((last - ts) / DAY_MS / PRIOR_HALF)
        sw += k
        se += k * w / n
    th = min(0.95, max(0.02, se / sw))
    T = EXAM_N * PRIOR_MOCKS * max(PRIOR_FLOOR, 0.5 ** (max(0.0, now - last) / DAY_MS / PRIOR_HALF))
    return th * T, (1 - th) * T


def theta_at(mocks, now, prior=None):
    """readiness() theta from app mocks taken before `now` and the SIDA prior (a, b); the prior alone when there are none."""
    pa, pb = prior or SEPT_PRIOR
    ms = [m for m in mocks if m[0] <= now]
    if not ms:
        return pa / (pa + pb) if prior else THETA_DEFAULT
    wp = max(0.0, 3 - 0.6 * len(ms)) / 3
    a, b = pa * wp, pb * wp
    for ts, e in ms:
        w = 0.5 ** (max(0.0, (now - ts) / DAY_MS) / 14)
        a += w * e
        b += w * (EXAM_N - e)
    a, b = max(a, 0.5), max(b, 0.5)
    return a / (a + b)


def bank_chapters(path=BANK):
    """qid -> chapter from bank/quiz.json (q rows: [chapter, text, answer, image, sub, qid, ...]); {} if missing."""
    if path not in _BANK_CH:
        try:
            with open(path, encoding="utf-8") as fh:
                _BANK_CH[path] = {q[5]: q[0] for q in json.load(fh)["q"] if len(q) > 5}
        except (OSError, ValueError, KeyError, TypeError, IndexError):
            _BANK_CH[path] = {}
    return _BANK_CH[path]


def clamp(p, lo=0.01, hi=0.95):
    return min(hi, max(lo, p))


def build_rows(ev, mocks, chapters=None):
    """One row per own non-mock answer: features from history strictly before it (as questionRisk sees it live).

    Chapter term as questionRisk: once a chapter has CH_NEED own answers (not review, not SIDA, bank questions only),
    logit(clamp((W + 40*theta)/(N + 40))) - logit(theta) with W, N decayed (half-life 21 d) to the answer time."""
    chapters = chapters or {}
    hist = {}   # qid -> list of events seen so far
    chs = {}    # chapter -> [N, W, raw, t] with N, W decayed to time t
    rows = []
    sm = sida_mocks(ev)
    for e, day in ev:
        qid, ok, mode, ts = e[0], bool(e[1]), e[4], e[5]
        if mode == "sd" and is_school(e):
            continue
        c = chapters.get(qid)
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
            th = theta_at(mocks, ts, sida_prior(sm, ts) if sm else None)
            ch = 0.0
            st = chs.get(c)
            if st is not None and st[2] >= CH_NEED:
                f = 0.5 ** (max(0.0, ts - st[3]) / DAY_MS / HALF_HIST)
                ch = logit(clamp((st[1] * f + CH_K * th) / (st[0] * f + CH_K))) - logit(th)
            risk = e[7] if len(e) > 7 and isinstance(e[7], (int, float)) else None
            rows.append({"day": day, "y": 0 if ok else 1, "th": th, "ch": ch,
                         "x": (sd, ww, wr), "risk": risk})
        if c is not None and mode != "sd" and mode not in REVIEW_MODES:
            st = chs.get(c)
            if st is None:
                st = chs[c] = [0.0, 0.0, 0, ts]
            f = 0.5 ** (max(0.0, ts - st[3]) / DAY_MS / HALF_HIST)
            st[0] = st[0] * f + 1.0
            st[1] = st[1] * f + (0.0 if ok else 1.0)
            st[2] += 1
            st[3] = max(st[3], ts)
        hist.setdefault(qid, []).append(e)
    return rows, sum(1 for st in chs.values() if st[2] >= CH_NEED)


def fixed_p(r):
    sd, ww, wr = r["x"]
    return sigm(logit(r["th"]) + r.get("ch", 0.0) + FIXED[1] * sd + FIXED[2] * ww + FIXED[3] * wr)


def design(r):
    return [1.0, *r["x"]]


# ---------------------------------------------------------------- backtest
def backtest(rows):
    by_day = {}
    for r in rows:
        by_day.setdefault(r["day"], []).append(r)
    days = sorted(by_day)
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
    TX, TY, TO = [], [], []   # training set: every day before d, grown one day at a time
    fp = [0.0] * 5            # running sums of y, offset and features: with d and n, the fingerprint of the set
    for d in days:
        if d >= start:
            key = (d, len(TY), *(round(v, 9) for v in fp))
            if key not in _DAY_FITS:
                if len(_DAY_FITS) > 5000:
                    _DAY_FITS.clear()
                _DAY_FITS[key] = logreg(TX, TY, prior=prior, lam=LAMBDA, start=coef, offs=TO)
            coef = _DAY_FITS[key]
            base = sum(TY) / len(TY)
            for r in by_day[d]:
                P["fixed"].append(fixed_p(r))
                P["refit"].append(sigm(r.get("ch", 0.0) + sum(b * x for b, x in zip(coef, design(r)))))
                P["base"].append(base)
                Y.append(r["y"])
                D.append(d)
        for r in by_day[d]:
            TX.append(design(r))
            TY.append(r["y"])
            TO.append(r.get("ch", 0.0))
            for i, v in enumerate((r["y"], r.get("ch", 0.0), *r["x"])):
                fp[i] += v
    last7 = set(sorted(set(D))[-7:])
    idx7 = [i for i, d in enumerate(D) if d in last7]
    res = {"start_day": start, "days": len(set(D)), "n": len(Y)}
    for k, ps in P.items():
        res[k] = {"log_loss": log_loss(ps, Y), "auc": auc(ps, Y)}
        ps7, y7 = [ps[i] for i in idx7], [Y[i] for i in idx7]
        s, c = calibration(ps7, y7)
        res[k]["last7"] = {"n": len(y7), "log_loss": log_loss(ps7, y7), "auc": auc(ps7, y7), "cal_slope": s, "cal_intercept": c}
    full = logreg(TX, TY, prior=prior, lam=LAMBDA, start=coef, offs=TO)
    res["coefficients"] = dict(zip(["intercept", "sida_miss", "own_wrong", "own_right"], full))
    return res


def decide(n_own, bt):
    if n_own < GATE_N or bt is None:
        return "wait", f"not enough answers: {n_own} of {GATE_N}"
    if bt.get("days", 0) < GATE_DAYS or bt.get("n", 0) < GATE_BT_N:
        return "wait", f"backtest too short: {bt.get('days', 0)} of {GATE_DAYS} days, {bt.get('n', 0)} of {GATE_BT_N} held-out answers"
    a, b = bt["fixed"], bt["refit"]
    a7, b7 = a["last7"], b["last7"]   # the switch rule is judged on the last 7 backtest days only
    d_ll = (b7["log_loss"] - a7["log_loss"]) if None not in (a7["log_loss"], b7["log_loss"]) else None
    d_auc = (b7["auc"] - a7["auc"]) if None not in (a7["auc"], b7["auc"]) else None
    slope = b7["cal_slope"]
    alert = a["auc"] is not None and a["auc"] < 0.60
    ok = d_ll is not None and d_auc is not None and slope is not None and d_ll <= -0.01 and d_auc >= 0.02 and 0.8 <= slope <= 1.2
    tail = " | ALERT: fixed-model AUC %.3f < 0.60, fall back to fixed queue + Leitner" % a["auc"] if alert else ""
    if ok:
        c = bt["coefficients"]
        return "switch", ("switch to refit: coefficients intercept %.2f, sida_miss %+.2f, own_wrong %+.2f, own_right %+.2f"
                          % (c["intercept"], c["sida_miss"], c["own_wrong"], c["own_right"])) + tail
    return "keep", "keep fixed model" + tail


def analyse(db, today=None, chapters=None):
    ev = load_events(db)
    chapters = bank_chapters() if chapters is None else chapters
    rows, ch40 = build_rows(ev, mock_list(db.get("tests"), mock_starts(db)), chapters)
    n_own = len(rows)
    logged = [r for r in rows if r["risk"] is not None]
    days = sorted({r["day"] for r in rows})
    last7 = set(days[-7:])
    rep = {"own_non_mock": n_own, "gate_n": GATE_N, "with_logged_risk": len(logged),
           "chapter_term": {"bank": bool(chapters), "need": CH_NEED, "chapters_at_need": ch40},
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


def selftest_chapter():
    """questionRisk parity: the chapter term starts at 40 own answers (review modes and SIDA left out, mocks in)."""
    t0 = datetime(2026, 10, 1, 12, tzinfo=timezone.utc).timestamp() * 1000
    chapters = {f"c{i}": 3 for i in range(80)}
    ev, rng = [], random.Random(7)
    for i in range(60):
        mode = "r" if i % 10 == 9 else ("x" if i % 10 == 4 else "p")
        ev.append(([f"c{i}", int(rng.random() < 0.6), 9000, 0, mode, t0 + i * 3 * 3600e3, "s"], "d"))
    ev.append((["c0", 0, 0, 0, "sd", t0 - 50 * DAY_MS, "SIDA-T-1"], "d"))   # SIDA: not a chapter answer
    ev.sort(key=lambda t: t[0][5])
    rows, ch40 = build_rows(ev, [], chapters)
    ok = True
    th = THETA_DEFAULT
    scored = [e for e, _ in ev if e[4] not in ("sd", "x")]
    for r, e in zip(rows, scored):   # recompute each row the way chapterRates + questionRisk do at that time
        prev = [x for x, _ in ev if x[5] < e[5] and x[4] != "sd" and x[4] not in REVIEW_MODES]
        N = sum(0.5 ** ((e[5] - x[5]) / DAY_MS / 21) for x in prev)
        W = sum(0.5 ** ((e[5] - x[5]) / DAY_MS / 21) for x in prev if not x[1])
        want = logit(min(0.95, max(0.01, (W + 40 * th) / (N + 40)))) - logit(th) if len(prev) >= 40 else 0.0
        ok &= abs(r["ch"] - want) < 1e-9
    on = sum(1 for r in rows if r["ch"] != 0.0)
    ok &= on > 0 and rows[0]["ch"] == 0.0 and ch40 == 1
    print(f"[{'PASS' if ok else 'FAIL'}] chapter term matches questionRisk ({on} of {len(rows)} rows past 40)")
    return ok


def selftest_decide():
    """The switch rule reads the last 7 days, not the whole backtest."""
    def bt(fa, ra, f7, r7, slope=1.0, days=18, n=1000):
        return {"days": days, "n": n, "fixed": {"log_loss": fa[0], "auc": fa[1], "last7": {"log_loss": f7[0], "auc": f7[1], "cal_slope": 1.0}},
                "refit": {"log_loss": ra[0], "auc": ra[1], "last7": {"log_loss": r7[0], "auc": r7[1], "cal_slope": slope}},
                "coefficients": {"intercept": -1.3, "sida_miss": 1.0, "own_wrong": 1.2, "own_right": -1.3}}
    whole_only = decide(600, bt((0.60, 0.65), (0.55, 0.70), (0.60, 0.65), (0.60, 0.65)))[0]
    last7_only = decide(600, bt((0.60, 0.65), (0.60, 0.65), (0.60, 0.65), (0.55, 0.70)))[0]
    bad_slope = decide(600, bt((0.60, 0.65), (0.60, 0.65), (0.60, 0.65), (0.55, 0.70), slope=1.4))[0]
    two_days = decide(600, bt((0.60, 0.65), (0.60, 0.65), (0.60, 0.65), (0.55, 0.70), days=2, n=241))[0]
    few = decide(600, bt((0.60, 0.65), (0.60, 0.65), (0.60, 0.65), (0.55, 0.70), days=9, n=500))[0]
    ok = (whole_only, last7_only, bad_slope, two_days, few) == ("keep", "switch", "keep", "wait", "wait")
    print(f"[{'PASS' if ok else 'FAIL'}] decide uses last 7 days: whole-only {whole_only}, last7-only {last7_only}, slope 1.4 {bad_slope}; "
          f"gate: 2 days/241 {two_days}, 9 days/500 {few}")
    return ok


def selftest_prior():
    """sidaPrior parity with js/model.js: merged SIDA-M-X, topic/school left out, 14-day weights, 1-mock floor."""
    now = datetime(2026, 12, 20, 12, tzinfo=timezone.utc).timestamp() * 1000
    ev = []
    for i in range(10):
        t = now - 100 * DAY_MS + i
        ev += [([f"q{i}-{k}", int(k >= (6 if i < 5 else 9)), 0, 0, "sd", t + k, f"SIDA-X{i}"], "d") for k in range(30)]
    ev += [([f"t{k}", 0, 0, 0, "sd", now - 99 * DAY_MS, "SIDA-T-A1"], "d") for k in range(30)]
    a, b = sida_prior(sida_mocks(ev), now)
    split = [([f"y{k}", int(k >= 2), 0, 0, "sd", now - 100 * DAY_MS + k, "SIDA-Y1"], "d") for k in range(26)]
    split += [([f"m{k}", 0, 0, 0, "sd", now - 100 * DAY_MS + 99, "SIDA-M-Y1"], "d") for k in range(4)]
    a2, b2 = sida_prior(sida_mocks(split), now)
    ok = abs(a - 7.5) < 1e-6 and abs(a + b - 30) < 1e-6 and abs(a2 - 6) < 1e-6 and sida_prior([], now) == SEPT_PRIOR
    print(f"[{'PASS' if ok else 'FAIL'}] SIDA prior as js/model.js: 10 old mocks a={a:.2f} b={b:.2f}; merged sheet a={a2:.2f}")
    return ok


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
    ok_all &= selftest_chapter()
    ok_all &= selftest_decide()
    ok_all &= selftest_prior()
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
