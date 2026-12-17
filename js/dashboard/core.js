// The owner dashboard's frame: helpers, the section registry, the router
// and sign in (docs/superpowers/specs/2026-12-11-owner-dashboard-foundation-design.md).
//
// A section file calls Dash.section({ id, load(ctx), show(group) }). Once the
// owner's organization is loaded, every section's load(ctx) runs; show(group)
// runs when the section is opened. A new feature is a new section file, or a
// new block in one, plus its markup in organizations-dashboard.html.
(function () {
    const Dash = window.Dash;
    const L = Dash.logic, data = Dash.data;
    data.init();

    const $ = Dash.$ = (id) => document.getElementById(id);
    Dash.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // kind: 'error' | 'ok' | '' (clears both).
    Dash.flash = function (kind, msg) {
        ['errorBox', 'okBox'].forEach(b => { $(b).style.display = 'none'; });
        if (!kind || !msg) return;
        const box = $(kind === 'error' ? 'errorBox' : 'okBox');
        box.textContent = msg;
        box.style.display = 'block';
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    Dash.showError = (m) => Dash.flash(m ? 'error' : '', m);
    Dash.showOk = (m) => Dash.flash(m ? 'ok' : '', m);
    Dash.KIND_LABELS = {
        hospital: 'Hospital or health system', college: 'College or university', school: 'School', church: 'Church or faith community',
        team: 'Sports team or league', gym: 'Gym or fitness studio', club: 'Club or nonprofit',
        workplace: 'Workplace', other: 'Organization',
    };

    const sections = [];
    Dash.section = (def) => { sections.push(def); };

    // Shared by every section.
    const CATALOG = window.ORG_TEMPLATES || { templates: [], lists: {} };
    let membersP = null, deptsP = null;
    const nameCache = {};
    const ctx = Dash.ctx = {
        org: null, user: null, data, logic: L, catalog: CATALOG,
        // organizations/{id}/members, read once and shared until invalidated.
        members() {
            if (!membersP) membersP = data.listMembers(ctx.org.id).catch(e => { membersP = null; throw e; });
            return membersP;
        },
        invalidateMembers() { membersP = null; },
        departments() {
            if (!deptsP) deptsP = data.getDepartments(ctx.org.id).catch(e => { deptsP = null; throw e; });
            return deptsP;
        },
        invalidateDepartments() { deptsP = null; },
        // The org's template (js/org-templates.js). Mirrors templates.py in the
        // app repo: the org's template, else its kind's, else "other".
        template() {
            const by = (k) => CATALOG.templates.find(t => t.key === k);
            return by(ctx.org.template) || by(ctx.org.kind) || by('other') || { levels: [], approval: 'open' };
        },
        isMulti: () => ctx.logic.topLevels(ctx.template().levels).length > 1,
        itemsOf: (lv) => CATALOG.lists[lv.list] || [],
        // A place ({sector: id, role: id} or {answer: deptId}) as words.
        placeLabel(place) {
            place = place || {};
            const org = ctx.org;
            return ctx.template().levels.map(lv => {
                const id = place[lv.key];
                if (id == null) return '';
                const hit = ctx.itemsOf(lv).concat((org.ownItems || {})[lv.key] || []).find(i => i.id === id) ||
                    ((org.joinQuestion || {}).answers || []).map(a => ({ id: a.deptId, label: a.label })).find(i => i.id === id);
                return hit ? hit.label : '';
            }).filter(Boolean).join(', ');
        },
        // Each name is read once and kept.
        async ensureNames(uids) {
            const need = uids.filter((u, i) => u && !(u in nameCache) && uids.indexOf(u) === i);
            if (need.length) Object.assign(nameCache, await data.getNames(need));
        },
        nameOf: (u) => u === ctx.org.ownerUID ? 'You' : (nameCache[u] || 'Member'),
        // Re-runs load for the named sections (all when none are named).
        async reload(...ids) {
            await Promise.all(sections.filter(s => !ids.length || ids.includes(s.id)).map(runLoad));
        },
        // Re-reads the organization and reloads everything.
        async refresh() {
            ctx.org = await data.getOrg(ctx.org.id);
            membersP = null; deptsP = null;
            renderHeader();
            await ctx.reload();
            route(false);
        },
        renderHeader: () => renderHeader(),
    };

    function runLoad(s) {
        return Promise.resolve().then(() => s.load && s.load(ctx)).catch(e => {
            console.error('Dashboard section ' + s.id + ':', e);
            Dash.showError('Part of your dashboard could not be loaded. Try again in a moment.');
        });
    }

    function renderHeader() {
        const org = ctx.org;
        const live = org.status === 'approved', declined = org.status === 'declined';
        const sub = (org.subscription || {}).status || '';
        const needsPayment = !live && !declined && !['active', 'trialing', 'free'].includes(sub);
        $('orgTitle').textContent = org.organizationName || 'Your organization';
        $('orgAvatar').textContent = (org.organizationName || 'O').trim().charAt(0).toUpperCase();
        $('orgSub').textContent = [Dash.KIND_LABELS[org.kind] || '', org.city || ''].filter(Boolean).join(' · ');
        const chip = $('statusChip');
        chip.className = 'chip ' + (live ? 'live' : declined ? 'no' : 'wait');
        chip.textContent = live ? 'Live' : declined ? 'Not approved' : needsPayment ? 'Waiting for payment' : 'Being set up';
    }

    // ── Router ──────────────────────────────────────────────────────
    // clear: false after loading, so a load error stays on screen.
    function route(clear) {
        const r = L.resolveHash(location.hash, ctx.org ? ctx.isMulti() : false);
        L.SECTIONS.forEach(n => { const el = $('sec-' + n); if (el) el.classList.toggle('on', n === r.section); });
        document.querySelectorAll('#sideNav a').forEach(a => a.classList.toggle('on', a.dataset.sec === r.section));
        if (clear !== false) Dash.flash('', '');
        const def = sections.find(s => s.id === r.section);
        if (ctx.org && def && def.show) def.show(r.group);
        const grp = r.group && $('grp-' + r.group);
        if (grp) grp.scrollIntoView({ block: 'start' });
        else window.scrollTo({ top: 0 });
    }
    window.addEventListener('hashchange', () => route(true));

    function show(view) {
        ['signInView', 'noOrgView', 'dashView'].forEach(v => { $(v).style.display = v === view ? 'block' : 'none'; });
    }

    // ── Sign in ─────────────────────────────────────────────────────
    function start() {
        route();
        $('signInBtn').addEventListener('click', async () => {
            const email = $('siEmail').value.trim(), password = $('siPassword').value;
            if (!email || !password) { Dash.showError('Enter your email and password.'); return; }
            try { await data.signIn(email, password); Dash.showError(''); }
            catch (e) { Dash.showError('That email and password don\'t match. Try again, or reset your password.'); }
        });
        $('siPassword').addEventListener('keydown', e => { if (e.key === 'Enter') $('signInBtn').click(); });
        $('forgotLink').addEventListener('click', async () => {
            const email = $('siEmail').value.trim();
            if (!email) { Dash.showError('Enter your email first, then tap Forgot your password.'); return; }
            const msg = 'If ' + email + ' has an account, a reset link is on its way.';
            try { await data.sendReset(email); } catch (_) { /* same message either way */ }
            Dash.showOk(msg);
        });
        $('navSignOut').addEventListener('click', () => data.signOut());
        // Account menu in the top bar (Dec 16).
        const pop = $('acctPop'), btn = $('acctBtn');
        const close = () => { pop.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = !pop.classList.contains('open');
            pop.classList.toggle('open', open);
            btn.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', (e) => { if (!pop.contains(e.target)) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
        pop.addEventListener('click', (e) => { if (e.target.closest('a,button')) close(); });
        sections.forEach(s => s.init && s.init(ctx));

        data.onUser(async user => {
            ctx.user = user;
            $('acctMenu').style.display = user ? '' : 'none';
            if (user) {
                $('acctEmail').textContent = user.email || '';
                $('acctDot').textContent = ((user.email || '?')[0] || '?').toUpperCase();
            }
            if (!user) { ctx.org = null; show('signInView'); return; }
            try {
                ctx.org = await data.getOwnedOrg(user.uid);
                if (ctx.org?.id.startsWith('ipm_')) {
                    window.location.replace('organizations-manage.html');
                    return;
                }
                if (!ctx.org) {
                    $('noOrgText').textContent = (user.email || 'This account') + ' doesn\'t manage an organization yet.';
                    show('noOrgView');
                    return;
                }
                membersP = null; deptsP = null;
                renderHeader();
                show('dashView');
                await ctx.reload();
                route(false);
            } catch (e) {
                Dash.showError('Your dashboard could not be loaded. Try again in a moment.');
            }
        });
    }
    document.addEventListener('DOMContentLoaded', start);
})();
