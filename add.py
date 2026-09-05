#!/usr/bin/env python3
"""Paste raw error lines after a test -> auto-categorised deck cards.

  python3 add.py C17              paste lines, then Ctrl-D
  python3 add.py C17 -f raw.txt   read from a file
  python3 add.py --topics         show the categories and their keywords
  python3 add.py C17 --dry        preview without writing

Paste format (same as you already write in the log):

  K - La fermata è consentita davanti ai cassonetti dei rifiuti urbani
  K,L - Il segnale raffigurato è posto all'inizio di un percorso... - my note
  D - Il poggiatesta è utile per rilassare la muscolatura =F

  TAG    optional: K C L R D, comma-separated. Missing -> ?
  =V/=F  optional: the correct answer, if you know it. Missing -> ?
  - note optional trailing note after a second " - "
"""
import os, re, sys
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
DECK = os.path.join(HERE, "deck.psv")
LOG  = os.path.join(HERE, "K = I didn't know the rule.md")
BOLD, DIM, GRN, YEL, RED, OFF = "\033[1m","\033[2m","\033[32m","\033[33m","\033[31m","\033[0m"

# topic -> (keyword, weight). Higher weight = more decisive.
TOPICS = {
    "precedenza":      [("precedenza",4),("incrocio",4),("intersezion",4),("dare la precedenza",5),
                        ("passare per primo",3),("vigile",4),("agente del traffico",4)],
    "semafori":        [("semaforo",5),("semaforic",4),("luce verde",4),("luce rossa",4),
                        ("luce gialla",4),("lampeggiant",2)],
    "segnali":         [("segnale",3),("segnali",3),("pannello integrativo",5),("pannello",3),
                        ("cartello",2),("delineator",4),("preannuncia",3),("prescrive",2),
                        ("segnaletic",2),("indicazione",2)],
    "strisce":         [("striscia",5),("strisce",4),("linea di mezzeria",5),("linea di margine",5),
                        ("mezzeria",4),("margine",3),("zebrat",4),("attraversamento pedonale",3)],
    "corsia":          [("corsia",4),("carreggiata",4),("banchina",4),("piattaforma",3),
                        ("marciapiede",3),("corsia di emergenza",5)],
    "sosta":           [("sosta",5),("fermata",5),("parcheggi",4),("arresto",2),("cassonett",3)],
    "sorpasso":        [("sorpasso",5),("sorpassare",5),("superare un veicolo",3)],
    "patenti":         [("patente di categoria",5),("patente",3),("abilita",3),("foglio rosa",4),
                        ("patente a punti",4),("neopatentat",4)],
    "veicoli":         [("ciclomotor",4),("motociclo",4),("quadriciclo",5),("autoveicolo",3),
                        ("rimorchio",4),("autotreno",4),("autocarro",3),("autobus",3),
                        ("massa complessiva",4),("macchina agricola",4)],
    "velocità":        [("velocità",4),("km/h",4),("limite massimo",3),("distanza di sicurezza",5),
                        ("spazio di frenata",5),("si percorrono",3),("moderata",3)],
    "luci":            [("abbagliant",5),("anabbagliant",5),("fendinebbia",5),("fari",4),
                        ("luci di posizione",4),("luci",2),("frecce",3)],
    "equipaggiamento": [("a.b.s",5),("abs",4),("poggiatesta",5),("cintur",5),("airbag",5),
                        ("pneumatic",4),("casco",4),("e.s.p",4),("servosterzo",4),("retrovisor",4)],
    "assicurazione":   [("assicura",5),("polizza",5),("kasko",5),("r.c.a",5),("bollo",4),
                        ("revisione",4),("carta di circolazione",4),("libretto",3)],
    "primo soccorso":  [("infortunat",5),("soccorso",5),("ferit",4),("emorragia",5),("trauma",5),
                        ("respirazione",4),("ustion",5),("fratture",4),("shock",4)],
    "alcol e droghe":  [("alcol",5),("alcolem",5),("droghe",5),("stupefacent",5),("sostanze",3),
                        ("stanchezza",3),("sonnolenza",3),("farmac",3)],
    "ambiente":        [("inquinament",5),("emission",4),("consumo di carburante",4),("ecolog",4),
                        ("rumore",3)],
    "norme":           [("codice della strada",4),("sanzion",4),("norma",2),("obbligo",2),
                        ("prudenza",3),("responsabil",3)],
}
FIGURE_HINTS = ("raffigurat", "in figura", "rappresentat", "come in figura", "raffigurata")


def classify(question):
    q = question.lower()
    scores = {}
    for topic, kws in TOPICS.items():
        s = sum(w for kw, w in kws if kw in q)
        if s:
            scores[topic] = s
    if not scores:
        return "altro", 0
    best = max(scores.items(), key=lambda kv: kv[1])
    runner = sorted(scores.values(), reverse=True)
    margin = best[1] - (runner[1] if len(runner) > 1 else 0)
    return best[0], margin


def needs_figure(question):
    q = question.lower()
    return any(h in q for h in FIGURE_HINTS)


