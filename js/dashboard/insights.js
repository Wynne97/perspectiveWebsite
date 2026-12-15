// Insights: what members think and who meets whom. The challenge's totals
// show once the owner starts one (Settings > Your community); the rest is
// empty until the server keeps those numbers (their own design).
(function () {
    const { $, esc } = Dash;
    const niceDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString(undefined,
        { weekday: 'short', month: 'short', day: 'numeric' });
    const localToday = () => {
        const d = new Date(), two = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    };

    // Demo organizations only (js/dashboard/sample.js): what these panels
    // show once members are active. Real orgs keep the "coming next" panels.
    function renderSamplePanels(ctx) {
        const S = Dash.sample, on = !!(S && S.on);
        $('connectInsight').style.display = on ? 'block' : 'none';
        $('soonIntro').style.display = on ? 'none' : 'block';
        document.querySelectorAll('#sec-insights .soon-list').forEach(el => { el.style.display = on ? 'none' : ''; });
        if (!on) return;
        const c = S.connections();
        $('ciConnect').innerHTML = [[c.met, 'Members who met someone new'], [c.across, 'Met someone from another time'],
            [c.welcomed, 'New members welcomed']].map(t => '<div class="kpi"><b>' + esc(String(t[0])) + '</b><span>' +
            esc(t[1]) + '</span></div>').join('');
    }

    async function loadChallenge(ctx) {
        renderSamplePanels(ctx);
        const sampleCh = Dash.sample && Dash.sample.on ? Dash.sample.challenge(ctx.org.challenge) : null;
        if (sampleCh) {
            $('challengeInsight').style.display = 'block';
            $('ciTitle').textContent = sampleCh.title;
            $('ciDates').textContent = 'Week 3 of 4.';
            const s = Dash.sample.challengeStats();
            $('ciTiles').innerHTML = [[s.joined, 'Joined'], [s.daily[localToday()], 'Checked in today'], [s.finished, 'Finished']]
                .map(t => '<div class="kpi"><b>' + esc(String(t[0])) + '</b><span>' + esc(t[1]) + '</span></div>').join('');
            return;
        }
        const ch = ctx.org.challenge, today = localToday();
        const phase = ctx.logic.challengePhase(ch, today);
        $('challengeInsight').style.display = phase === 'none' ? 'none' : 'block';
        if (phase === 'none') return;
        $('ciTitle').textContent = ch.title;
        $('ciDates').textContent = (phase === 'upcoming' ? 'Starts ' : 'From ') + niceDay(ch.startsOn) +
            (phase === 'ended' ? ' to ' : ', ends ') + niceDay(ch.endsOn) + (ch.stopped ? ' (stopped)' : '') + '.';
        let s;
        try { s = await ctx.data.getChallengeStats(ctx.org.id, ch.id); }
        catch (e) { $('ciTiles').innerHTML = '<p class="hint">Could not load the numbers. Reload to try again.</p>'; return; }
        // Small groups stay hidden, the same as everywhere else.
        const n = (v) => ctx.logic.countLabel(v || 0);
        const tiles = [[n(s.joined), 'Joined']];
        if (phase === 'running') tiles.push([n((s.daily || {})[today]), 'Checked in today']);
        tiles.push([n(s.finished), 'Finished']);
        $('ciTiles').innerHTML = tiles.map(t => '<div class="kpi"><b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span></div>').join('');
    }

    Dash.section({ id: 'insights', load: loadChallenge });
})();
