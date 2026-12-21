"""Import SIDA mock results (TSV: sheet id, answer code, statement) into the coach log.

Answer codes: VC/FC = answered true/false and right, VE/FE = wrong, NN = not answered.
Each sheet becomes one session "SIDA-<sheet>" on its date from --dates (JSON {sheet: "YYYY-MM-DD"}), else on --day;
the server ignores a session id it already has.
A statement may be given as "#<qid>" when it was already matched (e.g. by its figure number).
Statements whose wording and answer fit more than one bank question are skipped.
Usage: python tools/import_sida.py results.tsv --api http://127.0.0.1:8765 --day 2026-09-05 [--dates dates.json] [--dry]
"""
import argparse, collections, datetime, json, re, sys, unicodedata, urllib.request

def norm(t):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", t.lower()))

ap = argparse.ArgumentParser()
ap.add_argument("tsv"); ap.add_argument("--api", required=True); ap.add_argument("--day", required=True)
ap.add_argument("--dates");ap.add_argument("--bank", default="bank/quiz.json"); ap.add_argument("--dry", action="store_true")
a = ap.parse_args()
datetime.date.fromisoformat(a.day)
bank = json.load(open(a.bank, encoding="utf-8"))
byid = {q[5]: bool(q[2]) for q in bank["q"]}
idx = collections.defaultdict(list)
for q in bank["q"]:
    idx[(norm(q[1]), bool(q[2]))].append(q[5])
sheets = collections.OrderedDict()
for line in open(a.tsv, encoding="utf-8").read().split("\n"):
    if line.strip():
        sid, code, text = line.split("\t", 2)
        sheets.setdefault(sid, []).append((code, text))
dates = json.load(open(a.dates, encoding="utf-8")) if a.dates else {}
stats = collections.Counter()
for n, (sid, rows) in enumerate(sheets.items()):
    day = dates.get(sid, a.day); datetime.date.fromisoformat(day)
    noon = int(datetime.datetime.fromisoformat(day + "T12:00:00").timestamp() * 1000)
    events = []
    for k, (code, text) in enumerate(rows):
        if len(code) != 2 or code[0] not in "VF" or code[1] not in "CE":
            stats["not answered"] += 1; continue
        ok = code[1] == "C"
        truth = (code[0] == "V") == ok
        qids = sorted(set(idx.get((norm(text), truth), [])))
        if text.startswith("#"):
            qids = [text[1:]] if byid.get(text[1:]) == truth else []
        if len(qids) != 1:
            stats["no match" if not qids else "ambiguous"] += 1; continue
        stats["imported"] += 1; stats["wrong"] += not ok
        # ms 0: no timing known, so it does not move the seconds-per-answer estimate
        events.append([qids[0], int(ok), 0, 0, "sd", noon + n * 60000 + k])
    if not events:
        continue
    body = {"day": day, "session": {"id": "SIDA-" + sid, "start": events[0][5], "end": events[-1][5],
            "activeMs": 20000 * len(events), "mode": "sd", "testId": sid, "source": "SIDA import", "estimated": True},
            "events": events}
    if a.dry:
        continue
    req = urllib.request.Request(a.api.rstrip("/") + "/api/log", json.dumps(body).encode(), {"Content-Type": "application/json"})
    r = json.load(urllib.request.urlopen(req))
    stats["sessions dup" if r.get("dup") else "sessions added"] += 1
print(json.dumps(stats))
