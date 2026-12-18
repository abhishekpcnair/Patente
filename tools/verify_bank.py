#!/usr/bin/env python3
"""Mark each bank question as checked or not against the list in use at exams.

    python3 tools/verify_bank.py      # writes q[6] in bank/quiz.json: 1 checked, 0 not

Checked = the official list (bank/sources/official-ab-2021.json, from the ministry PDF) has the
same normalised text with the same answer, or a text at least 97% similar with the same answer.
The official list has no figure numbers, so a figure question is checked on text and answer only.
Mocks and the baseline draw only checked questions; the page labels the rest.
"""
import difflib, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qid import norm, BANK  # noqa: E402

OFFICIAL = os.path.join(os.path.dirname(BANK), "sources", "official-ab-2021.json")


def main():
    with open(OFFICIAL, encoding="utf-8") as fh:
        official = json.load(fh)
    with open(BANK, encoding="utf-8") as fh:
        bank = json.load(fh)
    answers = {}
    for row in official:
        answers.setdefault(norm(row[1]), set()).add(1 if row[2] else 0)
    keys = list(answers)
    exact = near = nope = 0
    for q in bank["q"]:
        while len(q) < 7:
            q.append(None)
        k = norm(q[1])
        ok = 0
        if k in answers:
            ok = 1 if q[2] in answers[k] else 0
            exact += ok
        else:
            best = difflib.get_close_matches(k, keys, n=1, cutoff=0.97)
            if best and q[2] in answers[best[0]]:
                ok = 1
                near += 1
        if not ok:
            nope += 1
        q[6] = ok
    bank["checked"] = "Checked against the ministry list Patenti AB (italiano) of 26/09/2021: %d exact, %d near, %d not found" % (exact, near, nope)
    with open(BANK, "w", encoding="utf-8") as fh:
        json.dump(bank, fh, ensure_ascii=False, separators=(",", ":"))
    print(bank["checked"])


if __name__ == "__main__":
    sys.exit(main())
