// Pure dashboard rules (js/dashboard/logic.js). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { countLabel, answerTotals, sectorBars, memberTiles, resolveHash } = require('../../js/dashboard/logic.js');
const eq = assert.deepEqual, ok = assert.ok;

test('countLabel hides counts under 5', () => {
  eq(countLabel(4), 'Fewer than 5'); eq(countLabel(5), '5'); eq(countLabel(0), 'Fewer than 5');
});
test('answerTotals never reveals a hidden small group', () => {
  eq(answerTotals([12, 3]), '12+'); eq(answerTotals([3, 1]), 'Fewer than 5');
  eq(answerTotals([0, 0]), '0'); eq(answerTotals([5, 6]), '11');
});
test('sectorBars sums places per sector and hides small ones', () => {
  const top = { key: 'sector', items: [{ id: 'card', label: 'Cardiology' }, { id: 'er', label: 'Emergency' }] };
  const bars = sectorBars({ 'sector:card|role:rn': 30, 'sector:card|role:md': 11, 'sector:er|role:rn': 3, 'sector:gone|role:rn': 2 }, top);
  eq(bars.map(b => [b.label, b.count, b.text]), [['Cardiology', 41, '41'], ['Emergency', 3, 'Fewer than 5'], ['Other', 2, 'Fewer than 5']]);
  eq(bars[0].width, 100); eq(bars[1].width, 0);
});
test('sectorBars when every sector is small shows no widths', () => {
  const b = sectorBars({ 'sector:a|role:x': 2, 'sector:b|role:x': 4 }, { key: 'sector', items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
  ok(b.length > 0); ok(b.every(x => x.width === 0 && x.text === 'Fewer than 5'));
});
test('sectorBars puts Other last even when larger', () => {
  const top = { key: 'sector', items: [{ id: 'a', label: 'A' }] };
  const b = sectorBars({ 'sector:a|role:x': 6, 'sector:zz|role:x': 9 }, top);
  eq(b.map(x => x.label), ['A', 'Other']);
  eq(b[1].width, 100); eq(b[0].width, 67);
});
test('memberTiles counts new this week and waiting', () => {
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
test('resolveHash maps sections and old links', () => {
  eq(resolveHash('#billing', false), { section: 'settings', group: 'billing' });
  eq(resolveHash('#question', true), { section: 'overview', group: null });
  eq(resolveHash('#question', false), { section: 'intro', group: null });
  eq(resolveHash('#ask', false), { section: 'ask', group: null });
  eq(resolveHash('#challenge', false), { section: 'posts', group: null });
  eq(resolveHash('#details', false), { section: 'page', group: null });
  eq(resolveHash('#network', false), { section: 'overview', group: null });
  eq(resolveHash('#settings/account', false), { section: 'settings', group: 'account' });
  eq(resolveHash('#members', false), { section: 'members', group: null });
  eq(resolveHash('#posts', false), { section: 'posts', group: null });
  eq(resolveHash('#nope', false), { section: 'overview', group: null });
  eq(resolveHash('', false), { section: 'overview', group: null });
});
test('sectorBars drops places that are down to zero', () => {
  const top = { key: 'sector', items: [{ id: 'a', label: 'A' }] };
  const b = sectorBars({ 'sector:a|role:x': 7, 'sector:a|role:y': 0, 'sector:gone|role:x': 0 }, top);
  eq(b.map(x => [x.label, x.count]), [['A', 7]]);
});

const { greeting, setupSteps, weekLine } = require('../../js/dashboard/logic.js');
test('greeting uses the time of day and a first name', () => {
  eq(greeting(8, 'Shane Wynne'), 'Good morning, Shane');
  eq(greeting(13, 'Ana'), 'Good afternoon, Ana');
  eq(greeting(19, ''), 'Good evening');
  eq(greeting(2, null), 'Good evening');
  eq(greeting(12, '  maya  ortiz '), 'Good afternoon, maya');
});
test('setupSteps lists what an owner still has to do, in order', () => {
  const base = { org: { status: 'approved', description: '', joinQuestion: null }, emailVerified: false,
    paid: true, isMulti: false, memberCount: 0 };
  const s = setupSteps(base);
  eq(s.map(x => x.id), ['pay', 'email', 'question', 'page', 'invite']);
  eq(s.map(x => x.done), [true, false, false, false, false]);
  eq(s[2].href, '#intro'); eq(s[3].href, '#page');
  const done = setupSteps(Object.assign({}, base, { emailVerified: true, memberCount: 3,
    org: { status: 'approved', description: 'A gym.', joinQuestion: { answers: [{}, {}] } } }));
  ok(done.every(x => x.done));
});
test('setupSteps: multi-level orgs have no question step, unpaid orgs pay first', () => {
  const s = setupSteps({ org: { status: 'pending', description: 'x' }, emailVerified: true, paid: false, isMulti: true, memberCount: 0 });
  eq(s.map(x => x.id), ['pay', 'email', 'page', 'invite']);
  eq(s[0].done, false);
  // Invite can't be done before the organization is live.
  eq(s[3].done, false);
});
test('weekLine says what happened this week in plain words', () => {
  eq(weekLine({ newThisWeek: 0, waiting: 0 }), 'All quiet this week. Nothing needs you right now.');
  eq(weekLine({ newThisWeek: 7, waiting: 0 }), '7 people joined this week. Nothing needs you right now.');
  eq(weekLine({ newThisWeek: 2, waiting: 1 }), 'A few people joined this week. 1 person is waiting for you.');
  eq(weekLine({ newThisWeek: 0, waiting: 3 }), 'All quiet this week. 3 people are waiting for you.');
});

// ── sub-department structure ──
const { topLevels, childrenOf, laterLabel } = require('../../js/dashboard/logic.js');
const hospitalLevels = [{ key: 'sector' }, { key: 'unit', parent: 'sector' }, { key: 'role' }];
const gymLevels = [{ key: 'answer' }, { key: 'team', parent: 'answer' }];
test('isMulti counts top levels only', () => {
  eq(topLevels(gymLevels).map(l => l.key), ['answer']);
  ok(!(topLevels(gymLevels).length > 1));
  eq(topLevels(hospitalLevels).map(l => l.key), ['sector', 'role']);
  ok(topLevels(hospitalLevels).length > 1);
  eq(topLevels(null), []);
});
test('laterLabel hides small numbers', () => {
  eq(laterLabel(62, 100), '62% answered');
  eq(laterLabel(4, 100), '–');
  eq(laterLabel(10, 4), '–');
  eq(laterLabel(12, 10), '100% answered');
});
test('childrenOf filters by parent', () => {
  const items = [{ id: 'a', parent: 'x' }, { id: 'b', parent: 'y' }, { id: 'c' }, { id: 'd', parent: 'x' }];
  eq(childrenOf({ key: 'unit' }, 'x', items).map(i => i.id), ['a', 'd']);
  eq(childrenOf({ key: 'unit' }, null, items), []);
  eq(childrenOf({ key: 'unit' }, undefined, items), []);
});
test('laterFor keeps questions for any kind or this template, in catalog order', () => {
  const { laterFor } = require('../../js/dashboard/logic.js');
  const qs = [{ id: 'shift', orgKinds: ['hospital'] }, { id: 'tenure', orgKinds: ['any'] },
              { id: 'belay', orgKinds: ['gym', 'club'] }, { id: 'none' }];
  eq(laterFor(qs, 'hospital').map(q => q.id), ['shift', 'tenure']);
  eq(laterFor(qs, 'gym').map(q => q.id), ['tenure', 'belay']);
  eq(laterFor(undefined, 'gym'), []);
});
test('childGroups gives each parent its visible children, parents in order', () => {
  const { childGroups } = require('../../js/dashboard/logic.js');
  const parents = [{ id: 'card', label: 'Cardiology' }, { id: 'own_sleep', label: 'Sleep lab' }];
  const kids = [{ id: 'cath', parent: 'card' }, { id: 'stray', parent: 'gone' }, { id: 'echo', parent: 'card' }];
  eq(childGroups(parents, kids).map(g => [g.parent.id, g.children.map(c => c.id)]),
     [['card', ['cath', 'echo']], ['own_sleep', []]]);
  eq(childGroups([], kids), []);
});

// ── moves in the Requests list ──
test('requestLine: a join shows the place, a move says where to', () => {
  const { requestLine } = require('../../js/dashboard/logic.js');
  const label = (p) => p ? Object.values(p).join(', ') : '';
  const m = { place: { sector: 'ER', role: 'Nurse' }, pendingPlace: { sector: 'Cardiology', role: 'Nurse' } };
  eq(requestLine({ uid: 'a' }, { place: { sector: 'ER' } }, label), 'ER');
  eq(requestLine({ uid: 'a', kind: 'move' }, m, label), 'would like to move to Cardiology, Nurse');
  eq(requestLine({ uid: 'a', kind: 'move' }, { place: { sector: 'ER' } }, label), 'would like to move');
  eq(requestLine({ uid: 'a' }, undefined, label), '');
});
test('decidedCopy: an approved move says they moved', () => {
  const { decidedCopy } = require('../../js/dashboard/logic.js');
  eq(decidedCopy('owner_approve', false), 'Approved. They\'re in.');
  eq(decidedCopy('owner_approve', true), 'Approved. They\'ve moved.');
  eq(decidedCopy('owner_decline', true), 'Declined.');
  eq(decidedCopy('remove', false), 'Removed.');
  eq(decidedCopy('other', false), 'Done.');
});

const L = require('../../js/dashboard/logic.js');
test('challenge dates', () => {
  eq(L.nextMonday('2026-12-14'), '2026-12-21'); // a Monday: the next one
  eq(L.nextMonday('2026-12-16'), '2026-12-21');
  eq(L.nextMonday('2026-12-20'), '2026-12-21'); // Sunday
  eq(L.addDays('2026-12-21', 27), '2027-01-17');
});
test('makeChallenge copies the catalog and sets the end', () => {
  const item = { key: 'train_3_week', title: 'Train 3 times a week', blurb: 'b', habitKey: 'hit_the_gym',
                 countKey: 'gym', days: 28, target: 12, orgKinds: ['gym'] };
  const ch = L.makeChallenge(item, '2026-12-21');
  eq(ch, { id: 'train_3_week_2026-12-21', key: 'train_3_week', title: 'Train 3 times a week', blurb: 'b',
           habitKey: 'hit_the_gym', countKey: 'gym', startsOn: '2026-12-21', endsOn: '2027-01-17', target: 12 });
  eq(L.challengePhase(ch, '2026-12-20'), 'upcoming');
  eq(L.challengePhase(ch, '2027-01-17'), 'running');
  eq(L.challengePhase(ch, '2027-01-18'), 'ended');
  eq(L.challengePhase(null, '2027-01-18'), 'none');
});
test('stopping ends it yesterday, or removes one not started', () => {
  const ch = { id: 'x', startsOn: '2026-12-21', endsOn: '2027-01-17' };
  eq(L.stopChallenge(ch, '2026-12-20'), null);
  eq(L.stopChallenge(ch, '2027-01-02'), { id: 'x', startsOn: '2026-12-21', endsOn: '2027-01-01', stopped: true });
});
test('challengesFor filters by kind', () => {
  const list = [{ key: 'a', orgKinds: ['gym'] }, { key: 'b', orgKinds: ['any'] }, { key: 'c', orgKinds: ['school'] }];
  eq(L.challengesFor(list, 'gym').map(c => c.key), ['a', 'b']);
});

test('happeningLines matches the app', () => {
  const answers = [{ label: 'Early morning', deptId: 'd1' }, { label: 'Evening', deptId: 'd2' }];
  eq(L.happeningLines({ todayAll: 14, todayByGroup: { d1: 9, d2: 3 }, weekSeated: 11, weekWelcome: 1,
    milestones: ['Marcus finished Train 3 times a week.'] }, answers), [
    'Marcus finished Train 3 times a week.', '9 from Early morning checked in today',
    '11 members sat at a table this week', 'A welcome table for new members this week']);
  eq(L.happeningLines({ todayAll: 6, todayByGroup: { d1: 3, d2: 3 } }, answers), ['6 members checked in today']);
  eq(L.happeningLines({ todayAll: 4, weekSeated: 4 }, answers), []);
});
test('weekKey is the Monday', () => {
  eq(L.weekKey('2026-12-20'), '2026-12-14'); eq(L.weekKey('2026-12-14'), '2026-12-14'); eq(L.weekKey('2027-01-01'), '2026-12-28');
});
