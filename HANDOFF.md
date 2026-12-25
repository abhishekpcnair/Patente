# Handoff: Patente drill app (18/12/2026)

`main` is what the lab runs and now includes the study coach (18/12/2026). Work on a branch; do not merge to `main`
before the owner says go: a push to `main` goes live within the hour.

## Goal
The owner sits the Italian patente B theory exam by the end of January 2027, after 3 fails
(27/02: 4 errors, 07/04: 8, 04/06: 6; pass is 3 or fewer). The mock average is about 6.
Most errors are reading errors (Italian wording, changed answers), not missing rules.
Weak areas: signs, right of way, insurance (RCA).

## What is live (`main`)
- https://patente.abilabs.cloud on i3, container `patente`. Behind Authelia (`authelia@file` label, admins + two factor) and
  reachable from anywhere through the Cloudflare tunnel `abilabs` (route added 18/12/2026, https://localhost:443, no TLS verify).
  - Stack file `~/homelab/stacks/patente/compose.yaml`, code clone `~/patente/src`.
  - Data `~/patente/data/db.json` (backup `db.json.bak-20261218`). The lab deck is the source of truth.
  - i3 has no host `docker compose`: use `docker exec -w <stack dir> komodo-periphery docker compose up -d`.
- Hourly job on i3 (cron, minute 25): `~/homelab/stacks/patente/backup-deck.sh`. It pushes `data/db.json`
  to GitHub with a repo-only deploy key, pulls new page code, and restarts the container when `server.py` changes.
  Do not edit `data/db.json` in the repo by hand.
- Deck: 106 cards (70 old, 17 real exam errors, 19 SIDA screenshot errors).
- Page: closed cards come back after 10 days, `All N` button, filters closed on a phone, sign name hidden
  until answered, Quiz tab (mock exam 30 questions / 20 minutes, chapter practice, errors saved as cards).
- `bank/`: 7,139 questions and 413 figures from `Ed0ardo/QuizPatenteB` (MIT, 2023 edition).

## On this branch only (tested on a scratch copy, not live)
Study coach (commits on `feat/learning-model`). Tabs: Today · Practice · Mistakes · Progress · Deck.
- **Today**: chance to pass, a plan sized to the daily budget (reviews, baseline or weak subtopics, reading set,
  fresh questions, a timed mock when due), milestones M0–M5, hours left and a tentative exam date.
- **Mistakes**: every error ever (old cards + log), by chapter or by how you miss, ranked by risk; back after 1, 3, 7, 14 days;
  learned = right on 2 days at least 3 days apart.
- **Revision cards**: per chapter or subtopic, from `bank/notes.json` (built from `REGOLE.md`/`TRAPPOLE.md` by
  `tools/build_notes.py`); "Not now", "Don't suggest this", or off in Progress.
- **Data**: `POST /api/log` (one batch per session, per-day docs, duplicates ignored, validated), `POST /api/prefs/me`
  (merged key by key). Unsent batches wait in localStorage; a running session is kept after every answer and offered back after a reload.
- **Bank**: `q[5]` stable id (`tools/qid.py`), `q[6]` = in the ministry 2021 list (`tools/verify_bank.py`); mocks draw checked questions only.
- **Checks**: `node tools/modeltest.js patente-web.html bank/quiz.json` (model), API and 375 px browser runs.
- **Reviewed by**: exam expert, front end, software engineer, product owner, QA; findings fixed (see git log).

To test: copy `server.py`, `patente-web.html`, `bank/` and a copy of `data/db.json` to a scratch folder,
run `python3 server.py --port 8799` there. Never test on the live deck.

Released 18/12/2026 10:21 IST: `main` = this branch; deploy job run by hand on i3 (lab reachable at 192.168.1.11 on the
home LAN); backup `~/patente/data/db.json.bak-20261218-coach`. Cards linked in the container
(`docker exec patente python3 tools/link_cards.py --api http://127.0.0.1:8765 --write`): 97 exact, 1 fuzzy;
3 ambiguous + 5 unmatched still to pick in Deck › Fix. The public URL returns 403 from i3 itself.

Open, needs the owner:
- Which list: checked 18/12/2026 against the owner's 61 SIDA mocks (1,830 statements): 1,805 are word for word in the
  2021 list, so SIDA still drills the 2021 list, like this app. The 2024 circular leaves its start date to a later
  decree; none found. Recheck if SIDA's wording changes.
- Per-chapter count: settled from the MIT "scheda di sintesi" (with circolare 19281): 1 question per chapter, 2 for
  Segnali di precedenza, Distanza di sicurezza, Norme di circolazione, Norme varie e autostrade (ingombro, carico,
  autostrade), Alcool/droga/primo soccorso. `DOUBLE` in the page; mocks and `E` follow it.
- SIDA history: `tools/import_sida.py`. 18/12/2026: 61 mocks (`SIDA-<sheet>`). 21/12/2026: the topic and school sheets
  that were missed (`SIDA-T-*`, `SIDA-S-*`) and the mock answers skipped before (`SIDA-M-*`), matched by figure number.
  Total 7,216 answers, 1,510 wrong; Segnali di pericolo 1,003 and 197. Mode `sd`. Not in: A*12, A*13, H*6 (SIDA deleted
  the answers), about 100 answers on questions outside the official list or on an unclear figure.
  Dates of these are approximate (May-June 2026). Re-running is safe: the server skips a session id it has.
- SIDA sets the starting point (owner's call 18/12, reworked 21/12/2026): it gives each chapter and rule its starting
  rate, does not fade, and gives way to the owner's own answers. It never counts as answers (M0, M2, "not tried").
  A mistake known only from SIDA is a "check": not due, 10 a session from 20 own answers, at most 2 per chapter per round;
  chapter practice draws them first. Right once (or the last 3 answers on its subtopic right) closes it.
- Weak chapters are ranked by chapter (`chGain`), raised by days without answers, then the weakest subtopic inside.
  Ranking by subtopic hid chapters cut into many small rules.
- Study plan from the full SIDA data (owner's call 21/12/2026): errors are rules not known, not reading. SIDA: 21% wrong with
  or without "non"/absolutes, no true/false bias; old SIDA mistakes 43% wrong again in the app vs 17%. So M1 Reading is
  proved by SIDA (trap sentences no worse than 1.3x plain over 300+ answers; answer changes only fail it once 2 mocks show
  it) and the reading set is gone while M1 holds. Before any test the app says what to do first (`mockBefore`,
  `chapterBefore`): finish the baseline; a 20-question subject test on a costly chapter (20%+ wrong) with under 10 own
  answers this week; revise the weak rules (5+ answers, 2+ wrong, 25%+ and 1.25x average) unless the chapter was revised
  in the last 3 days. Chapter practice and the weak blocks of Today open that revision first.
- SIDA sources are weighted (owner, 22/12/2026: topic sheets were taken early, while learning): topic sheets 0.4, school
  sheets 0.8, mocks 1 in the starting rates. Topic sheets were 18% wrong, September mocks 23%; late chapters much worse in
  mocks (Limiti 31 vs 18, Norme di circolazione 25 vs 12, Alcool 31 vs 15). A SIDA mistake answered right in a later SIDA
  mock is closed (1,018 -> 898 to check). A chapter with under 60 weighted SIDA answers and under 10 own is "too little to
  judge" and gets a subject test before a mock.
- Storage is SQLite since 22/12/2026 (`data/patente.db`, stdlib sqlite3, WAL). `server.py` migrates `db.json` on the first start
  without `patente.db` (reads back and compares the whole state, else keeps nothing) and keeps `db.json.pre-sqlite`. `db.json`
  is now an export in the old shape, written at start, every 10 minutes when changed and on `GET /api/export`, so the backup
  cron is unchanged. Rollback: old `server.py` + latest `db.json`. Events may carry a risk at index 7 (after the session id).
  Check: `python3 tools/servertest.py <copy of db.json> <old server.py>`.
- Notes are thin on insurance (RCA, Fondo vittime, massimali, bonus-malus) and crossing figures.

## Official sources
- List in use at exams: "Patenti AB (italiano)", PDF dated 26/09/2021, from
  https://www.ilportaledellautomobilista.it/web/portale-automobilista/listati-quiz-patenti
  The text extraction found 7,020 questions. Our bank: 6,953 of 7,139 match in text and answer,
  0 conflicting answers, 186 not matched yet (the extraction is a likely cause).
- New list: MIT circular 19281 of 05/07/2024, 7,185 questions in simpler Italian. Its figure numbers match
  `bank/img`. No start date as of November 2026 (not confirmed on the ministry site). Not used at the owner's exams.

## Way of working
Plan first, build after the owner's go. Leave the road strip at the top of the page as it is.
Short replies. No AI attribution in commits. Never ask for passwords in chat.

## Plan, waiting for decisions
- Step 0: rebuild the bank from the official PDF (figures stay from the GitHub copy); add the 2024 list as a
  second bank with a switch, off by default.
- Step 1: put the learning model live (merge this branch).
- Step 2: word help: glossary of about 300 exam words in English, trap words highlighted, never in a mock.
- Step 3: after a wrong answer, show the true statements of the same subtopic.
- Step 4: short rule notes in English per subtopic, marked as notes.
- Step 5: chapter ready at 20 answers and about 10% wrong; recommend mocks at 150 answers and a 50% pass
  chance; exam go/no-go stays 3 mocks in a row with 2 errors or fewer.

Open decisions: go for step 0; go for step 1; word help only after the answer plus a "Words" button
(recommended) or always visible; notes for the weakest five chapters first (recommended) or all 656.

## Owner tasks
- Ask the autoscuola: is the application still valid, how many attempts are left, which list the exam uses.
- With sudo on i5: trust `~/projects/Patente` for `dev`, then `sudo systemctl enable --now claude-remote@Patente`.
- With sudo on i3: add an Authelia route for `patente.abilabs.cloud` in `/srv/traefik/dynamic/apps.yml`.
- The stack file and the backup script are untracked in the homelab checkout (branch `feature/lab`).

## English meanings (2026-12-18)
- `bank/en.json` maps each qid to a plain English translation (7,130 statements, made once offline; no AI calls in the app).
  Trap words (non, sempre, mai, solo, deve, può) kept at the same strength; the English never hints at the answer.
- The page shows an "EN" button under each statement (question, related true statements, revision card, Mistakes, results).
  Settings → English meaning: On tap / Always / Off (prefs `en`).
- Deck cards with no qid (the 8 unlinked ones) have no English.
- If the bank is rebuilt, new statements need translating: any qid missing from en.json simply shows no button.

## Coach layout, UX pass (2026-12-18, design by Fable)
- Today: left = one "Next" box (Start or Resume, Enter starts), Focus areas (top 3 chapters from the last 7 days of errors, else riskiest open mistakes, weighted by exam quota; "Practise these N" + "Revise first"), Today's steps (why folded). Right = ring, milestone, pace, max 2 revision suggestions.
- Session: focus mode hides header, tabs and road caption; keys V / F / E (English) / Enter next / Esc stop; arrows in a mock. Chapter badge only after answering.
- End of session: "Focus next" from that session's errors with one primary "Practise these N".
- Mistakes: "Quiz the N due" first, then focus areas. Progress: diagnosis first, Settings folded. Deck tab right-aligned.

## Guided next steps (2026-12-19)
- Problem: after a session Today kept offering more questions with no reason, no "revise or not", no stop signal.
- Today's top box and the session end screen are now a numbered guide (`Guide`, `guideCtx`, `reviseVerdict`, `endSteps`):
  1. **Revise or not**: 2+ of today's (or this session's) errors in one chapter → "Revise X first" with Revise / Skip; else an open revision suggestion; else "No revision needed" and why (spread errors, none, switched off). Revised today shows ✓.
  2. **Next round**: cut to the minutes left of the daily budget (`fitBlocks`), with the baseline count and what it is for.
  3. **Stop for today** once the budget is reached ("Study 10 more minutes anyway" stays as a ghost button).
- Enter runs the step marked now. The end screen keeps "practise this session's errors again" folded below.
- Checked with a Node render of Today and `endSteps` on a copy of the live data (scratch `guidetest.js`); modeltest 34/34. Not checked in a browser: loopback TCP timed out on the PC that day.

## Rule notes match the topic (2026-12-19)
- Notes were picked by chapter, so a "divieto di sosta" question showed the whole sign-shape table (delineatori, senso unico).
- `notesFor(ch, subNames)` keeps notes whose title, or at least 2 body words, match the subtopic; other notes of the chapter fold under "Other notes for <chapter>". In a question only matching notes show ("Your note on <subtopic>").
- `noteHtml` drops lines that quote an old mock question about a picture (not shown here) and turns "→ E11:" into "Past mock:".

## Redesign (2026-12-19, design by Fable, reviewed by a front-end engineer and an HCI/motion expert)
- Spec: final SPEC.md with a "Decisions from review" table (kept in the session scratchpad, not in the repo). Built in four releases.
- **Release 1**: larger type scale on `--fz` (body 17 px, statement 29 px, nothing under 14 px) with a Text size setting (Normal/Large/XL, pref `textSize`, "Aa" button); new tokens; Today as a day header plus a `Route` of three stops; `Debrief` replaces the end screen; verdict order with one true statement, notes as folds with "does not fit", tags on keys 1–5, 600/250 ms Next guard. New prefs `textSize`, `noteHide`, `seen`, `marks`, `enMock` with defaults. `notesFor` matches on the note title only. Check: `node tools/guidecheck.js patente-web.html bank/quiz.json bank/notes.json`.
- Screenshots: Windows loopback was broken, so headless Chromium runs in WSL against a copy of the data (scratch `runshots.sh`, `shot.js`).
- **Release 2 (reading support)**: mark constants beside `ABS_RE` (no lookbehind; senza/ogni/nessun/solamente added; deve/può/anche only in the word line), `markText`/`MarkedText` on plain statements only, `WordLine`, `readingCause` with `B.wordStats` (e.g. "65% of statements with tutti are false"), tappable words in reading blocks ("You found 1 of 2"), key M, answer buttons with icons and "Correct answer", `LaneBar`, `Fig` + `Lightbox` (`<dialog>`), phone sticky answer bar. Pref `marks`: after (default) / always / off. English and mark use counted per session. 1603 of 7139 statements get a mark; guidecheck asserts text is unchanged once marks are stripped. Mock unchanged until release 3. `html.qfocus` (not `.focus`, which is the focus-area class).
- **Release 3 (shell and screens)**: app bar (bottom tab bar on phones, hidden while typing), Settings as a `<dialog>` sheet behind a gear, `--tabbar-h`; the top strip is now the **road to the exam** from `m.miles` (six clickable stops, "You are here", a panel with conditions and one action, a caption line); Deck numbers moved to the Deck tab, Deck › History holds old cards/tests. Today right rail and first-visit intro. Mock: English off by default (pref `enMock`), mocks with English stored `aided:true` and left out of last-3/M4/M5, no auto-advance, inline Finish/Leave confirms, 6×5 grid, mock Debrief extras. One app-level Enter handler clicks `[data-primary]`. server.py: `viewport-fit=cover` and background. modeltest now 44 checks.
- **Release 4 (motion)**: rows 3–27 of spec 6.2 in CSS (tokens `--t-*`/`--e-*`, keyframes fade-up/q-in/draw, `.fold` grid-rows folds, `:root[data-motion="reduced"]` and `prefers-reduced-motion` turn everything off, backdrop included). `vt()` (View Transitions, promises caught, 400 ms guard, `opt.list` turns on row names via `html.vtl`) only for tab changes, opening/closing a revision and Mistakes/Practice list changes; never around start/next/onEnd. `useChanged`/`LASTVAL` + `Fill`: ring, bars, road fill and Today's route move only when a value changed since last shown (none on first render or tab switch). Accordions (Mistakes group, NoteFold, route "why", Debrief optional fold) are button + `.fold`. Settings › Motion: System / Reduced (`patente-motion`, applied in the head script). No exit animations for sheet/toast (they unmount at once).

## Words I don't know (2026-12-20)
- In practice (not mocks) the "Words I don't know" pill or key W makes every word in the statement tappable; a tap saves it to `prefs.words` ({word:{n,q:[qid],d,own}}), tapping again removes it.
- Meanings: `bank/gloss.json`, one English gloss per word form in the bank (5,012), served by `server.py`; your own meaning (`own`) wins.
- Saved words show under any later statement that contains them; Mistakes › "Your words" lists them with examples, "Write my own meaning", "I know it now" and "Practise questions with these words" (up to 30).
- Also fixed: a pressed help pill lost its text under the mouse.

## Why the answer is what it is (2026-12-20)
- `bank/why.json`: qid -> one short English reason (max ~30 words) for all 7,130 statements, written for this app from the official answer; served by `server.py`.
- Picture questions (3,983) got a second pass using a description of each of the 413 pictures made by looking at the image (scratch `figdesc.json`, not shipped).
- Shown as "Why:" at the top of the verdict after a wrong answer (a "Why?" button after a right one) and under each wrong statement in the debrief.
- "This reason looks wrong" saves `prefs.whyFlag[qid]=day`; review those flags and fix `bank/why.json`. Reasons are unverified by a person: some are thin or generic.
- 2026-12-20: reasons for the 458 questions answered wrong so far were checked against the pictures (opened) and rules; 91 rewritten (change lists in scratch `why/chk/changes*.txt`).

## Release 2: model, daily walk, clock (22 Dec 2026)
- The page is split: `patente-web.html` (shell), `css/app.css`, `js/app.js` (helpers, storage, App, clock), `js/model.js` (the model), `js/coach.js` (screens), `js/deck.js`. `server.py` serves `/js/*.js` and `/css/*.css` with ETag revalidation. `tools/pagejs.js` joins the scripts for the node tests.
- Model per `docs/EVALUATION-MODEL.md`: `readiness` (beta-binomial on app `MOCK-*` mocks, September prior fading out by the 5th), `questionRisk`, own-answer chapter rates (40 answers), `subValue`, `sidaQueue`, new closing rules, `bookingChecks`, milestones M0 first mock / M1 wording / M2 40 answers / M5 booking rule.
- Today is a walk: cold mock (can be skipped for the day), review of today's errors (3 siblings per error), practice 30 (10 re-asks, 10 old SIDA, 15+ new), then 15-minute extras one at a time; break note every 45 min; stop at 2 h 30. Default budget 45 (a saved budget in Settings wins).
- Each round's questions carry the model's risk; it is logged with the answer (event index 7) and the reason shows after answering (not in mocks).
- Clock: `useClock` in `js/app.js` saves `clk-` sessions (no answers) every 5 min and when the page hides; Today shows a clock chip.
- `tools/fitcheck.py <db.json>`: the fit gate (needs 500 own answers; 230 now). `tools/school_overlap.py`: school sheets are made from mock errors (selection, not an import error), so they stay out (`SCHOOL_OK=false`); their import date 2026-06-01 is a placeholder.

## Release 3: GUI redesign (22 Dec 2026)
- Tabs: Today, Mistakes, Progress, Deck (Practice is "More practice" inside Today, open after the day's mock).
- One file per screen: `js/shell.js` (shared UI, road, app bar), `js/session.js` (rounds, debrief, day walk), `js/readiness.js` (ReadinessCard, RangeBar, BookingChecklist, TimeCard), `js/today.js`, `js/mistakes.js`, `js/progress.js`, each with `css/<name>.css`.
- Today: the walk on the left, readiness card and time on the right (one column on a phone). Mistakes: Due / Old SIDA (queue order, with why) / Your words. Progress: readiness with the app-mock chart, time, milestones, chapters (40 own answers each); calibration from 500 answers.
- Built by five parallel builders, reviewed on screenshots by six (UX, front-end, HCI, SME, PO, QA; 83 findings, 2 blockers), fixed, then QA passed.
- Defaults: budget 45 min, booking buffer 21 days.
- `GET /api/stats/fit` (read-only): `tools/fitcheck.py` `analyse()` on the live log, loaded by path without .pyc; keys `decision` (wait/keep/switch), `decision_line`, `own_non_mock`, `gate_n`, `with_logged_risk`, `logged_all`/`logged_last7` (n, wrong_rate, log_loss, auc, cal_slope, cal_intercept, reliability bins), `backtest` (null below 500), `version`, `logVersion`, `computed_ms`, `cached`. Cached per (logVersion, hash of tests) so prefs/card saves do not recompute; computed outside LOCK. A failure is 503 `{"error", "reason"}` (`missing_tool` when tools/fitcheck.py is absent, else `failed`), cached 30 s per key. Also `chapter_term` {bank, need, chapters_at_need} and `testsHash`. fitcheck: the switch rule now compares log-loss and AUC on the last 7 backtest days (slope too), as the doc says; the fixed model and the refit carry questionRisk's chapter term (own non-review answers before each answer, decayed 21 d, from 40 answers, shrunk k=40, clamped .01-.95; qid->chapter from bank/quiz.json) as an offset. Backtest builds days in one pass and grows the training set; per-day refits are memoised by training-set fingerprint, so after the first call only the newest day is refitted (5,000 own answers: ~6 s first call, ~0.2 s after). Selftest covers chapter-term parity and the last-7 rule; servertest covers 503, the prefs-save cache hit and a 40+ chapter. Note: the screenshot harness copies no tools/, so Stats there shows the fit check as unavailable (503 missing_tool).

## Release 4: Stats tab, exam-date plan, history-replay fixes (22-25 Dec 2026)
- Stats tab (`js/stats.js`, `css/stats.css`) shows the model at work; `GET /api/stats/fit` runs `tools/fitcheck.py` on the server (module cached: restart the container when fitcheck.py changes).
- Exam date in Settings: `timeLeft` works out minutes a day to be ready 3 days before (`READY_BEFORE`), raises the plan budget up to `DAY_CAP`, gives the earliest realistic date when too soon; `courseToDate` splits the days into Build / Sharpen / Final; `bookLine` is the one-line text.
- Replay of the real history (60 SIDA mocks, 3 app mocks) gave four fixes, commit 5936749:
  - one-mock 80% range (`betaBinomQuant`, `ready.Plo/Phi`) instead of the range of the average (held 43% of SIDA mocks, now 87%);
  - prior from the log's SIDA mocks (`sidaPrior`, half-life 14 d, worth 3 mocks fading to 1); `SEPT_PRIOR` is only the fallback; M3 now measures from that prior;
  - fit gate: 7 backtest days and 900 held-out answers before "switch";
  - a mock's day is the Rome day of its first answer (`romeDay`, `startOf`).
- Deferred: own-answer risk bumps look ~2x too strong; per-question difficulty. Revisit once fitcheck passes the gate.
