# Organizations page for leaders

Dec 10, 2026. Shane and Claude.

## Why

Leaders (pastors, principals, athletic directors, gym owners, HR leads)
should read why iPerspective is good for their community before they meet
a form. Today `/organizations` is the sign-up form itself. The page sells
two things: what their community gains (people who share a place actually
meet), and engagement they can see. Then an easy sign-up with Stripe.

## Goals

- Speak to leaders about their community, not about software.
- Show what works today inside one organization: introductions by the
  member's identity answer, small tables, weekly crews, lasting clubs, the
  dashboard.
- Show the vision in a clearly labeled "Coming next" section: their
  community's opinions next to others of the same kind ("Grace Church next
  to churches across New York"), totals only.
- Make starting feel small: about 5 minutes, 4 steps, pay on Stripe.

## Non-goals

- No new app features. The page describes what exists, plus one labeled
  "Coming next".
- No member sign-up on the website.

## Anti-goals (a failure even if it works)

- Any invented number, testimonial or customer logo. There are no customers
  yet; example numbers are labeled as an example.
- Promising seating across churches. Religion is never a seating reason
  (`NOT_A_REASON`); cross-organization means opinions and totals only.
- "Control your members" language. Leaders shape the question and see
  totals; members control their own answers.
- Promising "never names" while the dashboard still lists member names
  (see Constraints).

## Approaches

1. **Now and next (picked by Shane).** What works today, plus a labeled
   "Coming next" for the cross-organization opinion view. Honest and still
   shows the vision.
2. Within-organization only. Safest, but hides the vision Shane cares about.
3. Lead with the network ("every church, school and gym, connected").
   Biggest pitch, but sells unbuilt features to paying customers.

## Design

Pages:
- `organizations.html` becomes the leaders' page.
- The current form moves to `organizations-join.html`, served at
  `/organizations/join` via `_redirects`. Its `STRIPE_PAYMENT_LINK` success
  URL changes to `https://iperspective.app/organizations/join?paid=1`.
- Every "Get started" button goes to `/organizations/join`.

Sections, in order:
1. **Hero.** "Your people share a place. Most of them have never met."
   One line on what iPerspective does. Button: Get started.
2. **What your community gains.** Three cards: newcomers meet regulars in
   week one; small tables, then a weekly crew, then a lasting club; people
   show up for each other, not only for events.
3. **How members meet.** The identity question, with examples per kind
   (church: Member / Volunteer / Ministry leader / New here; college:
   Student / Faculty / Staff / Alumni). The introduction line:
   `You both said "Member" at Grace Church.`
4. **What you see.** A dashboard mock labeled "Example": members, active
   this week, connections formed, totals per answer. Metrics are ones the
   dashboard tracks today.
5. **Made for.** Schools and colleges, churches, teams, gyms, workplaces,
   clubs. One line each on what the question looks like there.
6. **Coming next.** "Your community in the bigger picture": how your
   members answered this week's question next to other organizations of
   your kind, totals only, groups under 5 hidden. Labeled as coming.
7. **How it starts.** 1 Sign up, 2 Your identity question, 3 Pay,
   4 Print your poster. "About 5 minutes. We review every organization
   within a day."
8. **Pricing.** One membership. Shows the price once Shane sets it;
   until then "Free while we pilot." Billing is managed through Stripe's
   customer portal (receipts, card, cancel).
9. **FAQ.** Who manages the account (one owner, the person who signs up);
   privacy (no conversations, ever); members under 18 (adults first, teens
   after the safety review); cancel any time.
10. **Final call to action.** Get started.

Look: the site's existing header, footer, fonts and colors (`chrome.css`,
`styles.css`), in the same style as the homepage. Copy rules: sentence
case, no em dashes, no exclamation marks, no pressure.

## Constraints

- Static HTML on the existing site; no build step.
- The dashboard (`engagement_dashboard_screen.dart`) currently loads and
  lists member usernames. Until that's removed, the page says "no
  conversations, ever" but not "never names".
- `firestore.rules` lets any signed-in user edit any organization. The
  page doesn't promise account security features until that's fixed.

## Left to the builder

- Exact copy within these rules, card icons, the dashboard mock's styling.
- Mobile layout.

## Theirs, not settled

- The price and whether it's monthly or yearly (page says "Free while we
  pilot" until then).
- The Stripe customer portal link (a no-code setting in Stripe).
