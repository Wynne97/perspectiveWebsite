// 2 · Introduced (Dec 15): how a new member meets the org, card by card,
// with a phone preview that plays the cards. Saved through org_owner
// save_intro (functions/organizations/org_content.py); tree helpers in
// intro-logic.js. The first question is always the join question (Settings).
(function () {
    const { $ } = Dash;
    const L = () => Dash.introLogic;
    let st = null, join = null, photo = [], pv = { stage: 'welcome', path: [] };

    const esc = (s) => Dash.esc(s);
    const clone = (x) => JSON.parse(JSON.stringify(x || {}));

    function fromOrg(org) {
        const i = org.intro || {};
        join = { prompt: ((org.joinQuestion || {}).prompt) || '', answers: ((org.joinQuestion || {}).answers || []).filter(a => a.deptId) };
        st = { rootNext: clone(i.rootNext), questions: clone(i.questions), sharing: i.sharing !== false,
               welcome: ((i.welcome || {}).text) || '', photo: (i.welcome || {}).photo || null };
        Object.values(st.questions).forEach(q => q.answers.forEach(a => { if (!a.id) a.key = L().newId(); }));
        photo = st.photo ? [{ url: st.photo, keep: true }] : [];
    }

    // ── The tree editor ────────────────────────────────────────────────
    function qBlock(qid, depth) {
        const q = st.questions[qid];
        if (!q) return '';
        const answers = q.answers.map((a, i) => {
            const kid = a.next && st.questions[a.next];
            return '<div class="tree-a"><input aria-label="Answer" maxlength="40" value="' + esc(a.label) + '" data-q="' + qid + '" data-i="' + i + '" placeholder="Answer">' +
                (kid ? '' : '<span class="tree-group">Group</span>') +
                (!kid && depth < L().MAX_DEPTH ? '<button type="button" class="tree-link" data-follow="' + qid + ':' + i + '">+ Follow-up</button>' : '') +
                (q.answers.length > 2 ? '<button type="button" class="tree-link" data-drop="' + qid + ':' + i + '" aria-label="Remove answer">Remove</button>' : '') +
                '</div>' + (kid ? '<div class="tree-kids">' + qBlock(a.next, depth + 1) + '</div>' : '');
        }).join('');
        return '<div class="tree-q"><div class="form-row"><label>Question</label><input maxlength="120" value="' + esc(q.prompt) + '" data-prompt="' + qid + '" placeholder="What do you train for?"></div>' +
            answers +
            (q.answers.length < L().MAX_ANSWERS ? '<button type="button" class="tree-link" data-add="' + qid + '">+ Add answer</button>' : '') +
            '<button type="button" class="tree-link" data-delq="' + qid + '">Remove this question</button></div>';
    }

    function renderTree() {
        if (!join.answers.length) {
            $('introJoinHint').textContent = 'Write your join question in Settings first. Its answers are the groups members pick.';
            $('introTree').innerHTML = '';
            return;
        }
        $('introJoinHint').textContent = 'First question (from Settings): "' + join.prompt + '". Add a follow-up under any answer to split it into smaller groups.';
        $('introTree').innerHTML = join.answers.map(a => {
            const qid = st.rootNext[a.deptId];
            return '<div class="tree-a"><span class="lbl">' + esc(a.label) + '</span>' +
                (qid && st.questions[qid] ? '' : '<span class="tree-group">Group</span><button type="button" class="tree-link" data-rootfollow="' + esc(a.deptId) + '">+ Follow-up</button>') +
                '</div>' + (qid && st.questions[qid] ? '<div class="tree-kids">' + qBlock(qid, 2) + '</div>' : '');
        }).join('');
    }

    function newQuestion() {
        const id = L().newId();
        st.questions[id] = { prompt: '', answers: [{ key: L().newId(), label: '', next: null }, { key: L().newId(), label: '', next: null }] };
        return id;
    }

    function dropQuestion(qid) {
        const q = st.questions[qid];
        if (!q) return;
        q.answers.forEach(a => a.next && dropQuestion(a.next));
        delete st.questions[qid];
        Object.keys(st.rootNext).forEach(k => { if (st.rootNext[k] === qid) delete st.rootNext[k]; });
        Object.values(st.questions).forEach(o => o.answers.forEach(a => { if (a.next === qid) a.next = null; }));
    }

    // ── The phone preview ──────────────────────────────────────────────
    function steps() {
        let n = 1 + pv.path.length + (pv.stage === 'q' ? 1 : 0);
        if (st.sharing) n += 1;
        return n + 1;
    }
    function renderPreview(ctx) {
        const name = ctx.org.organizationName || 'Your organization';
        const at = pv.stage === 'welcome' ? 0 : pv.stage === 'q' ? 1 + pv.path.length : pv.stage === 'share' ? steps() - 2 : steps() - 1;
        let dots = '<div class="pv-dots">';
        for (let i = 0; i < steps(); i++) dots += '<i class="' + (i <= at ? 'on' : '') + '"></i>';
        dots += '</div>';
        let card = '';
        if (pv.stage === 'welcome') {
            const img = photo[0] && photo[0].url ? '<img src="' + esc(photo[0].url) + '" alt="">' : '';
            card = img + '<div class="pv-body"><div class="pv-k">' + esc(name) + '</div><div class="pv-t">' +
                esc(st.welcome || ('Welcome to ' + name + '.')) + '</div><button type="button" class="pv-btn main" data-pv="start">Start</button></div>';
        } else if (pv.stage === 'q') {
            const q = L().nextQuestion(st, join, pv.path);
            card = '<div class="pv-body"><div class="pv-k">' + esc(name) + '</div><div class="pv-t">' + esc(q.prompt || 'Your question') + '</div>' +
                q.answers.map(a => '<button type="button" class="pv-btn" data-pv-a="' + esc(a.id) + '">' + esc(a.label || 'Answer') + '</button>').join('') + '</div>';
        } else if (pv.stage === 'share') {
            card = '<div class="pv-body"><div class="pv-k">' + esc(name) + '</div><div class="pv-t">Count you in ' + esc(name) + '\'s member numbers?</div>' +
                '<div class="pv-s">' + esc(name) + ' sees counts by age, interests and neighborhood, in groups of 5 or more. Never your name, and never gender, nationality or religion.</div>' +
                '<button type="button" class="pv-btn main" data-pv="done">Yes, count me</button><button type="button" class="pv-btn" data-pv="done" style="text-align:center">No thanks</button></div>';
        } else {
            const g = L().groupLabel(st, join, pv.path);
            card = '<div class="pv-body"><div class="pv-k" style="color:#1e6b3c">You\'re in</div><div class="pv-t">' +
                esc(g ? 'You\'re in ' + g + ' at ' + name + '.' : 'You\'re in ' + name + '.') + '</div>' +
                '<div class="pv-s">A few more questions may show up on your Today over the next days.</div></div>';
        }
        $('introPreview').innerHTML = '<div style="font-weight:800;font-size:1.3rem;color:#1B2A4E;margin-bottom:10px">Today</div>' + dots + '<div class="pv-card">' + card + '</div>';
    }
    function pvNext() {
        if (!join.answers.length) { pv.stage = st.sharing ? 'share' : 'done'; return; }
        pv.stage = L().nextQuestion(st, join, pv.path) ? 'q' : (st.sharing ? 'share' : 'done');
    }

    async function loadStats(ctx) {
        try {
            const s = await ctx.data.callOwner(ctx.org.id, 'intro_stats');
            if (!s.enough) { $('introStats').textContent = 'Numbers show once 5 or more members have been through it.'; return; }
            const pct = (k) => s.members ? Math.round(100 * k / s.members) + '%' : '–';
            $('introStats').innerHTML = '<span><b>' + (s.done ? pct(s.done) : 'Fewer than 5') + '</b> finished the intro</span>' +
                '<span><b>' + (s.shareYes ? pct(s.shareYes) : 'Fewer than 5') + '</b> said yes to being counted</span>' +
                '<span><b>' + (s.shareNo ? s.shareNo : 'Fewer than 5') + '</b> said no</span>';
        } catch (e) { $('introStats').textContent = ''; }
    }

    Dash.section({
        id: 'intro',
        init(ctx) {
            const tree = $('introTree');
            tree.addEventListener('input', (e) => {
                const t = e.target;
                if (t.dataset.prompt) st.questions[t.dataset.prompt].prompt = t.value;
                if (t.dataset.q) st.questions[t.dataset.q].answers[Number(t.dataset.i)].label = t.value;
                renderPreview(ctx);
            });
            tree.addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (!b) return;
                if (b.dataset.rootfollow) st.rootNext[b.dataset.rootfollow] = newQuestion();
                else if (b.dataset.follow) {
                    const [qid, i] = b.dataset.follow.split(':');
                    st.questions[qid].answers[Number(i)].next = newQuestion();
                } else if (b.dataset.drop) {
                    const [qid, i] = b.dataset.drop.split(':');
                    const a = st.questions[qid].answers.splice(Number(i), 1)[0];
                    if (a && a.next) dropQuestion(a.next);
                } else if (b.dataset.add) st.questions[b.dataset.add].answers.push({ key: L().newId(), label: '', next: null });
                else if (b.dataset.delq) dropQuestion(b.dataset.delq);
                else return;
                pv = { stage: 'welcome', path: [] };
                renderTree(); renderPreview(ctx);
            });
            $('introWelcome').addEventListener('input', (e) => { st.welcome = e.target.value; renderPreview(ctx); });
            $('introAddPhoto').addEventListener('click', () => $('introPhotoInput').click());
            $('introPhotoInput').addEventListener('change', async (e) => {
                photo = [];
                await Dash.photos.addFiles(ctx, e.target.files, photo, 1, () => { $('introPhoto').innerHTML = Dash.photos.tiles(photo); renderPreview(ctx); });
                e.target.value = '';
            });
            $('introPhoto').addEventListener('click', (e) => {
                if (e.target.closest('button[data-remove]')) { photo = []; $('introPhoto').innerHTML = ''; renderPreview(ctx); }
            });
            $('introSharing').addEventListener('click', () => {
                st.sharing = !st.sharing;
                $('introSharing').setAttribute('aria-checked', String(st.sharing));
                renderPreview(ctx);
            });
            $('introPreview').addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (!b) return;
                if (b.dataset.pv === 'start') pvNext();
                else if (b.dataset.pv === 'done') pv.stage = 'done';
                else if (b.dataset.pvA !== undefined) { pv.path.push(b.dataset.pvA); pvNext(); }
                renderPreview(ctx);
            });
            $('introRestart').addEventListener('click', () => { pv = { stage: 'welcome', path: [] }; renderPreview(ctx); });
            $('saveIntro').addEventListener('click', async () => {
                const errs = L().problems(st);
                if (errs.length) { Dash.showError(errs[0]); return; }
                if (photo.some(p => p.busy)) { Dash.showError('Wait for the photo to finish checking.'); return; }
                const p = L().payload(st);
                const welcome = { text: st.welcome.trim() };
                if (photo[0] && photo[0].id) welcome.photoId = photo[0].id;
                else if (photo[0] && photo[0].keep) welcome.photo = photo[0].url;
                $('saveIntro').disabled = true;
                try {
                    const r = await ctx.data.callOwner(ctx.org.id, 'save_intro', { welcome, rootNext: p.rootNext, questions: p.questions, sharing: st.sharing });
                    ctx.org.intro = r.intro;
                    fromOrg(ctx.org); renderTree(); renderPreview(ctx);
                    $('introPhoto').innerHTML = Dash.photos.tiles(photo.map(x => Object.assign({}, x)));
                    Dash.showOk('Saved. New members see this when they join, and members who joined earlier see it on Today.');
                } catch (e) { Dash.showError(e.message || String(e)); }
                finally { $('saveIntro').disabled = false; }
            });
        },
        load(ctx) {
            fromOrg(ctx.org);
            pv = { stage: 'welcome', path: [] };
            $('introWelcome').value = st.welcome;
            $('introSharing').setAttribute('aria-checked', String(st.sharing));
            $('introPhoto').innerHTML = Dash.photos.tiles(photo);
            renderTree(); renderPreview(ctx);
            loadStats(ctx);
        },
    });
})();
