// Members: requests to join or move, approvals by member, remove a member.
(function () {
    const { $, esc } = Dash;
    const WAIT_MS = 48 * 3600 * 1000;
    let people = {};                     // uid -> member record
    let namesReady = Promise.resolve();  // every approved member's name, once loaded
    let searchSeq = 0;

    // Requests: sent-to-you first, then oldest first.
    async function loadRequests(ctx) {
        const [reqs, ms] = await Promise.all([ctx.data.listRequests(ctx.org.id), ctx.members()]);
        people = {};
        ms.forEach(m => { people[m.uid] = m; });
        reqs.sort((a, b) => (b.toOwner ? 1 : 0) - (a.toOwner ? 1 : 0) || (a.createdAt || 0) - (b.createdAt || 0));
        const approvers = {};
        Object.values(people).forEach(m => {
            const by = m.status === 'approved' && m.checks && m.checks.approvedBy;
            if (by) approvers[by] = (approvers[by] || 0) + 1;
        });
        await ctx.ensureNames(reqs.map(r => r.uid).concat(Object.keys(approvers)));
        // Everyone approved, for the remove search: loaded once, searched locally.
        namesReady = ctx.ensureNames(Object.keys(people).filter(u => people[u].status === 'approved'));
        const now = Date.now();
        $('requestList').innerHTML = reqs.length ? reqs.map(r => {
            const age = r.createdAt ? now - r.createdAt : 0;
            const place = ctx.logic.requestLine(r, people[r.uid], ctx.placeLabel);
            const kind = r.kind === 'move' ? ' data-kind="move"' : '';
            return '<div class="req"><div class="who"><b>' + esc(ctx.nameOf(r.uid)) + '</b>' +
                (place ? '<span>' + esc(place) + '</span>' : '') +
                (age > WAIT_MS ? '<div><span class="tag">Waiting over 2 days</span></div>' : '') + '</div>' +
                '<div class="acts"><button class="btn btn-primary" data-act="owner_approve" data-uid="' + esc(r.uid) + '"' + kind + '>Approve</button>' +
                '<button class="btn btn-secondary" data-act="owner_decline" data-uid="' + esc(r.uid) + '"' + kind + '>Decline</button></div></div>';
        }).join('') : '<p class="empty">You\'re all caught up. New requests show up here.</p>';

        const rows = Object.entries(approvers).sort((a, b) => b[1] - a[1]);
        $('approverPanel').style.display = rows.length ? 'block' : 'none';
        $('approverList').innerHTML = rows.map(([u, n]) =>
            '<div class="row-line"><span>' + esc(ctx.nameOf(u)) + '</span><b>' + ctx.logic.countLabel(n) + '</b></div>').join('');
    }

    async function act(ctx, uid, decision, btn) {
        if (btn) btn.disabled = true;
        try {
            await ctx.data.decideMember(ctx.org.id, uid, decision);
            Dash.showOk(ctx.logic.decidedCopy(decision, !!(btn && btn.dataset.kind === 'move')));
            ctx.invalidateMembers();
            if (decision !== 'owner_decline') ctx.invalidateDepartments();
            await ctx.reload('members', 'overview');
        } catch (e) {
            if (btn) btn.disabled = false;
            Dash.showError(e.message || String(e));
        }
    }

    // Remove a member, found by name.
    async function searchMembers(ctx, q) {
        q = String(q || '').trim().toLowerCase();
        const box = $('memberResults');
        const seq = ++searchSeq;
        if (q.length < 2) { box.innerHTML = ''; return; }
        await namesReady;
        if (seq !== searchSeq) return;   // a newer keystroke is the one to show
        const approved = Object.entries(people).filter(([, m]) => m.status === 'approved');
        const hits = approved.filter(([u]) => ctx.nameOf(u).toLowerCase().includes(q)).slice(0, 8);
        box.innerHTML = hits.length ? hits.map(([u, m]) =>
            '<div class="req"><div class="who"><b>' + esc(ctx.nameOf(u)) + '</b><span>' + esc(ctx.placeLabel(m.place)) + '</span></div>' +
            '<div class="acts"><button class="btn btn-secondary" data-act="remove" data-uid="' + esc(u) + '">Remove</button></div></div>'
        ).join('') : '<p class="hint" style="margin:0">No member by that name.</p>';
    }
    async function removeMember(ctx, uid) {
        if (!confirm('Remove ' + ctx.nameOf(uid) + '? They lose access to ' + (ctx.org.organizationName || 'your organization') + '.')) return;
        await act(ctx, uid, 'remove', null);
        $('memberResults').innerHTML = '';
        $('memberSearch').value = '';
    }

    Dash.section({
        id: 'members',
        init(ctx) {
            $('requestList').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-act]');
                if (b) act(ctx, b.dataset.uid, b.dataset.act, b);
            });
            $('memberSearch').addEventListener('input', () => searchMembers(ctx, $('memberSearch').value));
            $('memberResults').addEventListener('click', (e) => {
                const b = e.target.closest && e.target.closest('button[data-act="remove"]');
                if (b) removeMember(ctx, b.dataset.uid);
            });
        },
        async load(ctx) {
            try { await loadRequests(ctx); }
            catch (_) { $('requestList').innerHTML = '<p class="hint" style="margin:0">Requests could not be loaded. Try again in a moment.</p>'; }
        },
    });
})();
