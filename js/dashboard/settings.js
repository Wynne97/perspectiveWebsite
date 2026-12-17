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
            renderChildren(ctx);
            ctx.reload('overview', 'intro');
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
            renderChildren(ctx);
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
        if (lv && !lv.parent && visibleCount(ctx, lv, hidden, ctx.org.ownItems || {}) < 1) { Dash.showError(KEEP_ONE); return; }
        await saveItems(ctx, hidden, ctx.org.ownItems || {});
    }
    // parent: the top-level item a child item sits under (child levels only).
    async function addOwnItem(ctx, levelKey, label, parent) {
        label = String(label || '').trim();
        const lv = ctx.template().levels.find(l => l.key === levelKey);
        if (!label || !lv) return;
        const own = JSON.parse(JSON.stringify(ctx.org.ownItems || {}));
        const mine = own[levelKey] || [];
        const taken = ctx.itemsOf(lv).concat(mine).map(i => i.id);
        let newId = 'own_' + (slug(label) || 'item'), n = 2;
        while (taken.includes(newId)) newId = 'own_' + (slug(label) || 'item') + '_' + n++;
        // A child level is checked per parent: the same name can sit under two departments.
        const near = (i) => !lv.parent || i.parent === parent;
        if (lv.parent && parent == null) return;
        if (ctx.itemsOf(lv).concat(mine).filter(near).some(i => i.label.toLowerCase() === label.toLowerCase())) { Dash.showError('That one is already there.'); return; }
        if (mine.filter(near).length >= 30) { Dash.showError('That is the most you can add here.'); return; }
        own[levelKey] = mine.concat(lv.parent ? { id: newId, label, parent } : { id: newId, label });
        await saveItems(ctx, ctx.org.hidden || {}, own);
    }
    async function removeOwnItem(ctx, levelKey, id) {
        const own = JSON.parse(JSON.stringify(ctx.org.ownItems || {}));
        own[levelKey] = (own[levelKey] || []).filter(i => i.id !== id);
        if (!own[levelKey].length) delete own[levelKey];
        const lv = ctx.template().levels.find(l => l.key === levelKey);
        if (lv && !lv.parent && visibleCount(ctx, lv, ctx.org.hidden || {}, own) < 1) { Dash.showError(KEEP_ONE); return; }
        await saveItems(ctx, ctx.org.hidden || {}, own);
    }

    // ── Sub-departments (hospital units) or teams (one-level answers) ─
    // The owner picks a visible top-level item and sees its children with
    // Hide or Remove, and a box to add their own under it.
    let childPick = null;
    const childLevel = (ctx) => ctx.template().levels.find(l => l.parent);
    function parentItems(ctx, child) {
        const org = ctx.org;
        if (child.parent === 'answer') {
            return (((org.joinQuestion || {}).answers) || []).filter(a => a.deptId).map(a => ({ id: a.deptId, label: a.label }));
        }
        const lv = ctx.template().levels.find(l => l.key === child.parent);
        if (!lv) return [];
        const gone = (org.hidden || {})[lv.key] || [];
        return ctx.itemsOf(lv).filter(i => !gone.includes(i.id)).concat((org.ownItems || {})[lv.key] || []);
    }
    function renderChildren(ctx) {
        const org = ctx.org, child = childLevel(ctx);
        const parents = child ? parentItems(ctx, child) : [];
        $('childPanel').style.display = parents.length ? 'block' : 'none';
        if (!parents.length) return;
        const teams = child.parent === 'answer';
        $('childTitle').textContent = teams ? 'Teams' : 'Sub-departments';
        const parentLv = ctx.template().levels.find(l => l.key === child.parent) || {};
        const ask = teams ? ((org.joinQuestion || {}).prompt || parentLv.prompt || '') : (parentLv.prompt || '');
        $('childPickLabel').textContent = ask.replace('{name}', org.organizationName || 'here');
        if (!parents.some(p => p.id === childPick)) childPick = parents[0].id;
        $('childPick').innerHTML = parents.map(p => '<option value="' + esc(p.id) + '"' +
            (p.id === childPick ? ' selected' : '') + '>' + esc(p.label) + '</option>').join('');
        const addText = teams ? 'Add a team' : 'Add a sub-department';
        const gone = (org.hidden || {})[child.key] || [];
        const own = (org.ownItems || {})[child.key] || [];
        const ownIds = own.map(i => i.id);
        const lk = esc(child.key);
        let html = '';
        ctx.logic.childGroups(parents, ctx.itemsOf(child).concat(own)).filter(g => g.parent.id === childPick).forEach(g => {
            html += '<div class="level-block">';
            g.children.forEach(i => {
                if (ownIds.includes(i.id)) {
                    html += '<div class="item-row"><span>' + esc(i.label) + '</span><button type="button" data-act="unown" data-level="' +
                        lk + '" data-id="' + esc(i.id) + '">Remove</button></div>';
                    return;
                }
                const off = gone.includes(i.id);
                html += '<div class="item-row' + (off ? ' is-hidden' : '') + '"><span>' + esc(i.label) +
                    '</span><button type="button" data-act="hide" data-level="' + lk + '" data-id="' + esc(i.id) + '">' +
                    (off ? 'Show' : 'Hide') + '</button></div>';
            });
            html += '<div class="answer-edit"><input maxlength="40" placeholder="' + addText + '" aria-label="' + addText +
                ' under ' + esc(g.parent.label) + '"><button class="btn btn-secondary" type="button" style="color:inherit" data-act="own" data-level="' +
                lk + '" data-parent="' + esc(g.parent.id) + '">' + addText + '</button></div></div>';
        });
        $('childList').innerHTML = html;
    }

    // ── Questions members answer later: on/off, saved at once ──────
    let laterStats = { counts: {} }, approvedCount = 0;
    function renderLater(ctx) {
        const org = ctx.org;
        const qs = ctx.logic.laterFor(ctx.catalog.laterQuestions, ctx.template().key);
        $('laterPanel').style.display = qs.length ? 'block' : 'none';
        const on = org.laterQuestions || [];
        const name = org.organizationName || 'here';
        $('laterList').innerHTML = qs.map(q => {
            const yes = on.includes(q.id);
            const label = ctx.logic.laterLabel(laterStats.counts[q.id] || 0, approvedCount);
            const prompt = esc(String(q.prompt || '').replace('{community}', name));
            return '<div class="later-row"><div class="q"><span>' + prompt + '</span><small>' + esc(label) + '</small></div>' +
                '<button type="button" class="switch" role="switch" aria-checked="' + yes + '" aria-label="' + prompt +
                '" data-q="' + esc(q.id) + '"></button></div>';
        }).join('');
    }
    async function toggleLater(ctx, id, btn) {
        const cur = ctx.org.laterQuestions || [];
        const ids = cur.includes(id) ? cur.filter(x => x !== id) : cur.concat(id);
        if (ids.length > 20) { Dash.showError('That is the most you can add here.'); return; }
        btn.disabled = true;
        try {
            await ctx.data.saveLaterQuestions(ctx.org.id, ids);
            ctx.org.laterQuestions = ids;
            renderLater(ctx);
            Dash.showOk('Saved.');
        } catch (e) {
            btn.disabled = false;
            Dash.showError('Could not save: ' + (e.message || e));
        }
    }
    async function loadLater(ctx) {
        const [stats, count] = await Promise.all([
            ctx.data.getLaterStats(ctx.org.id).catch(() => ({ counts: {} })),
            ctx.data.getCommunityMemberCount(ctx.org).catch(() => 0)]);
        laterStats = stats; approvedCount = count;
        renderLater(ctx);
    }

    // ── Your community: the challenge and welcome tables ───────────
    // Local date, the same day members' check-ins are filed under.
    const localToday = () => {
        const d = new Date(), two = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    };
    const niceDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString(undefined,
        { weekday: 'short', month: 'short', day: 'numeric' });
    let stopArmed = false;

    function challengeList(ctx) {
        return ctx.logic.challengesFor(ctx.catalog.challenges, ctx.template().key);
    }
    function renderChallenge(ctx) {
        const list = challengeList(ctx);
        const ch = ctx.org.challenge, today = localToday();
        const phase = ctx.logic.challengePhase(ch, today);
        $('challengePanel').style.display = list.length ? 'block' : 'none';
        const live = phase === 'upcoming' || phase === 'running';
        $('challengeStart').style.display = live ? 'none' : 'block';
        stopArmed = false;
        if (live) {
            const when = phase === 'upcoming'
                ? 'Starts ' + niceDay(ch.startsOn) + ', ends ' + niceDay(ch.endsOn) + '.'
                : 'Running until ' + niceDay(ch.endsOn) + '.';
            $('challengeNow').innerHTML = '<div class="later-row"><div class="q"><span>' + esc(ch.title) + '</span><small>' +
                esc(when) + ' Members join it in the app.</small></div>' +
                '<button type="button" class="btn btn-secondary" id="stopChallenge" style="color:inherit">' +
                (phase === 'upcoming' ? 'Cancel' : 'Stop') + '</button></div>';
        } else {
            $('challengeNow').innerHTML = phase === 'ended'
                ? '<p class="hint">' + esc(ch.title) + ' ended ' + esc(niceDay(ch.endsOn)) + '. Start another below.</p>' : '';
            $('challengePick').innerHTML = list.map(c => '<option value="' + esc(c.key) + '">' + esc(c.title) + '</option>').join('');
            $('challengeDate').min = today;
            if (!$('challengeDate').value || $('challengeDate').value < today) $('challengeDate').value = ctx.logic.nextMonday(today);
            renderBlurb(ctx);
        }
    }
    function renderBlurb(ctx) {
        const item = challengeList(ctx).find(c => c.key === $('challengePick').value);
        $('challengeBlurb').textContent = item ? item.blurb + ' Finishing takes ' + item.target + ' check-in days.' : '';
    }
    async function startChallenge(ctx) {
        const item = challengeList(ctx).find(c => c.key === $('challengePick').value);
        const start = $('challengeDate').value, today = localToday();
        if (!item) { Dash.showError('Choose a challenge.'); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < today) { Dash.showError('Choose a start date from today on.'); return; }
        const challenge = ctx.logic.makeChallenge(item, start);
        $('startChallenge').disabled = true;
        try {
            await ctx.data.updateOrg(ctx.org.id, { challenge });
            ctx.org.challenge = challenge;
            renderChallenge(ctx);
            Dash.showOk('Started. Members see it on your page in the app.');
        } catch (e) { Dash.showError('Could not start it: ' + (e.message || e)); }
        finally { $('startChallenge').disabled = false; }
    }
    async function stopChallenge(ctx, btn) {
        if (!stopArmed) { stopArmed = true; btn.textContent = 'Tap again to confirm'; return; }
        const challenge = ctx.logic.stopChallenge(ctx.org.challenge, localToday());
        btn.disabled = true;
        try {
            await ctx.data.updateOrg(ctx.org.id, { challenge });
            ctx.org.challenge = challenge;
            renderChallenge(ctx);
            Dash.showOk(challenge ? 'Stopped. Check-ins from today on don\'t count toward it.' : 'Cancelled.');
        } catch (e) {
            btn.disabled = false;
            Dash.showError('Could not stop it: ' + (e.message || e));
        }
    }
    function renderWelcome(ctx) {
        $('welcomeSwitch').setAttribute('aria-checked', String(ctx.org.welcomeTables !== false));
    }
    async function toggleWelcome(ctx) {
        const value = ctx.org.welcomeTables === false;
        $('welcomeSwitch').disabled = true;
        try {
            await ctx.data.updateOrg(ctx.org.id, { welcomeTables: value });
            ctx.org.welcomeTables = value;
            renderWelcome(ctx);
            Dash.showOk(value ? 'Welcome tables are on.' : 'Welcome tables are off. New members are seated like everyone else.');
        } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
        finally { $('welcomeSwitch').disabled = false; }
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
            $('childList').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-act]');
                if (!b) return;
                const lk = b.dataset.level;
                if (b.dataset.act === 'hide') toggleHidden(ctx, lk, b.dataset.id);
                else if (b.dataset.act === 'unown') removeOwnItem(ctx, lk, b.dataset.id);
                else if (b.dataset.act === 'own') addOwnItem(ctx, lk, b.parentNode.querySelector('input').value, b.dataset.parent);
            });
            $('childPick').addEventListener('change', () => { childPick = $('childPick').value; renderChildren(ctx); });
            $('childList').addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
                e.preventDefault();
                e.target.parentNode.querySelector('button').click();
            });
            $('laterList').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-q]');
                if (b && !b.disabled) toggleLater(ctx, b.dataset.q, b);
            });
            $('challengePick').addEventListener('change', () => renderBlurb(ctx));
            $('startChallenge').addEventListener('click', () => startChallenge(ctx));
            $('challengeNow').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('#stopChallenge');
                if (b && !b.disabled) stopChallenge(ctx, b);
            });
            $('welcomeSwitch').addEventListener('click', () => toggleWelcome(ctx));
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
            renderChildren(ctx);
            renderLater(ctx);
            renderChallenge(ctx);
            renderWelcome(ctx);
            $('accountEmail').textContent = user.email || '';
            $('verifyBox').style.display = user.emailVerified ? 'none' : 'block';
            $('verifyEmail').textContent = user.email || '';
            fillAnswers(ctx, await ctx.departments());
            renderAnswerEdit(ctx);
            await loadLater(ctx);
        },
    });
})();
