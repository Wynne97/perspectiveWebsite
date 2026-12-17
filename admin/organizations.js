window.orgEditor = (() => {
  const $ = id => document.getElementById(id);
  const form = $('orgForm'), fields = form.elements;
  let data, selected, dirty, busy, generation = 0;
  const state = item => !item?.listed ? (item?.publishedKey ? 'Unlisted' : 'Draft')
    : item.changed ? 'Listed · draft changes' : 'Listed';
  const notice = (text, error = false) => {
    $('orgNotice').className = text ? 'note ' + (error ? 'err' : 'ok') : '';
    $('orgNotice').textContent = text;
  };
  function renderList() {
    const list = $('orgList'), q = $('orgFilter').value.trim().toLowerCase();
    list.replaceChildren();
    for (const item of data.items) {
      if (!(item.organizationName + ' ' + item.city).toLowerCase().includes(q)) continue;
      const button = document.createElement('button'), detail = document.createElement('small');
      button.textContent = item.organizationName;
      button.setAttribute('aria-current', String(item.id === selected?.id));
      detail.textContent = item.city + ' · ' + state(item);
      button.append(detail);
      button.onclick = () => { if (canSwitch()) edit(item); };
      list.append(button);
    }
    if (!list.children.length) list.textContent = q ? 'No matches.' : 'Create your first location.';
  }
  const canSwitch = () => !busy && (!dirty || confirm('Discard unsaved edits?'));
  function preview() {
    const city = fields.city.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const picks = [city && 'cities/' + city, fields.kind.value === 'gym' && 'interests/fitness'];
    const paths = fields.communityPaths.value.split(',').map(path => path.trim()).filter(Boolean);
    $('orgSuggestions').replaceChildren(...picks.filter(path => path && !paths.includes(path)).map(path => {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'btn ghost';
      add.textContent = '+ ' + path;
      add.onclick = () => {
        fields.communityPaths.value = [...paths, path].join(', ');
        form.oninput();
      };
      return add;
    }));
    $('orgPreviewName').textContent = fields.organizationName.value || 'Organization name';
    $('orgPlace').textContent = [fields.kind.selectedOptions[0]?.text, fields.city.value].filter(Boolean).join(' · ');
    $('orgAbout').textContent = fields.description.value;
    $('orgTopics').textContent = new FormData(form).getAll('subjectIds').join(' · ');
    $('orgState').textContent = dirty ? 'Unsaved edits' : state(selected);
    $('sendCover').disabled = !selected?.listed;
    $('orgPublish').disabled = dirty || !selected || (selected.listed && !selected.changed);
    $('orgUnlist').disabled = dirty || !selected?.listed;
  }
  function topics(values) {
    for (const box of form.querySelectorAll('[name=subjectIds]')) box.checked = values.includes(box.value);
  }
  function edit(item) {
    selected = item;
    dirty = false;
    notice('');
    form.reset();
    $('orgTitle').textContent = item ? 'Edit location' : 'New location';
    for (const key of ['organizationName', 'kind', 'city', 'description', 'address']) {
      if (item) fields[key].value = item[key];
    }
    fields.communityPaths.value = item?.communityPaths.join(', ') || '';
    topics(item?.subjectIds || data.templates[fields.kind.value][2]);
    preview();
    renderList();
  }
  function populate(result) {
    data = result;
    fields.kind.replaceChildren(...Object.entries(data.templates).map(([key, t]) => new Option(t[0], key)));
    $('orgSubjects').replaceChildren(...data.subjects.map(value => {
      const label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox';
      box.name = 'subjectIds';
      box.value = value;
      label.append(box, ' ' + value);
      return label;
    }));
    edit(data.items.find(x => x.id === selected?.id) || data.items[0]);
  }
  async function send(action, extra = {}) {
    if (busy) return;
    const session = generation;
    busy = true;
    $('orgFields').disabled = true;
    notice(action === 'list' ? 'Loading locations…' : 'Saving…');
    try {
      const token = await firebase.auth().currentUser.getIdToken();
      if (session !== generation) return;
      const response = await fetch(window.ADMIN_CONFIG.organizationsUrl, {
        method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
        body: JSON.stringify({action, id: selected?.id, revision: selected?.revision || 0, ...extra})
      });
      const result = await response.json();
      if (session !== generation) return;
      if (!response.ok) throw Error(result.error || 'Could not save.');
      $('orgFields').disabled = false;
      if (action === 'list') return populate(result);
      data.items = [result, ...data.items.filter(x => x.id !== result.id)];
      edit(result);
      notice({save:'Draft saved. Publish to update the directory.', publish:'Published to the directory.',
        unlist:'Removed from search. Existing membership is unchanged.'}[action]);
    } catch (e) {
      if (session === generation) notice(e.message, true);
    } finally {
      if (session === generation) {
        busy = false;
        $('orgFields').disabled = !data;
      }
    }
  }
  form.oninput = e => { if (e?.target.id === 'adminCover') return; dirty = true; notice(''); preview(); };
  fields.kind.onchange = () => { topics(data.templates[fields.kind.value][2]); preview(); };
  form.onsubmit = e => {
    e.preventDefault();
    const values = new FormData(form);
    send('save', {...Object.fromEntries(values), subjectIds: values.getAll('subjectIds'),
      communityPaths: fields.communityPaths.value.split(',').map(x => x.trim()).filter(Boolean)});
  };
  async function reviews() {
    const holder = $('reviewItems');
    holder.replaceChildren();
    try {
      const {items} = await window.locationApi('reviews');
      if (!items.length) holder.textContent = 'No pending requests.';
      for (const item of items) {
        const row = document.createElement('p');
        row.textContent = [item.organizationName, item.city, item.email, item.role].join(' · ');
        row.append(document.createElement('br'));
        for (const action of ['approve', 'reject']) {
          const button = document.createElement('button');
          button.className = 'btn ghost';
          button.textContent = action === 'approve' ? 'Verify representative' : 'Decline';
          button.onclick = async () => {
            if (!confirm(button.textContent + ' for ' + item.organizationName + '?')) return;
            try {
              await window.locationApi(action, {id:item.orgId, claimId:item.id});
              await reviews();
            } catch (e) { notice(e.message, true); }
          };
          row.append(button);
        }
        holder.append(row);
      }
    } catch (e) { notice(e.message, true); }
  }
  $('sendCover').onclick = async () => {
    const id = selected.id;
    if (!confirm('Replace the public cover for ' + selected.organizationName + '?')) return;
    try {
      const image = await coverData($('adminCover').files[0]);
      await locationApi('operatorImage', {id, image});
      notice('Cover updated.');
    } catch (e) { notice(e.message, true); }
  };
  $('imageLoad').onclick = async () => {
    const holder = $('imageItems');
    holder.replaceChildren();
    try {
      const {items} = await locationApi('images');
      if (!items.length) holder.textContent = 'No photos awaiting review.';
      for (const item of items) {
        const row = document.createElement('div');
        const img = document.createElement('img');
        img.src = 'data:image/jpeg;base64,' + item.image;
        img.style.maxWidth = '100%';
        img.alt = item.organizationName;
        row.append(img, document.createElement('br'), item.organizationName);
        for (const action of ['acceptImage', 'removeImage']) {
          const btn = document.createElement('button');
          btn.className = 'btn ghost';
          btn.textContent = action === 'acceptImage' ? 'Publish' : 'Decline';
          btn.onclick = async () => {
            try { await locationApi(action, {id:item.id, version:item.version}); row.remove(); }
            catch (e) { notice(e.message, true); }
          };
          row.append(btn);
        }
        holder.append(row);
      }
    } catch (e) { notice(e.message, true); }
  };
  $('reviewLoad').onclick = reviews;
  $('orgFilter').oninput = () => { if (data) renderList(); };
  $('orgNew').onclick = () => { if (data && canSwitch()) edit(); };
  $('orgRefresh').onclick = () => { if (canSwitch()) send('list'); };
  $('orgPublish').onclick = () => { if (confirm('Publish this saved profile to the directory?')) send('publish'); };
  $('orgUnlist').onclick = () => { if (confirm('Hide this location from search?')) send('unlist'); };
  return {
    open() { if (!data) send('list'); },
    reset() {
      generation++;
      busy = dirty = false;
      data = selected = null;
      form.reset();
      $('orgFields').disabled = true;
      $('orgFilter').value = '';
      $('orgList').replaceChildren();
      $('reviewItems').replaceChildren();
      $('imageItems').replaceChildren();
      preview();
      notice('');
    }
  };
})();
