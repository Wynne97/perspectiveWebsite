// Today: which question runs each day, and what questions and crews are.
// Loads and saves through admin_plans (today_load, today_save). The rules for
// what fits are repeated here so they show while you type. The server checks
// again (functions/today_plan.py).
window.todayPanel = (auth, url, esc) => {
  const $ = (id) => document.getElementById(id);
  const body = $('todayBody'), notice = $('todayNotice'), saveButton = $('todaySave'), undo = $('todayUndo');
  const KINDS = {
    weigh: ['Weigh it', 'Find what you agree on', '#89cff0'],
    stand: ['Take a stand', 'Hear the other side', '#ffe08a'],
    rank: ['Rank it', 'Learn what people love', '#ffc2a6'],
    back: ['Look back', 'Learn from someone', '#cfe8c9'],
    ahead: ['Look ahead', 'Do something together', '#d9d2f0'],
  };
  const TABS = { days: 'Calendar', questions: 'Questions', steps: 'Five days', crews: 'Crews' };
  const DAYS_SHOWN = 14;
  let data = null, plan = null, saved = '', tab = 'days', openId = null, busy = false, generation = 0;

  const dirty = () => !!plan && JSON.stringify(plan) !== saved;
  const tidy = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const shown = (q) => tidy(q.short) || tidy(q.text);
  const ordinal = (day) => Date.parse(day + 'T00:00:00Z') / 86400000 + 719163;
  const after = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const pretty = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

  function missing(q) {
    if (!data.limits.plays.includes(q.kind)) return ["The app can't run this kind yet"];
    const out = [], text = shown(q), answers = q.answers.map(tidy).filter(Boolean);
    if (text.length > data.limits.text) out.push(`Short version is ${text.length} characters, ${data.limits.text} fit`);
    if (answers.length !== 3) out.push('Needs three answers');
    for (const a of answers) if (a.length > data.limits.answer) out.push(`"${a}" is ${a.length} characters, ${data.limits.answer} fit`);
    return out;
  }
  const ready = () => plan.questions.filter((q) => q.on && !missing(q).length);
  const next = (day, rows) => rows.length ? rows[ordinal(day) % rows.length] : null;
  const state = (q) => {
    const why = missing(q);
    if (why.length) return ['no', data.limits.plays.includes(q.kind) ? "Doesn't fit yet" : 'Not in the app yet'];
    return q.on ? ['yes', 'On'] : ['off', 'Off'];
  };

  function phone(q) {
    const a = q.answers.map(tidy).filter(Boolean).slice(0, 3);
    return `<div class="tdPiece" style="background:${KINDS[q.kind][2]}"><strong>${esc(shown(q) || 'Your question')}</strong>
      <span>Settle it by 9 PM</span><div>${[0, 1, 2].map((i) => `<b>${esc(a[i] || '')}</b>`).join('')}</div></div>`;
  }

  function days() {
    const rows = ready();
    const top = data.out
      ? `<div class="card"><p class="kicker">Out now</p><h3>${esc(data.out)}</h3><p class="sub">Somebody already opened Today, so changes start tomorrow.</p></div>`
      : '';
    const empty = rows.length ? '' : `<div class="note warn">Nothing is switched on, so the app uses its old built-in questions (shoes at the door, last slice). Switch some on under Questions.</div>`;
    const list = Array.from({ length: DAYS_SHOWN }, (_, n) => after(data.today, n)).map((day, n) => {
      const pinned = rows.find((q) => q.id === plan.days[day]), auto = next(day, rows), q = pinned || auto;
      const locked = n === 0 && !!data.out;
      return `<div class="tdDay"><div><strong>${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : esc(pretty(day))}</strong>
        <small>${locked ? 'Already out' : pinned ? 'You chose this' : q ? 'Next in the list' : 'Built-in question'}</small></div>
        <label><span class="tdHide">Question for ${esc(pretty(day))}</span><select data-day="${day}" ${locked || !rows.length ? 'disabled' : ''}>
          ${locked ? `<option>${esc(data.out)}</option>` : `<option value="">${auto ? 'Next in the list: ' + esc(shown(auto)) : 'Built-in question'}</option>
          ${rows.map((x) => `<option value="${esc(x.id)}" ${pinned === x ? 'selected' : ''}>${esc(x.community)}: ${esc(shown(x))}</option>`).join('')}`}
        </select></label></div>`;
    }).join('');
    return `${top}${empty}<div class="card"><h3>Next two weeks</h3>
      <p class="sub">One question a day for everyone in the test group. It opens at midnight and closes at 9 PM, New York time.</p>${list}</div>`;
  }

  function question(q) {
    const [cls, label] = state(q), open = openId === q.id, why = missing(q);
    const head = `<div class="tdHead"><label class="tdSwitch"><input type="checkbox" data-on="${esc(q.id)}" ${q.on && !why.length ? 'checked' : ''} ${why.length ? 'disabled' : ''}>
        <span class="tdHide">Run "${esc(q.text)}" on Today</span></label>
      <button type="button" class="tdOpen" data-open="${esc(q.id)}" aria-expanded="${open}">
        <span><small>${esc(q.community)}</small><strong>${esc(q.text || 'New question')}</strong></span><em class="td-${cls}">${label}</em></button></div>`;
    if (!open) return `<div class="tdItem">${head}</div>`;
    return `<div class="tdItem open">${head}<div class="tdEdit" data-id="${esc(q.id)}">
      <div class="tdFields">
        <label>Question<input data-f="text" maxlength="120" value="${esc(q.text)}"></label>
        <label><span>Short version for Today <i data-count="short"></i></span><input data-f="short" maxlength="60" value="${esc(q.short)}" placeholder="Leave empty if the question fits"></label>
        <div class="tdTwo"><label>Community<input data-f="community" maxlength="40" list="todayCommunities" value="${esc(q.community)}"></label>
          <label>Kind<select data-f="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === q.kind ? 'selected' : ''}>${v[0]}: ${v[1].toLowerCase()}</option>`).join('')}</select></label></div>
        <fieldset><legend>Answers</legend>${q.answers.map((a, i) => `<div class="tdAnswer"><input data-a="${i}" maxlength="40" aria-label="Answer ${i + 1}" value="${esc(a)}">
          <button type="button" class="icon" data-drop="${i}" aria-label="Remove answer ${i + 1}">×</button></div>`).join('')}
          ${q.answers.length < 10 ? '<button type="button" class="btn ghost" data-add>Add an answer</button>' : ''}</fieldset>
        <label>What it could lead to<input data-f="leads" maxlength="120" value="${esc(q.leads)}"></label>
      </div>
      <div class="tdSide"><p class="kicker">On the phone</p><div data-phone>${phone(q)}</div><div data-why></div>
        <button type="button" class="btn danger" data-delete>Delete question</button></div></div></div>`;
  }

  function questions() {
    const fit = plan.questions.filter((q) => !q.on && !missing(q).length).length;
    return `<div class="row"><p class="grow tdCount"><strong>${ready().length}</strong> on, ${plan.questions.length} written</p>
        ${fit ? `<button type="button" class="btn ghost" data-all>Switch on the ${fit} that fit</button>` : ''}
        <button type="button" class="btn primary" data-new>New question</button></div>
      ${Object.entries(KINDS).map(([k, v]) => {
        const rows = plan.questions.filter((q) => q.kind === k);
        return `<div class="card"><h3><i class="tdDot" style="background:${v[2]}"></i>${v[0]}</h3><p class="sub">${v[1]}</p>${rows.map(question).join('') || '<div class="empty">None yet.</div>'}</div>`;
      }).join('')}
      <datalist id="todayCommunities">${[...new Set(plan.questions.map((q) => q.community))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
  }

  // Tall enough to read all of it, also on a phone.
  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  const later = '<div class="note warn">This is the plan, not live yet. The app runs a question for one day until the longer version is built. What you save here is what it will use.</div>';
  const steps = () => later + Object.entries(KINDS).map(([k, v]) => `<div class="card"><h3><i class="tdDot" style="background:${v[2]}"></i>${v[0]}</h3><p class="sub">${v[1]}</p>
    ${plan.steps[k].map((t, i) => `<label class="tdLine"><b>Day ${i + 1}</b><textarea data-step="${k}" data-i="${i}" maxlength="200" rows="1">${esc(t)}</textarea></label>`).join('')}</div>`).join('');
  const crews = () => '<div class="note warn">This is the plan, not live yet. Crews in the app today last one week and have no purpose. What you save here is what the new ones will use.</div>' +
    plan.crews.map((c, n) => `<div class="card" data-crew="${n}"><div class="tdTwo"><label>Crew<input data-c="name" maxlength="40" value="${esc(c.name)}"></label>
      <label>What it is<input data-c="line" maxlength="120" value="${esc(c.line)}"></label></div>
      ${c.days.map((d, i) => `<div class="tdLine crew"><input class="tdNum" data-cd="day" data-i="${i}" maxlength="12" aria-label="Day" value="${esc(d.day)}">
        <textarea data-cd="text" data-i="${i}" maxlength="200" rows="1" aria-label="What happens">${esc(d.text)}</textarea>
        <button type="button" class="icon" data-cut="${i}" aria-label="Remove day ${esc(d.day)}">×</button></div>`).join('')}
      ${c.days.length < 21 ? '<button type="button" class="btn ghost" data-day-add>Add a day</button>' : ''}</div>`).join('');

  function status() {
    const on = dirty();
    saveButton.disabled = busy || !on;
    undo.disabled = busy || !on;
    $('todayUnsaved').textContent = on ? 'Not saved yet' : '';
  }
  function live(q) {
    const box = body.querySelector('.tdEdit');
    if (!box) return;
    const text = shown(q), why = missing(q), [cls, label] = state(q), item = box.closest('.tdItem');
    box.querySelector('[data-count]').textContent = `${text.length} of ${data.limits.text}`;
    box.querySelector('[data-phone]').innerHTML = phone(q);
    box.querySelector('[data-why]').innerHTML = why.length ? `<ul class="tdWhy">${why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '<p class="sub">Fits on Today.</p>';
    const chip = item.querySelector('.tdOpen em'), box2 = item.querySelector('[data-on]');
    chip.className = 'td-' + cls;
    chip.textContent = label;
    box2.disabled = !!why.length;
    box2.checked = q.on && !why.length;
    item.querySelector('.tdOpen strong').textContent = q.text || 'New question';
    item.querySelector('.tdOpen small').textContent = q.community;
  }
  function render() {
    if (!plan) return;
    $('todayTabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button type="button" class="chip ${k === tab ? 'on' : ''}" aria-pressed="${k === tab}" data-tab="${k}">${t}</button>`).join('');
    body.innerHTML = { days, questions, steps, crews }[tab]();
    body.querySelectorAll('textarea').forEach(grow);
    const q = plan.questions.find((x) => x.id === openId);
    if (tab === 'questions' && q) live(q);
    status();
  }
  function say(text, kind) {
    notice.className = text ? 'note ' + (kind || 'ok') : '';
    notice.textContent = text;
  }

  const current = () => plan.questions.find((q) => q.id === openId);
  body.addEventListener('input', (e) => {
    const t = e.target, d = t.dataset, q = current();
    if (d.f && q) { q[d.f] = t.value; if (d.f !== 'kind') live(q); }
    else if (d.a !== undefined && q) { q.answers[+d.a] = t.value; live(q); }
    else if (d.step) plan.steps[d.step][+d.i] = t.value;
    else if (d.c || d.cd) {
      const c = plan.crews[+t.closest('[data-crew]').dataset.crew];
      if (d.c) c[d.c] = t.value; else c.days[+d.i][d.cd] = t.value;
    }
    if (t.tagName === 'TEXTAREA') grow(t);
    say('');
    status();
  });
  body.addEventListener('change', (e) => {
    const d = e.target.dataset;
    if (d.day !== undefined && e.target.tagName === 'SELECT') {
      if (e.target.value) plan.days[d.day] = e.target.value; else delete plan.days[d.day];
      render();
    } else if (d.on) { plan.questions.find((q) => q.id === d.on).on = e.target.checked; render(); }
    else if (d.f === 'kind') render();
  });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, q = current();
    if (d.open) { openId = openId === d.open ? null : d.open; render(); body.querySelector(`[data-open="${CSS.escape(d.open)}"]`)?.focus(); return; }
    if ('all' in d) plan.questions.forEach((x) => { if (!missing(x).length) x.on = true; });
    else if ('new' in d) {
      const id = 'q-' + Date.now().toString(36);
      plan.questions.unshift({ id, kind: 'weigh', community: 'Queens', text: '', short: '', answers: ['', '', ''], leads: '', on: false });
      openId = id;
      render();
      body.querySelector('[data-f=text]').focus();
      return;
    } else if ('add' in d) q.answers.push('');
    else if (d.drop) q.answers.splice(+d.drop, 1);
    else if ('delete' in d) {
      if (!confirm(`Delete "${q.text || 'this question'}"? It goes away when you save.`)) return;
      plan.questions = plan.questions.filter((x) => x !== q);
      for (const day of Object.keys(plan.days)) if (plan.days[day] === q.id) delete plan.days[day];
      openId = null;
    } else if ('dayAdd' in d) plan.crews[+b.closest('[data-crew]').dataset.crew].days.push({ day: '', text: '' });
    else if (d.cut) plan.crews[+b.closest('[data-crew]').dataset.crew].days.splice(+d.cut, 1);
    else return;
    say('');
    render();
  });
  $('todayTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) { tab = b.dataset.tab; render(); }
  });

  async function call(sent) {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(sent) });
    let out = {};
    try { out = await res.json(); } catch (_) {}
    if (!res.ok) {
      const old = String(out.error || '').startsWith('unknown action');
      throw new Error(old ? 'The server needs an update first: deploy admin_plans and today_things.' : (out.errors || [out.error || res.statusText]).join(' '));
    }
    return out;
  }
  function take(out) {
    data = out;
    plan = JSON.parse(JSON.stringify(out.plan));
    saved = JSON.stringify(plan);
    if (!current()) openId = null;
  }
  async function run(sent, done) {
    if (busy) return;
    const turn = generation;
    busy = true;
    body.inert = true;
    status();
    say(sent.action === 'today_save' ? 'Saving…' : 'Loading…');
    try {
      const out = await call(sent);
      if (turn !== generation) return;
      take(out);
      say(done);
    } catch (e) {
      if (turn === generation) say(e.message, 'err');
    } finally {
      if (turn === generation) { busy = false; body.inert = false; render(); status(); }
    }
  }
  saveButton.onclick = () => {
    // Empty boxes are left out, so a spare answer never blocks a save.
    const sent = JSON.parse(JSON.stringify(plan));
    for (const q of sent.questions) q.answers = q.answers.filter((a) => tidy(a));
    for (const c of sent.crews) c.days = c.days.filter((d) => tidy(d.day) || tidy(d.text));
    run({ action: 'today_save', plan: sent, revision: data.revision }, 'Saved. The app uses it the next time a new day opens.');
  };
  undo.onclick = () => { if (confirm('Go back to what was last saved?')) { plan = JSON.parse(saved); say(''); render(); } };
  window.addEventListener('resize', () => body.querySelectorAll('textarea').forEach(grow));
  window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

  return {
    open() { if (!data) run({ action: 'today_load' }, ''); },
    reset() {
      generation++;
      data = plan = openId = null;
      saved = '';
      tab = 'days';
      busy = false;
      body.inert = false;
      body.replaceChildren();
      $('todayTabs').replaceChildren();
      say('');
      status();
    },
  };
};
