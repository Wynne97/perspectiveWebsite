# Weekly connection review

The admin landing page asks whether people who contributed together last week did so again this week. The report is read-only. Questions, Schedule and Games support content work. Communities, Matching and Activity show how people meet. Organizations remains available under Administration.

## Weekly routine

1. On the same weekday each week, refresh Overview and download the JSON. Check the dates and denominators first. The report uses rolling weeks, so exports a day apart overlap.
2. Review the suggested actions. If there are no tables, look at waiting requests. With fewer than ten tables, collect more observations. Ten is a review threshold, not statistical confidence.
3. Pick one change and record its date, target audience, format, expected outcome and baseline counts. For example, try one organization game with different answers after running one with shared answers. Keep the question and audience comparable.
4. Once the changed week has matured, compare the share of tables with at least two contributors by format. Check overall returning pairs the following week. The report cannot attribute returns to a particular prompt, organization or format. Changes in who joined and automatic seating can influence both measures.

## Contract for a future reviewer

Use the exported JSON or the verified admin endpoint `admin_stats` with `{"action":"connection_review"}`. No scheduled jobs or agent credentials are installed. Prefer the export for an external reviewer. Keep small aggregate counts within the admin team.

- Require schema 1 and rulesVersion 1. Stop on an error or unfamiliar version. A null rate means there was no denominator.
- Read current and previous, days, formats and actions. Cite dates and counts with each recommendation. Return one proposed experiment for human review. Never call a write endpoint as part of review.
- Rule codes are no_tables, small_sample, weak_start (most tables had zero or one contributor), participation_drop (at least 10 percentage points down, both weeks at least ten tables), no_returns (at least ten eligible pairs and none returning), and next_test when no warning applies.
- Rates are percentages. The three seven-day windows end at yesterday's midnight UTC, exclusive. Each table is assigned by creation time and gets 24 hours of chat. A pair counts once per week if both seated members posted at the same table. Four contributors create six pairs. A shared table does not prove direct exchange, friendship or an offline meeting.

## Release and limits

Deploy the updated admin_stats function before the static admin files. The report uses existing table and message metadata, without reading chat text. It runs on demand with one message query per table. Above 400 tables or 12,000 messages in the three weeks, it returns an error instead of a partial report. Move to incremental aggregation before expanding to busy communities.

Run `node tests/flows/admin-overview.cjs` with Playwright and Chromium for an offline mobile and desktop check.
