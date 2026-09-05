#!/usr/bin/env python3
"""Revenge-round drill for patente errors. Self-contained, no deps.

  python3 drill.py                 drill every open card
  python3 drill.py --topic segnali drill one topic
  python3 drill.py --tag D         drill one error tag
  python3 drill.py --status        progress report
  python3 drill.py --todo          cards still missing an answer
  python3 drill.py --all           include already-closed cards
  python3 drill.py --reset         wipe progress
"""
import json, os, random, subprocess, sys
from datetime import date

HERE     = os.path.dirname(os.path.abspath(__file__))
DECK     = os.path.join(HERE, "deck.psv")
PROGRESS = os.path.join(HERE, "progress.json")
COLS     = ["id","topic","tag","answer","check","question","rule","figure"]
NEEDED   = 2          # correct answers required to close a card
BOLD, DIM, GRN, RED, YEL, OFF = "\033[1m","\033[2m","\033[32m","\033[31m","\033[33m","\033[0m"


def load_deck():
    cards = []
    with open(DECK, encoding="utf-8") as fh:
        for ln, raw in enumerate(fh, 1):
            raw = raw.rstrip("\n")
            if not raw.strip() or raw.lstrip().startswith("#"):
                continue
            parts = raw.split("|")
            if len(parts) < len(COLS):
                parts += [""] * (len(COLS) - len(parts))
            elif len(parts) > len(COLS):
                sys.exit(f"deck.psv line {ln}: too many '|' fields")
            card = dict(zip(COLS, (p.strip() for p in parts)))
            if card["answer"].upper() not in ("V", "F", "?"):
                sys.exit(f"deck.psv line {ln}: answer must be V, F or ? (got {card['answer']!r})")
            card["answer"] = card["answer"].upper()
            cards.append(card)
    return cards


def load_progress():
    if not os.path.exists(PROGRESS):
        return {}
    with open(PROGRESS, encoding="utf-8") as fh:
        return json.load(fh)


def save_progress(p):
    with open(PROGRESS, "w", encoding="utf-8") as fh:
        json.dump(p, fh, indent=2, ensure_ascii=False, sort_keys=True)


def rec(progress, cid):
    return progress.setdefault(cid, {"correct_days": [], "wrong": 0, "seen": 0})


def is_closed(progress, cid):
    """Closed = NEEDED correct answers on NEEDED distinct calendar days."""
    return len(rec(progress, cid)["correct_days"]) >= NEEDED


