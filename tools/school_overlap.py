"""Why do questions seen on a SIDA school sheet go wrong so often in SIDA mocks?

Checks whether it is an import artefact (wrong bank match, answer polarity) or a real effect
(school sheets built from questions already missed).
Usage: python tools/school_overlap.py <db.json> [new.tsv] [parsed.json]
parsed.json rows: [S<i>, sheet name, "k-00" (topic) | "auto" (school), token...], token = 7-digit hash of the
normalized SIDA statement + a/b/c/d/n (VC/VE/FC/FE/not answered). sida-mocks.tsv (mock texts) is read
from the folder above parsed.json when present.
"""
import collections, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = {"a": "VC", "b": "VE", "c": "FC", "d": "FE", "n": "NN"}


def norm(t):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", t.lower()))


def h(s):  # the hash SIDA tokens were built with (see build step of the 21/12 import)
    x = 5381
    for ch in s:
        x = ((x * 33) & 0xFFFFFFFF) ^ ord(ch)
    return str(x % 10000000)


def pct(a, b):
    return f"{a}/{b} = {100 * a / b:.0f}%" if b else f"{a}/0"


def kind(sid):
    return "school" if sid.startswith("SIDA-S-") else "topic" if sid.startswith("SIDA-T-") else "mock"


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    db = json.load(open(sys.argv[1], encoding="utf-8"))
    tsv = sys.argv[2] if len(sys.argv) > 2 else None
    parsed = json.load(open(sys.argv[3], encoding="utf-8")) if len(sys.argv) > 3 else None
    bank = json.load(open(os.path.join(ROOT, "bank", "quiz.json"), encoding="utf-8"))
    chap = [c["name"] for c in bank["chapters"]]
    Q = {q[5]: q for q in bank["q"]}
    byN = collections.defaultdict(list)    # normalized text -> qids (any answer)
    byNT = collections.defaultdict(list)   # (normalized text, answer) -> qids
    byH = collections.defaultdict(list)    # (hash, answer) -> qids
    for q in bank["q"]:
        n = norm(q[1])
        byN[n].append(q[5]); byNT[(n, bool(q[2]))].append(q[5]); byH[(h(n), bool(q[2]))].append(q[5])

    # SIDA answers per qid: list of (kind, session, ok, ts)
    ans = collections.defaultdict(list)
    for day in db["log"].values():
        for e in day.get("events", []):
            if len(e) > 6 and e[4] == "sd":
                ans[e[0]].append((kind(e[6]), e[6], e[1], e[5]))

    # original SIDA data, if given
    tokens = {}   # sheet name -> tokens (school + topic)
    if parsed:
        for s in parsed["sh"]:
            if s[3] != "gone":
                tokens[("S-" if s[2] == "auto" else "T-") + s[1]] = s[3:]
    mock_rows = collections.defaultdict(list)  # sheet -> [(code, text)]
    mp = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(sys.argv[3]))), "sida-mocks.tsv") if parsed else None
    if mp and os.path.exists(mp):
        for line in open(mp, encoding="utf-8").read().split("\n"):
            if line.strip():
                a, b, c = line.split("\t", 2); mock_rows[a].append((b, c))
    tsv_codes = collections.defaultdict(list)  # (sheet, qid) -> codes in new.tsv
    if tsv:
        for line in open(tsv, encoding="utf-8").read().split("\n"):
            if line.strip():
                a, b, c = line.split("\t", 2)
                if c.startswith("#"):
                    tsv_codes[(a, c[1:])].append(b)

    def school_orig(sheet, qid):
        q = Q[qid]; hh = h(norm(q[1]))
        toks = [t for t in tokens.get(sheet, []) if t[:-1] == hh]
        return toks

    def mock_orig(sheet, qid):
        n = norm(Q[qid][1])
        return [(b, c) for b, c in mock_rows.get(sheet, []) if norm(c) == n]

    overlap = [qid for qid, a in ans.items() if {k for k, *_ in a} >= {"school", "mock"}]
    overlap.sort(key=lambda x: (-sum(1 for k, s, ok, t in ans[x] if k == "mock" and not ok), x))
    print(f"Overlap questions (school sheet + mock): {len(overlap)}\n")
    flags = collections.Counter()
    for qid in overlap[:20]:
        q = Q[qid]
        same = byN[norm(q[1])]
        print(f"{qid}  [{chap[q[0]]}]  fig {q[3] or '-'}  answer {'V' if q[2] else 'F'}"
              + (f"  (text shared by {len(same)} bank q: {', '.join(x + '/fig' + str(Q[x][3]) + '/' + 'FV'[Q[x][2]] for x in same)})" if len(same) > 1 else ""))
        print(f"   {q[1][:150]}")
        for k, sid, ok, ts in sorted(ans[qid], key=lambda r: r[3]):
            if k == "topic":
                continue
            sheet = sid[5:]
            line = f"   {k:6} {sid:16} {'right' if ok else 'WRONG'}"
            if k == "school" and parsed:
                toks = school_orig(sheet, qid)
                codes = [CODE[t[-1]] for t in toks]
                line += f"  SIDA token {','.join(toks) or 'NOT FOUND'} -> {','.join(codes)}"
                if not toks or any((c[1] == "C") != bool(ok) for c in codes):
                    line += "  <-- MISMATCH"
            if k == "mock" and mock_rows:
                rows = mock_orig(sheet.replace("M-", ""), qid)
                line += f"  SIDA row {','.join(b for b, _ in rows) or 'text NOT FOUND'}"
                if not rows:
                    line += "  <-- MISMATCH (fuzzy/figure match)"
            print(line)
        print()

    # ---------- summary ----------
    print("=" * 70, "\nSUMMARY")

    def stats(sel, label):
        mk = [ok for qid in sel for k, s, ok, t in ans[qid] if k == "mock"]
        print(f"  {label:42} questions {len(sel):5}  mock answers wrong {pct(mk.count(0), len(mk))}")

    school = {qid for qid, a in ans.items() if any(k == "school" for k, *_ in a)}
    topic = {qid for qid, a in ans.items() if any(k == "topic" for k, *_ in a)}
    mock = {qid for qid, a in ans.items() if any(k == "mock" for k, *_ in a)}
    print("\n1. Mock wrong rate by group")
    stats(school & mock, "school + mock")
    stats((topic & mock) - school, "topic + mock (not school)")
    stats(mock - school - topic, "mock only")
    sw = {qid for qid in school & mock if any(k == "school" and not ok for k, s, ok, t in ans[qid])}
    stats(sw, "  school sheet answered WRONG")
    stats((school & mock) - sw, "  school sheet answered right")

    print("\n2. Selection: are school sheets made of mock mistakes?")
    nb = len(bank["q"])
    print(f"  bank questions seen in a mock: {pct(len(mock), nb)} (chance a random question was in a mock)")
    print(f"  school-sheet questions seen in a mock: {pct(len(school & mock), len(school))}")
    print(f"  topic-sheet questions seen in a mock:  {pct(len(topic & mock), len(topic))}")
    mw = {qid for qid in mock if any(k == "mock" and not ok for k, s, ok, t in ans[qid])}
    print(f"  questions wrong in some mock: {len(mw)}; of those on a school sheet: {pct(len(mw & school), len(mw))}")
    print(f"  questions right in every mock: {len(mock - mw)}; of those on a school sheet: {pct(len((mock - mw) & school), len(mock - mw))}")
    sch_ans = [ok for qid in school for k, s, ok, t in ans[qid] if k == "school"]
    print(f"  school-sheet answers wrong overall: {pct(sch_ans.count(0), len(sch_ans))}")
    dates = sorted({s for qid in school for k, s, ok, t in ans[qid] if k == "school"})
    sd = {t // 86400000 for qid in school for k, s, ok, t in ans[qid] if k == "school"}
    print(f"  school sheets: {len(dates)}, distinct import days {len(sd)} (one day = date unknown, order vs mocks untestable)")

    print("\n3. Import artefact checks")
    ov = school & mock
    shared = [x for x in ov if len(byN[norm(Q[x][1])]) > 1]
    shared_fig = [x for x in ov if len({Q[y][3] for y in byN[norm(Q[x][1])]}) > 1]
    amb = [x for x in ov if len(byNT[(norm(Q[x][1]), bool(Q[x][2]))]) > 1]
    print(f"  overlap with a figure: {pct(sum(1 for x in ov if Q[x][3]), len(ov))}"
          f"  (all mock-only: {pct(sum(1 for x in mock - school - topic if Q[x][3]), len(mock - school - topic))})")
    print(f"  overlap whose text is shared by another bank q: {pct(len(shared), len(ov))}")
    print(f"     ... with a different figure: {pct(len(shared_fig), len(ov))}")
    print(f"     ... with the same answer too (match could pick the wrong one): {pct(len(amb), len(ov))}")
    stats(shared_fig, "overlap, text shared w/ other figure")
    stats([x for x in ov if x not in shared_fig], "overlap, text unique to its figure")
    if parsed:
        n_sch = bad_pol = nf = 0
        for qid in ov:
            for k, sid, ok, ts in ans[qid]:
                if k != "school":
                    continue
                n_sch += 1
                toks = school_orig(sid[5:], qid)
                if not toks:
                    nf += 1
                elif all((CODE[t[-1]][1] == "C") != bool(ok) for t in toks):
                    bad_pol += 1
        print(f"  school rows: SIDA hash not found {pct(nf, n_sch)}, outcome differs from SIDA code {pct(bad_pol, n_sch)}")
        coll = sum(1 for k, v in byH.items() if len({norm(Q[x][1]) for x in v}) > 1)
        print(f"  hash collisions between different bank texts: {coll}")
    if mock_rows:
        n_m = nf = 0
        for qid in ov:
            for k, sid, ok, ts in ans[qid]:
                if k == "mock":
                    n_m += 1; nf += not mock_orig(sid[5:].replace("M-", ""), qid)
        print(f"  mock rows whose SIDA text != bank text: {pct(nf, n_m)}")
        # polarity: mock code vs bank answer
        pol = tot = 0
        for qid in ov:
            for k, sid, ok, ts in ans[qid]:
                if k == "mock":
                    for b, c in mock_orig(sid[5:].replace("M-", ""), qid):
                        if b in ("VC", "VE", "FC", "FE"):
                            tot += 1; pol += ((b[0] == "V") == (b[1] == "C")) != bool(Q[qid][2])
        print(f"  mock rows where SIDA code implies the other answer than the bank: {pct(pol, tot)}")


if __name__ == "__main__":
    main()
