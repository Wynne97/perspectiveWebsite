# Owner dashboard foundation

Status: draft for Shane's approval, 2026-12-11.

## Why

`organizations-dashboard.html` is the page an organization's owner runs
their organization from. It works, but it is flat: settings in panels, and
every new feature lands in the same 1,172-line file (about 100 lines of
inline CSS, 800 lines of inline script, all markup). Shane wants it to feel
alive and to have a structure that later features slot into without
growing one file. A mobile (Flutter app) version of the owner dashboard is
coming later, so what the dashboard reads and writes must be something the
app can reuse.

## Goals

1. Five sections, each with one job:
   - **Overview**: is my organization working, and does anything need me.
   - **Members**: who is in, who is waiting, who approves, remove someone.
   - **Insights**: what members think and who meets whom (empty this round).
   - **Your page**: what members see about the organization.
   - **Settings**: how people join, billing, account.
2. A file structure where a new feature is a new file: one page frame, one
   data file, one file per section, one stylesheet.
3. A data layer the app can mirror: every Firestore read and write and every
   server call lives in one file, as named functions returning plain
   objects, documented as the contract the app version follows.
4. A livelier Overview: an organization header, a "needs you" strip that
   only appears when something waits, number tiles, members by place, and
   the invite link.
5. Everything the dashboard does today keeps working.

## Non-goals (this round)

- No new Cloud Functions, no `firestore.rules` changes, no deploy. The
  website change ships by pushing the site alone.
- Insights numbers (members' answers by department, connections across the
  organization). They need server work and get their own design.
- Photo upload, "Suggest a question", the app version of the dashboard.
- Dark mode, a build step, a framework.

## Anti-goals (a failure even if it works)

- Any existing flow breaks: sign in, password reset, email confirmation,
  payment with the Stripe card field, billing portal, receipts, cancel,
  approve or decline a request, approval switch, work domains, hide or add
  choices, remove a member, edit details, edit the join question.
- Placeholder or invented numbers. An empty section says what is coming in
  plain words; it never shows fake data.
- Small groups exposed: counts under 5 keep showing "Fewer than 5", and the
  sum rule in today's `loadNumbers` (a total can't reveal a hidden small
  group) stays.
- Business rules that live only in the website. Who may approve, what
  counts, what is valid stays in rules and functions, so the app can't
  drift from the site.

## Constraints

- Static site, no build. Plain `<script>` files using the Firebase compat
  SDK 10.12.2 already on the page, `js/org-payments.js` and
  `js/org-templates.js` unchanged.
- Copy rules: sentence case, no em dashes, no exclamation marks, no emoji,
  no pressure. Name the organization where it helps.
- Brand: Poppins headings, Inter body, navy `#1B2A4E`, light blue
  `#89CFF0`, existing `css/styles.css` and `css/chrome.css` for the site
  header.
- Works at phone width (about 380px) and desktop.

## Approaches considered

- **A. One page, five sections, split into files (chosen by Shane).** Hash
  sections like today, code split per section plus a shared data file.
  Keeps sign in and data loaded across sections, adds a seam per feature.
- **B. A separate HTML page per section.** Simpler files, but signs in and
  reloads on every switch and shares code awkwardly.
- **C. Restyle the one file.** Cheapest, but fixes the look without the
  structure Shane asked for.

## Design

### Sections and where today's panels go

