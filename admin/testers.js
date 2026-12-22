// A draft roster controls access. Only the explicit send action writes invitations.
window.testerPanel = ({host,account,cfg,enabled,call,change,reload})=>{
  const live=cfg.status==='live', draft=cfg.status==='draft'||cfg.status==='preview';
  host.innerHTML=`
    <summary>Invite testers <span id="testerCount"></span></summary>
    <p id="testerHelp"></p>
    <div class="row" id="testerTools">
      <form id="testerSearch" class="row grow">
        <input id="testerQuery" class="grow" aria-label="Exact username or email" placeholder="Exact username or sign-in email" autocomplete="off" maxlength="254" required>
        <button class="btn primary">Find account</button>
      </form>
      <button type="button" class="btn ghost" id="circleMe">Add my account</button>
    </div>
    <div id="testerResult"></div>
    <div id="testerList"></div>
    <div class="row" id="testerActions"></div>
    <p role="status" id="testerStatus"></p>`;
  const el=id=>host.querySelector('#'+id);
  const tell=text=>{el('testerStatus').textContent=text};
  const accounts=new Map(), selected=new Set();
  let ids=[], saved=new Set(cfg.testers||[]), pending=false;
  const label=id=>{
    const name=accounts.get(id)?.name;
    return (id===account?'You':name||'Account')+' · …'+id.slice(-6);
  };
  function button(text,handle,primary=false){
    const b=document.createElement('button');
    b.className='btn '+(primary?'primary':'ghost');
    b.type='button'; b.textContent=text;b.onclick=handle;
    return b;
  }
  async function request(payload,done){
    if(pending)return;
    pending=host.inert=true;tell('Checking accounts…');
    try{
      const out=await call({...payload,version:cfg.version});
      if(host.isConnected){tell('');done(out)}
    }catch(e){
      if(host.isConnected)tell(e.message||'Check the deployment and refresh before retrying.');
    }finally{pending=host.inert=false}
  }
  function add(user){
    if(ids.includes(user.uid))return tell('This account is already listed.');
    if(ids.length>=30)return tell('A private test can include up to 30 accounts.');
    accounts.set(user.uid,user);
    ids=[...ids,user.uid];
    if(live)selected.add(user.uid);
    else change(ids);
    el('testerResult').replaceChildren();
    el('testerQuery').value='';
    tell(live?'Selected. Send the invitation to grant access.':'Added to this draft. No notification sent.');
    draw();
  }
  function actions(){
    const row=el('testerActions');
    row.replaceChildren();
    if(!live||!enabled)return;
    const send=button('Send invitations ('+selected.size+')',()=>{
      const recipients=[...selected];
      if(!recipients.length||!confirm('Send an in-app invitation for “'+cfg.title+'” to these accounts?\n\n'+recipients.map(label).join('\n')+'\n\nNew accounts will also get access to this private test.'))return;
      request({op:'invite_testers',recipients},out=>reload(out.sent+' in-app invitation(s) sent.'));
    },true);
    send.disabled=!selected.size;
    row.append(send);
  }
  function remove(id){
    if(live&&saved.has(id)){
      if(confirm('Remove private test access for '+label(id)+'? A previous invitation will no longer work.')){
        request({op:'remove_tester',uid:id},()=>reload('Tester access removed.'));
      }
      return;
    }
    ids=ids.filter(u=>u!==id);selected.delete(id);
    if(draft)change(ids);
    draw();
  }
  function draw(){
    el('testerCount').textContent=ids.length+' / 30';
    el('testerList').replaceChildren(...ids.map(id=>{
      const item=document.createElement('div');item.className='row';
      const status=accounts.get(id)?.status||(saved.has(id)?'Listed':'New');
      if(live&&enabled&&['Ready','New'].includes(status)){
        const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(id);
        check.setAttribute('aria-label','Invite '+label(id));
        check.onchange=()=>{if(check.checked)selected.add(id);else selected.delete(id);actions()};
        item.append(check);
      }
      const name=document.createElement('strong');name.className='grow';name.textContent=label(id);
      const badge=document.createElement('span');badge.textContent=status;
      item.append(name,badge);
      if(draft||(enabled&&live&&status!=='Joined')){
        item.append(button('Remove',()=>remove(id)));
      }
      return item;
    }));
    actions();
  }
  el('testerSearch').onsubmit=e=>{
    e.preventDefault();
    const query=el('testerQuery').value.trim();
    if(!query||!enabled)return;
    el('testerResult').replaceChildren();
    request({op:'lookup_tester',query},({account:user})=>{
      const found=document.createElement('div');found.className='row';
      const name=document.createElement('strong');name.className='grow';
      name.textContent=user.name+' · …'+user.uid.slice(-6);
      found.append(name,button('Add tester',()=>add(user)));
      el('testerResult').replaceChildren(found);
    });
  };
  el('testerQuery').oninput=()=>el('testerResult').replaceChildren();
  el('circleMe').onclick=()=>add({uid:account,name:'You'});
  function sync(s){
    host.hidden=s.audience!=='testers';
    if(host.hidden){selected.clear();return}
    if(!live||!ids.length)ids=s.testers;
    el('testerHelp').textContent=draft?
      'Add at least '+s.minimum+' adult accounts. Save and launch privately, then select recipients here to send invitations.':
      live?'Select friends to notify in the app. Invitations are optional and sent once per account.':'Resume the private test to invite more people.';
    if(!enabled)el('testerHelp').textContent+=' Update question_circles to enable account search and delivery.';
    el('testerSearch').hidden=!enabled||(!live&&!draft);
    el('circleMe').hidden=!draft;
    draw();
  }
  if(enabled&&saved.size&&cfg.audience==='testers'){
    request({op:'tester_list'},out=>{
      for(const a of out.accounts)accounts.set(a.uid,a);
      draw();
    });
  }
  return sync;
};
