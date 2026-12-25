#!/usr/bin/env python3
"""Patente Revenge Round — local server. No dependencies.

    python3 server.py            # http://localhost:8765
    python3 server.py --port 9000

Serves the page and a tiny JSON API backed by SQLite (data/patente.db).
data/db.json is an export in the old shape (written every 10 minutes when something changed), kept for the
GitHub backup and for rollback. On the first start without patente.db, db.json is migrated into it.
Reachable from your phone on the same Wi-Fi at http://<this-mac's-ip>:8765
"""
import datetime, hashlib, json, os, re, sys, socket, sqlite3, threading, tempfile, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, "patente-web.html")
DATA = os.path.join(HERE, "data", "db.json")          # export / migration source
DB = os.path.join(HERE, "data", "patente.db")
EXPORT_EVERY = 600
LOCK = threading.Lock()
COLLECTIONS = ("cards", "tests", "chapters", "seen", "log", "prefs")
# chapters: chapter-drill results; seen: old answer log of the first Quiz tab (kept, no longer written)
# log: one document per day, "d-YYYY-MM-DD" = {day, sessions:{id:session}, events:[[qid,ok,ms,changed,mode,ts],...]}
# prefs: one document "me" (revision on/off, hidden suggestions, daily budget, exam date)
HEAVY = ("seen", "log")   # left out of /api/state; read from /api/seen and /api/log
MAX_BODY = 4 * 1024 * 1024   # a card with a screenshot is well under this

# The page is authored in the claude.ai artifact format (no <html>/<head>),
# so wrap it the same way the artifact viewer does.
SHELL_HEAD = ("<!doctype html><html lang='en'><head><meta charset='utf-8'>"
              "<meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'>"
              "<style>body{margin:0;font:14px system-ui,sans-serif;background:#F4F1EA}"
              "img{max-width:100%}[hidden]{display:none!important}</style></head><body>")
SHELL_TAIL = "</body></html>"


def load_json():
    if not os.path.exists(DATA):
        return {"version": 1, **{k: {} for k in COLLECTIONS}}
    with open(DATA, encoding="utf-8") as fh:
        d = json.load(fh)
    d.setdefault("version", 1)
    for k in COLLECTIONS:
        d.setdefault(k, {})
    return d


def save(state, path=None):
    """Write the whole state as JSON, atomically (the export and the rollback copy)."""
    path = path or DATA
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(state, fh, ensure_ascii=False, indent=1)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)      # atomic: a crash mid-write never corrupts the file
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


SCHEMA = """
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS docs(coll TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(coll, id));
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, day TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(n INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT NOT NULL, qid TEXT NOT NULL, ok INTEGER NOT NULL,
  ms REAL NOT NULL, changed INTEGER NOT NULL, mode TEXT NOT NULL, ts INTEGER NOT NULL, risk REAL);
CREATE INDEX IF NOT EXISTS events_sid ON events(sid);
CREATE INDEX IF NOT EXISTS events_qid ON events(qid);
CREATE INDEX IF NOT EXISTS sessions_day ON sessions(day);
"""
DOC_COLLS = tuple(k for k in COLLECTIONS if k != "log")


def connect(path):
    con = sqlite3.connect(path, check_same_thread=False, isolation_level=None)   # used only under LOCK
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=FULL")
    con.executescript(SCHEMA)
    return con


def num_out(x):
    return int(x) if isinstance(x, float) and x.is_integer() else x


def read_db(con):
    """The whole state, in the same shape db.json had."""
    st = {k: {} for k in COLLECTIONS}
    for k, v in con.execute("SELECT k, v FROM meta"):
        st[k] = v
    st.setdefault("version", 1)
    for coll, i, body in con.execute("SELECT coll, id, body FROM docs ORDER BY rowid"):
        st.setdefault(coll, {})[i] = json.loads(body)
    log = st["log"]
    for sid, day, body in con.execute("SELECT sid, day, body FROM sessions ORDER BY rowid"):
        doc = log.setdefault("d-" + day, {"id": "d-" + day, "day": day, "sessions": {}, "events": []})
        doc["sessions"][sid] = json.loads(body)
    days = {sid: "d-" + day for sid, day in con.execute("SELECT sid, day FROM sessions")}
    for sid, qid, ok, ms, ch, mode, ts, risk in con.execute(
            "SELECT sid, qid, ok, ms, changed, mode, ts, risk FROM events ORDER BY n"):
        e = [qid, ok, num_out(ms), ch, mode, ts, sid]
        if risk is not None:
            e.append(risk)
        log[days[sid]]["events"].append(e)
    return st


