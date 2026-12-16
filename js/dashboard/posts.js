// Posts & events (Dec 15): what members see on the org's page in the app.
// Everything goes through org_owner (functions/organizations/org_content.py).
// Members see how many are going to an event and what those people have in
// common (counts of 5 or more), never names.
(function () {
    const { $ } = Dash;
    let postPhotos = [], evPhoto = [], editing = null;

    const on = (id) => $(id).getAttribute('aria-checked') === 'true';
    const flip = (id) => $(id).setAttribute('aria-checked', String(!on(id)));
    const when = (t) => t ? new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit' }) : '';
    const localInput = (t) => {
        if (!t) return '';
        const d = new Date(t), p = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
    };
    const fromInput = (v) => v ? new Date(v).getTime() : null;

    function renderPostPhotos() { $('postPhotos').innerHTML = Dash.photos.tiles(postPhotos); }
    function renderEvPhoto() { $('evPhoto').innerHTML = Dash.photos.tiles(evPhoto); }

    function resetEvent() {
        editing = null;
        ['evTitle', 'evStart', 'evEnd', 'evPlace', 'evDetails'].forEach(id => { $(id).value = ''; });
        evPhoto = []; renderEvPhoto();
        $('eventFormTitle').textContent = 'New event';
        $('saveEvent').textContent = 'Create event';
        $('cancelEdit').style.display = 'none';
    }

    // "Who's going" line from eventStats.
    function goingLine(s) {
        const parts = [];
        (s.groups || []).slice(0, 2).forEach(([label, n]) => parts.push(n + ' ' + label));
        (s.interests || []).slice(0, 2).forEach(([label, n]) => parts.push(n + ' into ' + label));
        (s.opinions || []).slice(0, 1).forEach(o => parts.push('most said "' + o.answer + '" (' + o.count + ' of ' + o.of + ')'));
        return parts.length ? 'Going: ' + parts.join(' · ') : '';
    }

    let events = [];
    async function loadEvents(ctx) {
        events = await ctx.data.listEvents(ctx.org.id).catch(() => []);
        if (!events.length) { $('eventList').innerHTML = '<p class="hint">No events yet.</p>'; return; }
        const stats = await Promise.all(events.map(e => e.status === 'live'
            ? ctx.data.getEventStats(ctx.org.id, e.id).catch(() => ({})) : Promise.resolve({})));
        const now = Date.now();
        $('eventList').innerHTML = events.map((e, i) => {
            const past = e.startsAt && e.startsAt < now;
            const live = e.status === 'live' && !past;
            return '<div class="feed-item' + (e.status !== 'live' ? ' removed' : '') + '">' +
                '<b>' + Dash.esc(e.title) + '</b>' +
                (e.status !== 'live' ? '<span class="tag" style="background:#fdecea;color:#9b2c1f">Cancelled</span>'
                    : past ? '<span class="tag" style="background:#eef3f9;color:#5f6b7d">Done</span>' : '') +
                '<div class="meta">' + Dash.esc(when(e.startsAt)) + (e.place ? ' · ' + Dash.esc(e.place) : '') +
                ' · ' + (e.going || 0) + ' going</div>' +
                (goingLine(stats[i]) ? '<div class="going-who">' + Dash.esc(goingLine(stats[i])) + '</div>' : '') +
                (live ? '<div class="row-actions"><button class="btn btn-secondary" style="color:inherit" data-edit="' + i + '">Edit</button>' +
                    '<button class="btn btn-secondary" style="color:inherit" data-cancel="' + i + '">Cancel event</button></div>' : '') +
                '</div>';
        }).join('');
    }

    let posts = [];
    async function loadPosts(ctx) {
        posts = await ctx.data.listPosts(ctx.org.id).catch(() => []);
        if (!posts.length) { $('postList').innerHTML = '<p class="hint">No posts yet.</p>'; return; }
        $('postList').innerHTML = posts.map((p, i) =>
            '<div class="feed-item' + (p.status !== 'live' ? ' removed' : '') + '">' +
            '<div>' + Dash.esc(p.text) + (p.important ? '<span class="tag">On Today</span>' : '') +
            (p.status !== 'live' ? '<span class="tag" style="background:#eef3f9;color:#5f6b7d">Removed</span>' : '') + '</div>' +
            (p.photos && p.photos.length ? '<div class="photo-row" style="margin-top:8px">' +
                p.photos.map(ph => '<div class="photo-tile"><img src="' + Dash.esc(ph.url) + '" alt=""></div>').join('') + '</div>' : '') +
            (p.poll ? '<div class="meta">Poll: ' + Dash.esc(p.poll.prompt) + ' (results under Insights)</div>' : '') +
            '<div class="meta">' + Dash.esc(when(p.createdAt)) + '</div>' +
            (p.status === 'live' ? '<div class="row-actions"><button class="btn btn-secondary" style="color:inherit" data-remove-post="' + i + '">Remove</button></div>' : '') +
            '</div>').join('');
    }

    Dash.section({
        id: 'posts',
        init(ctx) {
            $('postToday').addEventListener('click', () => flip('postToday'));
            $('postPollSwitch').addEventListener('click', () => {
                flip('postPollSwitch');
                $('postPoll').style.display = on('postPollSwitch') ? '' : 'none';
            });
            $('addPostPhoto').addEventListener('click', () => $('postPhotoInput').click());
            $('postPhotoInput').addEventListener('change', async (e) => {
                await Dash.photos.addFiles(ctx, e.target.files, postPhotos, 4, renderPostPhotos);
                e.target.value = '';
            });
            $('postPhotos').addEventListener('click', (e) => {
                const b = e.target.closest('button[data-remove]');
                if (b) { postPhotos.splice(Number(b.dataset.remove), 1); renderPostPhotos(); }
            });
            $('sendPost').addEventListener('click', async () => {
                const text = $('postText').value.trim();
                if (!text) { Dash.showError('Write something first.'); return; }
                if (postPhotos.some(p => p.busy)) { Dash.showError('Wait for the photos to finish checking.'); return; }
                const extra = { text, photoIds: postPhotos.map(p => p.id), important: on('postToday') };
                if (on('postPollSwitch')) {
                    extra.poll = { prompt: $('postPollPrompt').value.trim(),
                        options: $('postPollOptions').value.split('\n').map(s => s.trim()).filter(Boolean) };
                }
                $('sendPost').disabled = true;
                try {
                    await ctx.data.callOwner(ctx.org.id, 'post', extra);
                    $('postText').value = ''; $('postPollPrompt').value = ''; $('postPollOptions').value = '';
                    postPhotos = []; renderPostPhotos();
                    $('postToday').setAttribute('aria-checked', 'false');
                    $('postPollSwitch').setAttribute('aria-checked', 'false'); $('postPoll').style.display = 'none';
                    Dash.showOk(extra.important ? 'Posted. Members see it on your page and on Today.' : 'Posted. Members see it on your page.');
                    loadPosts(ctx);
                } catch (e) { Dash.showError(e.message || String(e)); }
                finally { $('sendPost').disabled = false; }
            });
            $('postList').addEventListener('click', async (e) => {
                const b = e.target.closest('button[data-remove-post]');
                if (!b) return;
                try {
                    await ctx.data.callOwner(ctx.org.id, 'remove_post', { postId: posts[Number(b.dataset.removePost)].id });
                    Dash.showOk('Removed. Members no longer see it.');
                    loadPosts(ctx);
                } catch (err) { Dash.showError(err.message || String(err)); }
            });

            $('addEvPhoto').addEventListener('click', () => $('evPhotoInput').click());
            $('evPhotoInput').addEventListener('change', async (e) => {
                evPhoto = [];
                await Dash.photos.addFiles(ctx, e.target.files, evPhoto, 1, renderEvPhoto);
                e.target.value = '';
            });
            $('evPhoto').addEventListener('click', (e) => {
                if (e.target.closest('button[data-remove]')) { evPhoto = []; renderEvPhoto(); }
            });
            $('cancelEdit').addEventListener('click', resetEvent);
            $('saveEvent').addEventListener('click', async () => {
                if (evPhoto.some(p => p.busy)) { Dash.showError('Wait for the photo to finish checking.'); return; }
                const extra = { title: $('evTitle').value.trim(), place: $('evPlace').value.trim(),
                    details: $('evDetails').value.trim(), startsAt: fromInput($('evStart').value),
                    endsAt: fromInput($('evEnd').value) };
                // Editing keeps the current photo unless a new one was chosen.
                if (evPhoto[0] || !editing) extra.photoId = evPhoto[0] ? evPhoto[0].id : null;
                if (editing) extra.eventId = editing;
                $('saveEvent').disabled = true;
                try {
                    await ctx.data.callOwner(ctx.org.id, 'save_event', extra);
                    Dash.showOk(editing ? 'Saved. Members see the change.' : 'Event created. Members see it on your page.');
                    resetEvent();
                    loadEvents(ctx);
                } catch (e) { Dash.showError(e.message || String(e)); }
                finally { $('saveEvent').disabled = false; }
            });
            $('eventList').addEventListener('click', async (e) => {
                const ed = e.target.closest('button[data-edit]');
                const ca = e.target.closest('button[data-cancel]');
                if (ed) {
                    const ev = events[Number(ed.dataset.edit)];
                    editing = ev.id;
                    $('evTitle').value = ev.title || ''; $('evPlace').value = ev.place || '';
                    $('evDetails').value = ev.details || '';
                    $('evStart').value = localInput(ev.startsAt); $('evEnd').value = localInput(ev.endsAt);
                    evPhoto = []; renderEvPhoto(); // keep it simple: choose again to change the photo
                    $('eventFormTitle').textContent = 'Edit event';
                    $('saveEvent').textContent = 'Save event';
                    $('cancelEdit').style.display = '';
                    $('evTitle').focus();
                } else if (ca) {
                    const ev = events[Number(ca.dataset.cancel)];
                    if (!window.confirm('Cancel "' + ev.title + '"? Members who said they\'re going will see it\'s cancelled.')) return;
                    try {
                        await ctx.data.callOwner(ctx.org.id, 'cancel_event', { eventId: ev.id });
                        Dash.showOk('Cancelled.');
                        loadEvents(ctx);
                    } catch (err) { Dash.showError(err.message || String(err)); }
                }
            });
        },
        async load(ctx) {
            await Promise.all([loadPosts(ctx), loadEvents(ctx)]);
        },
    });
})();
