const test = require('node:test');
const assert = require('node:assert');
const L = require('../../js/dashboard/intro-logic.js');

const join = { prompt: 'When do you train?', answers: [{ deptId: 'd_eve', label: 'Evening' }, { deptId: 'd_chg', label: 'It changes' }] };
const state = {
    rootNext: { d_chg: 'goal', d_eve: null },
    questions: {
        goal: { prompt: 'What do you train for?', answers: [{ id: 'g1', label: 'Strength', next: null }, { key: 'k2', label: 'Endurance', next: null }] },
        orphan: { prompt: 'Not linked', answers: [] },
    },
};

test('payload keeps only reachable questions', () => {
    const p = L.payload(state);
    assert.deepStrictEqual(p.rootNext, { d_chg: 'goal' });
    assert.deepStrictEqual(p.questions.map(q => q.id), ['goal']);
    assert.strictEqual(p.questions[0].answers[1].id, null);
});

test('walking the tree like a member', () => {
    assert.strictEqual(L.nextQuestion(state, join, []).prompt, 'When do you train?');
    assert.strictEqual(L.nextQuestion(state, join, ['d_eve']), null);
    assert.strictEqual(L.nextQuestion(state, join, ['d_chg']).prompt, 'What do you train for?');
    assert.strictEqual(L.nextQuestion(state, join, ['d_chg', 'g1']), null);
    assert.strictEqual(L.groupLabel(state, join, ['d_chg', 'k2']), 'Endurance');
    assert.strictEqual(L.groupLabel(state, join, ['d_eve']), 'Evening');
});

test('problems before saving', () => {
    assert.deepStrictEqual(L.problems(state), []);
    const bad = { rootNext: { d_chg: 'x' }, questions: { x: { prompt: 'Hi', answers: [{ label: '' }] } } };
    assert.ok(L.problems(bad).length >= 2);
});
