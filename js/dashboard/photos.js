// Photos for the org's page (Dec 15): shrink in the browser, then upload
// through org_owner (upload_photo), which checks each photo before storing
// it. Also the "Photos" panel on Your page (cover and gallery).
(function () {
    const { $ } = Dash;
    const MAX_SIDE = 1600;

    // File -> JPEG data URL, longest side at most MAX_SIDE.
    function shrink(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                resolve(c.toDataURL('image/jpeg', 0.85));
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a photo we can read.')); };
            img.src = url;
        });
    }

    // -> { mediaId, url }
    async function upload(ctx, file) {
        const data = await shrink(file);
        return ctx.data.callOwner(ctx.org.id, 'upload_photo', { data });
    }

    // Tiles for [{ id, url, busy }]. opts.cover: id of the cover, opts.onCover(id).
    function tiles(list, opts) {
        opts = opts || {};
        return list.map((p, i) =>
            '<div class="photo-tile' + (p.busy ? ' busy' : '') + '">' +
            (p.url ? '<img src="' + Dash.esc(p.url) + '" alt="">' : '') +
            (p.busy ? '' : '<button type="button" data-remove="' + i + '" aria-label="Remove photo">×</button>') +
            (opts.cover !== undefined && !p.busy
                ? '<button type="button" class="cover-tag" data-cover="' + i + '">' + (opts.cover === p.id ? 'Cover' : 'Make cover') + '</button>'
                : '') +
            '</div>').join('');
    }

    // Picks files, shows them as "Checking..." and uploads one by one into
    // `list`; render() redraws. Returns when all are done.
    async function addFiles(ctx, files, list, max, render) {
        const picked = Array.from(files || []).slice(0, Math.max(0, max - list.length));
        if (files && files.length > picked.length) Dash.showError('Up to ' + max + ' photos.');
        for (const f of picked) {
            const slot = { busy: true, url: URL.createObjectURL(f) };
            list.push(slot); render();
            try {
                const r = await upload(ctx, f);
                Object.assign(slot, { id: r.mediaId, url: r.url, busy: false });
            } catch (e) {
                list.splice(list.indexOf(slot), 1);
                Dash.showError(e.message || String(e));
            }
            render();
        }
    }

    Dash.photos = { shrink, upload, tiles, addFiles };

    // Your page: cover and gallery (set_photos).
    let page = [], cover = null;
    function renderPage() {
        $('pagePhotos').innerHTML = page.length ? tiles(page, { cover })
            : '<button type="button" class="photo-empty" data-add="1"><b>Add your first photos</b>' +
              '<span>Your cover is the first thing people see when they find you. The space, a class, your people.</span></button>';
    }
    Dash.pagePhotos = {
        init(ctx) {
            $('addPagePhoto').addEventListener('click', () => $('pagePhotoInput').click());
            $('pagePhotos').addEventListener('click', (e) => { if (e.target.closest('[data-add]')) $('pagePhotoInput').click(); });
            $('pagePhotoInput').addEventListener('change', async (e) => {
                await addFiles(ctx, e.target.files, page, 8, renderPage);
                if (!cover && page[0] && page[0].id) { cover = page[0].id; renderPage(); }
                e.target.value = '';
            });
            $('pagePhotos').addEventListener('click', (e) => {
                const r = e.target.closest('button[data-remove]');
                const c = e.target.closest('button[data-cover]');
                if (r) {
                    const gone = page.splice(Number(r.dataset.remove), 1)[0];
                    if (gone && gone.id === cover) cover = page[0] ? page[0].id : null;
                    renderPage();
                } else if (c) { cover = page[Number(c.dataset.cover)].id; renderPage(); }
            });
            $('savePagePhotos').addEventListener('click', async () => {
                if (page.some(p => p.busy)) { Dash.showError('Wait for the photos to finish checking.'); return; }
                try {
                    const r = await ctx.data.callOwner(ctx.org.id, 'set_photos',
                        { coverId: cover, photoIds: page.map(p => p.id) });
                    ctx.org.coverPhoto = r.coverPhoto; ctx.org.photos = r.photos;
                    Dash.showOk('Saved. Members see the new photos on your page.');
                } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
            });
        },
        async load(ctx) {
            // The page stores URLs; match them back to the owner's photos.
            const media = await ctx.data.listMedia(ctx.org.id).catch(() => []);
            const byUrl = {};
            media.forEach(m => { byUrl[m.url] = m.id; });
            page = (ctx.org.photos || []).filter(u => byUrl[u]).map(u => ({ id: byUrl[u], url: u }));
            cover = ctx.org.coverPhoto ? byUrl[ctx.org.coverPhoto] || null : null;
            if (cover && !page.some(p => p.id === cover)) page.unshift({ id: cover, url: ctx.org.coverPhoto });
            renderPage();
        },
    };
})();
