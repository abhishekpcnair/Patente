# How the app evaluates and picks questions (decided 22 Dec 2026, not built yet)

## Final decision (advisor)
- Stage 0 now: fixed rules and coefficients, risk logged for every answer and used to order queues and show reasons.
  Stage 1 at 500 own non-mock answers: refit intercept + one history slope (L2 to current), Thompson draw for unseen subtopics;
  switch only if over 7 days (fit to day d, score d+1, mocks held out) log-loss -0.01, AUC +0.02, calibration slope 0.8-1.2.
  Stage 2 at 2,000: shared-parameter BKT for closing mistakes, Monte Carlo readiness; each kept only if it beats the rule on 10 mocks.
  Fallback: AUC < 0.60 or top risk bin not beating base rate for 7 days -> fixed queue + Leitner. Never DL or per-chapter BKT/Elo.
- School sheets excluded until 20 overlap questions are hand-checked; if first app asks are >=40% wrong (n>=30) they are hard -> front of queue, else fix import.
- Session 45 min, 6 days: cold mock 20 min (quota, unseen first, timed, no English, no revision before); error review ~12 min
  (rule + glossary + 3 sibling items, same subtopic/sign, unseen first); training 30 q: due re-asks max 10 (Leitner 1/3/7/14, wrong resets),
  old SIDA misses 10 (95 always-wrong, Sept mock misses, late topic, early topic, school), fresh unseen >= 15 by v_s, late chapters first,
  max 4 per subtopic, interleaved. Within a rule (fresh and sibling draws), unseen first, then harder for learners in general more likely:
  weighted draw without replacement, weight exp(z), z = (b0 - mean)/max(sd, 0.2) within the candidates, b0 from Via Libera (bank/difficulty.json; the 0.2 floor keeps rules of near-equal difficulty close to random;
  added 25 Dec 2026: in the replay b0 ranked errors better, SIDA mock AUC 0.594 -> 0.620, own 0.571 -> 0.583, but did not lower
  log-loss, so it is used for selection only, never in risk, readiness or expected errors). Subject test only for a subtopic missed in 2 of last 5 mocks, after the mock.
- Extras after the plan (15 min each, stop at 2 h 30): new questions on today's error rules; 20 more new questions from the whole bank
  (same order as the daily fresh block; added 25 Dec 2026 because 72-79% of mock errors in the replay were on questions never missed);
  10 more old SIDA misses; revise the rules recent mocks hit; a second mock (30+ min left, max 2 a day, 1 h apart; first outside Build).
- Risk: logit p = logit(theta) + 1.0*[missed on SIDA topic sheet or mock] + sum 0.5^(days/21)*(+1.2 own wrong, -1.3 own right);
  unseen p = theta; chapter term 0 until 40 own answers, then own rate shrunk k=40. Fresh value v_s = quota_c*(n_s/n_c)*p_s,
  p_s=(wrong_s+2)/(answers_s+10) over own + SIDA topic/mock.
- Closing: 1 right in app; always-wrong 2 right on different days; 4 different right in a row in a subtopic closes its single misses.
- Readiness: beta-binomial on mocks only. Prior from the SIDA mocks in the log (SIDA-X + SIDA-M-X merged, 23+ answers, newer
  weighted 0.5^(age/14 d)), worth 3 mocks when fresh, halving every 14 days, never under 1 mock; Beta(18.9,71.1) only when the log
  has no SIDA mock. The prior loses 0.6 of its weight per app mock, gone at the 5th; app mocks weighted 0.5^(age/14 d) from their
  first answer. Show the 80% range of ONE mock (beta-binomial 10-90%) as the range; the range of the average is secondary (Stats).
  A mock's day is the Europe/Rome day of its first answer, not the device-dated t.date.
