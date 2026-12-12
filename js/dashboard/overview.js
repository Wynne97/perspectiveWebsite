// Overview: is the organization working, and does anything need the owner.
(function () {
    const { $, esc } = Dash;

    function renderStatus(org) {
        const live = org.status === 'approved', declined = org.status === 'declined';
        const sub = (org.subscription || {}).status || '';
        const needsPayment = !live && !declined && !['active', 'trialing', 'free'].includes(sub);
        const name = esc(org.organizationName || 'Your organization');
        $('statusPanel').innerHTML = live
            ? '<h2>' + name + ' is live</h2><p class="hint" style="margin:0">Members can find it by searching ' + name + ' in Communities.</p>'
            : declined
            ? '<h2>' + name + ' wasn\'t approved</h2><p class="hint" style="margin:0">Email swynne@iPerspective.app and we\'ll sort it out.</p>'
            : needsPayment
            ? '<h2>Finish your membership</h2><p class="hint">' + name + ' goes live as soon as your payment goes through.</p>' +
              '<a class="btn btn-primary" href="#billing">Pay now</a>'
            : '<h2>' + name + ' is being set up</h2><p class="hint" style="margin:0">Members can join once it\'s live.</p>';
        $('invitePanel').style.display = live ? 'block' : 'none';
        $('inviteLink').textContent = 'https://iperspective.app/join-org/' + org.id;
    }

    async function loadNumbers(ctx) {
        const L = ctx.logic, org = ctx.org;
        const [depts, members] = await Promise.all([ctx.departments(), ctx.data.getCommunityMemberCount(org)]);
        const answers = ((org.joinQuestion || {}).answers || []);
        const multi = ctx.isMulti();
        $('kMembers').textContent = L.countLabel(members);
        $('gMembers').textContent = L.countLabel(members);
        $('kAnswered').textContent = L.answerTotals(answers.map(a => (depts[a.deptId] || {}).count || 0));
        $('kAnswers').textContent = String(answers.length);
        $('kAnswered').parentNode.style.display = multi ? 'none' : '';
        $('kAnswers').parentNode.style.display = multi ? 'none' : '';
        $('gQuestion').textContent = multi ? 'Where members work and their role' : ((org.joinQuestion || {}).prompt || 'Not set');
        const max = Math.max(1, ...answers.map(a => (depts[a.deptId] || {}).count || 0));
        $('answerBars').innerHTML = answers.map(a => {
            const n = (depts[a.deptId] || {}).count || 0;
            const w = n < L.MIN_SHOWN ? 0 : Math.round(100 * n / max);
            return '<div class="bar"><span>' + esc(a.label) + '</span><i style="width:' + w + '%"></i><em>' +
                L.countLabel(n) + '</em></div>';
        }).join('');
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
        init() {
            $('copyInvite').addEventListener('click', async () => {
                try { await navigator.clipboard.writeText($('inviteLink').textContent); Dash.showOk('Invite link copied.'); }
                catch (_) { Dash.showError('Copy the link by selecting it.'); }
            });
        },
        async load(ctx) {
            renderStatus(ctx.org);
            loadOtherOrgs(ctx);
            await loadNumbers(ctx);
        },
    });
})();
