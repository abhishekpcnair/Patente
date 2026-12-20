#!/usr/bin/env python3
"""Patente Revenge Round — local server. No dependencies.

    python3 server.py            # http://localhost:8765
    python3 server.py --port 9000

Serves the page and a tiny JSON API backed by data/db.json.
Reachable from your phone on the same Wi-Fi at http://<this-mac's-ip>:8765
"""
import datetime, json, os, re, sys, socket, threading, tempfile
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, "patente-web.html")
DATA = os.path.join(HERE, "data", "db.json")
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


def load():
    if not os.path.exists(DATA):
        return {"version": 1, **{k: {} for k in COLLECTIONS}}
    with open(DATA, encoding="utf-8") as fh:
        d = json.load(fh)
    d.setdefault("version", 1)
    for k in COLLECTIONS:
        d.setdefault(k, {})
    return d


def save(state):
    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(DATA), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(state, fh, ensure_ascii=False, indent=1)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, DATA)      # atomic: a crash mid-write never corrupts db.json
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def commit(kind, coll, bump="version"):
    """Write a changed collection to disk first, then make it live (call under LOCK).

    If the write fails, memory still matches the file, so a retry is not mistaken for a duplicate."""
    new = dict(STATE)
    new[kind] = coll
    new[bump] = STATE.get(bump, 0) + 1
    save(new)
    STATE[kind] = coll
    STATE[bump] = new[bump]
    return new[bump]


STATE = load()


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
        coll = dict(STATE[kind]); coll[doc_id] = body
        return commit(kind, coll)


def remove(kind, doc_id):
    with LOCK:
        if doc_id not in STATE[kind]:
            return False
        coll = dict(STATE[kind]); coll.pop(doc_id)
        commit(kind, coll)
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
        coll = dict(STATE["prefs"]); coll[doc_id] = cur
        return 200, {"version": commit("prefs", coll), "prefs": cur}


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
    if not num(sess.get("activeMs", 0)):
        return 400, {"error": "session.activeMs must be a number"}
    with LOCK:
        doc_id = "d-" + day
        old = STATE["log"].get(doc_id) or {"id": doc_id, "day": day, "sessions": {}, "events": []}
        sid = str(sess["id"])[:80]
        if sid in old.get("sessions", {}):
            return 200, {"logVersion": STATE.get("logVersion", 0), "dup": True}
        doc = dict(old, sessions=dict(old.get("sessions", {})), events=list(old.get("events", [])))
        doc["sessions"][sid] = dict(sess, id=sid, n=len(events))
        doc["events"].extend([e[:6] + [sid] for e in events])   # the 7th field ties an answer to its session
        coll = dict(STATE["log"]); coll[doc_id] = doc
        # a separate version: a new answer must not make every device download the deck again
        return 200, {"logVersion": commit("log", coll, bump="logVersion"), "dup": False}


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
        if p == "/health":     return self._json(200, {"ok": True, "version": STATE["version"]})
        if p in ("/bank/quiz.json", "/bank/notes.json", "/bank/en.json", "/bank/gloss.json", "/bank/why.json"):   # revalidated: a rebuilt bank shows up at once
            return self._file(os.path.join(HERE, "bank", p.rsplit("/", 1)[1]), "application/json; charset=utf-8", revalidate=True)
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
    srv = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    ip = lan_ip()
    print("Patente Revenge Round")
    print("  this computer : http://localhost:%d" % port)
    if ip: print("  phone (same Wi-Fi): http://%s:%d" % (ip, port))
    print("  data          : %s   (%d cards, %d tests, %d chapter results, %d log days)" % (DATA, len(STATE["cards"]), len(STATE["tests"]), len(STATE["chapters"]), len(STATE["log"])))
    print("  stop with Ctrl-C")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