- Fit gate (tools/fitcheck.py): "switch" needs 7+ backtest days and 900+ held-out answers, otherwise "wait".
- Booking: last 10 mocks over 7+ days, fresh, timed, no English: 8+ at <=3, at most one above 4, none above 5, mean <=2.5,
  no subtopic missed twice in the last 5.
- Changes vs earlier: no SIDA chapter levels; school 0 until checked; old misses 10 a session; daily mocks from day 1 (diagnostics in
  the fresh share); one mock of 5 allowed; subtopic not chapter; real exams out of readiness; siblings after each error.
  Unchanged: no revision before mocks, M1 Reading reopened, 6 x 45 min.

Process: SME, exam invigilator and driving instructor panel; advisor decision; backtest on the full SIDA history; statistics and algorithm (ML/Markov) expert reviews; final advisor call. Inputs are kept below.


## Panel brief: how should Revenge Round evaluate this learner? (22 Dec 2026)

## The learner and the exam
- Italian patente B theory: 30 true/false statements, 20 minutes, pass = 3 errors or fewer. Questions per chapter follow a ministry
  quota (25 chapters; most give 1 question, some 2: e.g. Segnali di precedenza 2, Norme varie e autostrade 2, Distanza di sicurezza 2).
- Not a native Italian reader. Failed 3 times: 27 Feb 2026 (4 errors), 7 Apr (8), 4 Jun (6). Exam not booked; aiming end Jan to early Apr 2027.
- Studied on SIDA (patenteonline.it) for months, now switching full time to this app.

## Timeline of SIDA evidence (all imported: 7,216 answers, 1,510 wrong = 21%)
- Topic sheets ("schede per argomento"): May-June 2026, taken WHILE LEARNING, one subject at a time, around the 3rd exam.
  Owner's own words: "SIDA tests I have taken really early when I was learning as well ... the last few tests were when I was
  prepared the most ... in the last few chapters since it was limited I couldn't take them" (SIDA locks some sheets; A*12, A*13,
  H*6 gone; later letter groups J-N have far fewer answers: 85-258 vs 500+ for B, C, G).
  Topic sheets by letter group in the order taken: A 35%, B 17%, C 22%, D 13%, E 15%, F 21%, G 19%, H 16%, I 19%, J 18%, K 14%, L 18%, M 21%, N 15%.
  Overall topic sheets 18% wrong.
- School sheets ("schede scuola", exam-style mixed): June 2026, 36 sheets, 28% wrong, errors per sheet 2-14 with no clear trend.
- Mocks (exam simulations, 30 questions, mixed): 61, all September 2026 (after the 3rd fail). 23% wrong, about 7 errors average.
  12 with exact dates, in order (1-10 Sep): 5, 7, 7, 6, 9, 7, 7, 6, 6, 3, 4, 10 errors. In sheet order: first third 7.9, middle 5.7, last third 6.1.
  Only 2 of 61 mocks at a passing 3 errors.
- Real exams: 4, 8, 6 errors.

