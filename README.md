# Patente Revenge Round

Drill the questions you got wrong in patente B mock tests until they stick.
A card is **closed** only after two correct answers on two different days.

## Run it

```bash
python3 server.py
```

Then open <http://localhost:8765>. No dependencies — Python 3 standard library only.
The terminal prints a second URL for your phone on the same Wi-Fi.

Data lives in `data/db.json`. Back it up by copying the file; version it with git.

## Layout

| Path | What |
|---|---|
| `patente-web.html` | The whole page (React, loaded from cdnjs). Served by `server.py`, also publishable as a claude.ai artifact — one file, the storage layer adapts. |
| `server.py` | Zero-dependency HTTP server + JSON API (`/api/state`, `PUT /api/cards/<id>`, `PUT /api/tests/<id>`, `POST /api/log`, `POST /api/prefs/me`). |
| `tools/` | Bank ids and checks, card linking, rule notes, model tests. |
| `data/db.json` | Cards and test results. Atomic writes. |
| `bank/` | The full official question list (7,139 questions, 2023 edition) and its figures, for the Quiz tab. From [Ed0ardo/QuizPatenteB](https://github.com/Ed0ardo/QuizPatenteB), MIT licence (`bank/LICENSE-QuizPatenteB`). |
| `STRATEGY.md` | Diagnosis and the three rules (the coach's milestones replace its week plan). |
| `REGOLE.md` | The rule behind each logged error. |
| `TRAPPOLE.md` | Italian words that cost points. |
| `K = I didn't know the rule.md` | The original error log. |
| `deck.psv`, `drill.py`, `add.py` | Earlier terminal-only version. Superseded by the page. |

## Coach

- **Today**: one plan a day, sized to your budget: reviews of past errors, weak subtopics, a reading set,
  fresh questions, and a timed mock (30 questions, 20 minutes) when it is due. Shows the chance to pass,
  the current milestone (M0 baseline → M5 book the exam), hours left and a tentative exam date.
- **Practice**: smart practice, one chapter, or a mock.
- **Mistakes**: every error ever, by chapter or by how you missed it; "Quiz these".
- **Progress**: milestones, time, chapters, settings (budget, exam date, revision on/off).
- **Deck**: the cards from real exams and SIDA (Drill, Fix, Cards, Add).

## After a mock test

1. Screenshot every error at the results screen.
2. **Add** tab: test name → paste question texts → **Review**.
3. Set tag / topic / VERO-FALSO per row; paste or drop screenshots.
4. **Add to deck.**
5. Next morning: **Drill**.

## Error tags

`K` didn't know the rule · `C` confused two rules · `L` Italian fooled me · `R` rushed · `D` changed or doubted the answer