def write_session(con, day, sid, sess, events):
    con.execute("INSERT INTO sessions(sid, day, body) VALUES(?,?,?)", (sid, day, json.dumps(sess, ensure_ascii=False)))
    con.executemany("INSERT INTO events(sid, qid, ok, ms, changed, mode, ts, risk) VALUES(?,?,?,?,?,?,?,?)",
                    [(sid, e[0], e[1], e[2], e[3], e[4], e[5], e[7] if len(e) > 7 else None) for e in events])


def canon(st):
    return json.dumps({k: st.get(k) for k in ("version", "logVersion", *COLLECTIONS)}, sort_keys=True, ensure_ascii=False)


def migrate(src, path):
    """db.json -> SQLite in one go; the result must read back identical, or nothing is kept."""
    tmp = path + ".new"
    for f in (tmp, tmp + "-wal", tmp + "-shm"):
        if os.path.exists(f):
            os.unlink(f)
    con = connect(tmp)
    try:
        con.execute("BEGIN")
        for k in ("version", "logVersion"):
            if k in src:
                con.execute("INSERT INTO meta VALUES(?,?)", (k, src[k]))
        for coll in DOC_COLLS:
            for i, body in src[coll].items():
                con.execute("INSERT INTO docs VALUES(?,?,?)", (coll, i, json.dumps(body, ensure_ascii=False)))
        for doc in src["log"].values():
            by = {}
            for e in doc["events"]:
                by.setdefault(e[6], []).append(e)
            for sid, sess in doc["sessions"].items():
                con.execute("INSERT INTO sessions(sid, day, body) VALUES(?,?,?)", (sid, doc["day"], json.dumps(sess, ensure_ascii=False)))
            # events keep their order within the day
            con.executemany("INSERT INTO events(sid, qid, ok, ms, changed, mode, ts, risk) VALUES(?,?,?,?,?,?,?,?)",
                            [(e[6], e[0], e[1], e[2], e[3], e[4], e[5], e[7] if len(e) > 7 else None) for e in doc["events"]])
        con.execute("COMMIT")
        back = read_db(con)
        if canon(back) != canon(src):
            raise RuntimeError("migration check failed: the database does not read back the same as db.json")
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        con.close()
    except BaseException:
        con.close()
        for f in (tmp, tmp + "-wal", tmp + "-shm"):
            if os.path.exists(f):
                os.unlink(f)
        raise
    os.replace(tmp, path)
    return back


def open_store():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    if not os.path.exists(DB):
        src = load_json()
        n = sum(len(d["events"]) for d in src["log"].values())
        migrate(src, DB)
        if os.path.exists(DATA):
            save(src, DATA + ".pre-sqlite")
        print("  migrated db.json -> patente.db (%d cards, %d log days, %d answers)" % (len(src["cards"]), len(src["log"]), n))
    con = connect(DB)
    return con, read_db(con)


