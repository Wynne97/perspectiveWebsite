// Every Firestore read and write and every server call the owner dashboard
// makes. No DOM. Each function returns plain objects; timestamps come back
// as millis (or null).
//
// This file is the contract for the app version of the dashboard: the app
// reads and writes the same paths and calls the same functions, so the two
// never disagree. Rules about who may do what live in firestore.rules and
// the functions, not here.
(function () {
    const PAY = window.ORG_PAYMENTS || {};
    const DECIDE_URL = PAY.decideMemberUrl || 'https://us-central1-iperspective-app.cloudfunctions.net/decide_member';
    const OWNER_URL = PAY.orgOwnerUrl || 'https://us-central1-iperspective-app.cloudfunctions.net/org_owner';
    let auth = null, db = null;

    const millis = (t) => t == null ? null : typeof t === 'number' ? t
        : t.toMillis ? t.toMillis() : t.toDate ? t.toDate().getTime() : null;
    const orgRef = (orgId) => db.collection('organizations').doc(orgId);
    const ms = (t) => (t && t.toMillis ? t.toMillis() : null);

    async function post(url, body) {
        const token = await auth.currentUser.getIdToken();
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));   // non-JSON error page
        return { res, data };
    }

    const data = {
        // Firebase app, once.
        init() {
            if (auth) return;
            firebase.initializeApp(FIREBASE_CONFIG);
            auth = firebase.auth();
            db = firebase.firestore();
        },

        // ── Account (Firebase Auth) ──────────────────────────────────
        // cb(user | null), user = { uid, email, emailVerified }.
        onUser(cb) {
            auth.onAuthStateChanged(u => cb(u ? { uid: u.uid, email: u.email || '', emailVerified: !!u.emailVerified, displayName: u.displayName || '' } : null));
        },
        signIn: (email, password) => auth.signInWithEmailAndPassword(email, password),
        sendReset: (email) => auth.sendPasswordResetEmail(email),
        signOut: () => auth.signOut(),
        sendVerify: (url) => auth.currentUser.sendEmailVerification({ url }),
        // Re-reads the account; refreshes the ID token once confirmed. -> { emailVerified }
        async reloadUser() {
            await auth.currentUser.reload();
            const ok = !!auth.currentUser.emailVerified;
            if (ok) await auth.currentUser.getIdToken(true);
            return { emailVerified: ok };
        },
        currentEmail: () => (auth.currentUser && auth.currentUser.email) || '',

        // ── Organization ─────────────────────────────────────────────
        // organizations where ownerUID == uid, first one. -> { id, ...fields } | null
        async getOwnedOrg(uid) {
            const snap = await db.collection('organizations').where('ownerUID', '==', uid).limit(1).get();
            return snap.empty ? null : Object.assign({ id: snap.docs[0].id }, snap.docs[0].data());
        },
        // organizations/{orgId}. -> { id, ...fields }
        async getOrg(orgId) {
            const snap = await orgRef(orgId).get();
            return Object.assign({ id: orgId }, snap.data());
        },
        // organizations/{orgId} update. Owner-editable fields only: details,
        // joinQuestion, approval, workDomains, hidden, ownItems, laterQuestions.
        updateOrg: (orgId, changes) => orgRef(orgId).update(changes),
        // Details, and the community's name and city when the name changes.
        async saveDetails(org, changes) {
            await orgRef(org.id).update(changes);
            if (org.communityId && changes.organizationName !== org.organizationName) {
                await db.collection('communities').doc(org.communityId)
                    .update({ CommunityName: changes.organizationName, city: changes.city });
            }
        },

        // ── Numbers ──────────────────────────────────────────────────
        // organizations/{orgId}/departments. -> { [deptId]: { name, count } }
        async getDepartments(orgId) {
            const out = {};
            (await orgRef(orgId).collection('departments').get()).forEach(d => {
                out[d.id] = { name: d.data().name || '', count: (d.data().memberUIDs || []).length };
            });
            return out;
        },
        // communities/{communityId}.members minus the owner. -> number
        async getCommunityMemberCount(org) {
            if (!org.communityId) return 0;
            const c = await db.collection('communities').doc(org.communityId).get();
            return Math.max(0, ((c.data() || {}).members || []).filter(u => u !== org.ownerUID).length);
        },
        // organizations/{orgId}/stats/places, kept by on_org_member_written.
        // -> { counts: { [placeKey]: n }, total }
        async getPlaceCounts(orgId) {
            const d = (await orgRef(orgId).collection('stats').doc('places').get()).data() || {};
            return { counts: d.counts || {}, total: d.total || 0 };
        },
        // organizations/{orgId}/stats/later: how many members answered each
        // later question. -> { counts: { [questionId]: n } }
        async getLaterStats(orgId) {
            const d = (await orgRef(orgId).collection('stats').doc('later').get()).data() || {};
            return { counts: d.counts || {} };
        },

        // ── Owner tools (functions/organizations/org_owner.py) ────────
        // action: makeup -> { total, all, groups: { gid: { total, small, ages, interests, cities } } }
        //         (each list is [[label, n]], every n 5 or more)
        //         audience { target } -> { count, enough, min }
        //         submit_poll { prompt, options, target } -> { pollId, audienceCount }
        async callOwner(orgId, action, extra) {
            const { res, data } = await post(OWNER_URL, { data: Object.assign({ orgId, action }, extra || {}) });
            if (!res.ok || data.error) throw new Error((data.error && data.error.message) || 'That did not go through. Try again.');
            return data.result || {};
        },
        // organizations/{orgId}/polls, newest first (owner only).
        // -> [{ id, prompt, options: [{id, text}], target, audienceCount, status, reason, sentTo, createdAt }]
        async listPolls(orgId) {
            const snap = await orgRef(orgId).collection('polls').orderBy('createdAt', 'desc').limit(20).get();
            return snap.docs.map(d => Object.assign({ id: d.id }, d.data(), {
                createdAt: d.data().createdAt && d.data().createdAt.toMillis ? d.data().createdAt.toMillis() : null }));
        },
        // The org's page (Dec 15): posts, events, who's going (counts) and the
        // owner's checked photos. Written by org_owner (org_content.py).
        // -> [{ id, text, photos: [{id, url}], pollId, poll, important, status, createdAt }]
        async listPosts(orgId) {
            const snap = await orgRef(orgId).collection('posts').orderBy('createdAt', 'desc').limit(30).get();
            return snap.docs.map(d => Object.assign({ id: d.id }, d.data(), { createdAt: ms(d.data().createdAt) }));
        },
        // -> [{ id, title, details, place, startsAt, endsAt, photo, status, going }]
        async listEvents(orgId) {
            const snap = await orgRef(orgId).collection('events').orderBy('startsAt', 'desc').limit(30).get();
            return snap.docs.map(d => Object.assign({ id: d.id }, d.data(),
                { startsAt: ms(d.data().startsAt), endsAt: ms(d.data().endsAt) }));
        },
        // -> { going, groups: [[label, n]], ages, interests, opinions: [{ prompt, answer, count, of }] }
        async getEventStats(orgId, eventId) {
            return (await orgRef(orgId).collection('eventStats').doc(eventId).get()).data() || { going: 0 };
        },
        // -> [{ id, url }] the owner's uploaded photos, newest first.
        async listMedia(orgId) {
            const snap = await orgRef(orgId).collection('media').orderBy('createdAt', 'desc').limit(60).get();
            return snap.docs.map(d => ({ id: d.id, url: d.data().url }));
        },
        // organizations/{orgId}/pollResults/{pollId}: small groups already hidden.
        // -> { total, enough, options: { oid: n }, groups: { gid: { total, options } | { small } }, splitHidden }
        async getPollResults(orgId, pollId) {
            return (await orgRef(orgId).collection('pollResults').doc(pollId).get()).data() || { total: 0, enough: false };
        },

        // "Happening here": organizations/{orgId}/pulse/checkins (by day and
        // group), pulse/tables (by week) and activity (milestones members
        // shared, last 7 days). Kept by functions; counts and shared names only.
        // -> { todayAll, todayByGroup, weekTables, weekSeated, weekWelcome, milestones }
        async getPulse(orgId, today, week) {
            const ref = orgRef(orgId);
            const since = firebase.firestore.Timestamp.fromMillis(Date.now() - 7 * 864e5);
            const [c, t, a] = await Promise.all([
                ref.collection('pulse').doc('checkins').get(),
                ref.collection('pulse').doc('tables').get(),
                ref.collection('activity').where('createdAt', '>', since).orderBy('createdAt', 'desc').limit(5).get()]);
            const day = ((c.data() || {}).daily || {})[today] || {};
            const wk = ((t.data() || {}).weeks || {})[week] || {};
            const byGroup = {};
            Object.keys(day).forEach(k => { if (k[0] !== '_') byGroup[k] = day[k] || 0; });
            return { todayAll: day._all || 0, todayByGroup: byGroup, weekTables: wk.tables || 0,
                weekSeated: wk.seated || 0, weekWelcome: wk.welcome || 0,
                milestones: a.docs.map(d => String((d.data() || {}).text || '').trim()).filter(Boolean) };
        },

        // organizations/{orgId}/challengeStats/{challengeId}, kept by functions
        // (on_challenge_join, count_goal_checkin). Counts only.
        // -> { joined, finished, daily: { [dateKey]: n } }
        async getChallengeStats(orgId, challengeId) {
            const d = (await orgRef(orgId).collection('challengeStats').doc(challengeId).get()).data() || {};
            return { joined: d.joined || 0, finished: d.finished || 0, daily: d.daily || {} };
        },

        // ── Questions members answer later ───────────────────────────
        // organizations/{orgId}.laterQuestions = ids (catalog question ids, at most 20).
        saveLaterQuestions: (orgId, ids) => orgRef(orgId).update({ laterQuestions: ids }),

        // ── Join question (one-level organizations) ──────────────────
        // Renames, adds and drops departments to match the answers, then saves
        // organizations/{id}.joinQuestion. list = [{ label, deptId|null }].
        // An answer nobody picked is dropped with its department.
        // -> the saved joinQuestion
        async saveJoinQuestion(org, depts, prompt, list) {
            const ref = orgRef(org.id);
            const now = firebase.firestore.FieldValue.serverTimestamp();
            const kept = new Set();
            const answers = [];
            for (const a of list) {
                let deptId = a.deptId;
                if (deptId) {
                    if ((depts[deptId] || {}).name !== a.label) await ref.collection('departments').doc(deptId).update({ name: a.label });
                } else {
                    deptId = (await ref.collection('departments').add({
                        name: a.label, parentId: null, memberUIDs: [], fromJoinQuestion: true, createdAt: now })).id;
                }
                kept.add(deptId);
                answers.push({ label: a.label, deptId });
            }
            for (const old of ((org.joinQuestion || {}).answers || [])) {
                if (!kept.has(old.deptId) && ((depts[old.deptId] || {}).count || 0) === 0) {
                    await ref.collection('departments').doc(old.deptId).delete();
                }
            }
            const joinQuestion = Object.assign({}, org.joinQuestion || {}, { prompt, answers });
            await ref.update({ joinQuestion });
            return joinQuestion;
        },

        // ── Members ──────────────────────────────────────────────────
        // organizations/{orgId}/members, one read; callers cache it.
        // -> [{ uid, status, place, placeKey, checks, decidedAt, requestedAt, ... }]
        async listMembers(orgId) {
            const out = [];
            (await orgRef(orgId).collection('members').get()).forEach(m => {
                const d = m.data();
                out.push(Object.assign({}, d, { uid: m.id, decidedAt: millis(d.decidedAt), requestedAt: millis(d.requestedAt) }));
            });
            return out;
        },
        // organizations/{orgId}/requests. -> [{ uid, toOwner, createdAt, ... }]
        async listRequests(orgId) {
            const out = [];
            (await orgRef(orgId).collection('requests').get()).forEach(r => {
                const d = r.data();
                out.push(Object.assign({}, d, { uid: r.id, createdAt: millis(d.createdAt) }));
            });
            return out;
        },
        // users/{uid} display names, 25 at a time. -> { [uid]: name }
        async getNames(uids) {
            const out = {};
            for (let i = 0; i < uids.length; i += 25) {
                await Promise.all(uids.slice(i, i + 25).map(async u => {
                    try {
                        const d = (await db.collection('users').doc(u).get()).data() || {};
                        out[u] = d.username || d.displayName || d.name || 'Member';
                    } catch (_) { out[u] = 'Member'; }
                }));
            }
            return out;
        },
        // decide_member callable (functions/organizations/member_decisions.py)
        // over HTTPS: {"data": {orgId, uid, decision}} with the ID token.
        // decision: owner_approve | owner_decline | remove. -> result
        async decideMember(orgId, uid, decision) {
            const { res, data } = await post(DECIDE_URL, { data: { orgId, uid, decision } });
            if (!res.ok || data.error) throw new Error((data.error && data.error.message) || 'That did not go through. Try again.');
            return data.result || {};
        },

        // ── Billing ──────────────────────────────────────────────────
        // org_billing (functions/payment/org_billing.py). action: summary | portal.
        // -> summary: { membership, card, receipts } | portal: { url }
        async callBilling(orgId, action) {
            const { res, data } = await post(PAY.billingUrl, { organizationId: orgId, action });
            if (!res.ok) throw new Error(data.error || 'Billing is unavailable right now.');
            return data;
        },
        // create_subscription_payment, the same function as sign-up.
        // body: { paymentMethodId, organizationId, organizationName, email }
        // -> { requiresAction?, clientSecret? }
        async createSubscription(body) {
            const { res, data } = await post(PAY.subscriptionUrl, body);
            if (!res.ok || data.error) throw new Error(data.error || 'Payment could not be completed. Try again.');
            return data;
        },

        // ── Other organizations ──────────────────────────────────────
        // organizations where status == approved, up to 100, minus this one.
        // -> [{ id, organizationName, kind, city }]
        async listOtherOrgs(excludeId) {
            const snap = await db.collection('organizations').where('status', '==', 'approved').limit(100).get();
            return snap.docs.filter(d => d.id !== excludeId)
                .map(d => ({ id: d.id, organizationName: d.data().organizationName || '', kind: d.data().kind || '', city: d.data().city || '' }));
        },
    };

    window.Dash = window.Dash || {};
    window.Dash.data = data;
})();
