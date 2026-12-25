#!/usr/bin/env python3
"""Server check: the SQLite server must answer exactly like the old JSON one, keep every write, and export db.json.

    python3 tools/servertest.py <copy of a db.json> [old-server.py]

Runs both servers in throw-away folders on ports 8791/8792; never touches the real data.
"""
import json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
OLD = sys.argv[2] if len(sys.argv) > 2 else None
fails = []


def check(name, ok):
    print(("ok   " if ok else "FAIL ") + name, flush=True)
    if not ok:
        fails.append(name)


def serve(server_py, port, db_json, tools=True):
    d = tempfile.mkdtemp(prefix="patente-st-")
    shutil.copy(server_py, os.path.join(d, "server.py"))
    if tools:   # /api/stats/fit loads tools/fitcheck.py next to server.py
        os.makedirs(os.path.join(d, "tools"))
        shutil.copy(os.path.join(HERE, "tools", "fitcheck.py"), os.path.join(d, "tools"))
        os.makedirs(os.path.join(d, "bank"))   # qid -> chapter for the chapter term
        shutil.copy(os.path.join(HERE, "bank", "quiz.json"), os.path.join(d, "bank"))
    shutil.copy(os.path.join(HERE, "patente-web.html"), d)
    os.makedirs(os.path.join(d, "data"))
    shutil.copy(db_json, os.path.join(d, "data", "db.json"))
    p = subprocess.Popen([sys.executable, "-u", "server.py", "--port", str(port)], cwd=d, stdout=open(os.path.join(d, "out.txt"), "ab"), stderr=subprocess.STDOUT)
    for _ in range(100):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/health" % port, timeout=1); break
        except Exception:
            time.sleep(0.1)
    return p, d


def call(port, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data, {"Content-Type": "application/json"}, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as f:
            return f.status, json.loads(f.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def stop(p):
    p.terminate()
    try:
        p.wait(5)
    except subprocess.TimeoutExpired:
        p.kill()


NEW_PORT, OLD_PORT = 8791, 8792
new, nd = serve(os.path.join(HERE, "server.py"), NEW_PORT, SRC)
src = json.load(open(SRC, encoding="utf-8"))
check("migrated: patente.db made, db.json.pre-sqlite kept",
      os.path.exists(os.path.join(nd, "data", "patente.db")) and os.path.exists(os.path.join(nd, "data", "db.json.pre-sqlite")))
check("health says sqlite", call(NEW_PORT, "GET", "/health")[1].get("store") == "sqlite")

if OLD:
    old, od = serve(OLD, OLD_PORT, SRC)
    for path in ("/api/state", "/api/log", "/api/log?since=2026-09-01", "/api/cards", "/api/tests", "/api/prefs", "/api/chapters"):
        a, b = call(NEW_PORT, "GET", path)[1], call(OLD_PORT, "GET", path)[1]
        check("same answer as the JSON server: " + path, json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True))
    batch = {"day": "2026-12-22", "session": {"id": "st-1", "start": 1, "end": 2, "activeMs": 1000, "mode": "s"},
             "events": [[src["log"][next(iter(src["log"]))]["events"][0][0], 1, 1200, 0, "s", 1766400000000]]}
    a, b = call(NEW_PORT, "POST", "/api/log", batch), call(OLD_PORT, "POST", "/api/log", batch)
    check("same reply to a new session", a == b)
    a, b = call(NEW_PORT, "GET", "/api/log?since=2026-12-22")[1], call(OLD_PORT, "GET", "/api/log?since=2026-12-22")[1]
    check("same day document after it", json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True))
    pa = {"tags": {"x": 1}, "budget": 45}
    check("same prefs merge", call(NEW_PORT, "POST", "/api/prefs/me", pa) == call(OLD_PORT, "POST", "/api/prefs/me", pa))
    stop(old); shutil.rmtree(od, ignore_errors=True)