## Per chapter: wrong rate on topic sheets (May-June, learning) | school sheets (June) | mocks (Sept)
Definizioni 12% (68) | 11% (9) | 24% (124)
Segnali di pericolo 19% (629) | 22% (211) | 17% (163)
Segnali di divieto 19% (449) | 36% (90) | 30% (127)
Segnali di obbligo 13% (328) | 23% (65) | 17% (102)
Segnali di precedenza 28% (264) | 38% (120) | 30% (64)
Segnaletica orizzontale 25% (210) | 29% (48) | 26% (70)
Semafori e vigili 16% (232) | 31% (35) | 20% (59)
Segnali di indicazione 16% (315) | 24% (91) | 18% (160)
Segnali complementari 22% (181) | 20% (59) | 18% (39)
Pannelli integrativi 15% (260) | 21% (29) | 17% (60)
Limiti di velocita 18% (111) | 20% (5) | 31% (68)
Distanza di sicurezza 20% (51) | 20% (5) | 26% (39)
Norme di circolazione 12% (208) | 25% (20) | 25% (97)
Precedenza e incroci 28% (86) | 0% (3) | 16% (104)
Sorpasso 20% (59) | 0% (2) | 26% (35)
Fermata, sosta 19% (102) | 0% (7) | 26% (47)
Norme varie e autostrade 20% (142) | 36% (45) | 33% (95)
Luci e dispositivi 12% (128) | 47% (30) | 26% (47)
Cinture, casco 11% (92) | 20% (5) | 12% (40)
Patente, punti, documenti 21% (38) | 36% (28) | 31% (55)
Incidenti stradali 26% (62) | 47% (17) | 32% (25)
Alcool, droga, primo soccorso 15% (94) | 11% (9) | 31% (36)
Responsabilita e assicurazione 20% (75) | 40% (20) | 30% (37)
Consumi e ambiente 14% (76) | 25% (4) | 20% (25)
Veicolo e manutenzione 18% (197) | 36% (11) | 26% (73)
Worst SIDA subtopics: green traffic light 13/23 wrong, priority-to-the-right crossroads sign 14/27, duties after an accident 10/20,
load sticking out lengthwise 10/21, gravel sign 14/38, uneven road 12/45. 95 questions wrong every time they appeared on SIDA.

## Other findings
- Reading traps are NOT the issue: 21% wrong on statements with "non"/"sempre"/"mai" and 21% on plain ones; no true/false bias.
  The owner's error cards (106) are tagged mostly K "didn't know the rule" (45) and L "Italian wording fooled me" (23), D "changed/doubted" 16, R "rushed" 12.
- Speed: answers under 5 s 15% wrong, over 10 s 30% wrong (hard questions take longer, so not causal).
- In this app (last 2 days, 58 own answers): questions wrong before on SIDA were wrong again 43% (24/56) vs 17% for ones right on SIDA.
  App mistakes re-asked were right 13 of 17 times.
- The owner said no to a separate drill of the 95 always-wrong questions.

## What the app does now (released; under review, can be changed or reverted)
1. Starting level per chapter from SIDA, weighted by source: topic sheets 0.4, school sheets 0.8, mocks 1 (pulled toward the overall
   rate, then replaced by own answers as they come). SIDA answers don't fade and don't count as "own" answers.
2. Old SIDA mistakes are re-checked 10 per session (from the 21st own answer); one later right on a SIDA mock is closed (898 open).
3. Milestones: M0 baseline 120 own answers spread by exam weight (58 done); M1 Reading marked DONE from SIDA (trap vs plain rate);
   M2 coverage every chapter <=10% (<=7% double-weight) with 20+ answers; M3 mistakes cleared, E<=2.5; M4 4 of last 5 mocks <=3 errors;
   M5 book: 3 mocks in a row <=2 errors on 3 days, E<=2.0, 400+ answers. E = expected exam errors = sum quota*rate.
4. Before a mock or chapter test the app advises: finish baseline; up to 2 subject tests (20 q) on costly chapters (rate>=20% or
   too little data: under 60 weighted SIDA answers and under 10 own) not practised this week; revise up to 3 chapters' weak rules
   (subtopic 5+ answers, 2+ wrong, >=25% and >=1.25x average), skipped 3 days after a revision.
5. Daily plan 25 min: reviews of own mistakes, 10 old SIDA mistakes, baseline/weak blocks, fresh mixed questions; mock every 3 days after baseline.
Current model: E about 6.0 expected errors, pass chance 11%.

## Proposed model: weigh the evidence and pick quiz questions (draft for review)

