window.circlePanelController = (auth, url, esc) => {
  const byId = id => document.getElementById(id);
  const body = byId('circleBody'), notice = byId('circleNotice'), refresh = byId('circleRefresh');
  let loaded = false, generation = 0;
  const sample = {
    status:'preview', question:'What’s your New Year’s resolution?',
    choices:['Get fitter','Save money','Meet new people','Travel more','Learn a skill','Improve my wellbeing','Eat healthier','Grow my career'],
    minimum:3, capacity:5, days:7, chat:false
  };
  const measures = [
    ['Entries','entries','Includes repeat joins and people waiting'],
    ['Circles started','circles','Reached the minimum at least once'],
    ['Mutual connections','mutual','Both chose each other in a circle'],
    ['Daily answers','votes','Common Ground replies'],
    ['Predictions','predictions','Read the Room guesses'],
    ['Authors guessed','guesses','Guess Who attempts']
  ];
  function render({config:c,stats}) {
    const draft=c.status==='draft', preview=c.status==='preview', live=c.status==='live';
    const number=(key,label,max=5)=>`<label>${label}<input type="number" name="${key}" required min="${max===5?3:1}" max="${max}" value="${Number(c[key])}"></label>`;
    body.innerHTML=`
      <div class="reviewGrid">
        <form id="circleForm" class="card">
          <p class="kicker">${esc(c.status)} · Matching by shared answer</p>
          <fieldset ${draft||preview?'':'disabled'}>
            <label>Opening question<input name="question" required minlength="5" maxlength="140" value="${esc(c.question)}"></label>
            <label>Answers · one per line, 2 to 10 choices<textarea name="choices" required rows="6">${esc(c.choices.join('\n'))}</textarea></label>
            <div class="bounds">${number('minimum','Start at')}${number('capacity','Max players')}${number('days','Days',7)}</div>
            <label><input name="chat" type="checkbox" ${c.chat?'checked':''}> Allow optional group chat</label>
          </fieldset>
          <p>${draft?'Launching locks the question and rules for this pilot.':preview?'Try different settings here. Changes stay on this page.':'Pausing stops access and new entries. Existing circles still expire on schedule.'}</p>
          <div class="row">
          ${draft?'<button value="draft" class="btn ghost">Save draft</button>':''}
          ${preview?'':`<button value="${live?'paused':'live'}" class="btn primary">${draft?'Launch circles':live?'Pause circles':'Resume circles'}</button>`}
          ${c.status==='paused'?'<button class="btn ghost" value="archive">End and start a new draft</button>':''}
          </div>
        </form>
        <article class="card" id="circlePreview">
          <p class="kicker">Member preview · Sample group</p>
          <h3 id="sampleQuestion"></h3>
          <div id="sampleChoices"></div>
          <h3 id="sampleAnswer"></h3>
          <div id="sampleGroup"></div>
          <p id="sampleRule"></p>
          <ol>
            <li><b>Common Ground</b><br>When do you have the most energy?</li>
            <li><b>Read the Room</b><br>How many others picked early morning?</li>
            <li><b>Guess Who</b><br>Who wrote “I want to learn to surf”?</li>
          </ol>
          <p>Members play in any order. Only mutual choices open Messages.</p>
        </article>
      </div>
      ${preview?'':`<h3>Results since launch</h3><div class="metricGrid">${measures.map(([name,key,hint])=>`
        <article class="card metric"><h3>${name}</h3><strong>${Number(stats[key]||0)}</strong><p>${hint}</p></article>`).join('')}</div>
        <p><strong>${Number(stats.connectedSeats||0)} of ${Number(stats.entries||0)} entries</strong> made at least one mutual choice. Each new entry counts separately, including people still waiting.</p>
        <p>${Number(stats.leaves||0)} exits · ${Number(stats.messages||0)} group messages. A pair choosing each other in different circles counts once per circle. Messages may already exist.</p>`}
    `;
    const form=byId('circleForm'), f=form.elements;
    const settings=()=>({question:f.question.value.trim(), choices:f.choices.value.split('\n').map(v=>v.trim()).filter(Boolean),
      minimum:+f.minimum.value,capacity:+f.capacity.value,days:+f.days.value,chat:f.chat.checked});
    let selected=0;
    function draw(){
      const s=settings();
      f.capacity.setCustomValidity(s.capacity<s.minimum?'Choose at least the starting number of players.':'');
      byId('sampleQuestion').textContent=s.question;
      if(selected>=s.choices.length)selected=0;
      byId('sampleChoices').replaceChildren(...s.choices.slice(0,10).map((v,i)=>{
        const option=document.createElement('button');
        option.textContent=v;
        option.setAttribute('aria-pressed',String(i===selected));
        option.onclick=()=>{selected=i;draw()};
        return option;
      }));
      byId('sampleAnswer').textContent=s.choices[selected]||'Choose an answer';
      byId('sampleGroup').textContent=['You','Maple','Birch','Cedar','Willow'].slice(0,s.capacity).join('  ·  ');
      byId('sampleRule').textContent='Starts at '+s.minimum+' people · '+s.days+' days · Group chat '+(s.chat?'optional':'off');
    }
    form.oninput=draw;
    draw();
    form.onsubmit=e=>{
      e.preventDefault();
      const status=e.submitter?.value;
      if(preview||!status)return;
      if(status==='archive'){
        if(confirm('End all current circles and archive these results? Existing mutual messages stay open. This cannot be undone.'))load({op:'archive',version:c.version});
        return;
      }
      if(status!=='draft'&&!confirm(status==='paused'?'Pause circle access for everyone?':
        draft?'Launch matching now for all eligible adults? Settings will lock.':'Resume this experiment?'))return;
      load({op:'configure',...settings(),status,version:c.version});
    };
  }
  async function load(data={op:'review'}){
    if(refresh.disabled)return;
    const id=++generation;
    refresh.disabled=body.inert=true;
    notice.textContent='Checking circle status…';
    try{
      if(!url)throw new TypeError();
      const token=await auth.currentUser.getIdToken();
      if(id!==generation)return;
      const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data})});
      const out=await res.json();
      if(id!==generation)return;
      if(!res.ok||!out.result)throw Error(out.error?.message||'Could not load Circles.');
      render(out.result);
      loaded=true;
      notice.textContent=data.op==='configure'?'Circle settings updated.':'';
    }catch(e){
      if(id!==generation)return;
      if(!loaded)render({config:sample});
      notice.textContent=e instanceof TypeError||e instanceof SyntaxError?
        'Live controls unavailable. Check the question_circles deployment and refresh.':e.message;
    }finally{
      if(id===generation)body.inert=refresh.disabled=false;
    }
  }
  refresh.onclick=()=>load();
  return {open(){if(!loaded)load()}, reset(){generation++;loaded=false;body.replaceChildren();notice.textContent='';body.inert=refresh.disabled=false}};
};
