// A preview for demo organizations (Dec 14, 2026; opt-in since Dec 15). An
// org with `demo: true` (set by tool/seed_demo_org.py) shows its real
// numbers, with a button to preview what it looks like about a month in:
// members by group, Happening here, the challenge, insights, polls. While
// previewing, a banner says so. Reads only: every write goes to the real org.
// Anywhere else this file changes nothing.
(function () {
    const D = window.Dash = window.Dash || {};
    const real = D.data;
    if (!real) return;
    const KEY = 'iperspectiveDashSample';
    const previewing = () => { try { return sessionStorage.getItem(KEY) === 'on'; } catch (_) { return false; } };
    const S = D.sample = {
        on: false, org: null,
        setPreview(on) {
            try { on ? sessionStorage.setItem(KEY, 'on') : sessionStorage.removeItem(KEY); } catch (_) { /* reload decides */ }
            location.reload();
        },
    };
    const todayKey = () => {
        const d = new Date(), two = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    };
    // Spread over the org's own groups, in its order, so labels and ids match.
    const WEIGHTS = [38, 24, 11, 46, 8, 15];
    const answers = () => ((S.org && S.org.joinQuestion) || {}).answers || [];

    S.members = 142;
    S.tiles = { newThisWeek: 12, waiting: 0 };
    S.groupCounts = () => Object.fromEntries(answers().map((a, i) => [a.deptId, WEIGHTS[i % WEIGHTS.length]]));
    S.pulse = () => {
        const a = answers(), by = {};
        if (a[0]) by[a[0].deptId] = 12;
        if (a[3]) by[a[3].deptId] = 14;
        return { todayAll: 31, todayByGroup: by, weekTables: 9, weekSeated: 38, weekWelcome: 3,
            milestones: ['Dana finished Train 3 times a week.', 'Marcus finished Train 3 times a week.'] };
    };
    S.challenge = (ch) => ch && ch.id ? null : {
        id: 'sample', title: 'Train 3 times a week', startsOn: '', endsOn: '' };
    S.challengeStats = () => ({ joined: 47, finished: 9, daily: { [todayKey()]: 19 } });
    S.connections = () => ({ met: 64, across: 21, welcomed: 11, weeks: 4 });

    // Who the members are (Insights > Your members), per group and gym-wide.
    const AGES = [['18-24', 0.22], ['25-34', 0.38], ['35-44', 0.24], ['45-54', 0.11], ['55-64', 0.05]];
    const INTERESTS = [['Weightlifting', 0.41], ['Running', 0.27], ['Basketball', 0.22], ['Boxing', 0.18],
        ['Cooking', 0.15], ['Soccer', 0.12]];
    const CITIES = [['Glendale', 0.46], ['Ridgewood', 0.24], ['Middle Village', 0.14], ['Forest Hills', 0.09]];
    const JOBS = [['Healthcare', 0.21], ['Education', 0.14], ['Construction', 0.12], ['Retail', 0.11],
        ['Technology', 0.09], ['Transportation', 0.08]];
    const rows = (spec, n, tilt) => spec.map(([label, f], i) =>
        [label, Math.round(n * Math.max(0.02, f + (tilt || 0) * (i % 2 ? -0.04 : 0.04)))])
        .filter(r => r[1] >= 5).sort((x, y) => y[1] - x[1]);
    S.makeup = () => {
        const counts = S.groupCounts(), groups = {};
        answers().forEach((a, i) => {
            const n = counts[a.deptId] || 0;
            groups[a.deptId] = n < 5 ? { total: 0, small: true, ages: [], occupations: [], interests: [], cities: [] }
                : { total: n, small: false, ages: rows(AGES, n, i % 3 - 1), occupations: rows(JOBS, n, i % 2 ? 1 : -1),
                    interests: rows(INTERESTS, n, (i % 2) * 2 - 1), cities: rows(CITIES, n) };
        });
        return { total: S.members, groups, all: { total: S.members, small: false, ages: rows(AGES, S.members),
            occupations: rows(JOBS, S.members), interests: rows(INTERESTS, S.members), cities: rows(CITIES, S.members) } };
    };
    S.audience = (target) => {
        const t = target || {}, counts = S.groupCounts();
        let n = t.groups && t.groups.length ? t.groups.reduce((s, g) => s + (counts[g] || 0), 0) : S.members;
        const frac = (spec, picked) => picked && picked.length
            ? Math.min(1, spec.filter(([l]) => picked.includes(l)).reduce((s, [, f]) => s + f, 0)) : 1;
        n = n * frac(AGES, t.ages) * frac(JOBS, t.occupations) * frac(INTERESTS, t.interests) * frac(CITIES, t.cities);
        // An earlier answer: the share of that poll's answers that said it.
        if (t.answers && t.answers.length) {
            const share = t.answers.reduce((sum, key) => {
                const [pid, oid] = key.split(':'), p = S.polls().find(x => x.id === pid);
                const r = p && p.results, tot = r ? Object.values(r.options).reduce((x, y) => x + y, 0) : 0;
                return sum + (tot ? (r.options[oid] || 0) / tot * (r.total / (p.sentTo || r.total)) : 0);
            }, 0);
            n = n * Math.min(1, share);
        }
        n = Math.round(n);
        return { count: n >= 20 ? n : 0, enough: n >= 20, min: 20 };
    };
    // Two polls that went out, with results, and any you send in the demo.
    const a = () => answers();
    let samplePolls = null;
    S.polls = () => {
        if (samplePolls) return samplePolls;
        const g = a(), d = (i) => (g[i] || {}).deptId;
        samplePolls = [
            { id: 's3', prompt: 'Red circle or blue circle?', status: 'sent', sentTo: 142, target: {},
              options: [{ id: 'o1', text: 'Red circle' }, { id: 'o2', text: 'Blue circle' }],
              results: { total: 118, enough: true, options: { o1: 71, o2: 47 }, groups: Object.assign({},
                  d(0) ? { [d(0)]: { total: 33, options: { o1: 24, o2: 9 } } } : {},
                  d(3) ? { [d(3)]: { total: 39, options: { o1: 17, o2: 22 } } } : {}) } },
            { id: 's1', prompt: 'Which class should we add next?', status: 'sent', sentTo: 142, target: {},
              options: [{ id: 'o1', text: 'Spin' }, { id: 'o2', text: 'Boxing' }, { id: 'o3', text: 'Yoga' }, { id: 'o4', text: 'HIIT' }],
              results: { total: 96, enough: true, options: { o1: 21, o2: 34, o3: 17, o4: 24 },
                  groups: Object.assign({},
                      d(0) ? { [d(0)]: { total: 27, options: { o1: 9, o2: 7, o3: 3, o4: 8 } } } : {},
                      d(3) ? { [d(3)]: { total: 31, options: { o1: 4, o2: 15, o3: 6, o4: 6 } } } : {}) } },
            { id: 's2', prompt: 'Do you train better alone or with someone?', status: 'sent', sentTo: 70,
              target: d(0) && d(3) ? { groups: [d(0), d(3)] } : {},
              options: [{ id: 'o1', text: 'Alone' }, { id: 'o2', text: 'With someone' }],
              results: { total: 52, enough: true, options: { o1: 22, o2: 30 }, groups: {} } },
        ];
        return samplePolls;
    };

    function flag(org) {
        S.org = org || null;
        S.on = !!(org && org.demo === true && previewing());
        return org;
    }
    const wrap = (name, sample) => {
        const fn = real[name];
        if (typeof fn !== 'function') return;
        real[name] = function (...args) {
            return S.on ? Promise.resolve(sample(...args)) : fn.apply(real, args);
        };
    };
    ['getOwnedOrg', 'getOrg'].forEach(name => {
        const fn = real[name];
        if (typeof fn === 'function') real[name] = (...args) => fn.apply(real, args).then(flag);
    });
    wrap('getCommunityMemberCount', () => S.members);
    S.neighborhood = () => ({ total: 318, small: false, gym: 74, joined: 0, weekPeople: 41, weekTables: 9,
        cities: ['Glendale, NY', 'Ridgewood, NY', 'Middle Village, NY', 'Maspeth, NY'],
        byCity: [['Ridgewood, NY', 121], ['Glendale, NY', 88], ['Middle Village, NY', 61], ['Maspeth, NY', 48]],
        ages: [['25-34', 112], ['18-24', 71], ['35-44', 69], ['45-54', 38], ['55-64', 19]],
        interests: [['Weightlifting', 63], ['Running', 58], ['Cooking', 51], ['Basketball', 40], ['Soccer', 33], ['Boxing', 27]] });
    wrap('callOwner', (orgId, action, extra) => {
        if (action === 'makeup') return S.makeup();
        if (action === 'neighborhood') return S.neighborhood();
        if (action === 'audience') return S.audience((extra || {}).target);
        if (action === 'submit_poll') {
            const e = extra || {};
            const reach = S.audience(e.target).count;
            S.polls().unshift({ id: 'mine' + Date.now(), prompt: e.prompt, status: 'sent', sentTo: reach, target: e.target || {},
                options: (e.options || []).map((t, i) => ({ id: 'o' + (i + 1), text: t })),
                results: { total: 0, enough: false } });
            return { pollId: 'sample', status: 'sent', sentTo: reach };
        }
        return {};
    });
    wrap('listPolls', () => S.polls());
    wrap('getPollResults', (orgId, pollId) => (S.polls().find(p => p.id === pollId) || {}).results || { total: 0, enough: false });
    wrap('getPulse', () => S.pulse());
    wrap('getChallengeStats', () => S.challengeStats());
    wrap('getLaterStats', () => ({ counts: { identity__org_train_style: 96, identity__org_train_goal: 81,
        identity__org_train_years: 74, identity__org_tenure: 60 } }));
    const depts = real.getDepartments;
    if (typeof depts === 'function') {
        real.getDepartments = (orgId) => depts.call(real, orgId).then(d => {
            if (!S.on) return d;
            const counts = S.groupCounts(), out = {};
            Object.keys(d).forEach(id => { out[id] = Object.assign({}, d[id], { count: counts[id] || 0 }); });
            return out;
        });
    }
})();
