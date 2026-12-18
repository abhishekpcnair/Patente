#!/usr/bin/env python3
"""Build bank/notes.json, the revision notes the page shows, from REGOLE.md and TRAPPOLE.md.

    python3 tools/build_notes.py

notes.json:
  rules   [{title, html, ch:[chapter indexes]}]   one per section of REGOLE.md, matched to chapters by their words
  words   [[italian, english]]                    the trap words of TRAPPOLE.md
  reading html                                    TRAPPOLE.md's verbs, connectors and absolutes
Run it again after editing either file.
"""
import html, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qid import BANK  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "bank", "notes.json")
STOP = set("della delle degli dello sulla sulle nella nelle strada strade segnale segnali veicolo veicoli "
           "conducente fine inizio limite norme zona presenza".split())


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"<i>\1</i>", s)
    s = re.sub(r"`(.+?)`", r"<code>\1</code>", s)
    return s


def md(lines):
    """The small part of Markdown these notes use: paragraphs, lists, tables, bold, italic, code."""
    out, para, i = [], [], 0

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()
    while i < len(lines):
        ln = lines[i].rstrip()
        if not ln.strip() or ln.strip() == "---":
            flush(); i += 1; continue
        if ln.lstrip().startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].lstrip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", c) or not c for c in cells) or any(cells):
                    if not all(re.fullmatch(r":?-+:?", c) for c in cells if c):
                        rows.append(cells)
                i += 1
            if rows:
                head, body = rows[0], rows[1:]
                t = "<table>"
                if any(head):
                    t += "<thead><tr>" + "".join("<th>%s</th>" % inline(c) for c in head) + "</tr></thead>"
                else:
                    body = rows[1:]
                t += "<tbody>" + "".join("<tr>" + "".join("<td>%s</td>" % inline(c) for c in r) + "</tr>"
                                          for r in body if any(r)) + "</tbody></table>"
                out.append(t)
            continue
        m = re.match(r"\s*(?:[-*]|\d+\.)\s+(.*)", ln)
        if m:
            flush()
            items = []
            while i < len(lines):
                m = re.match(r"\s*(?:[-*]|\d+\.)\s+(.*)", lines[i].rstrip())
                if not m:
                    break
                items.append("<li>%s</li>" % inline(m.group(1)))
                i += 1
            out.append("<ul>" + "".join(items) + "</ul>")
            continue
        if ln.startswith(">"):
            flush(); out.append("<blockquote>%s</blockquote>" % inline(ln.lstrip("> "))); i += 1; continue
        para.append(ln.strip())
        i += 1
    flush()
    return "".join(out)


def sections(path):
    """Split on ## and ### headings; a ## part with ### children keeps only its own intro text."""
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().splitlines()
    out, cur = [], None
    for ln in lines:
        m = re.match(r"(#{1,3})\s+(.*)", ln)
        if m:
            if cur:
                out.append(cur)
            cur = {"level": len(m.group(1)), "title": m.group(2).strip(), "lines": []}
        elif cur:
            cur["lines"].append(ln)
    if cur:
        out.append(cur)
    return out


def chapter_words(bank):
    words = []
    for c in bank["chapters"]:
        ws = set()
        for s in [c["name"]] + c["subs"]:
            for w in re.findall(r"\w+", s.lower()):
                if len(w) >= 5 and w not in STOP and not w.isdigit():
                    ws.add(w[:7])        # a stem: catches sorpasso/sorpassare, precedenza/precedenze
        words.append(ws)
    return words


# Hand map: a word in the note's title -> chapter names (prefixes). Notes not listed fall back to word matching.
MAP = [
    ("shape", ["Segnali di pericolo", "Segnali di divieto", "Segnali di obbligo", "Segnali di precedenza",
               "Segnali di indicazione", "Segnali complementari"]),
    ("divieti expire", ["Segnali di divieto", "Pannelli integrativi", "Limiti di velocit"]),
    ("dosso", ["Segnali di pericolo", "Sorpasso"]),
    ("moderata", ["Segnali di pericolo", "Limiti di velocit"]),
    ("hierarchy", ["Precedenza e incroci", "Segnali di precedenza", "Semafori e vigili"]),
    ("prudence", ["Precedenza e incroci", "Norme di circolazione", "Definizioni generali"]),
    ("vigile", ["Semafori e vigili"]),
    ("strisce", ["Segnaletica orizzontale", "Definizioni generali", "Norme di circolazione"]),
    ("sosta", ["Fermata, sosta"]),
    ("patenti", ["Patente, punti", "Definizioni generali"]),
    ("velocit", ["Limiti di velocit", "Distanza di sicurezza"]),
    ("equipaggiamento", ["Cinture, casco", "Responsabilit", "Veicolo e manutenzione"]),
    ("luci", ["Luci e dispositivi"]),
    ("soccorso", ["Alcool, droga"]),
]


def mapped(title, bank):
    t = title.lower()
    for key, names in MAP:
        if key in t:
            return [i for i, c in enumerate(bank["chapters"]) if any(c["name"].startswith(n) for n in names)]
    return None


def match_chapters(text, cw):
    t = text.lower()
    scores = sorted(((sum(t.count(w) for w in ws), i) for i, ws in enumerate(cw)), reverse=True)
    top = scores[0][0]
    return [i for s, i in scores[:3] if top and s >= max(3, 0.5 * top)]


def main():
    with open(BANK, encoding="utf-8") as fh:
        bank = json.load(fh)
    cw = chapter_words(bank)
    rules = []
    secs = sections(os.path.join(ROOT, "REGOLE.md"))
    parent = ""
    for s in secs:
        if s["level"] == 1:
            parent = ""
            if s["title"].upper().startswith("STILL OPEN"):
                break
            continue
        body = [l for l in s["lines"]]
        if s["level"] == 2:
            parent = re.sub(r"^\d+\.\s*", "", s["title"]).split("—")[0].strip().title()
        if not any(l.strip() and l.strip() != "---" for l in body):
            continue
        title = s["title"] if s["level"] == 3 else parent
        text = s["title"] + "\n" + "\n".join(body)
        full = (parent + " · " + title) if s["level"] == 3 and parent else title
        ch = mapped(s["title"], bank)
        rules.append({"title": full, "html": md(body), "ch": ch if ch is not None else match_chapters(text, cw)})

    words, reading = [], []
    tsecs = sections(os.path.join(ROOT, "TRAPPOLE.md"))
    for s in tsecs:
        if s["level"] == 2 and s["title"].lower().startswith(("words", "the nouns")):
            for ln in s["lines"]:
                cells = [c.strip() for c in ln.strip().strip("|").split("|")] if ln.strip().startswith("|") else []
                if len(cells) >= 2 and cells[0].startswith("**"):
                    it = re.sub(r"\*\*", "", cells[0]).strip()
                    en = re.sub(r"\*", "", cells[-1]).strip()
                    if it and en and not re.fullmatch(r":?-+:?", en):
                        words.append([it, en])
        elif s["level"] == 2:
            reading.append("<h4>%s</h4>%s" % (inline(s["title"]), md(s["lines"])))
    notes = {"rules": rules, "words": words, "reading": "".join(reading),
             "source": "REGOLE.md and TRAPPOLE.md, matched to chapters by their words"}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(notes, fh, ensure_ascii=False, indent=1)
    names = [c["name"] for c in bank["chapters"]]
    for r in rules:
        print("%-55s -> %s" % (r["title"][:55], ", ".join(names[i] for i in r["ch"]) or "-"))
    print("%d rule notes, %d trap words" % (len(rules), len(words)))


if __name__ == "__main__":
    sys.exit(main())
