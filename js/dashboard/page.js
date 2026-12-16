// Your page: what members see about the organization in the app.
(function () {
    const { $ } = Dash;

    // Your neighborhoods: the cities, as the app stores them ('Ridgewood, NY'),
    // counted in "Your neighborhood on iPerspective" (org_owner).
    let nearby = [];
    const CITY = /^[A-Za-z .'-]{2,50}, [A-Z]{2}$/;
    function tidyCity(text) {
        const m = String(text || '').trim().match(/^(.+?),\s*([A-Za-z]{2})$/);
        return m ? m[1].trim().replace(/\s+/g, ' ') + ', ' + m[2].toUpperCase() : '';
    }
    function renderNearby() {
        $('nearbyPicks').innerHTML = nearby.length
            ? nearby.map((c, i) => '<button type="button" class="pick on" data-i="' + i + '">' + Dash.esc(c) + ' ×</button>').join('')
            : '<span class="hint" style="margin:0">Just your own city for now.</span>';
    }
    function addNearby() {
        const c = tidyCity($('nearbyInput').value);
        if (!c || !CITY.test(c)) { Dash.showError('Write it as the neighborhood, then the state, like Ridgewood, NY.'); return; }
        if (nearby.length >= 10) { Dash.showError('Ten neighborhoods at most.'); return; }
        if (!nearby.includes(c)) nearby.push(c);
        $('nearbyInput').value = '';
        renderNearby();
    }

    // Show in search: the owner can take the org out of the app's search.
    // Invite links still work either way.
    function renderListed(ctx) {
        $('listedSwitch').setAttribute('aria-checked', String(ctx.org.listed !== false));
    }

    Dash.section({
        id: 'page',
        init(ctx) {
            Dash.pagePhotos.init(ctx);
            $('nearbyInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNearby(); } });
            $('nearbyPicks').addEventListener('click', e => {
                const b = e.target.closest && e.target.closest('button[data-i]');
                if (b) { nearby.splice(Number(b.dataset.i), 1); renderNearby(); }
            });
            $('saveNearby').addEventListener('click', async () => {
                try {
                    await ctx.data.updateOrg(ctx.org.id, { nearby: nearby.slice() });
                    ctx.org.nearby = nearby.slice();
                    Dash.showOk('Saved. Your neighborhood numbers update within a few hours.');
                } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
            });
            $('listedSwitch').addEventListener('click', async () => {
                const value = ctx.org.listed === false;
                $('listedSwitch').disabled = true;
                try {
                    await ctx.data.updateOrg(ctx.org.id, { listed: value });
                    ctx.org.listed = value;
                    renderListed(ctx);
                    Dash.showOk(value ? 'Members can find you in search.' : 'Hidden from search. Your invite link still works.');
                } catch (e) { Dash.showError('Could not save: ' + (e.message || e)); }
                finally { $('listedSwitch').disabled = false; }
            });
            $('saveDetails').addEventListener('click', async () => {
                const org = ctx.org;
                const name = $('eName').value.trim();
                if (!name) { Dash.showError('Your organization needs a name.'); return; }
                if (!$('eCity').value.trim()) { Dash.showError('Add your city or neighborhood.'); return; }
                const changes = {
                    organizationName: name,
                    city: $('eCity').value.trim(),
                    address: $('eAddress').value.trim(),
                    description: $('eDescription').value.trim(),
                    contactEmail: $('eContact').value.trim(),
                };
                // Members find you by these (js/org-search.js).
                changes.searchKeys = OrgSearch.searchKeys(name, org.locationName || '', changes.city, org.brandName || '');
                try {
                    await ctx.data.saveDetails(org, changes);
                    Object.assign(org, changes);
                    ctx.renderHeader();
                    if (ctx.renderNeeds) ctx.renderNeeds();
                    Dash.showOk('Saved. Members see the new details in the app.');
                } catch (e) {
                    Dash.showError('Could not save: ' + (e.message || e));
                }
            });
        },
        load(ctx) {
            const org = ctx.org;
            Dash.pagePhotos.load(ctx);
            renderListed(ctx);
            nearby = (org.nearby && org.nearby.length ? org.nearby : [org.city]).map(tidyCity).filter(Boolean);
            renderNearby();
            $('eName').value = org.organizationName || '';
            $('eCity').value = org.city || '';
            $('eAddress').value = org.address || '';
            $('eDescription').value = org.description || '';
            $('eContact').value = org.contactEmail || '';
        },
    });
})();
