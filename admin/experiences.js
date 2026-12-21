window.experiencePanel = (auth, url, esc) => {
  const body=document.getElementById('pilotBody'), notice=document.getElementById('pilotNotice');
  const refresh=document.getElementById('pilotRefresh');
  let generation=0, loaded=false;
  function render({config:c,stats:s}) {
    const draft=c.status==='draft', live=c.status==='live';
    const metrics=[
      ['Introductions','matches','Two eligible members matched on a resolution'],
      ['Mutual reveals','reveals','Both answered the opening question'],
      ['Two-way chats','conversations','Both wrote at least one chat message'],
      ['Partner commitments','partners','Both opted into check-ins'],
      ['Repeat check-ins','repeats','Both answered another prompt'],
      ['Returned within 7 days','withinWeek','Both checked in within a week of the first reveal']
    ];
    body.innerHTML=`
      <div class="reviewGrid"><article class="card">
        <p class="kicker">Hypothesis</p><h3>Will two people who share a goal come back for each other?</h3>
        <p>Adults choose a resolution and an obstacle. Only a shared resolution creates an introduction. Each person replies privately before both replies and obstacles appear.</p>
        <p><strong>${esc(c.status.toUpperCase())}</strong> · ${s.joined||0} joined · ${s.waiting||0} ${c.status==='ended'?'unmatched at close':'waiting'}</p>
        ${c.end?'<small>Ends '+esc(new Date(c.end).toLocaleString())+' · Pausing does not extend the end date.</small>':''}
      </article>
      <form class="card" id="pilotForm">
        <label>Opening question<input required name="prompt" minlength="8" maxlength="160" value="${esc(c.prompt)}" ${draft?'':'disabled'}></label>
        <div class="row">${[['interval','Days between check-ins',[1,2,3]],['duration','Campaign length',[14,30]]].map(([key,label,values])=>`
          <label>${label}<select name="${key}" ${draft?'':'disabled'}>${values.map(n=>`<option value="${n}" ${c[key]===n?'selected':''}>${n} day${n===1?'':'s'}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="row">${draft?'<button class="btn ghost" value="draft">Save draft</button>':''}
        ${c.status==='ended'?'Campaign finished':`<button class="btn primary" value="${live?'paused':'live'}">${draft?'Launch pilot':live?'Pause pilot':'Resume pilot'}</button>`}</div>
      </form></div>
      <h3>Outcomes by pair</h3>
      <div class="metricGrid">${metrics.map(([label,key,hint])=>`
        <article class="card metric"><h3>${label}</h3><strong>${s[key]||0}</strong>
        ${key!=='matches'&&s.matches?` · ${Math.round(100*(s[key]||0)/s.matches)}%` : ''}
        <p>${hint}</p></article>`).join('')}</div>
      <p>Shares use all introductions, including recent pairs who have had less time to return. A member can appear in more than one introduction. No answers or names appear here.</p>`;
    const form=document.getElementById('pilotForm');
    form.onsubmit=e=>{
      e.preventDefault();
      const status=e.submitter?.value;
      if(!status)return;
      if(status!=='draft'&&!confirm(status==='paused'?'Pause matching and room access for all members?':
        draft?'Start matching eligible adults now? The prompt and schedule will lock.':'Reopen the pilot for members?'))return;
      load({op:'configure',status,version:c.version,prompt:form.elements.prompt.value,
        interval:Number(form.elements.interval.value),duration:Number(form.elements.duration.value)});
    };
  }
  async function load(data={op:'review'}){
    if(refresh.disabled)return;
    const id=++generation;
    refresh.disabled=body.inert=true;
    notice.textContent='Checking pilot status…';
    try {
      if(!url)throw Error('Refresh the admin configuration.');
      const token=await auth.currentUser.getIdToken();
      if(id!==generation)return;
      const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data})});
      const response=await res.json();
      if(id!==generation)return;
      if(!res.ok||!response.result)throw Error(response.error?.message||'Refresh to check pilot status.');
      render(response.result);
      loaded=true;
      notice.textContent=data.op==='configure'?'Campaign updated.':'';
    } catch(e){
      if(id!==generation)return;
      if(!loaded){
        body.innerHTML=`<article class="card"><p class="kicker">Pilot plan · Preview only</p>
          <h3>Can a shared resolution turn into a second conversation?</h3>
          <p>Two adults choose the same goal → Both answer → Replies are revealed → Both opt in → A second check-in opens.</p>
          <p>The pilot measures mutual answers, two-way chat and the number of pairs who check in again within a week. Try the preview above with a sample partner.</p>
        </article>`;
      }
      notice.textContent=e instanceof TypeError||e instanceof SyntaxError?
        'Live status unavailable. Check the shared_goals deployment and refresh.':e.message;
    } finally {
      if(id===generation)refresh.disabled=body.inert=false;
    }
  }
  refresh.onclick=()=>load();
  return {open(){if(!loaded)load();},reset(){generation++;loaded=false;refresh.disabled=body.inert=false;body.replaceChildren();notice.textContent='';}};
};
