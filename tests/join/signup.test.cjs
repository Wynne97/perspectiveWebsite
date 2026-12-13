// Sign-up (organizations-join.html) asks only the template's top levels.
// Child levels (a hospital's unit, every kind's team) are set up later in
// Settings. Run: node --test "tests/**/*.test.cjs"
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { signupLevels, isMultiTemplate } = require('../../js/dashboard/logic.js');
const eq = assert.deepEqual, ok = assert.ok;

global.window = {};
require('../../js/org-templates.js');
const CATALOG = global.window.ORG_TEMPLATES;
const tpl = (k) => CATALOG.templates.find(t => t.key === k);

test('every kind but a hospital signs up with one question', () => {
  for (const t of CATALOG.templates) {
    if (t.key === 'hospital') continue;
    ok(!isMultiTemplate(t), t.key + ' should be one-level');
    eq(signupLevels(t).map(l => l.key), ['answer']);
  }
});
test('hospital sign-up lists where you work and your role, not units', () => {
  ok(isMultiTemplate(tpl('hospital')));
  eq(signupLevels(tpl('hospital')).map(l => l.key), ['sector', 'role']);
});
test('no template means one question', () => {
  ok(!isMultiTemplate(null));
  eq(signupLevels(undefined), []);
});
test('the join page decides with the shared helpers, never all levels', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../organizations-join.html'), 'utf8');
  ok(html.includes('<script src="js/dashboard/logic.js"></script>'));
  ok(!/t\.levels\.(length|forEach|some)/.test(html), 'uses t.levels directly');
});
