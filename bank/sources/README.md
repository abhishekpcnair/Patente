# Official list files

Raw material for the rebuild of `bank/quiz.json` from the ministry's own lists. The page does not read these files.

| File | What | Source |
|---|---|---|
| `official-ab-2021.json` | The list in use at exams, as `[number, text, true/false, chapter]`. Text taken from the PDF "Patenti AB (italiano)" dated 26/09/2021. 7,020 rows; the PDF text extraction may have lost some. | https://www.ilportaledellautomobilista.it/web/portale-automobilista/listati-quiz-patenti |
| `listato-2024.txt` | The new list, not yet in use. 7,185 questions in 701 blocks. A block header is `CCBBB) [figure]`; a line is `V01)` or `F05)` plus the text. | https://www.mit.gov.it/normativa/circolare-protocollo-19281-del-05072024 |
