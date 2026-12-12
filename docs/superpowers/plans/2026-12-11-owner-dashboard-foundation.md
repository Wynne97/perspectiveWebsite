# Owner dashboard foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure `organizations-dashboard.html` into five sections (Overview, Members, Insights, Your page, Settings) backed by one data file and one file per section, with a livelier Overview.

**Architecture:** One static page frame with hash sections. Plain scripts share `window.Dash`: `logic.js` (pure rules, Node-testable), `data.js` (every Firestore read/write and server call), `data-demo.js` (fake data on localhost), `core.js` (init, helpers, registry, router, sign in), one file per section, `css/dashboard.css`.

**Tech Stack:** HTML, CSS, plain JavaScript, Firebase compat SDK 10.12.2, Stripe.js v3, Node 26 built-in test runner for `logic.js` only.

**Spec:** `docs/superpowers/specs/2026-12-11-owner-dashboard-foundation-design.md`

## Global Constraints

- No new Cloud Functions, no `firestore.rules` changes, no deploy, no push. Commits only on branch `owner-dashboard` in this repo.
- Static site, no build: plain `<script>` tags, no ES modules in the page, one global `window.Dash`. Script order: firebase SDKs, `firebase-config.js`, Stripe, `js/org-payments.js`, `js/org-templates.js`, `js/dashboard/logic.js`, `js/dashboard/data.js`, `js/dashboard/data-demo.js`, `js/dashboard/core.js`, section files.
- `js/org-payments.js` and `js/org-templates.js` unchanged.
- Copy: sentence case, no em dashes, no exclamation marks, no emoji, no pressure. Name the organization where it helps.
- Brand: Poppins headings, Inter body, navy `#1B2A4E`, light blue `#89CFF0`; keep `css/styles.css` and `css/chrome.css`.
- Privacy: any count under 5 shows "Fewer than 5" (`MIN_SHOWN = 5`). A total built from groups never reveals a hidden small group (today's `loadNumbers` sum rule).
- Works at about 380px and at desktop; under 760px the menu is a fixed bottom bar.
- Never print or open secrets files. Never sign in as Shane or type his password.

## Review Focus

1. A multi-level organization where every sector has fewer than 5 members: every bar reads "Fewer than 5", none shows a width. Test in Task 1.
2. A `placeKey` whose sector id has no label (removed item, unknown list): counted under "Other", never dropped and never shown as the raw id. Test in Task 1.
3. A member record with `decidedAt` missing (open self-join) or neither timestamp: counted by `requestedAt`, or not counted, never a crash. Test in Task 1.
4. An old link `#billing` from an email or the pay button: opens Settings scrolled to Billing. Test in Task 1 (router) and walked in Task 3.
5. A one-level organization with no join question answers, or an organization with no `communityId`: Overview renders zeros, no error box. Walked in Task 4 with `?demo=gym` edited to empty.

---

### Task 1: Pure rules in `logic.js` with Node tests

**Files:**
- Create: `js/dashboard/logic.js`
- Test: `tests/dashboard/logic.test.cjs`
- Create: `package.json` is NOT added; run tests with `node --test tests/`.

**Interfaces:**
- Produces, on `window.Dash.logic` in the browser and `module.exports` in Node (guard with `typeof module !== 'undefined'`):
  - `MIN_SHOWN = 5`
  - `countLabel(n: number) -> string` — `"Fewer than 5"` when `n < 5`, else `String(n)`.
  - `answerTotals(counts: number[]) -> string` — today's `kAnswered` rule: sum of counts ≥ 5; `"+"` appended when any count is 1..4; `"Fewer than 5"` when the sum is 0 and one is hidden; `"0"` when all are 0.
  - `sectorBars(placeCounts: {[placeKey]: number}, topLevel: {key, items: [{id,label}]}) -> [{label, count, text, width}]` — groups `placeKey` (`"sector:id|role:id"`, split on `|` then first `:`) by the top level's id; label from `items`, else `"Other"`; `text = countLabel(count)`; `width` 0..100 relative to the largest shown bar, 0 when `count < 5`; sorted by count descending, "Other" last.
  - `memberTiles(members: [{status, decidedAt?, requestedAt?}], nowMs: number) -> {newThisWeek: number, waiting: number}` — timestamps are millis or null; new = approved and (`decidedAt ?? requestedAt`) within 7×24h of `nowMs`; waiting = status `pending`.
  - `resolveHash(hash: string, isMulti: boolean) -> {section, group|null}` — sections `overview, members, insights, page, settings`; aliases `question → settings/joining` (to `overview` when `isMulti`), `billing → settings/billing`, `details → page`, `network → overview`; also accepts `settings/joining|billing|account`; anything else → `overview`.

- [ ] **Step 1: Write the failing tests** in `tests/dashboard/logic.test.cjs` using `node:test` and `node:assert/strict`:

```js
test('countLabel', () => { eq(countLabel(4), 'Fewer than 5'); eq(countLabel(5), '5'); eq(countLabel(0), 'Fewer than 5'); });
test('answerTotals', () => { eq(answerTotals([12, 3]), '12+'); eq(answerTotals([3, 1]), 'Fewer than 5'); eq(answerTotals([0, 0]), '0'); eq(answerTotals([5, 6]), '11'); });
test('sectorBars sums and hides small', () => {
  const top = { key: 'sector', items: [{ id: 'card', label: 'Cardiology' }, { id: 'er', label: 'Emergency' }] };
  const bars = sectorBars({ 'sector:card|role:rn': 30, 'sector:card|role:md': 11, 'sector:er|role:rn': 3, 'sector:gone|role:rn': 2 }, top);
  eq(bars.map(b => [b.label, b.count, b.text]), [['Cardiology', 41, '41'], ['Emergency', 3, 'Fewer than 5'], ['Other', 2, 'Fewer than 5']]);
  eq(bars[0].width, 100); eq(bars[1].width, 0);
});
test('sectorBars all small', () => { const b = sectorBars({ 'sector:a|role:x': 2, 'sector:b|role:x': 4 }, { key: 'sector', items: [] }); ok(b.every(x => x.width === 0 && x.text === 'Fewer than 5')); });
test('memberTiles', () => {
  const now = Date.UTC(2026, 11, 11), day = 864e5;
  eq(memberTiles([
    { status: 'approved', decidedAt: now - day },
    { status: 'approved', requestedAt: now - 2 * day },
    { status: 'approved', decidedAt: now - 8 * day },
    { status: 'approved' },
    { status: 'pending', requestedAt: now },
    { status: 'left', decidedAt: now },
  ], now), { newThisWeek: 2, waiting: 1 });
});
test('resolveHash', () => {
  eq(resolveHash('#billing', false), { section: 'settings', group: 'billing' });
  eq(resolveHash('#question', true), { section: 'overview', group: null });
  eq(resolveHash('#question', false), { section: 'settings', group: 'joining' });
  eq(resolveHash('#details', false), { section: 'page', group: null });
  eq(resolveHash('#network', false), { section: 'overview', group: null });
  eq(resolveHash('#nope', false), { section: 'overview', group: null });
  eq(resolveHash('', false), { section: 'overview', group: null });
});
```

- [ ] **Step 2: Run** `node --test tests/` — Expected: FAIL, cannot find `js/dashboard/logic.js`.
- [ ] **Step 3: Implement** `js/dashboard/logic.js` with the signatures above. No DOM, no Firebase.
- [ ] **Step 4: Run** `node --test tests/` — Expected: all pass.
- [ ] **Step 5: Commit** `git checkout -b owner-dashboard` (first task only), then `git add js/dashboard/logic.js tests/dashboard/logic.test.cjs && git commit -m "Dashboard: pure rules for counts, sector bars and sections"`.

### Task 2: Data layer and demo data, wired into today's page

**Files:**
- Create: `js/dashboard/data.js`, `js/dashboard/data-demo.js`
- Modify: `organizations-dashboard.html` (inline script: replace every `db.collection(...)`, `auth.*` data call and `fetch(...)` with `Dash.data.*`; add script tags; use `Dash.logic.countLabel` and `answerTotals` in `loadNumbers`)

**Interfaces:**
- Consumes: `Dash.logic` (Task 1).
- Produces `window.Dash.data`, every function async, plain objects only, each with a comment naming its Firestore path or endpoint and return shape (this comment block is the contract the app mirrors):
  - `init()` — `firebase.initializeApp(FIREBASE_CONFIG)` once.
  - `onUser(cb)`; `signIn(email, password)`; `sendReset(email)`; `signOut()`; `sendVerify(url)`; `reloadUser() -> {emailVerified}`.
  - `getOwnedOrg(uid) -> org|null` (`{id, ...fields}`).
  - `getDepartments(orgId) -> {[deptId]: {name, count}}`; `getCommunityMemberCount(org) -> number` (members minus owner, 0 with no `communityId`).
  - `getPlaceCounts(orgId) -> {counts: {[placeKey]: n}, total}` (`stats/places`, empty when missing).
  - `listMembers(orgId) -> [member]` with timestamps converted to millis (one read; callers cache it).
  - `listRequests(orgId) -> [request]`; `getNames(uids) -> {[uid]: name}`.
  - `decideMember(orgId, uid, decision) -> result` (callable protocol, Bearer ID token, `ORG_PAYMENTS.decideMemberUrl`).
  - `updateOrg(orgId, changes)` (details, joinQuestion, approval, workDomains, hidden, ownItems: same writes as today).
  - `callBilling(action, body?) -> json` (`ORG_PAYMENTS.billingUrl`); `createSubscription(body) -> json` (`ORG_PAYMENTS.subscriptionUrl`).
  - `listOtherOrgs(excludeId) -> [org]` (same query as today, limit 100).
- `data-demo.js`: when `location.hostname` is `localhost` or `127.0.0.1` and `?demo=gym|hospital`, replaces `Dash.data` with the same names returning canned data: a signed-in owner, an approved gym with a join question (answers with counts 12, 7, 3) and a live hospital template org with `stats/places` across 4 sectors (one under 5), 3 pending requests (one 3 days old, one `toOwner`), 20 members. Writes resolve and update the in-memory data. Billing returns an active plan, a card ending 4242 and two receipts. Otherwise it does nothing.

- [ ] **Step 1:** `node --test tests/` still passes; `node --check` each new file passes.
- [ ] **Step 2: Implement** `data.js` and `data-demo.js`, then switch the inline script over. No behavior or markup change.
- [ ] **Step 3: Verify** `grep -n "db.collection\|fetch(" organizations-dashboard.html` — Expected: no matches.
- [ ] **Step 4: Browser walk (controller runs it):** serve the repo with `python3 -m http.server` via the preview tool, open `organizations-dashboard.html?demo=gym` and `?demo=hospital`; every current section renders, approve one request, toggle approval, save details; no console errors.
- [ ] **Step 5: Commit** `git commit -m "Dashboard: one data layer and a demo mode"`.

### Task 3: Frame, core and the five sections

**Files:**
- Create: `css/dashboard.css` (all of today's inline styles, plus menu and bottom bar), `js/dashboard/core.js`, `js/dashboard/members.js`, `js/dashboard/insights.js`, `js/dashboard/page.js`, `js/dashboard/settings.js`, `js/dashboard/billing.js`, `js/dashboard/overview.js` (today's Overview content moved as is; Task 4 rebuilds it)
- Modify: `organizations-dashboard.html` (no inline `<style>` or dashboard `<script>` left except the existing site-menu toggle)

**Interfaces:**
- Consumes: `Dash.logic`, `Dash.data`.
- Produces in `core.js`:
  - `Dash.$(id)`, `Dash.esc(s)`, `Dash.flash(kind: 'error'|'ok'|'', msg)`.
  - `Dash.section({ id, load(ctx) -> Promise, show(group|null) })` registry; menu links `#overview #members #insights #page #settings`.
  - `ctx = { org, user, data: Dash.data, logic: Dash.logic, members(): Promise<[member]> (cached listMembers), refresh(): reloads org and re-runs every load }`.
  - Router: `hashchange` → `Dash.logic.resolveHash`; shows `#sec-<section>`, marks the menu link, calls `show(group)`, scrolls to `#grp-<group>` when given.
- Section contents, per the spec table: Members = your members (search), requests, approvals by member, remove; Insights = empty state with two titled lines, "What your members think" and "Connections across your organization"; Your page = details form plus one line that a photo and suggesting questions come next; Settings = `#grp-joining` (your question when one-level, approval, work domains, choices), `#grp-billing` (pay panel, membership, payment method, receipts, cancel; the Stripe card element mounts here), `#grp-account` (email, confirmation, sign out).
- Requests, Approvals by member and the remove search use `ctx.members()`; no second read of `members`.

- [ ] **Step 1:** `node --test tests/` passes; `node --check` each new file passes.
- [ ] **Step 2: Implement.** Move code, don't rewrite it: each panel's handlers keep today's behavior and copy.
- [ ] **Step 3: Verify** `grep -c "<style" organizations-dashboard.html` → 0; page script blocks are only `<script src=...>` plus the site-menu toggle.
- [ ] **Step 4: Browser walk (controller):** both demos at 1280px and 380px. Each menu link opens its section; `#billing`, `#details`, `#question`, `#network` land per `resolveHash`; every flow in the spec's anti-goals list works in demo; one `listMembers` call per load (check in console with a counter in demo data); no console errors.
- [ ] **Step 5: Commit** `git commit -m "Dashboard: five sections, one file each"`.

### Task 4: The new Overview

**Files:**
- Modify: `js/dashboard/overview.js`, the `#sec-overview` markup in `organizations-dashboard.html`, `css/dashboard.css`

**Interfaces:**
- Consumes: `ctx.members()`, `Dash.data.getPlaceCounts`, `getDepartments`, `getCommunityMemberCount`, `listOtherOrgs`, `Dash.logic.sectorBars`, `memberTiles`, `answerTotals`, `countLabel`.
- Layout, top to bottom (spec sketch): header (first-letter navy circle, name, kind · city, status chip); "Needs you" strip; status panel for not-live states; tiles Members / New this week / Waiting to join, each through `countLabel`; "Members by place" (multi-level: `sectorBars` with the template's first level items plus `ownItems[firstLevelKey]`, hidden items included; one-level: today's answer bars and `answerTotals`); invite link with Copy when live; other organizations.
- "Needs you" lines, shown only when true, each a link: requests waiting (`waiting` count; add "One has waited over 2 days." or "Some have waited over 2 days." when any request is older than 48h or has `toOwner`) → `#members`; payment not finished (today's `needsPayment`) → `#billing`; email not confirmed (`!user.emailVerified`) → `#settings/account`. The strip is hidden when no line shows. Today's verify box and pay prompt no longer appear on Overview.

- [ ] **Step 1:** `node --test tests/` passes.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Browser walk (controller):** `?demo=hospital` shows 3 waiting with the over-2-days line, sector bars with one "Fewer than 5" bar and "Other" if present; `?demo=gym` shows answer bars with "12+"-style total; edit demo to no answers and no `communityId` → zeros and no error box; mark demo email verified, no requests, paid → strip hidden. 1280px and 380px.
- [ ] **Step 4: Commit** `git commit -m "Dashboard: overview with needs you, tiles and members by place"`.

### Task 5: Live-check list and final pass

**Files:**
- Create: `docs/owner-dashboard-live-check.md`

- [ ] **Step 1: Write the checklist** Shane runs on the live site after pushing, one line each: sign in; password reset email; Overview numbers match the old ones he remembers; open `#billing` from the pay button; card field loads; billing portal opens; receipts list; cancel panel shows (don't cancel); approve one test request in Members; toggle approval and back; save details unchanged; phone width menu at the bottom.
- [ ] **Step 2: Verify** `node --test tests/` passes and `git status` is clean apart from this file.
- [ ] **Step 3: Commit** `git commit -m "Dashboard: live check list"`.
