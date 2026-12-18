#!/usr/bin/env python3
"""Stable question ids for bank/quiz.json.

A question's id is the first 10 hex characters of sha1(normalised text | answer | figure).
It does not depend on the question's position in the list, so a rebuild of the bank
(step 0: the official PDF) keeps every answer in the log attached to the right question.

    python3 tools/qid.py            # adds or refreshes q[5] in bank/quiz.json

Any tool that rebuilds the bank must call qid() the same way.
"""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.path.join(HERE, "..", "bank", "quiz.json")


def norm(text):
    """Lowercase, letters and digits only (accents kept): spacing and punctuation never change an id."""
    return "".join(ch for ch in str(text).lower() if ch.isalnum())


def qid(text, answer, figure):
    key = "%s|%d|%s" % (norm(text), 1 if answer else 0, figure or "")
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:10]


def main():
    with open(BANK, encoding="utf-8") as fh:
        bank = json.load(fh)
    seen = {}
    for q in bank["q"]:
        k = qid(q[1], q[2], q[3])
        if len(q) > 5:
            q[5] = k
        else:
            q.append(k)
        seen.setdefault(k, 0)
        seen[k] += 1
    dup = sum(n - 1 for n in seen.values() if n > 1)
    with open(BANK, "w", encoding="utf-8") as fh:
        json.dump(bank, fh, ensure_ascii=False, separators=(",", ":"))
    print("%d questions, %d ids, %d exact duplicates share an id" % (len(bank["q"]), len(seen), dup))


if __name__ == "__main__":
    sys.exit(main())
