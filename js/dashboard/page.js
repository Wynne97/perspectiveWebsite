// Your page: what members see about the organization in the app.
(function () {
    const { $ } = Dash;

    Dash.section({
        id: 'page',
        init(ctx) {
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
            $('eName').value = org.organizationName || '';
            $('eCity').value = org.city || '';
            $('eAddress').value = org.address || '';
            $('eDescription').value = org.description || '';
            $('eContact').value = org.contactEmail || '';
        },
    });
})();
