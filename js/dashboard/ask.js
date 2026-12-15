// Insights, part two (Dec 14, 2026): who the members are by group, asking
// them a question, and the answers. The server keeps every rule
// (functions/organizations/org_owner.py, insights_logic.py): owner only,
// public communities only, every number 5 or more, an audience of at least
// 20, no links or promotions, one poll a week, reviewed before it's sent.
(function () {
    const { $, esc } = Dash;
    let makeup = null, group = 'all', target = {}, reachTimer = null;
    const MAX_OPTIONS = 5;

    // The org's groups, labelled: join answers, or a hospital's sectors.
    function groupsOf(ctx) {
        const org = ctx.org;
        if (!ctx.isMulti()) return ((org.joinQuestion || {}).answers || []).map(a => ({ id: a.deptId, label: a.label }));
        const lv = ctx.logic.topLevels(ctx.template().levels)[0];
        return ctx.itemsOf(lv).concat((org.ownItems || {})[lv.key] || []).map(i => ({ id: i.id, label: i.label }));
    }
    const labelOf = (ctx, gid) => (groupsOf(ctx).find(g => g.id === gid) || {}).label || 'Other';

    // ── Your members ───────────────────────────────────────────────
    const bars = (rows) => {
        if (!rows || !rows.length) return '<p class="hint" style="margin:0">Not enough people to show yet.</p>';
        const max = Math.max(...rows.map(r => r[1]));
        return rows.map(([label, n]) => '<div class="bar"><span title="' + esc(label) + '">' + esc(label) +
            '</span><i style="width:' + Math.round(100 * n / max) + '%"></i><em>' + n + '</em></div>').join('');
    };
    function renderMakeup(ctx) {
        if (!makeup) return;
        const gs = groupsOf(ctx).filter(g => makeup.groups[g.id]);
        $('makeupGroups').innerHTML = [{ id: 'all', label: 'Everyone' }].concat(gs).map(g =>
            '<button type="button" class="pick' + (group === g.id ? ' on' : '') + '" data-g="' + esc(g.id) + '">' +
            esc(g.label) + '</button>').join('');
        const s = group === 'all' ? makeup.all : makeup.groups[group];
        if (!s || s.small) {
            $('makeupBody').innerHTML = '<p class="hint">Fewer than 5 people here so far, so nothing is shown.</p>';
            return;
        }
        const total = group === 'all' ? makeup.total : s.total;
        $('makeupBody').innerHTML = '<p class="makeup-total">' + ctx.logic.countLabel(total) + '<small>members' +
            (group === 'all' ? '' : ' who train ' + esc(labelOf(ctx, group).toLowerCase())) + '</small></p>' +
            '<div class="makeup-cols"><div><h3>Age</h3>' + bars(s.ages) + '</div><div><h3>Interests</h3>' +
            bars(s.interests) + '</div><div><h3>Neighborhood</h3>' + bars(s.cities) + '</div></div>';
    }
    async function loadMakeup(ctx) {
        try { makeup = await ctx.data.callOwner(ctx.org.id, 'makeup'); }
        catch (e) { $('makeupBody').innerHTML = '<p class="hint">Could not load this. Reload to try again.</p>'; return; }
        renderMakeup(ctx);
        renderTargets(ctx);
    }

    // ── Ask your members ───────────────────────────────────────────
    function renderOptions(list) {
        const vals = list || Array.from(document.querySelectorAll('#askOptions input')).map(i => i.value);
        while (vals.length < 2) vals.push('');
        $('askOptions').innerHTML = vals.map((v, i) => '<div class="opt-row"><input maxlength="40" placeholder="Answer ' +
            (i + 1) + '" value="' + esc(v) + '">' + (vals.length > 2 ? '<button type="button" data-rm="' + i +
            '" aria-label="Remove answer">×</button>' : '') + '</div>').join('');
        $('askAddOption').style.display = vals.length >= MAX_OPTIONS ? 'none' : '';
    }
    function renderTargets(ctx) {
        const pick = (key, items) => {
            $({ groups: 'tGroups', ages: 'tAges', interests: 'tInterests', cities: 'tCities' }[key]).innerHTML =
                items.length ? items.map(it => '<button type="button" class="pick' +
                    ((target[key] || []).includes(it) ? ' on' : '') + '" data-v="' + esc(it) + '">' +
                    esc(key === 'groups' ? labelOf(ctx, it) : it) + '</button>').join('')
                    : '<span class="hint" style="margin:0">Shows once enough members have joined.</span>';
        };
        const all = (makeup && makeup.all) || {};
        pick('groups', groupsOf(ctx).map(g => g.id));
        pick('ages', (all.ages || []).map(r => r[0]));
        pick('interests', (all.interests || []).map(r => r[0]));
        pick('cities', (all.cities || []).map(r => r[0]));
    }
    function scheduleReach(ctx) {
        clearTimeout(reachTimer);
        $('askReach').className = 'reach';
        $('askReach').textContent = 'Counting who this reaches...';
        reachTimer = setTimeout(async () => {
            try {
                const r = await ctx.data.callOwner(ctx.org.id, 'audience', { target });
                $('askReach').className = 'reach' + (r.enough ? '' : ' low');
                $('askReach').textContent = r.enough ? 'Reaches ' + r.count + ' members.'
                    : 'Fewer than ' + (r.min || 20) + ' people. Pick more so no one is singled out.';
                $('askSend').disabled = !r.enough;
            } catch (e) { $('askReach').textContent = ''; $('askSend').disabled = false; }
        }, 400);
    }
    async function send(ctx) {
        const prompt = $('askPrompt').value.trim();
        const options = Array.from(document.querySelectorAll('#askOptions input')).map(i => i.value.trim());
        if (prompt.length < 10) { Dash.showError('Write a question of at least 10 characters.'); return; }
        if (options.some(o => !o)) { Dash.showError('Fill in every answer, or remove the empty one.'); return; }
        $('askSend').disabled = true;
        try {
            await ctx.data.callOwner(ctx.org.id, 'submit_poll', { prompt, options, target });
            $('askPrompt').value = ''; renderOptions(['', '']); target = {}; renderTargets(ctx); scheduleReach(ctx);
            Dash.showOk('Sent for review. It goes out to your members once it\'s approved, usually within a day.');
            loadPolls(ctx);
        } catch (e) { Dash.showError(e.message || 'Could not send it.'); }
        finally { $('askSend').disabled = false; }
    }

    // ── Your polls ─────────────────────────────────────────────────
    function resultBars(options, counts) {
        const total = options.reduce((t, o) => t + (counts[o.id] || 0), 0) || 1;
        return options.map(o => {
            const pct = Math.round(100 * (counts[o.id] || 0) / total);
            return '<div class="bar"><span>' + esc(o.text) + '</span><i style="width:' + pct + '%"></i><em>' + pct + '%</em></div>';
        }).join('');
    }
    async function renderPoll(ctx, p) {
        const status = p.status === 'sent' ? '<span class="chip live">Sent to ' + (p.sentTo || 0) + '</span>'
            : p.status === 'declined' ? '<span class="chip no">Not approved</span>'
            : '<span class="chip wait">In review</span>';
        let body = '';
        if (p.status === 'declined' && p.reason) body = '<p class="hint" style="margin:0">' + esc(p.reason) + '</p>';
        if (p.status === 'sent') {
            const r = p.results || await ctx.data.getPollResults(ctx.org.id, p.id).catch(() => null);
            if (!r || !r.enough) body = '<p class="hint" style="margin:0">Results show at 5 answers.</p>';
            else {
                body = '<p class="meta">' + r.total + ' answered</p>' + resultBars(p.options, r.options || {});
                const gs = Object.keys(r.groups || {}).filter(g => !r.groups[g].small);
                if (gs.length) body += gs.map(g => '<h4>' + esc(labelOf(ctx, g)) + '</h4>' +
                    resultBars(p.options, r.groups[g].options || {})).join('');
                if (r.splitHidden) body += '<p class="form-note">Split by group once more people in the smaller groups answer.</p>';
            }
        }
        const who = p.target && Object.keys(p.target).length
            ? Object.entries(p.target).map(([k, v]) => k === 'groups' ? v.map(g => labelOf(ctx, g)).join(', ') : v.join(', ')).join(' · ')
            : 'Everyone';
        return '<div class="poll"><div class="poll-head"><b>' + esc(p.prompt) + '</b>' + status + '</div>' +
            '<p class="meta">For: ' + esc(who) + '</p>' + body + '</div>';
    }
    async function loadPolls(ctx) {
        try {
            const polls = await ctx.data.listPolls(ctx.org.id);
            $('pollsList').innerHTML = polls.length
                ? (await Promise.all(polls.map(p => renderPoll(ctx, p)))).join('')
                : '<p class="hint" style="margin:0">Your polls and their results show here.</p>';
        } catch (e) {
            $('pollsList').innerHTML = '<p class="hint" style="margin:0">Could not load your polls. Reload to try again.</p>';
        }
    }

    Dash.section({
        id: 'insights-ask',
        init(ctx) {
            renderOptions(['', '']);
            $('makeupGroups').addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button[data-g]');
                if (b) { group = b.dataset.g; renderMakeup(ctx); }
            });
            $('askAddOption').addEventListener('click', () => {
                const vals = Array.from(document.querySelectorAll('#askOptions input')).map(i => i.value);
                if (vals.length < MAX_OPTIONS) renderOptions(vals.concat(''));
            });
            $('askOptions').addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button[data-rm]');
                if (!b) return;
                const vals = Array.from(document.querySelectorAll('#askOptions input')).map(i => i.value);
                vals.splice(Number(b.dataset.rm), 1);
                renderOptions(vals);
            });
            document.querySelectorAll('#askPanel .pick-row[data-target]').forEach(row => row.addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button[data-v]');
                if (!b) return;
                const key = row.dataset.target, v = b.dataset.v, cur = target[key] || [];
                target[key] = cur.includes(v) ? cur.filter(x => x !== v) : cur.concat(v);
                if (!target[key].length) delete target[key];
                b.classList.toggle('on');
                scheduleReach(ctx);
            }));
            $('askSend').addEventListener('click', () => send(ctx));
        },
        async load(ctx) {
            renderTargets(ctx);
            scheduleReach(ctx);
            await Promise.all([loadMakeup(ctx), loadPolls(ctx)]);
        },
    });
})();
