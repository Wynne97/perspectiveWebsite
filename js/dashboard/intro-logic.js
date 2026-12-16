// The intro builder's tree (Dec 15), no DOM, so node can test it. Same
// shape as organizations/{id}.intro (functions/organizations/intro_logic.py):
// rootNext {joinDeptId: qid}, questions {qid: {prompt, answers: [{id, label, next}]}}.
(function () {
    const MAX_DEPTH = 3, MAX_ANSWERS = 6;

    let seq = 0;
    function newId() { seq += 1; return 'q' + Date.now().toString(36) + seq; }

    // What to send to save_intro: only questions reachable from the join answers.
    function payload(state) {
        const questions = [], seen = new Set();
        const visit = (qid) => {
            const q = state.questions[qid];
            if (!q || seen.has(qid)) return;
            seen.add(qid);
            questions.push({ id: qid, prompt: q.prompt, answers: q.answers.map(a => ({ id: a.id || null, label: a.label, next: a.next || null })) });
            q.answers.forEach(a => a.next && visit(a.next));
        };
        const rootNext = {};
        Object.entries(state.rootNext || {}).forEach(([dept, qid]) => {
            if (qid && state.questions[qid]) { rootNext[dept] = qid; visit(qid); }
        });
        return { rootNext, questions };
    }

    // The question after a path of answer ids (first a join answer), or null.
    // join: {prompt, answers: [{deptId, label}]}. An empty path is the join question.
    function nextQuestion(state, join, path) {
        if (!path.length) return { prompt: join.prompt, answers: join.answers.map(a => ({ id: a.deptId, label: a.label })) };
        let qid = (state.rootNext || {})[path[0]];
        for (const step of path.slice(1)) {
            const q = state.questions[qid];
            const a = q && q.answers.find(x => x.id === step || x.key === step);
            if (!a || !a.next) return null;
            qid = a.next;
        }
        const q = qid && state.questions[qid];
        return q ? { prompt: q.prompt, answers: q.answers.map(a => ({ id: a.id || a.key, label: a.label })) } : null;
    }

    function groupLabel(state, join, path) {
        if (!path.length) return '';
        let label = (join.answers.find(a => a.deptId === path[0]) || {}).label || '';
        let qid = (state.rootNext || {})[path[0]];
        for (const step of path.slice(1)) {
            const q = state.questions[qid];
            const a = q && q.answers.find(x => x.id === step || x.key === step);
            if (!a) break;
            label = a.label;
            qid = a.next;
        }
        return label;
    }

    // Problems the builder shows before saving (the server checks again).
    function problems(state) {
        const errs = [];
        const p = payload(state);
        p.questions.forEach(q => {
            if ((q.prompt || '').trim().length < 5) errs.push('Each question needs a few words.');
            if (q.answers.length < 2 || q.answers.length > MAX_ANSWERS) errs.push('Each question needs 2 to ' + MAX_ANSWERS + ' answers.');
            if (q.answers.some(a => !(a.label || '').trim())) errs.push('Fill in every answer.');
        });
        return [...new Set(errs)];
    }

    const api = { MAX_DEPTH, MAX_ANSWERS, newId, payload, nextQuestion, groupLabel, problems };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') { window.Dash = window.Dash || {}; window.Dash.introLogic = api; }
})();
