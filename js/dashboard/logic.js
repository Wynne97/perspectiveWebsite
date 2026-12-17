// Pure rules for the owner dashboard: counts, privacy, sections. No DOM, no
// Firebase, so they run in Node (tests/dashboard/logic.test.cjs) and the app
// version can copy them rule for rule.
(function () {
    // Groups smaller than this are never shown as a number.
    const MIN_SHOWN = 5;
    const WEEK_MS = 7 * 24 * 3600 * 1000;

    const countLabel = (n) => n < MIN_SHOWN ? 'Fewer than ' + MIN_SHOWN : String(n);

    // A total of answer groups. Only groups big enough to show are summed, so
    // the total can't be used to work out a hidden small group ("12+").
    function answerTotals(counts) {
        const shown = counts.filter(n => n >= MIN_SHOWN).reduce((s, n) => s + n, 0);
        const hidden = counts.some(n => n > 0 && n < MIN_SHOWN);
        if (shown === 0) return hidden ? countLabel(0) : '0';
        return shown + (hidden ? '+' : '');
    }

    // One bar per top-level item (a hospital's sector), summing every place
    // under it. placeKey is "sector:id|role:id". Ids with no label go to
    // "Other", which is always last.
    function sectorBars(placeCounts, topLevel) {
        const labels = {};
        (topLevel.items || []).forEach(i => { labels[i.id] = i.label; });
        const sums = {};
        Object.keys(placeCounts || {}).forEach(key => {
            const part = key.split('|').find(p => p.slice(0, p.indexOf(':')) === topLevel.key);
            const id = part ? part.slice(part.indexOf(':') + 1) : '';
            const label = labels[id] || 'Other';
            sums[label] = (sums[label] || 0) + (Number(placeCounts[key]) || 0);
        });
        const max = Math.max(0, ...Object.values(sums).filter(n => n >= MIN_SHOWN));
        // A place counted down to zero (everyone left) gets no bar.
        return Object.keys(sums).filter(label => sums[label] > 0)
            .map(label => {
                const count = sums[label];
                return { label, count, text: countLabel(count),
                    width: count < MIN_SHOWN || !max ? 0 : Math.round(100 * count / max) };
            })
            .sort((a, b) => (a.label === 'Other') - (b.label === 'Other') || b.count - a.count);
    }

    // Member records with timestamps in millis (or null). Open self-joins have
    // no decidedAt, so requestedAt stands in.
    function memberTiles(members, nowMs) {
        let newThisWeek = 0, waiting = 0;
        (members || []).forEach(m => {
            if (m.status === 'pending') waiting++;
            const at = m.decidedAt != null ? m.decidedAt : m.requestedAt;
            if (m.status === 'approved' && at != null && nowMs - at <= WEEK_MS) newThisWeek++;
        });
        return { newThisWeek, waiting };
    }

    const SECTIONS = ['overview', 'page', 'intro', 'posts', 'ask', 'insights', 'members', 'settings'];
    const GROUPS = ['joining', 'billing', 'account'];
    // Old links (emails, pay buttons) keep landing in the right place.
    function resolveHash(hash, isMulti) {
        const h = String(hash || '').replace(/^#/, '');
        if (h === 'question') return isMulti ? { section: 'overview', group: null } : { section: 'intro', group: null };
        if (h === 'belonging' || h === 'challenge') return { section: 'posts', group: null };
        if (h === 'week') return { section: 'overview', group: null };
        if (h === 'billing') return { section: 'settings', group: 'billing' };
        if (h === 'details') return { section: 'page', group: null };
        const [section, group] = h.split('/');
        if (section === 'settings' && GROUPS.includes(group)) return { section, group };
        if (SECTIONS.includes(section)) return { section, group: null };
        return { section: 'overview', group: null };
    }

    // "Good morning, Shane". hour is 0-23 in the owner's own time.
    function greeting(hour, name) {
        const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
        const first = String(name || '').trim().split(/\s+/)[0];
        return 'Good ' + part + (first ? ', ' + first : '');
    }

    // One sentence under the greeting. Joins under 5 stay vague, like the tiles.
    function weekLine(t) {
        const n = t.newThisWeek || 0, w = t.waiting || 0;
        const joined = n === 0 ? 'All quiet this week.'
            : n < MIN_SHOWN ? 'A few people joined this week.' : n + ' people joined this week.';
        const wait = w === 0 ? 'Nothing needs you right now.'
            : w === 1 ? '1 person is waiting for you.' : w + ' people are waiting for you.';
        return joined + ' ' + wait;
    }

    // The first things a new owner does, in order. Shown until all are done.
    // s: { org, emailVerified, paid, isMulti, memberCount }
    function setupSteps(s) {
        const org = s.org || {}, live = org.status === 'approved';
        const answers = ((org.joinQuestion || {}).answers || []).length;
        const steps = [
            { id: 'pay', label: 'Start your membership', href: '#settings/billing', done: !!s.paid },
            { id: 'email', label: 'Confirm your email', href: '#settings/account', done: !!s.emailVerified },
        ];
        if (!s.isMulti) steps.push({ id: 'question', label: 'Write the question members answer when they join',
            href: '#intro', done: answers >= 2 });
        steps.push({ id: 'page', label: 'Tell members about you in a short description', href: '#page',
            done: !!String(org.description || '').trim() });
        steps.push({ id: 'invite', label: 'Share your invite link with your first members', href: '#overview',
            done: live && (s.memberCount || 0) > 0 });
        return steps;
    }

    // Levels with no parent. A child level (a hospital's unit, a gym's team)
    // refines a top level and is not a separate question.
    const topLevels = (levels) => (levels || []).filter(lv => !lv.parent);

    // The levels sign-up asks about: top levels only. Child levels are set up
    // later in Settings. More than one means the multi-list sign-up (hospital).
    const signupLevels = (template) => topLevels(template && template.levels);
    const isMultiTemplate = (template) => signupLevels(template).length > 1;

    // The visible items of a child level under one parent item. `items` is
    // what the caller already filtered (shared list plus own, minus hidden).
    function childrenOf(level, parentId, items) {
        if (parentId == null) return [];
        return (items || []).filter(i => i.parent === parentId);
    }

    // What a request row says under the name. A join shows the place they
    // asked for; a move (an approved member asking for a new place, request
    // kind "move") says where they'd like to move to.
    function requestLine(req, member, placeLabel) {
        const m = member || {};
        if (req && req.kind === 'move') {
            const to = placeLabel(m.pendingPlace);
            return to ? 'would like to move to ' + to : 'would like to move';
        }
        return placeLabel(m.place);
    }
    // The line after a decision on the dashboard.
    function decidedCopy(decision, move) {
        if (move && decision === 'owner_approve') return 'Approved. They\'ve moved.';
        return { owner_approve: 'Approved. They\'re in.', owner_decline: 'Declined.', remove: 'Removed.' }[decision] || 'Done.';
    }

    // The later-question line for a department. Under 5 either way stays vague.
    function laterLabel(answered, approvedMembers) {
        if (answered < MIN_SHOWN || approvedMembers < MIN_SHOWN) return '–';
        return Math.min(100, Math.round(100 * answered / approvedMembers)) + '% answered';
    }

    // Each parent item (visible top-level items, own ones included) with the
    // visible children under it, so a parent with none still gets a group.
    const childGroups = (parents, children) => (parents || []).map(parent =>
        ({ parent, children: childrenOf(null, parent.id, children) }));

    // The later questions offered to this organization: those for any kind,
    // and those for its template. Catalog order.
    const laterFor = (questions, templateKey) => (questions || []).filter(q =>
        (q.orgKinds || []).includes('any') || (q.orgKinds || []).includes(templateKey));

    // ── The org's challenge (Dec 14) ───────────────────────────────
    // Catalog challenges this organization may start (content/org_challenges.json).
    const challengesFor = (list, templateKey) => laterFor(list, templateKey);

    // Date keys are 'YYYY-MM-DD', the same as members' check-ins. Plain
    // calendar math in UTC so a time zone never shifts the day.
    const toKey = (d) => d.toISOString().slice(0, 10);
    const addDays = (key, n) => {
        const d = new Date(key + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return toKey(d);
    };
    // The next Monday after `today` (a week from today when it is Monday).
    const nextMonday = (today) => {
        const d = new Date(today + 'T00:00:00Z');
        const ahead = ((8 - d.getUTCDay()) % 7) || 7;
        return addDays(today, ahead);
    };
    // What the dashboard writes to organizations/{id}.challenge.
    const makeChallenge = (item, startsOn) => ({
        id: item.key + '_' + startsOn,
        key: item.key, title: item.title, blurb: item.blurb || '',
        habitKey: item.habitKey, countKey: item.countKey,
        startsOn, endsOn: addDays(startsOn, item.days - 1), target: item.target,
    });
    // 'none' | 'upcoming' | 'running' | 'ended'
    const challengePhase = (ch, today) => {
        if (!ch || !ch.id) return 'none';
        if (today < ch.startsOn) return 'upcoming';
        if (today > ch.endsOn) return 'ended';
        return 'running';
    };
    // Stopping ends it yesterday, so today's check-ins no longer count.
    // An upcoming one is removed outright.
    const stopChallenge = (ch, today) => challengePhase(ch, today) === 'upcoming'
        ? null : Object.assign({}, ch, { endsOn: addDays(today, -1), stopped: true });

    // ── Happening here (Dec 14): the same lines members see in the app
    // (happeningLines in org_home.dart). Counts about people only at 5 or
    // more; milestones are the only names, and only ones members shared.
    // pulse = { todayAll, todayByGroup: {deptId: n}, weekSeated, weekWelcome,
    //           milestones: [text] }; answers = joinQuestion.answers.
    const happeningLines = (pulse, answers) => {
        const p = pulse || {}, out = (p.milestones || []).slice(0, 3);
        const named = (answers || [])
            .filter(a => ((p.todayByGroup || {})[a.deptId] || 0) >= MIN_SHOWN)
            .map(a => p.todayByGroup[a.deptId] + ' from ' + a.label + ' checked in today');
        if (named.length) out.push(...named);
        else if ((p.todayAll || 0) >= MIN_SHOWN) out.push(p.todayAll + ' members checked in today');
        if ((p.weekSeated || 0) >= MIN_SHOWN) out.push(p.weekSeated + ' members sat at a table this week');
        if ((p.weekWelcome || 0) > 0) out.push(p.weekWelcome === 1
            ? 'A welcome table for new members this week'
            : p.weekWelcome + ' welcome tables for new members this week');
        return out;
    };
    // The Monday of a 'YYYY-MM-DD' day's week.
    const weekKey = (key) => {
        const d = new Date(key + 'T00:00:00Z');
        return addDays(key, -((d.getUTCDay() + 6) % 7));
    };

    const api = { happeningLines, weekKey, challengesFor, addDays, nextMonday, makeChallenge, challengePhase, stopChallenge, topLevels, signupLevels, isMultiTemplate, requestLine, decidedCopy, childrenOf, childGroups, laterFor, laterLabel, MIN_SHOWN, countLabel, answerTotals, sectorBars, memberTiles, resolveHash, SECTIONS,
        greeting, weekLine, setupSteps };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') { window.Dash = window.Dash || {}; window.Dash.logic = api; }
})();