# duplicates, risk, validation
b2 = {"day": "2026-12-22", "session": {"id": "st-2", "activeMs": 5}, "events": [["abc123", 0, 900, 0, "s", 1766400001000, 0.42]]}
c1, r1 = call(NEW_PORT, "POST", "/api/log", b2)
c2, r2 = call(NEW_PORT, "POST", "/api/log", b2)
check("a session is stored once", c1 == 200 and not r1["dup"] and r2["dup"])
ev = [e for d in call(NEW_PORT, "GET", "/api/log?since=2026-12-22")[1] for e in d["events"] if e[6] == "st-2"]
check("risk kept as 8th field after the session id", ev == [["abc123", 0, 900, 0, "s", 1766400001000, "st-2", 0.42]])
check("a bad risk is refused", call(NEW_PORT, "POST", "/api/log", {"day": "2026-12-22", "session": {"id": "st-3"},
                                                                   "events": [["q", 0, 1, 0, "s", 5, 7]]})[0] == 400)

# concurrent writes: every session kept
def post(i):
    call(NEW_PORT, "POST", "/api/log", {"day": "2026-12-23", "session": {"id": "cc-%d" % i, "activeMs": 1},
                                        "events": [["q%d" % i, 1, 1, 0, "s", 1766500000000 + i]]})
ts = [threading.Thread(target=post, args=(i,)) for i in range(20)]
[t.start() for t in ts]; [t.join() for t in ts]
d = call(NEW_PORT, "GET", "/api/log?since=2026-12-23")[1]
check("20 parallel sessions all kept", len(d) == 1 and len(d[0]["sessions"]) == 20 and len(d[0]["events"]) == 20)

# /api/stats/fit: the fit gate on the live log, cached per (logVersion, tests)
def timed(path):
    t = time.time(); c, r = call(NEW_PORT, "GET", path); return c, r, time.time() - t

c, r, dt = timed("/api/stats/fit")
check("fit: answers 200 with a decision (%.2f s)" % dt, c == 200 and r.get("decision") in ("wait", "keep", "switch") and "error" not in r)
check("fit: has counts, log-loss, AUC, calibration, reliability",
      all(k in r for k in ("own_non_mock", "gate_n", "with_logged_risk", "logged_all", "logged_last7", "backtest", "decision_line"))
      and all(k in r["logged_all"] for k in ("n", "log_loss", "auc", "cal_slope", "cal_intercept", "reliability")))
check("fit: first call under 2 s", dt < 2)
c2, r2, dt2 = timed("/api/stats/fit")
check("fit: second call is cached and fast (%.3f s)" % dt2, c2 == 200 and r2.get("cached") is True and dt2 < 0.5
      and r2["decision"] == r["decision"] and r2["version"] == r["version"])