def commit(kind, doc_id, doc, bump="version"):
    """Write one changed document to the database first, then make it live (call under LOCK).

    If the write fails, memory still matches the database, so a retry is not mistaken for a duplicate."""
    v = STATE.get(bump, 0) + 1
    CON.execute("BEGIN")
    try:
        if doc is None:
            CON.execute("DELETE FROM docs WHERE coll=? AND id=?", (kind, doc_id))
        else:
            CON.execute("INSERT INTO docs VALUES(?,?,?) ON CONFLICT(coll, id) DO UPDATE SET body=excluded.body",
                        (kind, doc_id, json.dumps(doc, ensure_ascii=False)))
        CON.execute("INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (bump, v))
        CON.execute("COMMIT")
    except BaseException:
        CON.execute("ROLLBACK")
        raise
    coll = dict(STATE[kind])
    if doc is None:
        coll.pop(doc_id, None)
    else:
        coll[doc_id] = doc
    STATE[kind] = coll
    STATE[bump] = v
    DIRTY.set()
    return v


def export(force=False):
    """db.json in the old shape, for the GitHub backup and rollback."""
    if not (force or DIRTY.is_set()):
        return False
    with LOCK:
        DIRTY.clear()
        snap = {k: (dict(v) if isinstance(v, dict) else v) for k, v in STATE.items()}
    try:
        save(snap, DATA)
    except BaseException:
        DIRTY.set()
        raise
    return True


def exporter():
    while True:
        time.sleep(EXPORT_EVERY)
        try:
            export()
        except Exception as e:
            sys.stderr.write("export failed: %s\n" % e)


DIRTY = threading.Event()
CON = STATE = None


def start():
    global CON, STATE
    CON, STATE = open_store()
    export(force=True)


def snapshot(since=None, skip=()):
    with LOCK:
        lv = STATE.get("logVersion", 0)
        if since is not None and since == STATE["version"]:
            return {"version": STATE["version"], "logVersion": lv}
        out = {"version": STATE["version"], "logVersion": lv}
        for k in COLLECTIONS:
            if k not in skip:
                out[k] = list(STATE[k].values())
        return out


def upsert(kind, doc_id, body):
    with LOCK:
        body = dict(body); body["id"] = doc_id
        return commit(kind, doc_id, body)


def remove(kind, doc_id):
    with LOCK:
        if doc_id not in STATE[kind]:
            return False
        commit(kind, doc_id, None)
        return True


def merge_prefs(doc_id, patch):
    """Settings change key by key, so two devices never wipe each other's tags or hidden suggestions.

    A map value (tags, hidden, revised) is merged key by key, and null removes that key;
    null at the top removes the setting; anything else replaces it."""
    if not isinstance(patch, dict):
        return 400, {"error": "prefs patch must be an object"}
    with LOCK:
        cur = dict(STATE["prefs"].get(doc_id) or {"id": doc_id})
        for k, v in patch.items():
            if k == "id":
                continue
            if v is None:
                cur.pop(k, None)
            elif isinstance(v, dict) and isinstance(cur.get(k), dict):
                m = dict(cur[k])
                for kk, vv in v.items():
                    if vv is None:
                        m.pop(kk, None)
                    else:
                        m[kk] = vv
                cur[k] = m
            else:
                cur[k] = v
        return 200, {"version": commit("prefs", doc_id, cur), "prefs": cur}


DAY = re.compile(r"\d{4}-\d{2}-\d{2}")


def append_log(body):
    """Add one study session and its answers to the day's log document.

    The page sends a session once, at its end, and again if the reply was lost:
    a session id already in the log is not added twice. Two devices never overwrite
    each other's answers, because the merge happens here under the lock.
    """
    if not isinstance(body, dict):
        return 400, {"error": "batch must be an object"}
    sess, events = body.get("session"), body.get("events") or []
    day = str(body.get("day") or "")
    if not isinstance(sess, dict) or not sess.get("id") or not DAY.fullmatch(day) or not isinstance(events, list):
        return 400, {"error": "need day (YYYY-MM-DD), session.id and an events list"}
    try:
        datetime.date.fromisoformat(day)
    except ValueError:
        return 400, {"error": "day is not a real date"}
    num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and x == x
    for e in events:
        if not (isinstance(e, list) and len(e) >= 6 and isinstance(e[0], str) and 0 < len(e[0]) <= 40
                and e[1] in (0, 1) and num(e[2]) and e[2] >= 0 and e[3] in (0, 1, 2)
                and isinstance(e[4], str) and len(e[4]) <= 4 and num(e[5]) and e[5] > 0):
            return 400, {"error": "an event is [qid, ok 0/1, ms, changed 0/1/2, mode, ts]: %s" % json.dumps(e)[:120]}
        if len(e) > 6 and e[6] is not None and not (num(e[6]) and 0 <= e[6] <= 1):
            return 400, {"error": "the 7th field of an event is a risk between 0 and 1: %s" % json.dumps(e)[:120]}
    if not num(sess.get("activeMs", 0)):
        return 400, {"error": "session.activeMs must be a number"}
    with LOCK:
        doc_id = "d-" + day
        old = STATE["log"].get(doc_id) or {"id": doc_id, "day": day, "sessions": {}, "events": []}
        sid = str(sess["id"])[:80]
        if sid in old.get("sessions", {}):
            return 200, {"logVersion": STATE.get("logVersion", 0), "dup": True}
        if CON.execute("SELECT 1 FROM sessions WHERE sid=?", (sid,)).fetchone():
            return 200, {"logVersion": STATE.get("logVersion", 0), "dup": True}
        # the 7th field ties an answer to its session; an optional risk the page predicted comes 8th
        evs = [e[:6] + [sid] + ([e[6]] if len(e) > 6 and e[6] is not None else []) for e in events]
        s_body = dict(sess, id=sid, n=len(events))
        v = STATE.get("logVersion", 0) + 1   # a separate version: a new answer must not make every device download the deck again
        CON.execute("BEGIN")
        try:
            write_session(CON, day, sid, s_body, evs)
            CON.execute("INSERT INTO meta VALUES('logVersion',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (v,))
            CON.execute("COMMIT")
        except BaseException:
            CON.execute("ROLLBACK")
            raise
        doc = dict(old, sessions=dict(old.get("sessions", {})), events=list(old.get("events", [])))
        doc["sessions"][sid] = s_body
        doc["events"].extend(evs)
        coll = dict(STATE["log"]); coll[doc_id] = doc
        STATE["log"] = coll; STATE["logVersion"] = v
        DIRTY.set()
        return 200, {"logVersion": v, "dup": False}


FIT = os.path.join(HERE, "tools", "fitcheck.py")
FIT_LOCK = threading.Lock()   # one analysis at a time; never held together with LOCK
FIT_CACHE = {"key": None, "out": None, "err": None, "err_at": 0.0}
FIT_ERR_TTL = 30.0   # seconds a failure is served from cache before the analysis is tried again


class FitMissing(RuntimeError):
    pass


def load_fitcheck():
    """tools/fitcheck.py as a module, loaded by path; no .pyc is written (the app folder may be read-only)."""
    mod = sys.modules.get("patente_fitcheck")
    if mod is None:
        import importlib.util
        sys.dont_write_bytecode = True
        spec = importlib.util.spec_from_file_location("patente_fitcheck", FIT)
        if spec is None or spec.loader is None or not os.path.exists(FIT):
            raise FitMissing("tools/fitcheck.py not found")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        sys.modules["patente_fitcheck"] = mod
    return mod


def fit_stats():
    """GET /api/stats/fit -> (status, body): the fit gate of tools/fitcheck.py on the live answer log.

    Only the log and the tests feed the result, so the cache key is (logVersion, hash of tests); prefs or card
    saves do not trigger a recompute. The log and tests are copied by reference under LOCK (writes replace those
    dicts and lists, never change them in place), so the analysis runs outside the lock on a snapshot that cannot
    move. A failure is 503 {"error", "reason"} (reason "missing_tool" or "failed"), kept for FIT_ERR_TTL seconds
    per key so a broken setup is not re-run on every visit. Never raises."""
    key = None
    try:
        with LOCK:
            tests = STATE["tests"]
            snap = {"log": STATE["log"], "tests": tests}
            version, lv = STATE.get("version", 0), STATE.get("logVersion", 0)
        th = hashlib.sha1(json.dumps(tests, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:12]
        key = (lv, th)
        with FIT_LOCK:
            if FIT_CACHE["key"] == key:
                if FIT_CACHE["err"] is not None and time.time() - FIT_CACHE["err_at"] < FIT_ERR_TTL:
                    return 503, dict(FIT_CACHE["err"], cached=True)
                if FIT_CACHE["out"] is not None:
                    return 200, dict(FIT_CACHE["out"], version=version, cached=True)
            t = time.time()
            rep = load_fitcheck().analyse(snap)
            out = dict(rep, logVersion=lv, testsHash=th, computed_ms=round((time.time() - t) * 1000, 1))
            json.dumps(out, allow_nan=False)   # fail here, not half-way through the reply
            FIT_CACHE.update(key=key, out=out, err=None)
            return 200, dict(out, version=version, cached=False)
    except Exception as e:
        missing = isinstance(e, FitMissing)
        err = {"error": "fit check failed: %s: %s" % (type(e).__name__, e), "reason": "missing_tool" if missing else "failed"}
        with FIT_LOCK:
            FIT_CACHE.update(key=key, out=None, err=err, err_at=time.time())
        return 503, dict(err, cached=False)


class Handler(BaseHTTPRequestHandler):
    server_version = "patente/1"

    def _json(self, code, obj):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _html(self, body):
        raw = (SHELL_HEAD + body + SHELL_TAIL).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _file(self, path, ctype, revalidate=False):
        # read-only files of the question bank; the caller has already matched the name against a strict pattern
        try:
            st = os.stat(path)
            etag = '"%x-%x"' % (int(st.st_mtime), st.st_size)
            if revalidate and self.headers.get("If-None-Match") == etag:
                self.send_response(304)
                self.send_header("ETag", etag)
                self.end_headers()
                return
            with open(path, "rb") as fh:
                raw = fh.read()
        except OSError:
            return self._json(404, {"error": "not found"})
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("ETag", etag)
        self.send_header("Cache-Control", "no-cache" if revalidate else "public, max-age=86400")
        self.end_headers()
        self.wfile.write(raw)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n < 0 or n > MAX_BODY:
            raise ValueError("body too large or bad length")
        return json.loads(self.rfile.read(n).decode("utf-8")) if n else {}

    def do_GET(self):
        u = urlparse(self.path); p = u.path.rstrip("/") or "/"
        if p in ("/", "/index.html"):
            with open(PAGE, encoding="utf-8") as fh:
                return self._html(fh.read())
        if p == "/api/state":
            q = parse_qs(u.query); since = q.get("since", [None])[0]
            try: since = int(since) if since is not None else None
            except ValueError: since = None
            return self._json(200, snapshot(since, skip=HEAVY))
        if p == "/api/log":
            q = parse_qs(u.query); since = q.get("since", [""])[0]
            with LOCK:
                docs = [d for d in STATE["log"].values() if str(d.get("day", "")) >= since]
            return self._json(200, sorted(docs, key=lambda d: d.get("day", "")))
        for k in COLLECTIONS:
            if p == "/api/" + k:
                with LOCK:
                    return self._json(200, list(STATE[k].values()))
        if p == "/api/stats/fit":
            return self._json(*fit_stats())
        if p == "/health":     return self._json(200, {"ok": True, "version": STATE["version"], "store": "sqlite"})
        if p == "/api/export":
            try:
                export(force=True)
            except Exception as e:
                return self._json(500, {"error": "export failed: %s" % e})
            return self._json(200, {"ok": True, "file": "data/db.json"})
        if p in ("/bank/quiz.json", "/bank/notes.json", "/bank/en.json", "/bank/gloss.json", "/bank/why.json", "/bank/difficulty.json"):   # revalidated: a rebuilt bank shows up at once
            return self._file(os.path.join(HERE, "bank", p.rsplit("/", 1)[1]), "application/json; charset=utf-8", revalidate=True)
        m = re.fullmatch(r"/(js|css)/([a-z0-9-]{1,40})\.(js|css)", p)
        if m and m.group(1) == m.group(3):   # the page's own scripts and styles, checked on every load so a release shows at once
            return self._file(os.path.join(HERE, m.group(1), m.group(2) + "." + m.group(3)),
                              ("text/javascript" if m.group(1) == "js" else "text/css") + "; charset=utf-8", revalidate=True)
        m = re.fullmatch(r"/bank/img/(\d{1,5})\.png", p)
        if m:
            return self._file(os.path.join(HERE, "bank", "img", m.group(1) + ".png"), "image/png")
        self._json(404, {"error": "not found"})

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        m = re.fullmatch(r"/api/prefs/([\w-]{1,40})", path)
        if path == "/api/log" or m:
            try:
                body = self._body()
            except Exception as e:
                return self._json(400, {"error": "bad body: %s" % e})
            try:
                code, out = append_log(body) if not m else merge_prefs(m.group(1), body)
            except Exception as e:       # the disk, not the request: the page keeps the batch and retries
                return self._json(500, {"error": "not saved: %s" % e})
            return self._json(code, out)
        self._json(404, {"error": "not found"})

    def do_PUT(self):
        parts = self.path.split("?")[0].strip("/").split("/")
        if len(parts) == 3 and parts[0] == "api" and parts[1] in COLLECTIONS and parts[1] != "log":   # the log only grows, by POST
            try:
                body = self._body()
            except Exception as e:
                return self._json(400, {"error": "bad json: %s" % e})
            if not isinstance(body, dict):
                return self._json(400, {"error": "document must be an object"})
            try:
                return self._json(200, {"version": upsert(parts[1], unquote(parts[2]), body)})
            except Exception as e:
                return self._json(500, {"error": "not saved: %s" % e})
        self._json(404, {"error": "not found"})

    def do_DELETE(self):
        parts = self.path.split("?")[0].strip("/").split("/")
        if len(parts) == 3 and parts[0] == "api" and parts[1] in COLLECTIONS and parts[1] != "log":
            return self._json(200, {"deleted": remove(parts[1], unquote(parts[2]))})
        self._json(404, {"error": "not found"})

    def log_message(self, fmt, *args):   # keep the terminal quiet except for errors
        if args and str(args[1]).startswith(("4", "5")):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]; s.close(); return ip
    except Exception:
        return None


if __name__ == "__main__":
    port = 8765
    if "--port" in sys.argv:
        port = int(sys.argv[sys.argv.index("--port") + 1])
    start()
    threading.Thread(target=exporter, daemon=True).start()
    srv = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    ip = lan_ip()
    print("Patente Revenge Round")
    print("  this computer : http://localhost:%d" % port)
    if ip: print("  phone (same Wi-Fi): http://%s:%d" % (ip, port))
    print("  data          : %s   (%d cards, %d tests, %d chapter results, %d log days)" % (DB, len(STATE["cards"]), len(STATE["tests"]), len(STATE["chapters"]), len(STATE["log"])))
    print("  stop with Ctrl-C")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
    finally:
        export()
