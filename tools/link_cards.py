#!/usr/bin/env python3
"""Link the deck's cards to questions in the bank, so old errors join the learning model.

    python3 tools/link_cards.py --db data/db.json                 # dry run on a file: counts only
    python3 tools/link_cards.py --db /tmp/copy/db.json --write    # write into that file (server stopped)
    python3 tools/link_cards.py --api http://localhost:8799       # dry run against a running server
    python3 tools/link_cards.py --api http://localhost:8799 --write

On the lab, use --api against the live server after a backup of db.json: never edit
data/db.json in git, the hourly job pushes the lab copy over it.

Each card gets:
  link  exact | figure | fuzzy | ambiguous | none
  qid   the bank question (exact, figure, fuzzy)
  ch    chapter index, sub subtopic index (-1 = not known)
  cand  up to 3 candidate qids when the text fits several questions (the page offers a picker)
No card is ever removed, and fields the card already has are kept.
"""
import argparse, json, os, re, sys, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qid import norm, BANK  # noqa: E402

WORD = re.compile(r"\w+", re.U)


def words(text):
    return set(WORD.findall(str(text).lower()))


def jaccard(a, b):
    return len(a & b) / float(len(a | b)) if a and b else 0.0


def load_bank():
    with open(BANK, encoding="utf-8") as fh:
        bank = json.load(fh)
    by_text = {}
    for i, q in enumerate(bank["q"]):
        by_text.setdefault((norm(q[1]), q[2]), []).append(i)
    tokens = [words(q[1]) for q in bank["q"]]
    return bank, by_text, tokens


def bank_figure(card):
    m = re.fullmatch(r"bank/img/(\d+)\.png", card.get("img") or "")
    return int(m.group(1)) if m else None


def link(card, bank, by_text, tokens):
    qs = bank["q"]
    if card.get("answer") not in ("V", "F"):
        return {"link": "none", "ch": -1, "sub": -1}
    ans = 1 if card["answer"] == "V" else 0
    hits = by_text.get((norm(card.get("question", "")), ans), [])
    fig = bank_figure(card)
    if fig is not None:
        same = [i for i in hits if qs[i][3] == fig]
        if same:
            hits = same
    ids = sorted(set(qs[i][5] for i in hits))
    if len(ids) == 1:
        q = qs[hits[0]]
        return {"link": "figure" if fig is not None and len(hits) < len(by_text.get((norm(card["question"]), ans), [])) else "exact",
                "qid": q[5], "ch": q[0], "sub": q[4]}
    if hits:
        chs = set(qs[i][0] for i in hits)
        subs = set((qs[i][0], qs[i][4]) for i in hits)
        ch = chs.pop() if len(chs) == 1 else -1
        sub = list(subs)[0][1] if len(subs) == 1 else -1
        return {"link": "ambiguous", "ch": ch, "sub": sub, "cand": [qs[i][5] for i in hits[:3]]}
    mine = words(card.get("question", ""))
    scored = sorted(((jaccard(mine, tokens[i]), i) for i in range(len(qs)) if qs[i][2] == ans), reverse=True)
    best, i = scored[0]
    if best >= 0.85 and (len(scored) < 2 or scored[1][0] < best):
        q = qs[i]
        return {"link": "fuzzy", "qid": q[5], "ch": q[0], "sub": q[4], "score": round(best, 2)}
    top = [i for s, i in scored[:3] if s >= 0.5]
    chs = set(qs[i][0] for i in top)
    return {"link": "none", "ch": chs.pop() if len(chs) == 1 else -1, "sub": -1, "cand": [qs[i][5] for i in top]}


def api_get(base):
    with urllib.request.urlopen(base.rstrip("/") + "/api/cards") as r:
        return json.loads(r.read().decode("utf-8"))


def api_put(base, card):
    from urllib.parse import quote
    req = urllib.request.Request(base.rstrip("/") + "/api/cards/" + quote(card["id"], safe=""),
                                 data=json.dumps(card, ensure_ascii=False).encode("utf-8"),
                                 headers={"Content-Type": "application/json"}, method="PUT")
    with urllib.request.urlopen(req) as r:
        r.read()


def main():
    ap = argparse.ArgumentParser()
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--db")
    src.add_argument("--api")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args()

    bank, by_text, tokens = load_bank()
    if a.db:
        with open(a.db, encoding="utf-8") as fh:
            db = json.load(fh)
        cards = list(db["cards"].values())
    else:
        cards = api_get(a.api)

    counts, changed = {}, []
    for c in cards:
        res = link(c, bank, by_text, tokens)
        counts[res["link"]] = counts.get(res["link"], 0) + 1
        nxt = dict(c)
        for k in ("qid", "cand", "score"):
            nxt.pop(k, None)
        nxt.update(res)
        if a.verbose:
            print("%-10s %-9s %s" % (c["id"], res["link"], c.get("question", "")[:80]))
        if nxt != c:
            changed.append(nxt)

    print("%d cards: %s; %d would change" % (len(cards), ", ".join("%s %d" % kv for kv in sorted(counts.items())), len(changed)))
    if not a.write:
        print("dry run: nothing written")
        return
    if a.db:
        for c in changed:
            db["cards"][c["id"]] = c
        db["version"] = db.get("version", 0) + 1
        tmp = a.db + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(db, fh, ensure_ascii=False, indent=1)
        os.replace(tmp, a.db)
    else:
        for c in changed:
            api_put(a.api, c)
    print("written: %d cards" % len(changed))


if __name__ == "__main__":
    sys.exit(main())
