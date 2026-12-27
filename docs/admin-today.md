# Today

Runs the "settle it" question people get on Today, without a deploy. Open `/admin/#today`.

- **Calendar:** which question runs each of the next 14 days. A day with nothing chosen takes the next one in the list. Once somebody has opened Today, that day's question is out and can't change.
- **Questions:** write, edit, delete and switch them on. Only "Weigh it", "Take a stand" and "Look ahead" run in the app so far. They need three answers of 12 characters and a question, or short version, of 30.
- **Five days** and **Crews:** the plan for what isn't built yet. Saved, not live.

With nothing switched on, the app uses the questions in the Flutter repo's `functions/config/today_questions.json`.

It uses `today_load` and `today_save` on `admin_plans`. Rules live in `functions/today_plan.py`. The page repeats what fits, the server decides. Saving from an older window is refused.

Release `admin_plans` and `today_things` first, then the website.

Test: `node tests/flows/today.cjs` with Playwright and Chromium. Set `TODAY_API` to run it against a local `admin_plans`.
