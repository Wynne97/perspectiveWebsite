// Demo mode for previewing the dashboard without production. Only on
// localhost, and only with ?demo=gym or ?demo=hospital: then it replaces
// Dash.data with the same functions over canned data. Writes change the
// in-memory data. Anywhere else this file does nothing.
(function () {
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const kind = new URLSearchParams(location.search).get('demo');
    if (!local || !['gym', 'hospital'].includes(kind)) return;

    const DAY = 864e5, now = Date.now();
    const user = { uid: 'owner1', email: 'owner@example.com', emailVerified: false, displayName: 'Shane Wynne' };
    const names = { owner1: 'You' };
    const members = [];
    const requests = [];
    const person = (uid, name, rec) => { names[uid] = name; members.push(Object.assign({ uid, checks: {} }, rec)); };

    let org, depts = {}, places = { counts: {}, total: 0 }, later = { counts: {} };
    if (kind === 'gym') {
        org = { id: 'demo-gym', organizationName: 'Northside Climbing', kind: 'gym', template: 'gym', city: 'Portland',
            gamePlayers: 18, status: 'approved', approval: 'open', ownerUID: 'owner1', communityId: 'c-gym', subscription: { status: 'active' },
            stripeCustomerId: 'cus_demo', description: 'A bouldering gym.', contactEmail: 'hi@example.com',
            joinQuestion: { prompt: 'How do you climb with us?', answers: [
                { label: 'Member', deptId: 'd1' }, { label: 'Coach', deptId: 'd2' }, { label: 'Staff', deptId: 'd3' }] } };
        depts = { d1: { name: 'Member', count: 12 }, d2: { name: 'Coach', count: 7 }, d3: { name: 'Staff', count: 3 } };
        for (let i = 0; i < 20; i++) {
            person('g' + i, 'Climber ' + (i + 1), { status: 'approved', place: { answer: 'd1' },
                requestedAt: now - (i < 4 ? i + 1 : 30) * DAY, checks: { approvedVia: 'open' } });
        }
    } else {
        org = { id: 'demo-hospital', organizationName: "St. Mary's Hospital", kind: 'hospital', template: 'hospital',
            city: 'Boston', status: 'approved', approval: 'conversation', ownerUID: 'owner1', communityId: 'c-hosp',
            subscription: { status: 'active' }, stripeCustomerId: 'cus_demo', workDomains: ['stmarys.org'],
            hidden: { sector: ['pediatrics'] }, ownItems: { sector: [{ id: 'own_sleep_lab', label: 'Sleep lab' }] },
            laterQuestions: ['identity__org_tenure'] };
        // 13 of 21 approved members is 62%; 3 answers stay vague.
        later = { counts: { identity__org_tenure: 13, identity__org_campus: 3 } };
        places = { counts: {
            'sector:cardiology|role:nurse': 30, 'sector:cardiology|role:physician': 11,
            'sector:emergency|role:nurse': 23, 'sector:own_sleep_lab|role:nurse': 6,
            'sector:oncology|role:resident': 3, 'sector:retired_unit|role:nurse': 2 }, total: 75 };
        const sectors = ['cardiology', 'emergency', 'oncology'];
        for (let i = 0; i < 21; i++) {
            person('h' + i, ['Ana', 'Ben', 'Cho', 'Dev', 'Eli'][i % 5] + ' ' + (i + 1), {
                status: 'approved', place: { sector: sectors[i % 3], role: 'nurse' },
                decidedAt: now - (i < 3 ? i + 1 : 20) * DAY, checks: { approvedBy: i % 2 ? 'h0' : 'h1' } });
        }
        [['r1', 'Maya Ortiz', 3 * DAY, true], ['r2', 'Sam Lee', 30 * 3600e3, false], ['r3', 'Jo Park', 2 * 3600e3, false]]
            .forEach(([uid, name, age, toOwner]) => {
                person(uid, name, { status: 'pending', place: { sector: 'cardiology', role: 'nurse' }, requestedAt: now - age });
                requests.push({ uid, toOwner, createdAt: now - age });
            });
        // An approved member asking to move (request kind "move").
        members.find(m => m.uid === 'h4').pendingPlace = { sector: 'oncology', role: 'nurse' };
        requests.push({ uid: 'h4', kind: 'move', toOwner: true, createdAt: now - 5 * 3600e3 });
    }

    let memberReads = 0;
    const wait = (v) => new Promise(r => setTimeout(() => r(v), 60));
    const monday = (add) => {
        const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + add);
        return d.toISOString().slice(0, 10);
    };
    const demoQs = [
        { id: 'gym_days', prompt: 'How many days a week do you train at ' + (kind === 'gym' ? 'Northside Climbing' : "St. Mary's") + '?', options: ['1 or 2', '3 or 4', '5 or more'] },
        { id: 'gym_why', prompt: 'What keeps you coming back?', options: ['How it makes me feel', 'A goal I\'m chasing', 'The people', 'Habit at this point'] },
        { id: 'gym_music', prompt: 'Headphones on or off when you train?', options: ['Always on', 'On, but I\'d chat', 'Off, I like the room'] },
    ];
    const autoState = { on: true, weeks: [
        { weekKey: monday(0), status: 'sent', question: demoQs[0] },
        { weekKey: monday(7), status: 'planned', question: demoQs[1] }] };
    function demoAuto(action, extra) {
        if (action === 'autopilot_set') autoState.on = extra.on !== false;
        const w = autoState.weeks.find(x => x.weekKey === extra.weekKey);
        if (w && action === 'autopilot_skip') w.status = extra.skip === false ? 'planned' : 'skipped';
        if (w && action === 'autopilot_swap') w.question = demoQs.find(q => q.id !== w.question.id && q.id !== autoState.weeks[0].question.id);
        return JSON.parse(JSON.stringify(autoState));
    }
    window.Dash.demo = { get memberReads() { return memberReads; }, org: () => org, user };
    window.Dash.data = {
        init() {},
        onUser(cb) { setTimeout(() => cb(Object.assign({}, user)), 0); },
        signIn: () => wait(),
        sendReset: () => wait(),
        signOut: () => wait(),
        sendVerify: () => wait(),
        reloadUser: () => wait({ emailVerified: user.emailVerified }),
        currentEmail: () => user.email,
        getOwnedOrg: () => wait(JSON.parse(JSON.stringify(org))),
        getOrg: () => wait(JSON.parse(JSON.stringify(org))),
        updateOrg: (id, changes) => { Object.assign(org, JSON.parse(JSON.stringify(changes))); return wait(); },
        saveDetails: (o, changes) => { Object.assign(org, changes); return wait(); },
        getDepartments: () => wait(JSON.parse(JSON.stringify(depts))),
        getCommunityMemberCount: (o) => wait(o.communityId ? members.filter(m => m.status === 'approved').length : 0),
        getPlaceCounts: () => wait(JSON.parse(JSON.stringify(places))),
        getLaterStats: () => wait(JSON.parse(JSON.stringify(later))),
        getChallengeStats: () => wait({ joined: 23, finished: 4, daily: {} }),
        getPulse: () => wait({ todayAll: 14, todayByGroup: {}, weekTables: 4, weekSeated: 13, weekWelcome: 1,
            milestones: ['Marcus finished Train 3 times a week.'] }),
        saveLaterQuestions: (id, ids) => { org.laterQuestions = ids.slice(); return wait(); },
        // Autopilot (Dec 17): a sample plan, so the panel shows what it does.
        callOwner: (id, action, extra) => action && action.startsWith('autopilot') ? wait(demoAuto(action, extra || {})) : wait(action === 'makeup' ? { total: 0, all: { total: 0, small: true, ages: [], interests: [], cities: [] }, groups: {} }
            : action === 'audience' ? { count: 0, enough: false, min: 20 }
            : action === 'neighborhood' ? { total: 0, small: true, cities: [org.city] } : { pollId: 'p' + Date.now() }),
        // A few games, so every format shows (Dec 16).
        listPolls: () => wait(kind !== 'gym' ? [] : [
            { id: 'pg1', prompt: 'How many days a week do you climb?', status: 'sent', sentTo: 41, target: {},
              options: [{ id: 'o1', text: '1 or 2' }, { id: 'o2', text: '3 or 4' }, { id: 'o3', text: '5 or more' }],
              game: { format: 'guess', closesAt: Date.now() + 36 * 3600000 } },
            { id: 'pg2', prompt: 'Top rope or bouldering?', status: 'sent', sentTo: 38, target: {},
              options: [{ id: 'o1', text: 'Top rope' }, { id: 'o2', text: 'Bouldering' }],
              game: { format: 'guess', closesAt: Date.now() - 86400000, closed: true },
              gameStats: { players: 18, avgScore: 81 },
              results: { enough: true, total: 26, options: { o1: 9, o2: 17 }, groups: {} } },
            { id: 'pq1', prompt: 'Which class should we add next?', status: 'sent', sentTo: 44, target: {},
              options: [{ id: 'o1', text: 'Yoga for climbers' }, { id: 'o2', text: 'Lead climbing' }],
              game: { format: 'question' },
              results: { enough: true, total: 31, options: { o1: 12, o2: 19 }, groups: {} } },
        ]),
        listPosts: () => wait([]),
        listEvents: () => wait([]),
        getEventStats: () => wait({ going: 0 }),
        listMedia: () => wait([]),
        getPollResults: () => wait({ total: 0, enough: false }),
        saveJoinQuestion(o, d, prompt, list) {
            const answers = list.map((a, i) => {
                const deptId = a.deptId || 'd' + Date.now() + i;
                depts[deptId] = { name: a.label, count: (depts[deptId] || {}).count || 0 };
                return { label: a.label, deptId };
            });
            org.joinQuestion = Object.assign({}, org.joinQuestion || {}, { prompt, answers });
            return wait(org.joinQuestion);
        },
        listMembers: () => { memberReads++; return wait(JSON.parse(JSON.stringify(members))); },
        listRequests: () => wait(JSON.parse(JSON.stringify(requests))),
        getNames: (uids) => wait(Object.fromEntries(uids.map(u => [u, names[u] || 'Member']))),
        decideMember(orgId, uid, decision) {
            const m = members.find(x => x.uid === uid);
            if (m && m.pendingPlace && decision !== 'remove') {
                // A move: still approved; approve takes the new place.
                if (decision === 'owner_approve') m.place = m.pendingPlace;
                delete m.pendingPlace;
            } else if (m) {
                m.status = { owner_approve: 'approved', owner_decline: 'declined', remove: 'removed' }[decision] || m.status;
                m.decidedAt = Date.now();
            }
            const i = requests.findIndex(r => r.uid === uid);
            if (i >= 0) requests.splice(i, 1);
            return wait({ status: m && m.status });
        },
        callBilling: (orgId, action) => wait(action === 'portal' ? { url: '#billing' } : {
            membership: { status: 'active', amount: 99.99, currency: 'USD', interval: 'year',
                renewsOn: new Date(now + 200 * DAY).toISOString(), cancelAtPeriodEnd: false },
            card: { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2029 },
            receipts: [{ date: new Date(now - 165 * DAY).toISOString(), amount: 99.99, currency: 'USD', status: 'paid', url: '' },
                       { date: new Date(now - 530 * DAY).toISOString(), amount: 99.99, currency: 'USD', status: 'paid', url: '' }] }),
        createSubscription: () => wait({}),
        listOtherOrgs: () => wait([
            { id: 'o1', organizationName: 'Eastside Gym', kind: 'gym', city: 'Portland' },
            { id: 'o2', organizationName: 'Riverside Church', kind: 'church', city: 'Boston' }]),
    };
})();
