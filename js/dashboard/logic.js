// Pure rules for the owner dashboard: counts, privacy, sections. No DOM, no
// Firebase, so they run in Node (tests/dashboard/logic.test.cjs) and the app
// version can copy them rule for rule.
(function () {
    // Groups smaller than this are never shown as a number.
    const MIN_SHOWN = 5;
    const WEEK_MS = 7 * 24 * 3600 * 1000;

    const countLabel = (n) => n < MIN_SHOWN ? 'Fewer than ' + MIN_SHOWN : String(n);

    // A total of answer groups. Only groups big enough to show are summed, so
    // the total can't be used to work out a hidden small group ("12+").
    function answerTotals(counts) {
        const shown = counts.filter(n => n >= MIN_SHOWN).reduce((s, n) => s + n, 0);
        const hidden = counts.some(n => n > 0 && n < MIN_SHOWN);
        if (shown === 0) return hidden ? countLabel(0) : '0';
        return shown + (hidden ? '+' : '');
    }

    // One bar per top-level item (a hospital's sector), summing every place
    // under it. placeKey is "sector:id|role:id". Ids with no label go to
    // "Other", which is always last.
    function sectorBars(placeCounts, topLevel) {
        const labels = {};
        (topLevel.items || []).forEach(i => { labels[i.id] = i.label; });
        const sums = {};
        Object.keys(placeCounts || {}).forEach(key => {
            const part = key.split('|').find(p => p.slice(0, p.indexOf(':')) === topLevel.key);
            const id = part ? part.slice(part.indexOf(':') + 1) : '';
            const label = labels[id] || 'Other';
            sums[label] = (sums[label] || 0) + (Number(placeCounts[key]) || 0);
        });
        const max = Math.max(0, ...Object.values(sums).filter(n => n >= MIN_SHOWN));
        // A place counted down to zero (everyone left) gets no bar.
        return Object.keys(sums).filter(label => sums[label] > 0)
            .map(label => {
                const count = sums[label];
                return { label, count, text: countLabel(count),
                    width: count < MIN_SHOWN || !max ? 0 : Math.round(100 * count / max) };
            })
            .sort((a, b) => (a.label === 'Other') - (b.label === 'Other') || b.count - a.count);
    }

    // Member records with timestamps in millis (or null). Open self-joins have
    // no decidedAt, so requestedAt stands in.
    function memberTiles(members, nowMs) {
        let newThisWeek = 0, waiting = 0;
        (members || []).forEach(m => {
            if (m.status === 'pending') waiting++;
            const at = m.decidedAt != null ? m.decidedAt : m.requestedAt;
            if (m.status === 'approved' && at != null && nowMs - at <= WEEK_MS) newThisWeek++;
        });
        return { newThisWeek, waiting };
    }

    const SECTIONS = ['overview', 'members', 'insights', 'page', 'settings'];
    const GROUPS = ['joining', 'billing', 'account'];
    // Old links (emails, pay buttons) keep landing in the right place.
    function resolveHash(hash, isMulti) {
        const h = String(hash || '').replace(/^#/, '');
        if (h === 'question') return isMulti ? { section: 'overview', group: null } : { section: 'settings', group: 'joining' };
        if (h === 'billing') return { section: 'settings', group: 'billing' };
        if (h === 'details') return { section: 'page', group: null };
        const [section, group] = h.split('/');
        if (section === 'settings' && GROUPS.includes(group)) return { section, group };
        if (SECTIONS.includes(section)) return { section, group: null };
        return { section: 'overview', group: null };
    }

    const api = { MIN_SHOWN, countLabel, answerTotals, sectorBars, memberTiles, resolveHash, SECTIONS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') { window.Dash = window.Dash || {}; window.Dash.logic = api; }
})();
