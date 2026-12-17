// Insights, part two (Dec 14-15, 2026): who the members are by group,
// asking them a question, and the answers. The server keeps every rule
// (functions/organizations/org_owner.py, insights_logic.py): owner only,
// public communities only, every number 5 or more, an audience of at least
// 20, no links or promotions, at most 3 polls a week per member. Polls go
// out at once, unless Shane holds an org's polls for review.
// Targets: groups, ages, occupations, interests, cities, and answers to the
// org's earlier polls ("pollId:optionId").
(function () {
    const { $, esc } = Dash;
    let makeup = null, group = 'all', target = {}, reachTimer = null, polls = [];
    const MAX_OPTIONS = 5;

    // ── Formats (Dec 16): Question, Guess the gym, Game night ──────
    // Rules live on the server (functions/organizations/games_logic.py).
    const NIGHT_PLAYERS = 30;
    let format = 'question';
    const SEND_LABEL = { question: 'Send question', guess: 'Send Guess the gym', game_night: 'Schedule game night' };
    const nightOpen = (ctx) => ctx.org.gameNightOpen === true || (ctx.org.gamePlayers || 0) >= NIGHT_PLAYERS;
    function renderFormat(ctx) {
        document.querySelectorAll('#askFormat button').forEach(b => b.classList.toggle('on', b.dataset.format === format));
        $('fmtGuess').hidden = format !== 'guess';
        $('fmtNight').hidden = format !== 'game_night';
        const open = nightOpen(ctx), n = ctx.org.gamePlayers || 0;
        $('nightLock').hidden = open;
        $('nightLock').innerHTML = '<b>Opens at ' + NIGHT_PLAYERS + ' players.</b> ' + n + ' of your members have played ' +
            'Guess the gym so far. Game night needs a crowd, so it unlocks once enough people play.';
        $('fmtNight').querySelectorAll('input, select').forEach(el => { el.disabled = !open; });
        $('whoSaidBox').hidden = $('nightTable').value !== 'same';
        $('whoSaidFields').hidden = !$('whoSaidOn').checked;
        $('askSend').textContent = SEND_LABEL[format];
    }
    function nightDefaults() {
        const hours = [];
        for (let h = 6; h <= 22; h++) hours.push('<option value="' + h + '"' + (h === 19 ? ' selected' : '') + '>' +
            ((h % 12) || 12) + ' ' + (h < 12 ? 'AM' : 'PM') + '</option>');
        $('nightHour').innerHTML = hours.join('');
        const d = new Date(Date.now() + 2 * 86400000), two = (x) => String(x).padStart(2, '0');
        $('nightDate').value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    }
    // What submit_poll gets as `game`, or an error to show.
    function gameInput(ctx) {
        if (format === 'question') return { game: { format } };
        if (format === 'guess') return { game: { format, days: Number($('askDays').value) } };
        if (!nightOpen(ctx)) return { error: 'Game night opens once ' + NIGHT_PLAYERS + ' members have played Guess the gym.' };
        const date = $('nightDate').value, hour = Number($('nightHour').value);
        if (!date) return { error: 'Pick a day for game night.' };
        const [y, m, d] = date.split('-').map(Number);
        const start = new Date(y, m - 1, d, hour, 0, 0);
        if (start.getTime() < Date.now() + 3600000) return { error: 'Game night has to start at least an hour from now.' };
        const game = { format, startsAt: start.toISOString(), table: $('nightTable').value, weekly: $('nightWeekly').checked };
        if (game.table === 'same' && $('whoSaidOn').checked) {
            const prompt = $('whoSaidPrompt').value.trim();
            const options = Array.from(document.querySelectorAll('#whoSaidFields .who-opt')).map(i => i.value.trim()).filter(Boolean);
            if (prompt.length < 10) return { error: 'Write the Who Said What question (at least 10 characters).' };
            if (options.length < 2) return { error: 'Give Who Said What at least 2 answers.' };
            game.whoSaid = { prompt, options };
        }
        return { game };
    }
    const toMs = (t) => !t ? null : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : new Date(t).getTime();
    const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' });
    function gameLine(p) {
        const g = p.game || {}, st = p.gameStats || {};
        if (!g.format || g.format === 'question') return '';
        const closes = toMs(g.closesAt), closed = g.closed || (closes && closes < Date.now());
        const parts = [];
        if (g.format === 'game_night') {
            parts.push(when(toMs(g.startsAt)) + ' for 2 hours');
            parts.push(g.table === 'different' ? 'then a table with different answers'
                : g.table === 'none' ? 'no table' : 'then a table with the same answer');
        } else if (!closed) parts.push('Closes ' + when(closes));
        if (closed && g.closed) {
            parts.push(st.players ? st.players + ' played' : 'Fewer than 5 played');
            if (st.avgScore != null) parts.push('average guess score ' + st.avgScore);
        } else if (closed) parts.push('Scoring within the hour');
        const stop = g.format === 'game_night' && g.weekly && !g.closed
            ? ' <button type="button" class="link-btn" data-stop="' + esc(p.id) + '">Stop repeating</button>' : '';
        return '<p class="meta game-line">' + esc(parts.join(' · ')) + stop + '</p>';
    }
    // ── Autopilot (Dec 17): the weekly question we send for the org ───
    let auto = null;
    function weekDay(key) {
        const [y, m, d] = key.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d, 14)).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric' });
    }
    function renderAuto() {
        const on = !!(auto && auto.on);
        $('autoSwitch').setAttribute('aria-checked', String(on));
        if (!auto) { $('autoWeeks').innerHTML = '<p class="hint" style="margin:0">Could not load the weekly questions. Reload to try again.</p>'; return; }
        if (!on) { $('autoWeeks').innerHTML = '<p class="hint" style="margin:0">Off. Your members only get the questions you send.</p>'; return; }
        $('autoWeeks').innerHTML = auto.weeks.map((w, i) => {
            const label = i === 0 ? 'This week' : 'Next week';
            const q = w.question;
            const state = w.status === 'sent' ? '<span class="chip live">Sent</span>'
                : w.status === 'few' ? '<span class="chip wait">Waiting for 20 members</span>'
                : w.status === 'skipped' ? '<span class="chip no">Skipped</span>'
                : '<span class="chip wait">' + esc(weekDay(w.weekKey)) + '</span>';
            const acts = w.status === 'planned'
                ? '<button type="button" class="link-btn" data-auto-swap="' + esc(w.weekKey) + '">Swap</button>' +
                  '<button type="button" class="link-btn" data-auto-skip="' + esc(w.weekKey) + '">Skip this week</button>'
                : w.status === 'skipped'
                ? '<button type="button" class="link-btn" data-auto-unskip="' + esc(w.weekKey) + '">Send it after all</button>' : '';
            return '<div class="auto-week"><div class="auto-top"><small>' + label + '</small>' + state + '</div>' +
                (q ? '<b>' + esc(q.prompt) + '</b><p class="meta">' + q.options.map(esc).join(' · ') + '</p>'
                   : '<p class="meta">No question left to send yet.</p>') +
                (acts ? '<div class="auto-acts">' + acts + '</div>' : '') + '</div>';
        }).join('');
    }
    async function autoCall(ctx, action, extra) {
        try { auto = await ctx.data.callOwner(ctx.org.id, action, extra || {}); }
        catch (e) { Dash.showError(e.message || 'Could not change it.'); if (!auto) auto = null; }
        renderAuto();
    }

    const fmtChip = (p) => {
        const f = (p.game || {}).format;
        if (p.autopilot) return '<span class="chip fmt">From iPerspective</span> ';
        return f === 'guess' ? '<span class="chip fmt">Guess the gym</span> '
            : f === 'game_night' ? '<span class="chip fmt">Game night' + ((p.game || {}).weekly ? ' · weekly' : '') + '</span> ' : '';
    };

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
            '<div class="makeup-cols"><div><h3>Age</h3>' + bars(s.ages) + '</div><div><h3>Occupation</h3>' +
            bars(s.occupations) + '</div><div><h3>Interests</h3>' + bars(s.interests) +
            '</div><div><h3>Neighborhood</h3>' + bars(s.cities) + '</div></div>';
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
        const ids = { groups: 'tGroups', ages: 'tAges', occupations: 'tOccupations', interests: 'tInterests',
            cities: 'tCities', answers: 'tAnswers' };
        // items: [value] or [[value, label]].
        const pick = (key, items, empty) => {
            $(ids[key]).innerHTML = items.length ? items.map(it => {
                const v = Array.isArray(it) ? it[0] : it, label = Array.isArray(it) ? it[1] : it;
                return '<button type="button" class="pick' + ((target[key] || []).includes(v) ? ' on' : '') +
                    '" data-v="' + esc(v) + '">' + esc(label) + '</button>';
            }).join('') : '<span class="hint" style="margin:0">' + esc(empty || 'Shows once enough members have joined.') + '</span>';
        };
        const all = (makeup && makeup.all) || {};
        pick('groups', groupsOf(ctx).map(g => [g.id, g.label]));
        // Each answer of each poll already sent: "Which class... · Boxing".
        pick('answers', polls.filter(p => p.status === 'sent').slice(0, 6).flatMap(p => (p.options || []).map(o =>
            [p.id + ':' + o.id, (p.prompt.length > 40 ? p.prompt.slice(0, 38) + '...' : p.prompt) + ' · ' + o.text])),
            'Send a poll first. Then you can follow up with the people who gave an answer.');
        pick('ages', (all.ages || []).map(r => r[0]));
        pick('occupations', (all.occupations || []).map(r => r[0]));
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
        const gi = gameInput(ctx);
        if (gi.error) { Dash.showError(gi.error); return; }
        $('askSend').disabled = true;
        try {
            const r = await ctx.data.callOwner(ctx.org.id, 'submit_poll', { prompt, options, target, game: gi.game });
            $('askPrompt').value = ''; renderOptions(['', '']); target = {};
            const what = format === 'game_night' ? 'Game night is on the calendar. ' + (r.sentTo || 0) + ' members were invited.'
                : format === 'guess' ? 'Guess the gym went to ' + (r.sentTo || 0) + ' members.'
                : 'Sent to ' + (r.sentTo || 0) + ' members. Results show here at 5 answers.';
            Dash.showOk(r.status === 'review' ? 'Sent for review. It goes out once it\'s approved, usually within a day.' : what);
            format = 'question'; renderFormat(ctx);
            await loadPolls(ctx);
            renderTargets(ctx); scheduleReach(ctx);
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
        const status = p.status === 'sent' ? '<span class="chip live">Sent to ' + (p.sentTo || 0) + '</span>' +
            (p.skipped ? ' <span class="chip wait" title="They already had 3 of your polls this week">' + p.skipped +
                ' skipped</span>' : '')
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
        const answerLabel = (key) => {
            const [pid, oid] = key.split(':'), src = polls.find(x => x.id === pid);
            const opt = src && (src.options || []).find(o => o.id === oid);
            return opt ? 'said "' + opt.text + '"' : 'an earlier answer';
        };
        const who = p.target && Object.keys(p.target).length
            ? Object.entries(p.target).map(([k, v]) => k === 'groups' ? v.map(g => labelOf(ctx, g)).join(', ')
                : k === 'answers' ? v.map(answerLabel).join(' or ') : v.join(', ')).join(' · ')
            : 'Everyone';
        return '<div class="poll"><div class="poll-head"><b>' + esc(p.prompt) + '</b><span>' + fmtChip(p) + status + '</span></div>' +
            '<p class="meta">For: ' + esc(who) + '</p>' + gameLine(p) + body + '</div>';
    }
    async function loadPolls(ctx) {
        try {
            polls = await ctx.data.listPolls(ctx.org.id);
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
            nightDefaults();
            $('nightTable').addEventListener('change', () => renderFormat(ctx));
            $('whoSaidOn').addEventListener('change', () => renderFormat(ctx));
            $('askFormat').addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button[data-format]');
                if (b) { format = b.dataset.format; renderFormat(ctx); }
            });
            $('autoSwitch').addEventListener('click', () => autoCall(ctx, 'autopilot_set', { on: !(auto && auto.on) }));
            $('autoWeeks').addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button');
                if (!b) return;
                if (b.dataset.autoSwap) autoCall(ctx, 'autopilot_swap', { weekKey: b.dataset.autoSwap });
                if (b.dataset.autoSkip) autoCall(ctx, 'autopilot_skip', { weekKey: b.dataset.autoSkip });
                if (b.dataset.autoUnskip) autoCall(ctx, 'autopilot_skip', { weekKey: b.dataset.autoUnskip, skip: false });
            });
            $('pollsList').addEventListener('click', async e => {
                const b = e.target.closest && e.target.closest('button[data-stop]');
                if (!b) return;
                b.disabled = true;
                try {
                    await ctx.data.callOwner(ctx.org.id, 'stop_weekly', { pollId: b.dataset.stop });
                    Dash.showOk('This game night won\'t repeat. The one already scheduled still happens.');
                    await loadPolls(ctx);
                } catch (err) { Dash.showError(err.message || 'Could not stop it.'); b.disabled = false; }
            });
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
            autoCall(ctx, 'autopilot');
            renderFormat(ctx);
            renderTargets(ctx);
            scheduleReach(ctx);
            await Promise.all([loadMakeup(ctx), loadPolls(ctx)]);
            renderTargets(ctx);
        },
    });
})();