def show_figure(card):
    if not card["figure"]:
        return
    path = os.path.join(HERE, card["figure"])
    if not os.path.exists(path):
        print(f"  {YEL}figure missing: {card['figure']}{OFF}")
        return
    print(f"  {DIM}figure: {card['figure']}{OFF}")
    if sys.platform == "darwin":
        subprocess.run(["open", path], check=False,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def ask(card, progress, n, total):
    today = date.today().isoformat()
    r = rec(progress, card["id"])

    print(f"\n{DIM}{'-'*70}{OFF}")
    warn = f"  {YEL}[verifica]{OFF}" if card["check"] == "verify" else ""
    print(f"{DIM}{n}/{total}  {card['id']}  {card['topic']}  tag {card['tag']}{OFF}{warn}")
    print(f"\n  {BOLD}{card['question']}{OFF}\n")
    show_figure(card)

    while True:
        try:
            got = input("  vero / falso  [v/f]  (s=skip, q=quit) > ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            print()
            return "quit"
        if got in ("q", "quit"):   return "quit"
        if got in ("s", "skip"):   return "skip"
        if got in ("v", "vero", "1", "t"): got = "V"; break
        if got in ("f", "falso", "0"):     got = "F"; break
        print(f"  {DIM}type v or f{OFF}")

    r["seen"] += 1
    if got == card["answer"]:
        if today in r["correct_days"]:
            print(f"  {GRN}CORRETTO{OFF} {DIM}(already counted today - come back tomorrow to close it){OFF}")
        else:
            r["correct_days"].append(today)
            left = NEEDED - len(r["correct_days"])
            tail = f"{GRN}CLOSED{OFF}" if left <= 0 else f"{DIM}{left} more correct day(s) to close{OFF}"
            print(f"  {GRN}CORRETTO{OFF}  {tail}")
    else:
        r["wrong"] += 1
        # a wrong answer costs you the streak: you must earn both days again
        r["correct_days"] = []
        print(f"  {RED}SBAGLIATO{OFF} - la risposta è {BOLD}{card['answer']}{OFF} {DIM}(streak reset){OFF}")

    if card["rule"]:
        print(f"  {DIM}regola:{OFF} {card['rule']}")
    return "ok"


def cmd_status(cards, progress):
    closed = [c for c in cards if c["answer"] != "?" and is_closed(progress, c["id"])]
    todo   = [c for c in cards if c["answer"] == "?"]
    openc  = [c for c in cards if c["answer"] != "?" and not is_closed(progress, c["id"])]

    print(f"\n{BOLD}DECK{OFF}  {len(cards)} cards")
    print(f"  {GRN}closed{OFF}          {len(closed):>3}   (2 correct on 2 different days)")
    print(f"  open            {len(openc):>3}")
    print(f"  {YEL}need an answer{OFF}  {len(todo):>3}   (figure required - see --todo)")

    answerable = len(closed) + len(openc)
    if answerable:
        pct = 100 * len(closed) / answerable
        bar = "#" * int(pct / 4) + "." * (25 - int(pct / 4))
        print(f"\n  [{bar}] {pct:.0f}% of answerable cards closed")

    by_topic = {}
    for c in cards:
        if c["answer"] == "?":
            continue
        t = by_topic.setdefault(c["topic"], [0, 0])
        t[1] += 1
        if is_closed(progress, c["id"]):
            t[0] += 1
    if by_topic:
        print(f"\n{BOLD}BY TOPIC{OFF}")
        for t, (cl, tot) in sorted(by_topic.items(), key=lambda kv: (kv[1][0] / kv[1][1], -kv[1][1])):
            flag = "" if cl == tot else f"  {YEL}<- weak{OFF}" if cl / tot < 0.5 else ""
            print(f"  {t:<16} {cl}/{tot}{flag}")

    worst = sorted((c for c in cards if rec(progress, c["id"])["wrong"] > 0),
                   key=lambda c: -rec(progress, c["id"])["wrong"])[:5]
    if worst:
        print(f"\n{BOLD}MOST MISSED{OFF}")
        for c in worst:
            print(f"  {rec(progress, c['id'])['wrong']}x  {c['id']}  {c['question'][:56]}...")
    print()


def cmd_todo(cards):
    todo = [c for c in cards if c["answer"] == "?"]
    print(f"\n{BOLD}{len(todo)} cards need the figure + correct answer{OFF}")
    print(f"{DIM}Screenshot each one in SIDA, drop the image in ./figure/,")
    print(f"then fill the answer (V/F) and figure filename in deck.psv.{OFF}\n")
    for c in todo:
        print(f"  {c['id']:<8} {c['topic']:<14} {c['question'][:70]}")
    print()


def main():
    args  = sys.argv[1:]
    cards = load_deck()

    if "--reset" in args:
        if os.path.exists(PROGRESS):
            os.remove(PROGRESS)
        print("progress wiped")
        return

    progress = load_progress()

    if "--status" in args: return cmd_status(cards, progress)
    if "--todo"   in args: return cmd_todo(cards)

    def opt(name):
        return args[args.index(name) + 1].lower() if name in args and len(args) > args.index(name) + 1 else None

    topic, tag = opt("--topic"), opt("--tag")
    pool = [c for c in cards if c["answer"] != "?"]
    if topic: pool = [c for c in pool if topic in c["topic"].lower()]
    if tag:   pool = [c for c in pool if tag.upper() in c["tag"].upper().split(",")]
    if "--all" not in args:
        pool = [c for c in pool if not is_closed(progress, c["id"])]

    if not pool:
        print("\nNothing open in that selection. Try --status, --todo, or --all.\n")
        return

    random.shuffle(pool)
    print(f"\n{BOLD}REVENGE ROUND{OFF}  {len(pool)} cards  {DIM}(random order){OFF}")
    for i, card in enumerate(pool, 1):
        if ask(card, progress, i, len(pool)) == "quit":
            break
    save_progress(progress)
    print(f"\n{DIM}progress saved{OFF}")
    cmd_status(cards, progress)


if __name__ == "__main__":
    main()
