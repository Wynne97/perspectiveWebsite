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
  eq(resolveHash('#question', false), { section: 'settings', group: 'joining' });
  eq(resolveHash('#details', false), { section: 'page', group: null });
  eq(resolveHash('#network', false), { section: 'overview', group: null });
  eq(resolveHash('#settings/account', false), { section: 'settings', group: 'account' });
  eq(resolveHash('#members', false), { section: 'members', group: null });
  eq(resolveHash('#nope', false), { section: 'overview', group: null });
  eq(resolveHash('', false), { section: 'overview', group: null });
});
test('sectorBars drops places that are down to zero', () => {
  const top = { key: 'sector', items: [{ id: 'a', label: 'A' }] };
  const b = sectorBars({ 'sector:a|role:x': 7, 'sector:a|role:y': 0, 'sector:gone|role:x': 0 }, top);
  eq(b.map(x => [x.label, x.count]), [['A', 7]]);
});