| Section (hash) | Contents |
|---|---|
| Overview `#overview` | Header (name, kind and city, status chip). "Needs you" strip. Status or pay prompt. Number tiles. Members by place. Invite link. Other organizations (today's `#network`). |
| Members `#members` | Your members (search), Requests, Approvals by member, Remove a member. |
| Insights `#insights` | Empty state: "What your members think" and "Connections across your organization", one line each on what they will show. |
| Your page `#page` | Details form (name, city, address, description, contact email): what members see in the app. A line saying a photo and suggesting questions come next. |
| Settings `#settings` | Three groups: **Joining** (your question for one-level organizations, how members are approved, work domains, what members choose from), **Billing** (membership, payment method, receipts, cancel), **Account** (email, email confirmation, sign out). |

Old hashes keep working: `#question` and `#billing` open Settings at that
group, `#details` opens Your page, `#network` opens Overview. Links in
emails and the pay buttons use `#billing` today.

### Overview, sketched

```
[ S ]  St. Mary's Hospital                     ( Live )
       Hospital or health system · Boston

 Needs you ─────────────────────────────────────────────
  3 people are waiting to join. One has waited over 2 days.  Review
  Confirm your email to keep your account safe.              Confirm

  Members        New this week     Waiting to join
  128            12                3

 Members by place
  Cardiology      ██████████████   41
  Emergency       ████████         23
  Radiology       ██               Fewer than 5

 Invite your members   iperspective.app/join-org/abc   [Copy]

 Other organizations on iPerspective
```

- The "needs you" strip lists only what waits: requests (with the
  over-two-days line when any has waited 48 hours or was sent to the
  owner), payment not finished, email not confirmed. When nothing waits it
  is hidden, not replaced by a "you're all set" banner.
- The avatar is the organization's first letter in a navy circle.
- "Members by place" uses `organizations/{id}/stats/places` for
  multi-level organizations and departments for one-level organizations,
  as today. Multi-level places show their top level (sector) with the
  count summed; the small-group rules apply to each bar and to the total.
- On phones the side menu becomes a fixed bottom bar with the five
  sections.

### Files

```
organizations-dashboard.html   frame: head, site header, sign-in and no-org
                               views, the menu, one container per section
                               with its static markup, script tags
css/dashboard.css              all dashboard styles (moved from the inline block)
js/dashboard/data.js           every Firestore read/write and server call; no DOM
js/dashboard/core.js           Firebase init, helpers ($, esc, flash, countLabel),
                               section registry, hash router with aliases,
                               sign in, loading the org, calling each section
js/dashboard/overview.js
js/dashboard/members.js
js/dashboard/insights.js
js/dashboard/page.js
js/dashboard/settings.js       joining and account
js/dashboard/billing.js        billing group of Settings (Stripe card, portal, receipts, cancel)
js/dashboard/data-demo.js      fake data layer, loaded only on localhost with ?demo
```

- One global namespace, `window.Dash`. Scripts load in order: data, core,
  sections. No ES modules, matching the rest of the site.
- Section registry: each section file calls
  `Dash.section({ id, load(ctx), show() })`. `core.js` loads the org once,
  then calls every section's `load(ctx)` where `ctx` holds the org, the
  signed-in user and the data layer. `show()` runs when the section is
  opened. Adding a feature means a new section file or a new block inside
  one, a menu link and a container.
- Section markup stays as static HTML in the frame (the Stripe card field
  needs a fixed element); each section's script owns only its container.
- `data.js` replaces direct `db.collection(...)` and `fetch(...)` calls in
  sections. Each function has a comment naming the Firestore path or
  callable and the returned shape. That comment block is the contract the
  app version follows. Examples: `getOwnedOrg(uid)`, `getPlaceCounts(org)`,
  `listRequests(org)`, `decideMember(org, uid, decision)`,
  `saveDetails(org, fields)`, `saveApproval(org, value)`,
  `getBilling(action)`.
- New Overview numbers ("new this week", "waiting to join") are small
  queries on `members` (`decidedAt` in the last 7 days with status
  approved; status pending). If either becomes expensive it moves to a
  server-kept document later; the data function's name and shape stay.
- `data-demo.js`: same function names, canned data for an open gym and a
  multi-level hospital, so the dashboard can be previewed and checked
  without production. It loads only when the host is localhost and the URL
  has `?demo=gym` or `?demo=hospital`.

### Calls settled after review (Claude's calls, for Shane to check)

- **Members tile** keeps today's source: the organization community's
  `members` list minus the owner, shown with `countLabel`. It is the count
  that exists for every organization, including members from before the
  new records.
- **Members by place, multi-level:** one bar per top-level item (sector).
  A sector's number is the sum of all its places in `stats/places`; under
  5 shows "Fewer than 5" and an empty bar. Places below the sector are not
  shown. Labels come from the organization's template levels in
  `js/org-templates.js` plus the organization's `ownItems`; an item that is
  hidden but still has members keeps its bar. An id with no label is
  grouped under "Other". One-level organizations keep today's bars and sum
  rule unchanged.
- **New this week / waiting to join:** read the organization's `members`
  once (as `loadRequests` does today) and count in the page: approved with
  `decidedAt`, or `requestedAt` when `decidedAt` is missing (open
  self-joins), in the last 7 days; and status pending. Both tiles use
  `countLabel`. No new index. The one read is cached on `ctx` and shared by
  Overview, Requests, Approvals by member and the remove search.
- **Needs you strip** replaces the email confirmation box and the pay
  prompt on Overview, with today's triggers exactly. Each line links to
  where it is handled (Members, Settings > Billing, Settings > Account).
  The full pay panel stays in Billing.
- **Other organizations** moves to the bottom of Overview unchanged.

### Verification

The site has no test runner. Each step is checked by opening the
dashboard in the local preview with the demo data at phone and desktop
width and walking every flow listed under anti-goals. Billing, the Stripe
card field, the portal, receipts, cancel and approve or decline call live
functions, so their code moves over unchanged and is checked by Shane on
the live site after he pushes (Shane's choice). The build ends with a short
checklist for that live check. Nothing is pushed or deployed without Shane.

## Left to the builder

- Exact visual styling within the brand above, spacing, icons in the menu.
- How to split the work into steps, provided every existing flow works at
  the end of each step.
- Wording of empty states and the "needs you" lines within the copy rules.
