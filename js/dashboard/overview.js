// Overview: is the organization working, and does anything need the owner.
// Top to bottom: a greeting, the setup checklist (until done), "Waiting on
// you" (only when something waits), status for an
// organization that isn't live, number tiles, members by place, the invite
// link, other organizations.
(function () {
    const { $, esc } = Dash;
    const WAIT_MS = 48 * 3600 * 1000;
    const PAY_COPY = {
        unpaid: 'Pay for your membership.',
        pilot: 'Start your membership.',
        ended: 'Your membership has ended.',
        failed: 'Your last payment didn\'t go through.',
    };
    let waiting = { count: 0, slow: 0 };
    let tiles = null, memberCount = 0;   // set once the numbers are read
    const PAID = ['active', 'trialing', 'free'];

    function renderHello(ctx) {
        const name = ctx.org.ownerName || (ctx.user && ctx.user.displayName) || '';
        $('helloTitle').textContent = ctx.logic.greeting(new Date().getHours(), name);
        $('helloLine').textContent = tiles ? ctx.logic.weekLine(tiles) : '';
    }

    // Shown until every step is done, then gone for good.
    function renderSetup(ctx) {
        const org = ctx.org, live = org.status === 'approved';
        const sub = (org.subscription || {}).status || '';
        const steps = ctx.logic.setupSteps({
            org, emailVerified: !!(ctx.user && ctx.user.emailVerified),
            paid: !ctx.payReason && (PAID.includes(sub) || live),
            isMulti: ctx.isMulti(), memberCount,
        });
        const done = steps.filter(s => s.done).length;
        const open = done < steps.length;
        $('setupPanel').style.display = open ? 'block' : 'none';
        if (!open) return false;
        $('setupCount').textContent = done + ' of ' + steps.length + ' done';
        $('setupBar').style.width = Math.round(100 * done / steps.length) + '%';
        $('setupList').innerHTML = steps.map(s => {
            // The invite link only exists once the organization is live.
            const wait = s.id === 'invite' && !live && !s.done;
            return '<li class="' + (s.done ? 'done' : '') + '"><span class="tick" aria-hidden="true"></span>' +
                '<span class="what">' + esc(s.label) + (wait ? '<small>Once you\'re live</small>' : '') + '</span>' +
                (s.done ? '<span class="sr">Done</span>' : wait ? '' :
                    '<a href="' + s.href + '" data-step="' + s.id + '">Go</a>') + '</li>';
        }).join('');
        return true;
    }

    // The strip lists only what waits; hidden when nothing does.
    function renderNeeds(ctx) {
        const org = ctx.org, lines = [];
        renderHello(ctx);
        // While the checklist is up it covers paying and confirming the email.
        const setup = renderSetup(ctx);
        if (waiting.count) {
            let t = waiting.count === 1 ? '1 person is waiting to join.' : waiting.count + ' people are waiting to join.';
            if (waiting.slow) t += waiting.slow === 1 && waiting.count === 1 ? ' They have waited over 2 days.'
                : waiting.slow === 1 ? ' One has waited over 2 days.' : ' Some have waited over 2 days.';
            lines.push([t, '#members', 'Review']);
        }
        const reason = ctx.payReason;
        if (reason && !setup) {
            const pilotLive = reason === 'pilot' && org.status === 'approved';
            lines.push([PAY_COPY[reason] || PAY_COPY.unpaid, '#billing', pilotLive ? 'See billing' : 'Pay now']);
        }
        if (ctx.user && !ctx.user.emailVerified && !setup) {
            lines.push(['Confirm your email so receipts and account notes reach you.', '#settings/account', 'Confirm']);
        }
        $('needsPanel').style.display = lines.length ? 'block' : 'none';
        $('needsList').innerHTML = lines.map(([text, href, label]) =>
            '<div class="need"><span>' + esc(text) + '</span><a href="' + href + '">' + esc(label) + '</a></div>').join('');
    }

    function renderStatus(ctx) {
        const org = ctx.org;
        const live = org.status === 'approved', declined = org.status === 'declined';
        const name = esc(org.organizationName || 'Your organization');
        // Live: the chip says so. Payment owed: the strip says so.
        $('statusPanel').style.display = live ? 'none' : 'block';
        $('statusPanel').innerHTML = declined
            ? '<h2>' + name + ' wasn\'t approved</h2><p class="hint" style="margin:0">Email swynne@iPerspective.app and we\'ll sort it out.</p>'
            : '<h2>' + name + ' is being set up</h2><p class="hint" style="margin:0">Members can join once it\'s live.</p>';
        $('invitePanel').style.display = live ? 'block' : 'none';
        $('inviteLink').textContent = 'https://iperspective.app/join-org/' + org.id;
        $('inviteHint').textContent = ctx.isMulti()
            ? 'Share this link or put it on a poster. Members open it and pick where they work.'
            : 'Share this link or put it on a poster. Members open it, answer your question and they\'re in.';
    }

    async function loadTiles(ctx) {
        const L = ctx.logic;
        let count, members, requests;
        try {
            [count, members, requests] = await Promise.all([
                ctx.data.getCommunityMemberCount(ctx.org), ctx.members(), ctx.data.listRequests(ctx.org.id)]);
        } catch (e) {
            // Never a made-up zero: a dash until the numbers can be read.
            ['tMembers', 'tNew', 'tWaiting'].forEach(id => { $(id).textContent = '–'; });
            throw e;
        }
        const now = Date.now();
        let t = L.memberTiles(members, now);
        if (Dash.sample && Dash.sample.on) t = Object.assign({}, t, Dash.sample.tiles);
        tiles = t; memberCount = count;
        $('tMembers').textContent = L.countLabel(count);
        $('tNew').textContent = L.countLabel(t.newThisWeek);
        ['tMembers', 'tNew'].forEach(id => $(id).classList.toggle('words', !/^\d/.test($(id).textContent)));
        // The owner sees every request by name in Members, so this is exact.
        $('tWaiting').textContent = String(t.waiting);
        waiting = {
            count: t.waiting,
            slow: requests.filter(r => r.toOwner || (r.createdAt && now - r.createdAt > WAIT_MS)).length,
        };
    }

    const bar = (label, width, text) => '<div class="bar"><span>' + esc(label) + '</span><i style="width:' + width +
        '%"></i><em>' + esc(text) + '</em></div>';

    async function loadPlaces(ctx) {
        const L = ctx.logic, org = ctx.org;
        if (ctx.isMulti()) {
            const lv = L.topLevels(ctx.template().levels)[0];
            const items = ctx.itemsOf(lv).concat((org.ownItems || {})[lv.key] || []);
            const places = await ctx.data.getPlaceCounts(org.id);
            const bars = L.sectorBars(places.counts, { key: lv.key, items });
            $('placeBars').innerHTML = bars.length ? bars.map(b => bar(b.label, b.width, b.text)).join('')
                : '<p class="empty">No members yet. Once people join, you\'ll see where they fit here.</p>';
            $('placeTotal').textContent = '';
            return;
        }
        const depts = await ctx.departments();
        const answers = ((org.joinQuestion || {}).answers || []);
        const counts = answers.map(a => (depts[a.deptId] || {}).count || 0);
        const max = Math.max(1, ...counts.filter(n => n >= L.MIN_SHOWN));
        $('placeBars').innerHTML = answers.length ? answers.map((a, i) => {
            const n = counts[i];
            return bar(a.label, n < L.MIN_SHOWN ? 0 : Math.round(100 * n / max), L.countLabel(n));
        }).join('') : '<p class="empty">Add your question in <a href="#settings/joining">Settings</a> to see where members fit.</p>';
        $('placeTotal').textContent = answers.length ? 'Answered your question: ' + L.answerTotals(counts) + ' members' : '';
    }

    // Demo organizations: say plainly that these are sample numbers, and
    // switch to the real ones (js/dashboard/sample.js).
    function renderSample(ctx) {
        const S = Dash.sample, box = $('sampleBanner');
        if (!S || !ctx.org.demo) { box.style.display = 'none'; return; }
        box.style.display = 'flex';
        box.className = 'sample-banner' + (S.on ? '' : ' off');
        box.innerHTML = S.on
            ? '<span><b>Preview with sample data.</b> This is what ' + esc(ctx.org.organizationName || 'your gym') +
              ' looks like about a month in.</span><button type="button" id="sampleToggle">Back to real numbers</button>'
            : '<span>These are your real numbers. They grow as members join and use the app.</span>' +
              '<button type="button" id="sampleToggle">Preview a month in</button>';
        $('sampleToggle').onclick = () => S.setPreview(!S.on);
    }

    // Your neighborhood on iPerspective: real people near the gym, counts
    // only (org_owner "neighborhood"). The reason a new gym isn't empty.
    async function loadNeighborhood(ctx) {
        const list = (rows) => (rows || []).map(([label, n]) => '<div class="bar"><span title="' + esc(label) + '">' +
            esc(String(label).replace(/, [A-Z]{2}$/, '')) + '</span><i style="width:' +
            Math.round(100 * n / Math.max(...rows.map(r => r[1]))) + '%"></i><em>' + n + '</em></div>').join('');
        try {
            const nb = await ctx.data.callOwner(ctx.org.id, 'neighborhood');
            const where = (nb.cities || []).map(c => c.replace(/, [A-Z]{2}$/, '')).join(', ');
            $('nbWhere').textContent = where ? 'In ' + where + '. ' : '';
            if (nb.small) {
                $('nbBody').innerHTML = '<p class="hint" style="margin:0">Fewer than 5 people on iPerspective here so far. ' +
                    'This fills in as your neighborhood joins.</p>';
                return;
            }
            const tiles = [[nb.total, 'people on iPerspective'], [nb.gym || 'Fewer than 5', 'have a gym habit'],
                [nb.weekPeople || 'Fewer than 5', 'active at tables this week'], [nb.joined || 'Fewer than 5', 'already joined you']];
            $('nbBody').innerHTML = '<div class="kpis">' + tiles.map(t => '<div class="kpi"><b>' + esc(String(t[0])) +
                '</b><span>' + esc(t[1]) + '</span></div>').join('') + '</div>' +
                '<div class="makeup-cols"><div><h3>Neighborhood</h3>' + list(nb.byCity) + '</div><div><h3>Age</h3>' +
                list(nb.ages) + '</div><div><h3>Interests</h3>' + list(nb.interests) + '</div></div>';
        } catch (e) {
            $('nbBody').innerHTML = '<p class="hint" style="margin:0">Could not load this. Reload to try again.</p>';
        }
    }

    async function loadHappening(ctx) {
        const d = new Date(), two = (n) => String(n).padStart(2, '0');
        const today = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
        try {
            const pulse = await ctx.data.getPulse(ctx.org.id, today, ctx.logic.weekKey(today));
            // Milestones carry a member's name. Members share those with each other in
            // the app; the owner's dashboard keeps to counts.
            const counts = Object.assign({}, pulse, { milestones: [] });
            const lines = ctx.logic.happeningLines(counts, (ctx.org.joinQuestion || {}).answers);
            $('happeningList').innerHTML = lines.length
                ? lines.map(l => '<li>' + esc(l) + '</li>').join('')
                : '<li class="empty">Nothing yet this week. Starting a challenge (Settings) gives members a reason to check in.</li>';
        } catch (_) {
            $('happeningList').innerHTML = '<li class="empty">Could not load this. Reload to try again.</li>';
        }
    }

    async function loadOtherOrgs(ctx) {
        const org = ctx.org;
        try {
            const city = (org.city || '').toLowerCase();
            const others = (await ctx.data.listOtherOrgs(org.id))
                .map(d => ({ name: d.organizationName || '', kind: d.kind || '', city: d.city || '',
                    score: ((d.city || '').toLowerCase() === city ? 2 : 0) + (d.kind === org.kind ? 1 : 0) }))
                .filter(o => o.name)
                .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
                .slice(0, 12);
            $('otherOrgs').innerHTML = others.length
                ? others.map(o => '<div class="org-card"><b>' + esc(o.name) + '</b><span>' +
                    esc([Dash.KIND_LABELS[o.kind] || 'Organization', o.city].filter(Boolean).join(' · ')) + '</span></div>').join('')
                : '<p class="hint" style="margin:0">You\'re one of the first organizations here. Others will show up as they join.</p>';
        } catch (_) {
            $('otherOrgs').innerHTML = '<p class="hint" style="margin:0">Other organizations could not be loaded.</p>';
        }
    }

    Dash.section({
        id: 'overview',
        init(ctx) {
            ctx.renderNeeds = () => renderNeeds(ctx);
            $('setupList').addEventListener('click', (e) => {
                const a = e.target.closest && e.target.closest('a[data-step="invite"]');
                if (!a) return;
                e.preventDefault();
                $('invitePanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
            $('copyInvite').addEventListener('click', async () => {
                try { await navigator.clipboard.writeText($('inviteLink').textContent); Dash.showOk('Invite link copied.'); }
                catch (_) { Dash.showError('Copy the link by selecting it.'); }
            });
        },
        async load(ctx) {
            renderStatus(ctx);
            renderSample(ctx);
            $('valuesTitle').textContent = 'What iPerspective does for ' + (ctx.org.organizationName || 'your members');
            loadOtherOrgs(ctx);
            loadHappening(ctx);
            loadNeighborhood(ctx);
            renderNeeds(ctx);
            await Promise.all([
                loadTiles(ctx).then(() => renderNeeds(ctx)),
                loadPlaces(ctx).catch(() => {
                    $('placeBars').innerHTML = '<p class="hint" style="margin:0">Members by group could not be loaded.</p>';
                }),
            ]);
        },
    });
})();