## What the learner's own data says (backtest, 22 Dec 2026)
Question level (the same question seen again later):
- Wrong on a topic sheet (May-June) -> wrong again in a Sept mock 41% (208 q) vs 18% when right (897). Odds x3.2.
- Wrong in a Sept mock -> wrong in the app now 44% (31) vs 18% (22). Odds x3.6.
- Wrong on a topic sheet -> wrong in the app 32% (37) vs 19% (101). Odds x2.0.
- Wrong on a school sheet -> wrong in the app 37% (19) vs 20% (15).
- Mock questions never seen before on SIDA: 18% wrong (620). App questions never on SIDA: 20% (46).
- Ranking held-out answers by history: the riskiest 20% hold 43% of the errors (55% error rate vs 26%).
Chapter level:
- Sept mock chapter rates do not agree with themselves: split-half correlation across chapters -0.06 (25-160 answers per chapter).
- Predicting each chapter's Sept mock rate: the single overall rate (MSE 34, pure binomial noise 25) beats topic-sheet chapter
  rates (72) and school-sheet rates (53). Topic vs mock chapter correlation 0.33, school vs mock 0.44.
- Adding the chapter's topic-sheet rate to question history adds nothing out of sample.
Data caveat: questions that appear on both a school sheet and a mock are wrong 75% in the mock whether or not they were right on the
school sheet (229 q). Likely a matching/selection artefact of the import; school-sheet evidence is treated with caution.
A first logistic fit on all sources overfitted and did worse than the base rate out of sample: too few overlaps per source to
learn separate weights per source. Hence the simple pooled rule below.

## Conclusion from the data
- The learner's weakness lives in specific questions/rules, not in chapters. Chapter differences from SIDA are mostly noise.
- "Missed before" (any SIDA source, any date) roughly doubles to triples the odds of missing again. Early topic sheets still carry
  this question-level signal; they are bad only as a chapter LEVEL.

## Model
1. Two jobs kept apart.
   - Measure: daily cold mock, drawn by ministry quota, unseen questions first, no adaptivity, no English, no revision before.
     Only mocks feed readiness.
   - Train: everything else is adaptive.
2. Readiness. Mock errors ~ Binomial(30, theta). Prior on theta from Sept mocks (mean 6.3/30) worth 3 mocks; each app mock
   adds 1; older mocks fade with a 14-day half-life. Show E = 30*theta and the pass chance (<=3 errors) as an 80% range.
   Booking rule as decided (last 10 mocks: 8+ at <=3, none >4, mean <=2.5).
3. Question risk for training (logistic, pooled). SUPERSEDED: the coefficients below (+0.4 for 2+ misses, -0.9 per right)
   are the early draft; the model in use is the "Risk" line at the top (+1.0 SIDA miss, +1.2 / -1.3 own, no +0.4 term).
   logit p_q = logit(theta) + chapter term + 1.0*[missed on SIDA at least once] + 0.4*[missed 2+ times]
               + own app history: each own wrong +1.2, each own right -0.9, recency half-life 21 days.
   Chapter term is shrunk hard to 0 (worth 200 answers) until the chapter has 40+ own answers.
   Coefficients start from the backtest (x2.7 odds ~ +1.0) and are refitted on own answers every 300 answers, checked
   by calibration (predicted vs actual error rate in 5 bins).
4. Picking questions (each training session, about 25 questions):
   value(q) = exam weight of its chapter per question (quota_c / n_c) * p_q * learn gain
     learn gain: 1.0 for a question in the review queue, 0.6 for a related question from a weak subtopic, 0.4 for unseen.
   + information bonus for subtopics with no own answers (so unknown chapters get sampled: the 10 late chapters first).
   Constraints: max 4 per subtopic, chapters interleaved, at least 30% unseen questions, errors from today's mock first.
5. Closing old mistakes: closed when p_q < 15%. In practice one right answer in the app takes a single SIDA miss from ~40% to
   ~15%; an always-wrong question needs two right on different days.
6. Checking it works (going forward): weekly calibration plot; mean mock errors trend; share of errors coming from the review
   queue vs fresh questions; if the history ranking stops beating the base rate, fall back to plain spaced review.

