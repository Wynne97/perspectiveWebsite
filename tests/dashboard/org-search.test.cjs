// Run: node --test tests/dashboard/org-search.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize, searchKeys } = require('../../js/org-search.js');

test('matches the Python keys for Retro Fitness', () => {
  const keys = searchKeys('Retro Fitness Glendale', 'Glendale', 'Glendale, NY', 'Retro Fitness');
  for (const q of ['retro', 'Retro Fitness', 'retrofitness', 'fitness', 'glendale', 'RETRO-FIT']) {
    assert.ok(keys.includes(normalize(q)), q);
  }
  assert.ok(keys.length <= 80);
});
