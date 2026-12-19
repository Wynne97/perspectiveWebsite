# Question intelligence

Sign in at /admin/ and select **Questions**. The tab loads on demand through the same admin_stats endpoint as System. Use **Refresh** to reread the catalog and queue. **Export results** downloads the current filter across all pages as JSON. It includes unpublished question text, so treat the file as internal. It contains no member IDs, individual responses, Firebase tokens or edit versions.

## A first review

1. Select Identity and sort by Best balance. Expand a question to see valid counts, completion and linked follow-ups. Search for a profile field such as identity.isParent to find related questions.
2. Select Needs review. Identical prompts can be appropriate in different communities. A bond without a linked follow-up is an editorial opportunity. Missing prerequisites and invalid options need closer inspection.
3. Change status or sequence on an individual question, then confirm **Save settings**. Lower sequence numbers come first. Clear the input to remove the number. An identity sequence only orders the identity set. A round has its own order. Refresh Plans after changing a question in its library.

Saving changes future delivery only. The server checks the question version, prevents disabling questions found in current or future daily plans and restricts activation of malformed or conditional questions. Check round references before pausing a question. No questions are automatically activated, removed or reordered.

## What is counted

The catalog covers Firestore content documents, including identity questions, polls, hot takes and game questions stored there. Separate game engines outside content are not included. Religion and nationality community scopes and the retired IDs from Scripts/activate_content.py are excluded.

Counts use current users/{uid}/queue documents. A delivery is an assignment with an explicit answered flag. Renewals can overwrite older assignments. Per-community instances roll up to the template. A member may have several assignments. The audience filter selects catalog targets, not demographics of respondents.

Completion is answered assignments divided by assigned questions. Breakdowns require ten distinct members making valid picks. Declines, unknown choices and missing option IDs count toward completion only. Rankings use first picks. Balance is normalized Gini impurity, 100 × (1 − sum of squared answer shares) / (1 − 1 / choice count). It measures evenness, not quality or statistical confidence. One choice with at least 90% of valid picks triggers a review.

The endpoint reads the catalog plus up to 25,001 queue documents per refresh. Above 25,000, it suppresses all metrics from the incomplete scan. Move to incremental aggregate counters before scaling the pilot.

## Release and verification

Deploy the Flutter repository's updated admin_stats function before publishing admin/index.html, admin/questions.css and admin/questions.js together. The existing statsUrl and administrator membership check apply. No new client Firestore permissions or service keys are required.

Run the website test with Node, Playwright and Chromium.

```sh
node tests/flows/question-intelligence.cjs
```

From the Flutter checkout with function dependencies installed, run the following on a clean demo emulator. The integration test uses local packs, simulated answers and a mocked identity verifier.

```sh
python3 -m unittest discover -s functions/admin_dashboard
java -jar "$FIRESTORE_EMULATOR_JAR" --host 127.0.0.1 --port 8917 --project_id demo-questions --rules firestore.rules
# In another terminal
python3 tool/question_report_emulator.py
```
