// One aggregate request per visit. Filtering and paging stay in the browser.
window.questionPanel = function (call, esc) {
  const el = name => document.getElementById('qi' + name);
  const pageSize = 20;
  let filtered = [];
  let report, page = 0, generation = 0, loading = false, saving = false;
  const completion = q => q.stats?.delivered ? q.stats.answered / q.stats.delivered : null;
  const percent = n => n == null ? '—' : Math.round(n * 100) + '%';
  const tag = (text, style = '') => '<span class="' + style + '">' + esc(text) + '</span>';
  const label = value => value.replaceAll('_', ' ');
  const matching = {
    active: q => q.active, inactive: q => !q.active, review: q => q.flags.length,
    ready: q => q.stats?.balance != null, bond: q => q.role === 'bond', spread: q => q.role === 'spread'
  };
  const order = {
    balance: q => -(q.stats?.balance ?? -1), low: q => q.stats?.balance ?? Infinity,
    completion: q => completion(q) ?? Infinity, answers: q => -(q.stats?.answered ?? -1),
    sequence: q => q.sequence ?? Infinity, name: () => 0
  };
  function notice(text, error = false) {
    el('Status').className = text ? 'note ' + (error ? 'err' : 'ok') : '';
    el('Status').textContent = text;
  }
  function choices(id, all, values) {
    const select = el(id), before = select.value;
    select.replaceChildren(new Option(all, ''));
    for (const v of [...new Set(values)].sort()) select.add(new Option(label(v), v));
    select.value = values.includes(before) ? before : '';
  }
  function details(q) {
    const s = q.stats;
    const answers = q.options.map(o => {
      const count = o.count;
      const stats = count == null ? '' : '<b>' + count + ' · ' + percent(count / s.valid) + '</b>';
      return '<div class="row"><span class="grow">' + esc(o.text || o.id || 'Missing choice') +
        '</span>' + stats + '</div>' + (count == null ? '' :
          '<progress max="' + s.valid + '" value="' + count + '" aria-label="' + esc(o.text) + '"></progress>');
    }).join('');
    const sample = !s ? 'Queue totals unavailable.' : !s.delivered ? 'No current assignments.' :
      s.answered + ' of ' + s.delivered + ' assignments answered. ' +
      (s.valid == null ? 'Breakdown requires ' + report.minPeople + ' distinct people with valid picks.' :
        s.valid + ' valid picks · ' + s.refused + ' declined · ' + s.unknown + ' unrecognized.');
    const field = (title, value) => value ? '<p><b>' + title + '</b> ' + esc(value) + '</p>' : '';
    return '<div class="qiDetails"><div><h3>Answer distribution</h3><p>' + sample + '</p>' +
      answers + '<small>Declines count toward completion only. Ranked answers use the first choice.</small></div>' +
      '<div><h3>Delivery</h3>' + field('Audience', q.audience.join(', ')) +
      field('Profile field', q.axis) + field('Round', q.round) + field('Paired with', q.pair) +
      field('Requires', q.prerequisite && q.prerequisite + ' → ' + q.requires.join(', ')) +
      field('Follow-ups', q.followUps?.join(', ')) + field('Similar prompts', q.duplicates?.join(', ')) + field('ID', q.id) +
      '<form class="qiEdit"><div class="row"><label>Status<select name="active">' +
      '<option value="yes" ' + (q.active ? 'selected' : q.canActivate ? '' : 'disabled') + '>Active</option>' +
      '<option value="no" ' + (q.active ? '' : 'selected') + '>Inactive</option></select></label>' +
      '<label>Sequence<input name="sequence" type="number" min="0" max="999999" placeholder="Unset" value="' +
      esc(q.sequence ?? '') + '"></label></div><small>' +
      (q.type === 'identity' ? 'Lower numbers come first in the identity set.' :
        'Lower numbers come first among eligible daily questions. Rounds follow their own order.') +
      ' Existing assignments won’t change.' +
      (!q.active && !q.canActivate ? ' Activation requires separate review.' : '') +
      '</small><button class="btn primary" disabled>Save settings</button><span role="status"></span></form></div></div>';
  }
  function item(q) {
    const node = document.createElement('details');
    node.className = 'qiItem';
    const tags = tag(label(q.type)) + (q.role ? tag(q.role) : '') +
      tag(q.active ? 'Active' : 'Inactive', q.active ? 'live' : '') +
      q.flags.map(f => tag(f, 'review')).join('');
    const metric = (title, value) => '<span class="qiMetric"><small>' + title + '</small>' + value + '</span>';
    node.innerHTML = '<summary><span><span class="qiTags">' + tags + '</span><strong>' +
      esc(q.prompt || 'Untitled question') + '</strong><small>' + esc(q.audience.join(' · ')) +
      (q.sequence == null ? '' : ' · Order ' + q.sequence) + ' · ' +
      (q.stats ? q.stats.answered + ' answered' : 'No totals') + '</small></span>' +
      metric('Completion', percent(completion(q))) + metric('Balance / 100', q.stats?.balance ?? '—') +
      '</summary>' + details(q);
    const form = node.querySelector('form'), button = form.querySelector('button');
    const active = () => form.elements.active.value === 'yes';
    const sequence = () => form.elements.sequence.value === '' ? null : form.elements.sequence.valueAsNumber;
    form.oninput = () => { button.disabled = active() === q.active && sequence() === q.sequence; };
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving || loading || button.disabled) return;
      const change = {action:'question_update', id:q.id, version:q.version, active:active(), sequence:sequence()};
      if (!confirm('Save “' + q.prompt + '” as ' + (change.active ? 'active' : 'inactive') +
        ' with sequence ' + (change.sequence ?? 'unset') + '? This affects future delivery.')) return;
      const token = generation;
      saving = true;
      el('Export').disabled = true;
      button.disabled = el('Refresh').disabled = true;
      try {
        const saved = await call(change);
        if (token !== generation) return;
        if (!saved.ok) throw new Error('Could not confirm the update. Refresh to check.');
        saving = false;
        await load('Saved settings for “' + q.prompt + '”.');
      } catch (err) {
        if (token !== generation) return;
        saving = false;
        el('Export').disabled = !filtered.length;
        button.disabled = el('Refresh').disabled = false;
        form.querySelector('[role=status]').textContent = err.message;
      }
    };
    return node;
  }
  function render() {
    if (!report) return;
    const all = report.questions;
    const search = el('Search').value.trim().toLowerCase().split(/\s+/);
    const type = el('Type').value, audience = el('Audience').value;
    const show = matching[el('Show').value], sort = order[el('Sort').value];
    const results = all.filter(q => {
      if ((type && q.type !== type) || (audience && !q.audience.includes(audience)) || (show && !show(q))) return false;
      const text = [q.prompt, q.id, q.axis, q.prerequisite, q.role, ...q.flags, ...q.audience,
        ...q.options.map(o => o.text)].join(' ').toLowerCase();
      return search.every(word => text.includes(word));
    }).sort((a,b) => sort(a) - sort(b) || a.prompt.localeCompare(b.prompt));
    filtered = results;
    el('Export').disabled = saving || !results.length;
    const pages = Math.ceil(results.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    el('Count').textContent = results.length + ' of ' + all.length + ' questions';
    el('Rows').replaceChildren(...results.slice(page * pageSize, (page+1)*pageSize).map(item));
    if (!results.length) el('Rows').textContent = 'No matching questions. Try clearing filters.';
    el('Pager').classList.toggle('hidden', pages < 2);
    el('Page').textContent = (page+1) + ' / ' + pages;
    el('Prev').disabled = !page;
    el('Next').disabled = page+1 >= pages;
  }
  async function load(message = '') {
    if (loading || saving) return;
    const token = ++generation;
    el('Export').disabled = true;
    loading = el('Refresh').disabled = true;
    el('Body').classList.add('hidden');
    notice('Checking the catalog and current assignments…');
    try {
      const result = await call({action:'question_report'});
      if (token !== generation) return;
      if (!Array.isArray(result.questions)) throw new Error('Question report unavailable.');
      report = result;
      const all = report.questions;
      choices('Type','All types',all.map(q => q.type));
      choices('Audience','All audiences',all.flatMap(q => q.audience));
      el('Totals').innerHTML = [['In catalog',all.length],['Active',all.filter(matching.active).length],
        ['Measured splits', report.truncated ? '—' : all.filter(matching.ready).length],
        ['Needs review',all.filter(matching.review).length]].map(([title,value]) =>
          '<div class="tile"><div class="v">' + value + '</div><div class="l">' + title + '</div></div>').join('');
      render();
      el('Body').classList.remove('hidden');
      notice(message + (report.truncated ? ' Queue scan limit reached. Showing catalog checks only.' : ''),report.truncated);
    } catch (err) {
      if (token === generation) { report = null; notice(message + ' Refresh failed. ' + err.message,true); }
    } finally {
      if (token === generation) loading = el('Refresh').disabled = false;
    }
  }
  el('Export').onclick = () => {
    if (!report || !filtered.length || saving || loading) return;
    // Export the filtered result across every page, without edit versions.
    const data = {
      source:'Current queue assignments by content template',
      generatedAt:report.generatedAt, catalogOnly:report.truncated,
      minimumRespondents:report.minPeople,
      questions:filtered.map(({version, canActivate, ...row}) => row)
    };
    const file = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'iperspective-questions-' + new Date().toISOString().slice(0,10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  el('Refresh').onclick = () => load();
  el('Filters').onsubmit = e => e.preventDefault();
  el('Filters').oninput = () => { page=0; render(); };
  el('Clear').onclick = () => { el('Filters').reset(); page=0; render(); };
  for (const [name, step] of [['Prev',-1],['Next',1]]) el(name).onclick = () => {
    page += step; render(); el('Count').scrollIntoView({block:'start'});
  };
  return {
    open() { if (!report) load(); },
    reset() {
      generation++;
      loading = saving = el('Refresh').disabled = false;
      report = null;
      filtered = [];
      el('Export').disabled = true;
      page = 0;
      el('Filters').reset();
      for (const id of ['Rows','Totals','Type','Audience','Count','Page']) el(id).replaceChildren();
      el('Body').classList.add('hidden');
      notice('');
    }
  };
};
