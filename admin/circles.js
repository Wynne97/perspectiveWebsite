window.circlePanelController = (auth, url, esc, call) => {
  const byId = id => document.getElementById(id);
  const body = byId('circleBody'), notice = byId('circleNotice'), refresh = byId('circleRefresh');
  let loaded = false, generation = 0;
  const sample = {
    title:"New Year, Shared Goals", purpose:"Connection", contact:true, audience:"testers", question:'What’s your New Year’s resolution?',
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
  const fallbackDays=[
  {
    "prompt": "When do you have the most energy?",
    "first": "Early morning",
    "second": "Later in the day",
    "clue": "Something I’d love to try this year…"
  },
  {
    "prompt": "How do you like to start?",
    "first": "Make a plan",
    "second": "Jump right in",
    "clue": "A small win I’m proud of…"
  },
  {
    "prompt": "Where do you focus best?",
    "first": "Quiet space",
    "second": "Some background noise",
    "clue": "My ideal free afternoon…"
  },
  {
    "prompt": "What keeps you going?",
    "first": "Visible progress",
    "second": "Encouragement",
    "clue": "A skill I could teach someone…"
  },
  {
    "prompt": "How do you tackle a setback?",
    "first": "Try again today",
    "second": "Take a breather",
    "clue": "Something that makes me laugh…"
  },
  {
    "prompt": "What feels more fun?",
    "first": "A team challenge",
    "second": "A personal best",
    "clue": "A place I’d love to visit…"
  },
  {
    "prompt": "How do you celebrate a win?",
    "first": "Share the news",
    "second": "Enjoy it quietly",
    "clue": "One thing I’m taking into next week…"
  }
];
  const starters=[
    {...sample,title:'New Year · Find a partner',choices:['Get fitter','Meet new people','Learn a skill'],days:3,sequence:[
      {prompt:'What gets you started?',first:'A small daily step',second:'A big challenge',clue:'This year I’d like to try…'},
      {prompt:'What helps you stay consistent?',first:'A routine',second:'A friend checking in',clue:'A small win I’m proud of…'},
      {prompt:'How would you celebrate progress?',first:'Share it',second:'Keep it private',clue:'My next step is…'}
    ]},
    {...sample,title:'Explore a city',purpose:'Discovery',contact:false,question:'What would you like to discover in London?',
      choices:['Local food','Music','Parks'],days:2,sequence:[
        {prompt:'Where do you start exploring?',first:'A local favourite',second:'A famous landmark',clue:'One thing I always try on a trip…'},
        {prompt:'How do you explore?',first:'Follow a plan',second:'Wander freely',clue:'A detail I notice in a new city…'}
      ]},
    {...sample,title:'Build a habit',purpose:'Growth',contact:false,question:'Which habit would you like to work on?',
      choices:['Walking','Reading','Cooking'],days:3,sequence:[
        {prompt:'When do you find time?',first:'Early in the day',second:'Later in the day',clue:'I could make ten minutes by…'},
        {prompt:'What helped you today?',first:'A reminder',second:'A regular time',clue:'One thing I learned from trying…'},
        {prompt:'What would you change next time?',first:'Start smaller',second:'Make it more fun',clue:'The next thing I’ll try…'}
      ]},
    {...sample,title:'Match day',purpose:'Discovery',contact:false,question:'Where would you rather experience a World Cup final?',
      choices:['On the pitch','In the stands'],days:2,sequence:[
        {prompt:'What makes match day special?',first:'The pressure of the game',second:'Sharing it with people',clue:'One match I’ll never forget…'},
        {prompt:'Which moment would you choose?',first:'Score the winner',second:'Save a penalty',clue:'If I could play any position…'}
      ]},
    {...sample,title:'A table in London',purpose:'Discovery',contact:false,question:'What kind of London dinner are you planning?',
      choices:['A date','A solo dinner','A meal with friends'],days:2,sequence:[
        {prompt:'What makes a place worth returning to?',first:'The food',second:'The atmosphere',clue:'A dish I would travel for…'},
        {prompt:'How would you choose a restaurant?',first:'A personal tip',second:'Try a place on sight',clue:'One thing I wish reviews mentioned…'}
      ]},
    {...sample,title:'Behind the choice',purpose:'Discovery',contact:false,question:'Which would you take if your manager offered it?',
      choices:['A four-day week','A bigger paycheck'],days:2,sequence:[
        {prompt:'What mattered more in your choice?',first:'Freedom',second:'Security',clue:'A little more freedom would let me…'},
        {prompt:'What would you do with an unexpected day off?',first:'Make plans',second:'Leave it open',clue:'My perfect Friday starts with…'}
      ]}
  ];
  const purposes={
    Connection:['connectedSeats','made a mutual choice'],
    Discovery:['predictors','predicted how others answered'],
    Identity:['voters','answered a daily question'],
    Belonging:['praisedSeats','received a compliment'],
    Growth:['returners','played on a later day']
  };
  let dirty=false, library;
  const lines=value=>value.split('\n').map(v=>v.trim()).filter(Boolean);
  const tell=message=>{notice.textContent=message;};
  function render({config:c, stats={}, defaults=fallbackDays, builder, invitations=false, templates=[]}) {
    const draft=c.status==='draft', preview=c.status==='preview'||(draft&&builder!==2);
    const editable=draft||preview, live=c.status==='live';
    const plan={...sample,...c};
    if(!c.title && c.version)plan.title=c.question.slice(0,80);
    if(!editable&&!c.audience)plan.audience='adults';
    const rounds=defaults.map((row,i)=>({...c.sequence?.[i]||row}));
    const number=(key,label,max=5)=>`<label>${label}<input type="number" name="${key}" required min="${max===5?3:1}" max="${max}" value="${Number(plan[key])}"></label>`;
    const [metric,result]=purposes[plan.purpose];
    dirty=false;
    body.innerHTML=`
      <details class="card" id="testerPanel" open></details>
      <div class="reviewGrid">
        <form id="circleForm" class="card">
          <div class="row"><p class="kicker grow">${preview?'Local preview':esc(c.status)} · Question Circles</p>
            ${editable?'<select id="circleTemplates" aria-label="Load template"></select>':''}
          </div>
          ${editable&&window.perspectivePairs?`<details id="pairBuilder">
            <summary>Two sides · 50 question pairs</summary>
            <p>Start with a belief and see how it plays out in a decision. Local app answers stay on the phone.</p>
            <label>Theme and topic<select id="twoSidesTopic"></select></label>
            <label>Group people by<select id="twoSidesMode">
              <option value="intent">Shared goal · Explore different views</option>
              <option value="belief">Shared belief · Find common ground</option>
            </select></label>
            <p id="twoSidesPreview" aria-live="polite"></p>
            <button type="button" class="btn ghost" id="usePair">Load private draft</button>
            <p>Replaces this plan and clears the tester list. Choose testers after loading.</p>
          </details>`:''}
          <fieldset ${editable?'':'disabled'}>
            <div class="circleSplit">
              <label>Experience name<input name="title" required minlength="3" maxlength="80" value="${esc(plan.title)}"></label>
              <label>Primary purpose<select name="purpose">${Object.keys(purposes).map(k=>`<option ${plan.purpose===k?'selected':''}>${k}</option>`).join('')}</select></label>
            </div>
            <p id="circleOutcome"></p>
            <div class="circleLine"><h3>01 · Opening question</h3>
              ${editable?'<button type="button" id="openLibrary">Browse questions</button>':''}
            </div>
            <div id="circleBank" hidden></div>
            <input name="question" aria-label="Opening question" required minlength="5" maxlength="140" value="${esc(plan.question)}">
            <label>Match by answer · 2 to 10 choices, one per line<textarea name="choices" required rows="4">${esc(plan.choices.join('\n'))}</textarea></label>
            <div class="bounds">${number('minimum','Start at')}${number('capacity','Max players')}${number('days','Days',7)}</div>
            <div class="circleLine"><h3>02 · Daily games</h3></div>
            <p>Each day unlocks a new question and clue. Players can choose either game first.</p>
          </fieldset>
          <div id="circleDays" aria-label="Preview day"></div>
          <fieldset ${editable?'':'disabled'}>
            <label>Common Ground · daily question<input name="prompt" maxlength="140" minlength="5" required></label>
            <div class="circleSplit"><label>First answer<input name="first" required maxlength="48"></label><label>Second answer<input name="second" required maxlength="48"></label></div>
            <label>Guess Who · finish the sentence<input name="clue" required minlength="5" maxlength="120"></label>
            <div class="circleLine"><h3>03 · Audience and privacy</h3></div>
            <label>Who can join?<select name="audience"><option value="testers">Invited adult testers only</option><option value="adults">All eligible adults</option></select></label>
            <div id="circleRoster">
              <details id="manualIDs"><summary>Advanced · paste account IDs</summary><label>Firebase user IDs · one per line, up to 30<textarea name="testers" autocomplete="off" spellcheck="false" rows="3">${esc((c.testers||[]).join('\n'))}</textarea></label>
              </details><button id="manageFriends" type="button" class="btn ghost">Manage testers ↑</button>
            </div>
            <label><input name="contact" type="checkbox" ${plan.contact?'checked':''}> Allow mutual connections</label>
            <label><input name="chat" type="checkbox" ${plan.chat?'checked':''}> Allow optional group chat</label>
            <p>Members use aliases. Group members can see shared answers and clues. Only mutual connections reveal profiles. No public sharing.</p>
          </fieldset>
          <div id="circleFeedback" role="status"></div>
          <div class="row">
            ${draft&&!preview?'<button value="draft" class="btn ghost">Save draft</button><button value="template" class="btn ghost">Save template</button>':''}
            ${preview?'':`<button value="${live?'paused':'live'}" class="btn primary">${draft?'Launch circles':live?'Pause circles':'Resume circles'}</button>`}
            ${c.status==='paused'?'<button class="btn ghost" value="archive">End and start a new draft</button>':''}
            <button class="btn ghost" type="button" id="circleExport">Export plan</button>
            ${editable?'<button type="button" id="circleImport" class="btn ghost">Import plan</button><input id="circleFile" type="file" accept=".json" hidden>':''}
          </div>
          <p>${editable?'Templates and exports omit tester IDs. Launch locks the settings.':'Pausing stops access. The clock keeps running.'}</p>
        </form>
        <div class="circleAside">
          <article class="card" id="circlePreview">
            <p class="kicker">Member preview · Sample group</p>
            <h3 id="sampleQuestion"></h3>
            <div id="sampleChoices"></div>
            <h3 id="sampleAnswer"></h3>
            <div id="sampleGroup"></div>
            <p id="sampleRule"></p>
            <ol>
              <li><b>Common Ground</b><br><span id="samplePrompt"></span></li>
              <li><b>Read the Room</b><br><span id="samplePrediction"></span></li>
              <li><b>Guess Who</b><br><span id="sampleClue"></span></li>
            </ol>
            <p id="samplePrivacy"></p>
          </article>
          <article class="card"><p class="kicker">App test</p><h3 id="testHeading"></h3>
            <p id="testAudience"></p><p>Open Today on the updated app, pick the same answer on each account and opt in. Two members can add clues while the third tries Guess Who.</p>
          </article>
        </div>
      </div>
      ${editable?'':`<h3>Results · ${esc(plan.title)}</h3>
        <p><strong>${Number(stats[metric]||0)} of ${Number(stats.entries||0)} entries</strong> ${result}. This includes repeat entries and people still waiting.</p>
        <div class="metricGrid">${measures.map(([name,key,hint])=>`
        <article class="card metric"><h3>${name}</h3><strong>${Number(stats[key]||0)}</strong><p>${hint}</p></article>`).join('')}</div>
        <p>${Number(stats.leaves||0)} exits · ${Number(stats.messages||0)} messages. Mutual choices may include existing contacts.</p>`}
    `;
    const form=byId('circleForm'), f=form.elements, feedback=byId('circleFeedback');
    const say=msg=>{feedback.textContent=msg;};
    f.audience.value=plan.audience;
    const panel=byId('testerPanel');
    const manage=()=>{panel.open=true;panel.scrollIntoView({block:'start'})};
    byId('manageFriends').onclick=manage;
    const syncTesters=window.testerPanel({
      host:panel,account:auth.currentUser.uid,cfg:c,enabled:invitations,
      call:payload=>rpc(payload),
      change:ids=>{f.testers.value=ids.join('\n');dirty=true;say('');draw()},
      reload:msg=>load({op:'review'},msg)
    });
    let day=0, selected=0;
    const count=()=>Math.min(7,Math.max(1,Math.trunc(+f.days.value)||1));
    const keys=['prompt','first','second','clue'];
    const writeDay=()=>keys.forEach(k=>f[k].value=rounds[day][k]);
    const settings=()=>({
      builder:2,title:f.title.value.trim(),purpose:f.purpose.value,question:f.question.value.trim(),
      choices:lines(f.choices.value),minimum:+f.minimum.value,capacity:+f.capacity.value,days:+f.days.value,
      contact:f.contact.checked, chat:f.chat.checked, audience:f.audience.value,
      testers:f.audience.value==='testers'?[...new Set(lines(f.testers.value))]:[],
      sequence:rounds.slice(0,count())
    });
    function draw(){
      const s=settings(), row=rounds[day], test=s.audience==='testers';
      f.capacity.setCustomValidity(s.capacity<s.minimum?'Choose at least the starting number of players.':'');
      f.choices.setCustomValidity(s.choices.length<2||s.choices.length>10||s.choices.some(v=>v.length>48)||
        new Set(s.choices.map(v=>v.toLowerCase())).size!==s.choices.length?'Enter 2–10 different answers, up to 48 characters each.':'');
      byId('circleRoster').hidden=!test;
      syncTesters(s);
      byId('circleOutcome').textContent='Measure the share of entries that '+purposes[s.purpose][1]+'.';
      byId('circleDays').replaceChildren(...rounds.slice(0,count()).map((_,i)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent='Day '+(i+1);
        b.setAttribute('aria-pressed',String(day===i));
        b.onclick=()=>{day=i;writeDay();draw()};
        return b;
      }));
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
      byId('sampleRule').textContent='Starts at '+s.minimum+' people · Day '+(day+1)+' of '+count();
      byId('samplePrompt').textContent=row.prompt+' · '+row.first+' / '+row.second;
      byId('samplePrediction').textContent='How many others chose “'+row.first+'”?';
      byId('sampleClue').textContent=row.clue;
      byId('samplePrivacy').textContent=(s.chat?'Group chat optional. ':'Group chat off. ')+(s.contact?'Messages require mutual interest.':'No private introductions.');
      byId('testHeading').textContent=test?s.testers.length+' of '+s.minimum+' required accounts added':'All eligible adults';
      byId('testAudience').textContent=preview?'Preview only. Export your plan before leaving.':
        test?'Only the listed adult accounts can join after launch.':'This is a public rollout to eligible adults.';
    }
    form.oninput=event=>{
      if(!editable||event.target.closest('#circleBank,#pairBuilder')||event.target.id==='circleTemplates')return;
      keys.forEach(k=>rounds[day][k]=f[k].value.trim());
      if(day>=count()){day=count()-1;writeDay()}
      dirty=true;say('');draw();
    };
    writeDay();draw();
    function fill(item){
      if(!item||!Object.hasOwn(purposes,item.purpose)||!Array.isArray(item.choices)||
        !item.choices.every(v=>typeof v==='string')||!Number.isInteger(item.days)||item.days<1||item.days>7||
        !Array.isArray(item.sequence)||item.sequence.length!==item.days||
        !item.sequence.every(r=>r&&keys.every(k=>typeof r[k]==='string')))throw Error('Invalid experience plan.');
      if(dirty&&!confirm('Replace your unsaved changes?'))return;
      for(const k of ['title','purpose','question','minimum','capacity','days'])f[k].value=item[k];
      f.choices.value=item.choices.join('\n');
      f.chat.checked=item.chat===true; f.contact.checked=item.contact===true;
      f.audience.value='testers'; f.testers.value='';
      defaults.forEach((d,i)=>rounds[i]={...item.sequence[i]||d});
      day=selected=0;writeDay();dirty=true;draw();
      tell(preview?'Local preview. Export your plan before leaving.':'Unsaved draft loaded. Add test accounts before launching.');
    }
    function menu(items){
      const sel=byId('circleTemplates');
      if(!sel)return;
      const plans=[...starters,...items];
      sel.replaceChildren(new Option('Use a template',''),...plans.map((item,i)=>
        new Option(item.title+(item.saved?' · '+item.saved.slice(0,10):' · Starter'),i)));
      sel.onchange=()=>{if(sel.value!=='')fill(plans[+sel.value]);sel.value=''};
    }
    menu(templates);
    if(byId('pairBuilder')){
      const topic=byId('twoSidesTopic'), mode=byId('twoSidesMode');
      window.perspectivePairs.forEach((p,i)=>topic.add(new Option(p.theme+' · '+p.topic,i)));
      function pairPlan(){
        const p=window.perspectivePairs[Number(topic.value)];
        const intent=mode.value==='intent';
        const round=([prompt,first,second],clue)=>({prompt,first,second,clue});
        const sequence=[
          ...(intent?[round(p.belief,'Something that shaped my view on this…')]:[]),
          round(p.decision,'One detail that could change my decision…')
        ];
        const question=intent?'What would you like to get out of this circle?':p.belief[0];
        const choices=intent?['Hear another point of view','Understand my own choices']:p.belief.slice(1);
        byId('twoSidesPreview').textContent=p.dimension+' · '+sequence.length+(intent?' days':' day')+
          ' · '+p.belief[0]+' → '+p.decision[0]+
          (intent?' Matching on goals leaves room for disagreement.':' Everyone starts with the same belief.');
        return {...sample,title:'Two sides · '+p.theme+' · '+p.topic,purpose:intent?'Discovery':'Identity',
          contact:false,question,choices,days:sequence.length,sequence};
      }
      topic.onchange=mode.onchange=pairPlan;
      pairPlan();
      byId('usePair').onclick=()=>fill(pairPlan());
    }
    if(editable){
      byId('circleImport').onclick=()=>byId('circleFile').click();
      byId('circleFile').onchange=async e=>{
        const file=e.target.files[0];e.target.value='';
        if(!file)return;
        try{
          if(file.size>50000)throw Error();
          const item=JSON.parse(await file.text());
          if(form.isConnected)fill(item);
        }catch{say('Choose an exported Question Circles plan.')}
      };
      byId('openLibrary').onclick=async()=>{
        const bank=byId('circleBank');
        if(!bank.hidden){bank.hidden=true;return}
        bank.hidden=false;
        bank.textContent='Loading questions…';
        try{
          if(!library){
            const report=await call({action:'question_report'});
            if(!form.isConnected)return;
            library=report.questions.filter(q=>q.active&&q.type==='poll'&&q.prompt?.length<=140&&
              q.options.length>=2&&q.options.length<=10&&q.options.every(o=>o.text&&o.text.length<=48));
          }
          bank.innerHTML='<p>Copy wording from an active poll. Review the intended audience separately. This does not copy responses or targeting.</p><input type="search" aria-label="Find a poll" placeholder="Search active polls"><div></div>';
          const search=bank.querySelector('input'),list=bank.querySelector('div');
          search.oninput=()=>{
            const rows=library.filter(q=>q.prompt.toLowerCase().includes(search.value.toLowerCase())).slice(0,8);
            list.replaceChildren(...rows.map(q=>{
              const b=document.createElement('button');b.type='button';b.textContent=q.prompt;
              b.onclick=()=>{
                f.question.value=q.prompt; f.choices.value=q.options.map(o=>o.text).join('\n');
                bank.hidden=true;selected=0;dirty=true;draw();
              };
              return b;
            }));
            if(!rows.length)list.textContent='No matching active polls.';
          };
          search.oninput();search.focus();
        }catch{bank.textContent='Question library unavailable. You can still write your own prompt.'}
      };
    }
    function valid(){
      if(!form.reportValidity())return false;
      const s=settings();
      const bad=s.sequence.findIndex(row=>row.prompt.length<5||row.clue.length<5||!row.first||!row.second||
        row.first.toLowerCase()===row.second.toLowerCase());
      if(bad!==-1){day=bad;writeDay();draw();say('Check the question, two different choices and clue on day '+(day+1)+'.');return false}
      if(s.purpose==='Connection'&&!s.contact){say('Choose a different purpose or enable mutual connections.');return false}
      if(s.purpose==='Growth'&&s.days<2){say('Measuring repeat play requires two or more days.');return false}
      return true;
    }
    byId('circleExport').onclick=()=>{
      if(editable&&!valid())return;
      const {testers,audience,...item}=settings();
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(item,null,2)],{type:'application/json'}));
      a.download='question-circle.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const status=e.submitter?.value;
      if(preview||!status)return;
      if(status==='archive'){
        if(confirm('End all current circles and archive these results? This cannot be undone.'))load({op:'archive',version:c.version});
        return;
      }
      if(draft&&!valid())return;
      const s=settings();
      if(status==='template'){
        const {testers,...item}=s;
        const out=await load({op:'template',...item,version:c.version});
        if(out&&form.isConnected){menu(out.templates);say('Template saved without tester IDs. Your draft has not changed.')}
        return;
      }
      if(draft&&status==='live'&&s.audience==='testers'&&s.testers.length<s.minimum){
        say('Add at least '+s.minimum+' different eligible accounts for a test.');return;
      }
      const audience=s.audience==='testers'?s.testers.length+' invited adult accounts':'ALL eligible adult users';
      if(status!=='draft'&&!confirm(status==='paused'?'Pause access for every player?':
        (draft?'Launch':'Resume')+' circles for '+audience+'? Settings lock at launch.'))return;
      load({op:'configure',...s,status,version:c.version});
    };
  }

  async function rpc(data){
    const user=auth.currentUser;
    const token=await user.getIdToken();
    if(auth.currentUser!==user)throw Error('Sign in again.');
    const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data})});
    const out=await res.json();
    if(!res.ok||!out.result)throw Error(out.error?.message||'Could not load Circles.');
    return out.result;
  }
  async function load(data={op:'review'},message=''){
    if(refresh.disabled)return;
    const id=++generation;
    refresh.disabled=body.inert=true;
    tell('Checking circle status…');
    try{
      if(!url)throw new TypeError();
      const out={result:await rpc(data)};
      if(id!==generation)return;
      if(data.op==='template'){tell('Template saved.');return out.result}
      render(out.result);
      loaded=true;
      if(message || (data.status==='live'&&out.result.config.audience==='testers')){
        byId('circleNotice').scrollIntoView({block:'start'});
        tell(message||'Private test is live. Select friends below to notify them.');
        return;
      }
      tell(out.result.builder!==2?'Update question_circles to enable the new builder. No new pilots can launch here until then.':
        data.op==='configure'?'Circle settings updated.':'');
    }catch(e){
      if(id!==generation)return;
      if(!loaded){render({config:{...sample,status:'preview'}});loaded=true}
      const message=e instanceof TypeError||e instanceof SyntaxError?
        'Live controls unavailable. Check the question_circles deployment and refresh.':e.message;
      tell(message);
      if(data.op!=='review')byId('circleFeedback').textContent=message;
    }finally{
      if(id===generation)body.inert=refresh.disabled=false;
    }
  }
  refresh.onclick=()=>{if(!dirty||confirm('Reload the saved settings and discard unsaved changes?'))load()};
  return {open(){if(!loaded)load()}, reset(){generation++;loaded=dirty=false;library=null;body.replaceChildren();tell('');body.inert=refresh.disabled=false}};
};
