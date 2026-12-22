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


def serve(server_py, port, db_json):
    d = tempfile.mkdtemp(prefix="patente-st-")
    shutil.copy(server_py, os.path.join(d, "server.py"))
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
print("all ok" if not fails else "%d failed" % len(fails))
sys.exit(1 if fails else 0)