## Stats expert review
Verdict: helps with changes. Question signal real; but objective/coefficients/coverage would re-memorise old items while most exam errors come from items never missed.
Sound: measure (cold quota mocks) vs train split; drop chapter levels (split-half -0.06); pooled +1.0 for missed-before; refusing per-source weights; Binomial(30,theta) fits (mock SD ~2 vs 2.2).
Wrong/risky:
1. Objective: expected old-miss items per exam = 30*898/7100 ~ 3.8, at 40% wrong ~1.5 errors; clearing all saves <=1.3. Need -3.5 errors (6 -> 2.5); ~4.7 errors come from ~26 other items at 18%: fresh-item error rate must fall 18% -> 8%. Value by rule footprint in bank ((rule items/7100)*30*p_rule*transfer); after each error serve 3-4 sibling items of the same rule/sign (item memory transfers little: right-on-SIDA later 18% = never seen); unseen floor 30% -> 50%.
2. Learn-gain 1.0/0.6/0.4 invented and favour review queue: drop or reverse.
3. Coefficients inconsistent: from 40%, one right at -0.9 -> 21% not 15%; set -1.3 or close at 22%. Drop +0.4 for missed 2+ (not shown) or fit on the 95.
4. Matching artefact: school+mock 75% wrong regardless; likely import merges different questions with same text but different figures. Re-key on text+image before trusting cross-source odds (incl. 41%); exclude school sheets until then.
5. Refit only intercept + one history slope with L2 to current values (300 answers ~60 errors too few); fix half-life 21 d.
6. Booking rule too strict: at true mean 2.5 (~76% pass) "none >4 in 10" holds 35%; at 2.0 (86%) 62%. Allow one mock >4.
7. Readiness prior: start decay at app start or Sept prior vanishes.
Minimum version: plain spaced review + daily mocks gives ~80%. Add: daily cold mock as only readiness measure with Binomial range; per error: rule + glossary + 3 sibling items now + Leitner re-ask 1/3/7/14 d; old SIDA misses fixed-order queue 20/day (always-wrong, mock misses, rest), close after 1 right (2 on different days for always-wrong). Logistic selector only if mock errors stall above 4.

## Algorithm expert review (ML / Markov options)
Verdict: use the statistical model now; let it learn by refitting a few shared weights, not a network. DL (DKT/SAKT/transformers) pointless for one learner (needs 1e5-1e6 answers from many learners); only useful DL piece: offline text embeddings to find same-rule sibling questions.
(a) p(wrong): pooled logistic with backtest priors now (= PFA); refit with L2 toward priors at ~500 app answers (gain -0.01..-0.03 log-loss); shared-parameter BKT (2-state Markov: learn/slip/guess shared) at ~2,000 answers, mainly for an honest "learned" probability to close mistakes; BKT/Elo per chapter ~never (weakness is in questions); FSRS defaults now, fit forgetting at ~1,000 re-encounters; DKT never.
(b) selection: keep deterministic value = exam weight x p_q x learn gain with constraints; at ~500 answers replace info bonus by Thompson draw from subtopic Beta posterior; no bandit rewarding "most wrong" (rewards difficulty not learning).
(c) readiness: mocks only, beta-binomial (overdispersion); at ~2,000 answers a Monte Carlo from question p_q, kept only if it beats beta-binomial on 10 mocks.
Staged path with rolling-origin validation (fit to day d, score day d+1, mocks held out): switch only if over 7 days log-loss >=0.01 lower, AUC >=0.02 higher, calibration slope 0.8-1.2 (0.01 nat needs ~900-1,000 held-out answers). Fade of old SIDA (half-life 60/120 days/none) chosen by the data at stage 2. Fallback to plain spaced review if AUC <0.60 or top risk bin stops beating base rate for a week.
Risks: exclude school-sheet duplicates from fit/eval (artefact); drift (daily refits + fading); unreached late-chapter questions prior = overall rate never "safe"; show risk as a plain reason; embeddings only if neighbours' next-day error rate beats same-subtopic.
