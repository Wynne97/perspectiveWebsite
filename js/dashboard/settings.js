// Settings: how people join (question, approval, work domains, choices) and
// the account. Billing is its own file (billing.js).
(function () {
    const { $, esc } = Dash;
    const MAX_ANSWERS = 6;
    const KEEP_ONE = 'Keep at least one choice in each list.';
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    let editAnswers = [];  // [{ label, deptId|null, count }]

    // ── Your question (one-level organizations) ─────────────────────
    function fillAnswers(ctx, depts) {
        editAnswers = (((ctx.org.joinQuestion || {}).answers) || []).map(a => ({
            label: a.label, deptId: a.deptId, count: (depts[a.deptId] || {}).count || 0 }));
    }
    function renderAnswerEdit(ctx) {
        $('answerEdit').innerHTML = '';
        editAnswers.forEach((a, i) => {
            const row = document.createElement('div');
            row.className = 'answer-edit';
            row.innerHTML = '<input maxlength="40"><span class="count"></span><button type="button">Remove</button>';
            const input = row.querySelector('input');
            input.value = a.label;
            input.addEventListener('input', () => { a.label = input.value; });
            row.querySelector('.count').textContent = a.deptId ? ctx.logic.countLabel(a.count) + ' picked' : 'New';
            const rm = row.querySelector('button');
            rm.disabled = a.count > 0;
            rm.title = a.count > 0 ? 'People picked this answer, so it can be renamed but not removed.' : '';
            rm.addEventListener('click', () => { editAnswers.splice(i, 1); renderAnswerEdit(ctx); });
            $('answerEdit').appendChild(row);
        });
    }
    async function saveQuestion(ctx) {
        const prompt = $('ePrompt').value.trim();
        const list = editAnswers.map(a => Object.assign(a, { label: a.label.trim() }));
        if (!prompt) { Dash.showError('Add the question members answer when they join.'); return; }
        if (list.some(a => !a.label)) { Dash.showError('An answer is empty. Fill it in or remove it.'); return; }
        if (list.length < 2) { Dash.showError('Add at least two answers.'); return; }
        const labels = list.map(a => a.label.toLowerCase());
        if (new Set(labels).size !== labels.length) { Dash.showError('Two answers are the same.'); return; }
        try {
            ctx.org.joinQuestion = await ctx.data.saveJoinQuestion(ctx.org, await ctx.departments(), prompt, list);
            ctx.invalidateDepartments();
            fillAnswers(ctx, await ctx.departments());
            renderAnswerEdit(ctx);
            ctx.reload('overview');
            Dash.showOk('Question saved.');
        } catch (e) {
            Dash.showError('Could not save the question: ' + (e.message || e));
        }
    }

    // ── Approval: applies to new requests only ─────────────────────
    function renderApproval(ctx) {
        const cur = ctx.org.approval === 'conversation' ? 'conversation' : 'open';
        document.querySelectorAll('#approvalSwitch button').forEach(b =>
            b.classList.toggle('on', b.dataset.approval === cur));
    }
    async function setApproval(ctx, value) {
        if (!['open', 'conversation'].includes(value)) return;
        try {
            await ctx.data.updateOrg(ctx.org.id, { approval: value });
            ctx.org.approval = value;
            renderApproval(ctx);
            Dash.showOk('Saved. New requests follow this. Requests already waiting stay as they are.');
        } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
    }

    // ── Work domains: lower case, no @, no repeats ─────────────────
    async function saveWorkDomains(ctx, text) {
        const list = [];
        for (let d of String(text || '').split(/[\s,;]+/)) {
            d = d.trim().replace(/^@/, '').toLowerCase();
            if (!d) continue;
            if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) { Dash.showError(d + ' doesn\'t look like a domain. Try something like stmarys.org.'); return; }
            if (!list.includes(d)) list.push(d);
        }
        try {
            await ctx.data.updateOrg(ctx.org.id, { workDomains: list });
            ctx.org.workDomains = list;
            $('workDomains').value = list.join(', ');
            Dash.showOk('Saved.');
        } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
    }

    // ── Choices members see (multi-level): hide, show, add your own ─
    function renderItems(ctx) {
        const org = ctx.org;
        $('itemsPanel').style.display = ctx.isMulti() ? 'block' : 'none';
        if (!ctx.isMulti()) return;
        let html = '';
        ctx.logic.topLevels(ctx.template().levels).forEach(lv => {
            const gone = (org.hidden || {})[lv.key] || [];
            html += '<div class="level-block"><h3>' + esc(lv.prompt.replace('{name}', org.organizationName || 'here')) + '</h3>';
            ctx.itemsOf(lv).forEach(i => {
                const off = gone.includes(i.id);
                html += '<div class="item-row' + (off ? ' is-hidden' : '') + '"><span>' + esc(i.label) +
                    '</span><button type="button" data-act="hide" data-level="' + esc(lv.key) + '" data-id="' + esc(i.id) + '">' +
                    (off ? 'Show' : 'Hide') + '</button></div>';
            });
            ((org.ownItems || {})[lv.key] || []).forEach(i => {
                html += '<div class="item-row"><span>' + esc(i.label) + '</span><button type="button" data-act="unown" data-level="' +
                    esc(lv.key) + '" data-id="' + esc(i.id) + '">Remove</button></div>';
            });
            html += '<div class="answer-edit"><input maxlength="40" id="own-' + esc(lv.key) + '" placeholder="Add your own">' +
                '<button class="btn btn-secondary" type="button" style="color:inherit" data-act="own" data-level="' + esc(lv.key) +
                '">Add your own</button></div></div>';
        });
        $('itemsList').innerHTML = html;
    }
    async function saveItems(ctx, hidden, ownItems) {
        const org = ctx.org;
        const clean = {};
        Object.keys(hidden).forEach(k => { if (hidden[k].length) clean[k] = hidden[k]; });
        const changes = {};
        if (JSON.stringify(clean) !== JSON.stringify(org.hidden || {})) changes.hidden = clean;
        if (JSON.stringify(ownItems) !== JSON.stringify(org.ownItems || {})) changes.ownItems = ownItems;
        if (!Object.keys(changes).length) return;
        try {
            await ctx.data.updateOrg(org.id, changes);
            Object.assign(org, changes);
            renderItems(ctx);
            ctx.reload('overview');
            Dash.showOk('Saved.');
        } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
    }
    const visibleCount = (ctx, lv, hidden, own) =>
        ctx.itemsOf(lv).filter(i => !(hidden[lv.key] || []).includes(i.id)).length + (own[lv.key] || []).length;
    async function toggleHidden(ctx, levelKey, id) {
        const hidden = JSON.parse(JSON.stringify(ctx.org.hidden || {}));
        const cur = hidden[levelKey] || [];
        hidden[levelKey] = cur.includes(id) ? cur.filter(x => x !== id) : cur.concat(id);
        const lv = ctx.template().levels.find(l => l.key === levelKey);
        if (lv && visibleCount(ctx, lv, hidden, ctx.org.ownItems || {}) < 1) { Dash.showError(KEEP_ONE); return; }
        await saveItems(ctx, hidden, ctx.org.ownItems || {});
    }
    async function addOwnItem(ctx, levelKey, label) {
        label = String(label || '').trim();
        const lv = ctx.template().levels.find(l => l.key === levelKey);
        if (!label || !lv) return;
        const own = JSON.parse(JSON.stringify(ctx.org.ownItems || {}));
        const mine = own[levelKey] || [];
        const taken = ctx.itemsOf(lv).concat(mine).map(i => i.id);
        let newId = 'own_' + (slug(label) || 'item'), n = 2;
        while (taken.includes(newId)) newId = 'own_' + (slug(label) || 'item') + '_' + n++;
        if (ctx.itemsOf(lv).concat(mine).some(i => i.label.toLowerCase() === label.toLowerCase())) { Dash.showError('That one is already there.'); return; }
        if (mine.length >= 30) { Dash.showError('That is the most you can add here.'); return; }
        own[levelKey] = mine.concat({ id: newId, label });
        await saveItems(ctx, ctx.org.hidden || {}, own);
    }
    async function removeOwnItem(ctx, levelKey, id) {
        const own = JSON.parse(JSON.stringify(ctx.org.ownItems || {}));
        own[levelKey] = (own[levelKey] || []).filter(i => i.id !== id);
        if (!own[levelKey].length) delete own[levelKey];
        const lv = ctx.template().levels.find(l => l.key === levelKey);
        if (lv && visibleCount(ctx, lv, ctx.org.hidden || {}, own) < 1) { Dash.showError(KEEP_ONE); return; }
        await saveItems(ctx, ctx.org.hidden || {}, own);
    }

    Dash.section({
        id: 'settings',
        init(ctx) {
            $('addAnswer').addEventListener('click', () => {
                const label = $('newAnswer').value.trim();
                if (!label) return;
                if (editAnswers.length >= MAX_ANSWERS) { Dash.showError('Six answers at most.'); return; }
                if (editAnswers.some(a => a.label.trim().toLowerCase() === label.toLowerCase())) return;
                editAnswers.push({ label, deptId: null, count: 0 });
                $('newAnswer').value = '';
                renderAnswerEdit(ctx);
            });
            $('newAnswer').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('addAnswer').click(); } });
            $('saveQuestion').addEventListener('click', () => saveQuestion(ctx));
            $('approvalSwitch').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-approval]');
                if (b) setApproval(ctx, b.dataset.approval);
            });
            $('saveDomains').addEventListener('click', () => saveWorkDomains(ctx, $('workDomains').value));
            $('itemsList').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-act]');
                if (!b) return;
                const lk = b.dataset.level;
                if (b.dataset.act === 'hide') toggleHidden(ctx, lk, b.dataset.id);
                else if (b.dataset.act === 'unown') removeOwnItem(ctx, lk, b.dataset.id);
                else if (b.dataset.act === 'own') addOwnItem(ctx, lk, ($('own-' + lk) || {}).value);
            });
            // Email confirmation (after payment).
            $('sendVerify').addEventListener('click', async () => {
                try {
                    await ctx.data.sendVerify('https://iperspective.app/organizations-dashboard.html');
                    $('sendVerify').textContent = 'Sent. Check your inbox.';
                } catch (e) {
                    if (e.code === 'auth/too-many-requests') $('sendVerify').textContent = 'Sent. Check your inbox.';
                    else Dash.showError(e.message || 'Could not send the link.');
                }
            });
            $('checkVerify').addEventListener('click', async () => {
                if ((await ctx.data.reloadUser()).emailVerified) {
                    ctx.user.emailVerified = true;
                    $('verifyBox').style.display = 'none';
                    ctx.reload('overview');
                    Dash.showOk('Email confirmed.');
                } else {
                    Dash.showError('Not confirmed yet. Open the link we sent, then try again.');
                }
            });
        },
        async load(ctx) {
            const org = ctx.org, user = ctx.user;
            $('questionPanel').style.display = ctx.isMulti() ? 'none' : 'block';
            const jq = org.joinQuestion || {};
            $('ePrompt').value = jq.prompt || '';
            renderApproval(ctx);
            $('workDomains').value = (org.workDomains || []).join(', ');
            renderItems(ctx);
            $('accountEmail').textContent = user.email || '';
            $('verifyBox').style.display = user.emailVerified ? 'none' : 'block';
            $('verifyEmail').textContent = user.email || '';
            fillAnswers(ctx, await ctx.departments());
            renderAnswerEdit(ctx);
        },
    });
})();