# 600 more own answers over 10 days: the gate opens and a backtest is returned
for k in range(10):
    call(NEW_PORT, "POST", "/api/log", {"day": "2026-12-%02d" % (24 + k // 4) if k < 8 else "2027-01-0%d" % (k - 7),
                                        "session": {"id": "fit-%d" % k, "activeMs": 1},
                                        "events": [["fq%d" % ((k * 60 + i) % 150), int((i * 7 + k) % 3 != 0), 9000, 0, "s",
                                                    1766600000000 + k * 86400000 + i * 60000, 0.3] for i in range(60)]})
c3, r3, dt3 = timed("/api/stats/fit")
check("fit: a new answer drops the cache", r3.get("cached") is False and r3.get("logVersion", 0) > r["logVersion"])
check("fit: backtest once there are 500 own answers (%d, %.2f s)" % (r3.get("own_non_mock", 0), dt3),
      r3.get("own_non_mock", 0) >= 500 and isinstance(r3.get("backtest"), dict) and (r3["decision"] in ("keep", "switch") or (r3["decision"] == "wait" and "backtest too short" in r3.get("decision_line", ""))) and dt3 < 2)
call(NEW_PORT, "POST", "/api/prefs/me", {"textSize": "large"})
c4, r4, _ = timed("/api/stats/fit")
check("fit: a prefs save keeps the cache", c4 == 200 and r4.get("cached") is True)
# 45 own answers in one chapter of the bank: the chapter term switches on, as in questionRisk
bank = json.load(open(os.path.join(HERE, "bank", "quiz.json"), encoding="utf-8"))["q"]
ch0 = [q[5] for q in bank if q[0] == 0][:45]
call(NEW_PORT, "POST", "/api/log", {"day": "2027-01-04", "session": {"id": "fit-ch", "activeMs": 1},
                                    "events": [[q, int(i % 4 != 0), 9000, 0, "p", 1767500000000 + i * 60000] for i, q in enumerate(ch0)]})
c5, r5, _ = timed("/api/stats/fit")
check("fit: a chapter with 40+ own answers turns the chapter term on",
      c5 == 200 and r5.get("chapter_term", {}).get("bank") is True and r5["chapter_term"].get("chapters_at_need", 0) >= 1)

# cards: put, delete
call(NEW_PORT, "PUT", "/api/cards/st-card", {"q": "test"})
check("card saved", any(c["id"] == "st-card" for c in call(NEW_PORT, "GET", "/api/cards")[1]))
check("card deleted", call(NEW_PORT, "DELETE", "/api/cards/st-card")[1]["deleted"])

# export equals the live state, and a restart reads the same back
state_before = {k: call(NEW_PORT, "GET", "/api/" + k)[1] for k in ("cards", "tests", "prefs", "log")}
check("export written on request", call(NEW_PORT, "GET", "/api/export")[1].get("ok"))
exp = json.load(open(os.path.join(nd, "data", "db.json"), encoding="utf-8"))
check("export holds every answer", sum(len(x["events"]) for x in exp["log"].values()) == sum(len(x["events"]) for x in state_before["log"]))
check("export keeps the old shape", set(exp) >= {"version", "logVersion", "cards", "tests", "chapters", "seen", "log", "prefs"})
stop(new)
pre = os.path.getmtime(os.path.join(nd, "data", "db.json.pre-sqlite"))
p = subprocess.Popen([sys.executable, "-u", "server.py", "--port", str(NEW_PORT)], cwd=nd, stdout=open(os.path.join(nd, "out2.txt"), "wb"), stderr=subprocess.STDOUT)
for _ in range(100):
    try:
        urllib.request.urlopen("http://127.0.0.1:%d/health" % NEW_PORT, timeout=1); break
    except Exception:
        time.sleep(0.1)
after = {k: call(NEW_PORT, "GET", "/api/" + k)[1] for k in ("cards", "tests", "prefs", "log")}
check("after a restart everything reads back the same", json.dumps(after, sort_keys=True) == json.dumps(state_before, sort_keys=True))
check("a restart does not migrate again", b"migrated" not in open(os.path.join(nd, "out2.txt"), "rb").read()
      and os.path.getmtime(os.path.join(nd, "data", "db.json.pre-sqlite")) == pre)
stop(p)
shutil.rmtree(nd, ignore_errors=True)

# error path: without tools/fitcheck.py the endpoint answers 503 with a reason, caches it, the server keeps working
ep, ed = serve(os.path.join(HERE, "server.py"), 8793, SRC, tools=False)
c, r = call(8793, "GET", "/api/stats/fit")
check("fit: a missing tool answers 503 {error, reason: missing_tool}",
      c == 503 and isinstance(r.get("error"), str) and r.get("reason") == "missing_tool" and "decision" not in r)
c, r = call(8793, "GET", "/api/stats/fit")
check("fit: the failure is cached, not re-run", c == 503 and r.get("cached") is True)
check("fit: the server still answers after the failure", call(8793, "GET", "/health")[0] == 200)
stop(ep); shutil.rmtree(ed, ignore_errors=True)
print("all ok" if not fails else "%d failed" % len(fails))
sys.exit(1 if fails else 0)
