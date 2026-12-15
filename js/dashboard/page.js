// Your page: what members see about the organization in the app.
(function () {
    const { $ } = Dash;

    // Show in search: the owner can take the org out of the app's search.
    // Invite links still work either way.
    function renderListed(ctx) {
        $('listedSwitch').setAttribute('aria-checked', String(ctx.org.listed !== false));
    }

    Dash.section({
        id: 'page',
        init(ctx) {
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
            renderListed(ctx);
            $('eName').value = org.organizationName || '';
            $('eCity').value = org.city || '';
            $('eAddress').value = org.address || '';
            $('eDescription').value = org.description || '';
            $('eContact').value = org.contactEmail || '';
        },
    });
})();