def parse(line):
    """-> (tag, answer, question, note) or None"""
    raw = line.strip().lstrip("-•* ").strip()
    if not raw or raw.startswith("#"):
        return None

    # leading tag: "K -", "K,L -", "D, K -"
    tag = "?"
    m = re.match(r"^([KCLRD](?:\s*,\s*[KCLRD])*)\s*[-–:]\s*(.+)$", raw, re.I)
    if m:
        tag = ",".join(t.strip().upper() for t in m.group(1).split(","))
        raw = m.group(2).strip()

    # trailing answer marker "=V" / "= F"
    answer = "?"
    m = re.search(r"=\s*([VF])\s*$", raw, re.I)
    if m:
        answer = m.group(1).upper()
        raw = raw[:m.start()].strip()

    # trailing note after a second " - "
    note = ""
    if " - " in raw:
        raw, note = raw.split(" - ", 1)
        raw, note = raw.strip(), note.strip()

    return (tag, answer, raw.rstrip(" -"), note) if raw else None


def existing(path):
    ids, questions = set(), set()
    if not os.path.exists(path):
        return ids, questions
    with open(path, encoding="utf-8") as fh:
        for ln in fh:
            if ln.strip().startswith("#") or "|" not in ln:
                continue
            p = ln.split("|")
            ids.add(p[0].strip())
            if len(p) > 5:
                questions.add(p[5].strip().lower()[:60])
    return ids, questions


def main():
    args = sys.argv[1:]
    if "--topics" in args:
        print(f"\n{BOLD}CATEGORIES{OFF}")
        for t, kws in TOPICS.items():
            print(f"  {t:<17} {DIM}{', '.join(k for k,_ in kws[:6])}{OFF}")
        print()
        return
    if not args or args[0].startswith("-"):
        sys.exit("usage: python3 add.py <TESTNAME> [-f raw.txt] [--dry]\n       python3 add.py --topics")

    test = args[0].strip().upper()
    dry  = "--dry" in args

    if "-f" in args:
        with open(args[args.index("-f") + 1], encoding="utf-8") as fh:
            text = fh.read()
    else:
        print(f"{DIM}Paste your error lines for test {test}, then press Ctrl-D:{OFF}")
        text = sys.stdin.read()

    rows = [r for r in (parse(l) for l in text.splitlines()) if r]
    if not rows:
        sys.exit("nothing parsed - check the format (see python3 add.py --topics)")

    known_ids, known_qs = existing(DECK)
    cards, skipped = [], []
    n = 0
    for tag, answer, question, note in rows:
        if question.lower()[:60] in known_qs:
            skipped.append(question)
            continue
        n += 1
        cid = f"{test}-{n}"
        while cid in known_ids:
            n += 1
            cid = f"{test}-{n}"
        known_ids.add(cid)
        topic, margin = classify(question)
        fig = needs_figure(question)
        if fig and answer == "?":
            check, rule = "verify", "Serve la figura." + (f" Nota tua: {note}" if note else "")
        else:
            check, rule = ("sure" if answer != "?" else "verify"), (f"Nota tua: {note}" if note else "")
        cards.append(dict(id=cid, topic=topic, tag=tag, answer=answer, check=check,
                          question=question, rule=rule, figure="", margin=margin, fig=fig))

    print(f"\n{BOLD}{len(cards)} new cards for {test}{OFF}")
    for c in cards:
        flag = f" {YEL}<- topic unsure{OFF}" if c["margin"] <= 1 else ""
        figm = f" {DIM}[needs figure]{OFF}" if c["fig"] else ""
        print(f"  {c['id']:<8} {GRN}{c['topic']:<16}{OFF} {c['tag']:<4} {c['answer']}  {c['question'][:52]}{figm}{flag}")
    if skipped:
        print(f"\n{DIM}{len(skipped)} already in the deck, skipped{OFF}")

    unsure = [c for c in cards if c["margin"] <= 1]
    if unsure:
        print(f"\n{YEL}Check the {len(unsure)} marked 'topic unsure' in deck.psv and fix the topic by hand.{OFF}")

    if dry:
        print(f"\n{DIM}--dry: nothing written{OFF}\n")
        return

    with open(DECK, "a", encoding="utf-8") as fh:
        for c in cards:
            fh.write("|".join([c["id"], c["topic"], c["tag"], c["answer"],
                               c["check"], c["question"], c["rule"], c["figure"]]) + "\n")

    tally = {}
    for c in cards:
        for t in c["tag"].split(","):
            tally[t] = tally.get(t, 0) + 1
    with open(LOG, "a", encoding="utf-8") as fh:
        fh.write(f"\n\nTest {test} - {len(cards)} Errors - {date.today().strftime('%d %b %Y')}\n")
        fh.write("Tags: " + "  ".join(f"{k}={v}" for k, v in sorted(tally.items())) + "\n")
        for c in cards:
            fh.write(f"{c['tag']} - {c['question']}"
                     + (f" - {c['rule'].replace('Nota tua: ','')}" if c["rule"].startswith("Nota tua") else "")
                     + "\n")

    print(f"\n{GRN}written{OFF} -> deck.psv  ({len(cards)} cards) and the log")
    fig = [c["id"] for c in cards if c["fig"] and c["answer"] == "?"]
    if fig:
        print(f"{DIM}screenshot these into ./figure/ and fill the answer: {', '.join(fig)}{OFF}")
    print(f"\nnext: {BOLD}python3 drill.py{OFF}\n")


if __name__ == "__main__":
    main()
