(() => {
  firebase.initializeApp(FIREBASE_CONFIG);
  const auth = firebase.auth(), $ = id => document.getElementById(id);
  let directory = [], selected, active;
  const values = id => Object.fromEntries(new FormData($(id)));
  function message(text, error = false) {
    $('message').hidden = !text;
    $('message').className = error ? 'error' : '';
    $('message').textContent = text;
  }
  async function run(fn) {
    message('');
    try { await fn(); } catch (e) { message(e.message, true); }
  }
  function entry(parent, text) {
    const div = document.createElement('div');
    div.className = 'entry';
    div.textContent = text;
    div.append(document.createElement('br'));
    $(parent).append(div);
    return div;
  }
  function button(row, title, fn) {
    const btn = document.createElement('button');
    btn.textContent = title;
    btn.onclick = () => run(fn);
    row.append(btn);
  }
  function matches() {
    $('matches').replaceChildren();
    const term = $('search').value.trim().toLowerCase();
    if (!term) return;
    const hits = directory.filter(d => (d.organizationName + ' ' + d.city).toLowerCase().includes(term));
    if (!hits.length) $('matches').textContent = 'No matching locations. Check the name and city.';
    for (const org of hits.slice(0, 20)) {
      const row = entry('matches', org.organizationName + ' · ' + org.city);
      if (!org.claimAvailable) row.append('Already represented');
      else button(row, 'Select location', () => {
        selected = org.id;
        $('selected').textContent = org.organizationName + ' · ' + org.city;
        $('request').hidden = false;
        $('request').elements.role.focus();
      });
    }
  }
  async function manage(id) {
    const org = await locationApi('profile', {id});
    if (org.members == null) throw Error('Refresh your membership status.');
    active = id;
    $('workspace').hidden = false;
    $('city').textContent = org.city;
    $('name').textContent = org.organizationName;
    $('total').textContent = org.members >= 5 ? org.members + ' members' : 'Fewer than five members';
    $('about').elements.description.value = org.description;
    $('updates').replaceChildren();
    for (const item of org.updates) entry('updates', item.kind + ' · ' + item.date + ' — ' + item.message);
    $('poll').hidden = org.members < 20;
    const q = org.question;
    $('results').textContent = org.members < 20 ? 'Polls unlock at 20 members.' : !q ?
      'Ask one question at a time. Results appear after five responses.' :
      q.prompt + ' · ' + (q.counts ? q.options.map((v, i) => v + ' (' + q.counts[i] + ')').join(', ') : 'Waiting for five responses.');
    $('workspace').scrollIntoView({behavior:'smooth'});
  }
  async function load() {
    const user = auth.currentUser;
    if (!user) return;
    $('verify').hidden = user.emailVerified;
    $('workspace').hidden = true;
    const [claims, snapshot] = await Promise.all([
      locationApi('claims'), firebase.firestore().collection('organizationDirectory').get()
    ]);
    if (user.uid !== auth.currentUser?.uid) return;
    directory = snapshot.docs.map(d => ({...d.data(), id:d.id}));
    matches();
    $('requests').replaceChildren();
    if (!claims.items.length) $('requests').textContent = 'No claims yet. Find your location below.';
    for (const org of claims.items) {
      const status = org.manager ? 'Active' : ({pending:'Under review', verified:'Verified', declined:'Declined'})[org.status];
      const row = entry('requests', org.organizationName + ' · ' + org.city + ' · ' + status);
      if (org.manager) button(row, 'Manage location', () => manage(org.id));
      if (org.status === 'verified') button(row, org.manager ? 'Billing and cancellation' : 'Subscription · $99.99/year', async () => {
        const result = await locationApi('billing', {id:org.id});
        window.location.assign(result.url);
      });
    }
    if (location.search.includes('checkout=return')) {
      message('Checkout returned. Refresh your status if confirmation is still pending.');
      history.replaceState(null, '', location.pathname);
    }
  }
  auth.onAuthStateChanged(user => {
    selected = active = null;
    directory = [];
    for (const form of document.forms) form.reset();
    for (const id of ['workspace','request']) $(id).hidden = true;
    for (const id of ['requests','matches','updates']) $(id).replaceChildren();
    $('account').hidden = !!user;
    $('desk').hidden = $('signout').hidden = !user;
    $('who').textContent = user?.email || '';
    run(load);
  });
  $('credentials').onsubmit = e => {
    e.preventDefault();
    const {email,password} = values('credentials');
    run(async () => {
      if (e.submitter?.value === 'create') {
        const cred = await auth.createUserWithEmailAndPassword(email.trim(), password);
        await cred.user.sendEmailVerification();
        message('Check your inbox to verify your email.');
      } else await auth.signInWithEmailAndPassword(email.trim(), password);
    });
  };
  $('resetPassword').onclick = () => run(async () => {
    await auth.sendPasswordResetEmail(values('credentials').email.trim());
    message('Check your email for a reset link.');
  });
  $('signout').onclick = () => auth.signOut();
  $('send').onclick = () => run(async () => {
    await auth.currentUser.sendEmailVerification();
    message('Verification email sent.');
  });
  $('refresh').onclick = () => run(async () => {
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await load();
  });
  $('postKind').onchange = () => { $('goalLabel').hidden = $('postKind').value !== 'Challenge'; };
  $('photo').onsubmit = e => {
    e.preventDefault();
    const id = active;
    run(async () => {
      const image = await coverData($('image').files[0]);
      await locationApi('image', {id, image});
      $('photo').reset();
      message('Cover submitted. It will appear after review.');
    });
  };
  $('search').oninput = () => { $('request').hidden = true; matches(); };
  for (const [id,action] of Object.entries({request:'claim', about:'edit', post:'update', poll:'poll'})) {
    $(id).onsubmit = e => {
      e.preventDefault();
      const orgId = id === 'request' ? selected : active;
      if (id === 'poll' && !confirm('Replace the current member question?')) return;
      run(async () => {
        const btn = $(id).querySelector('button');
        btn.disabled = true;
        try {
          await locationApi(action, {...values(id), id:orgId});
          $(id).reset();
          $('postKind').onchange();
          if (action === 'claim') {
            $('request').hidden = true;
            await load();
            message('Request received. We’ll review your affiliation.');
          } else {
            await manage(orgId);
            message('Published to your members.');
          }
        } finally { btn.disabled = false; }
      });
    };
  }
})();
