# iPerspective website

This repository serves the public site, organization pages and admin tools.
Work on `main` goes to the domain. The companion app and Firebase functions
live in `Wynne97/iperspectiveflutter` on `today-choice`. Check both repositories
when changing payloads. A website push does not deploy functions or update
a member's installed app.

## Product direction

Help members learn about themselves and form relationships through shared
activities. Start each experience with a purpose, an eligible population and
one understandable reason people are grouped. Keep joining, contact and
continued participation voluntary. Admin manages experiments. Organizations
should eventually choose vetted templates for their members.

## Recent changes and where to look

- `discover.html` offers three demos without registration. Flutter links here
  from Today → Play. Trying a demo does not make anyone visible nearby.
- `admin/index.html` loads the admin shell. Experiences → Question Circles
  uses `admin/circles.js` for drafts, previews, templates, live controls and
  outcomes. The One-to-one tab is separate. See `docs/admin-overview.md`,
  `docs/admin-questions.md` and `docs/admin-organizations.md`.
- `admin/testers.js` lets admins find existing adult accounts by exact
  username or email, review a private roster and explicitly send invitations.
  Launch grants access. Sending notifications is a separate confirmed action.
  The roster shows status without answers. Live controls require the matching
  `question_circles` deployment. See the Flutter repo's `docs/question-circles.md`.
- **Two sides** adds 50 pairs across 10 themes to the editable circle builder.
  Each combines a belief and a decision. The app's solo and pass-the-phone
  choices stay local. Admin receives no local responses. Live participants
  answer separately inside the existing adult Question Circles pilot.
- `admin/pairs.js` is generated. Edit `assets/perspectives.txt` in the Flutter
  repo and run `python3 tool/export_pairs.py` there with both repos side by side.
  Review the generated file and bump the asset version in `admin/index.html`.
  Never include member data in this public bundle.

## How to try Two sides

1. Open `/admin/#experiences` and choose Question Circles. The builder requires
   a draft or local preview. Leave an active pilot alone while testing.
2. Expand **Two sides** and select Trust → First impressions.
   **Shared goal** groups by learning intent and runs the belief and decision
   on successive days. Different views are possible but not guaranteed.
   **Shared belief** groups by the belief itself and runs the decision on day one.
3. Load the private draft before adding testers. Loading replaces the plan and
   clears the roster. Review the preview, prompts, clues and audience. Both
   modes default to invited testers, group chat off and mutual contact off.
4. For an authorized live test, add at least three eligible adults, launch,
   select recipients and confirm Send invitations. Enough testers must choose
   the same opening answer to start. No live test is needed for the native
   Flutter demo under Today → Play → Two sides.

## Development plan

1. Validate the first pair with friends. Record confusing steps and ask if
   participants would voluntarily play together again.
2. Add versioned question IDs, dimensions, intended outcomes, audience,
   follow-up links and reviewed sequences to the question library. Preserve
   the distinction between identity facts and changeable opinions.
3. Compare grouping approaches in cohorts with equivalent duration, prompts
   and contact settings. The two starter modes differ in length, so raw
   results cannot isolate the effect of matching. Measure starts, participation,
   repeat play and voluntary connections with explicit denominators.
4. Support purpose-specific templates for clubs, learning and accountability.
   Online matching and profile display require separate consent. Show why
   people were introduced and avoid exposing individual answers to admins.
5. Pilot with adult organizations first. Provide verified membership, role
   controls and aggregate reporting with small-group suppression. Schools
   require a separate supervised design that protects minors. Hospital staff
   and patient programs need distinct privacy boundaries.

## Verification

Run from the website root with Node, Playwright and Chromium available.

```sh
node --test tests/*/*.test.cjs
node tests/flows/admin-overview.cjs
node tests/flows/question-intelligence.cjs
```

The admin flow intercepts network requests and exercises mobile and desktop
layouts. Check the private defaults and both grouping modes. Keep tests
offline. Do not send invitations, launch experiments or change production
data as a side effect of testing. Update both root guides as the pilot evolves.
