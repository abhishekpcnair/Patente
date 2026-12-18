# Handoff: Patente drill app (18/12/2026)

Branch `feat/learning-model`. `main` is what the lab runs. Do not merge to `main` before the owner says go:
a push to `main` goes live within the hour.

## Goal
The owner sits the Italian patente B theory exam by the end of January 2027, after 3 fails
(27/02: 4 errors, 07/04: 8, 04/06: 6; pass is 3 or fewer). The mock average is about 6.
Most errors are reading errors (Italian wording, changed answers), not missing rules.
Weak areas: signs, right of way, insurance (RCA).

## What is live (`main`)
- https://patente.abilabs.cloud on i3, container `patente`. LAN and hotspot only; Tailscale gives 403.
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
Learning model for the Quiz tab:
- `server.py`: new collection `seen` (answer log), left out of `/api/state`; read it from `/api/seen`.
- `bank/quiz.json`: each question is `[chapter, text, answer, figure, subtopic]`; 656 subtopics.
- `patente-web.html`: `mastery()`, `smartDraw()`, `patterns()`; chance to pass a mock, "Smart practice",
  chapters weakest first, "How you miss" panel.
- `bank/sources/`: the two official lists, for step 0 (see `bank/sources/README.md`).

To test: copy `server.py`, `patente-web.html`, `bank/` and a copy of `data/db.json` to a scratch folder,
run `python3 server.py --port 8799` there, and use headless Chromium at phone width. Never test on the live deck.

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
