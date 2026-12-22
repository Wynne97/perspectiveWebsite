// Offline admin flow. Every network request is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
async function test(width) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  try {
    const page = await browser.newPage({viewport:{width,height:830}});
    page.setDefaultTimeout(4000);
    const errors=[], requests=[];
    page.on('pageerror',err=>errors.push(err.message));
    let mode='normal'; const sent=[];
    let circle={status:'draft',version:0,question:'What is your resolution?',choices:['Fitness','Reading'],minimum:3,capacity:5,days:7,chat:false};
    let pilot={status:'draft',interval:2,duration:30,prompt:'First small step?',version:0};
    page.on('dialog',d=>mode==='cancel'?d.dismiss():d.accept());
    const current={start:'2026-01-08',last:'2026-01-14',tables:14,twoPlus:7,solo:3,silent:4,
      participation:50,activePairs:7,eligiblePairs:10,returningPairs:2,returnRate:20};
    const report={schema:1,rulesVersion:1,generatedAt:'2026-01-16T12:00Z',current,
      previous:{...current,start:'2026-01-01',last:'2026-01-07',activePairs:10,returnRate:10,participation:75},
      days:Array.from({length:7},(_,i)=>({day:'2026-01-'+String(8+i).padStart(2,'0'),tables:2,twoPlus:1})),
      formats:[{name:'Daily tables',tables:14,twoPlus:7,participation:50}],
      actions:[{title:'Compare the last two schedules',detail:'Check the prompts.',destination:'plans'}]};
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.host==='local.test') return route.fulfill({path:'.'+url.pathname});
      if(url.pathname.includes('firebase-app')) return route.fulfill({body:`
        const callbacks=[];
        const auth={currentUser:{uid:'editor',getIdToken:async()=>'demo'},
          onAuthStateChanged(fn){callbacks.push(fn);fn(this.currentUser)},
          signOut(){this.currentUser=null;callbacks.forEach(fn=>fn(null))}};
        window.firebase={apps:[1],initializeApp(){},auth:()=>auth};`});
      if(req.method()==='POST'){
        const body=req.postDataJSON();
        assert.equal(req.headers().authorization,'Bearer demo');
        if(body.action==='load')return route.fulfill({json:{today:'2026-01-01',topics:[],library:[],rounds:[],plans:[]}});
        if(body.action==='question_report')return route.fulfill({json:{questions:[{
          type:'poll',active:true,prompt:'Where do you unwind?',options:[{text:'Home'},{text:'Outside'}]}]}});
        if(url.pathname==='/question_circles'){
          if(mode==='missing')return route.fulfill({status:404,body:'not deployed'});
          const input=body.data;
          if(input.op==='lookup_tester')return route.fulfill({json:{result:{account:{uid:input.query,name:'Member '+input.query}}}});
          if(input.op==='tester_list')return route.fulfill({json:{result:{accounts:circle.testers.map(uid=>({uid,name:'Member '+uid,status:sent.includes(uid)?'Invited':'Ready'}))}}});
          if(input.op==='invite_testers'){
            sent.push(...input.recipients);
            circle.testers=[...new Set([...circle.testers,...sent])];
            return route.fulfill({json:{result:{sent:input.recipients.length}}});
          }
          if(input.op==='template'){
            assert.ok(!('testers' in input));
            return route.fulfill({json:{result:{builder:2,templates:[{...input,saved:'2026-12-25'}]}}});
          }
          if(input.op==='configure'){
            assert.equal(circle.version,input.version);
            circle={...input,version:circle.version+1};
          }
          return route.fulfill({json:{result:{builder:2,invitations:true,config:circle,stats:{entries:15,mutual:3}}}});
        }
        if(url.pathname==='/shared_goals'){
          const input=body.data;
          if(input.op==='template'){
            assert.ok(!('testers' in input));
            return route.fulfill({json:{result:{builder:2,templates:[{...input,saved:'2026-12-25'}]}}});
          }
          if(input.op==='configure'){
            assert.equal(input.version,pilot.version);
            pilot={...input,version:pilot.version+1};
          }
          return route.fulfill({json:{result:{config:pilot,stats:{matches:5,reveals:3}}}});
        }
        requests.push(body.action);
        if(body.action==='connection_review'){
          if(mode==='error')return route.fulfill({status:503,json:{error:'Offline'}});
          return route.fulfill({json:report});
        }
        if(body.action==='stats')return route.fulfill({json:{generatedAt:report.generatedAt,
          pulse:{thisWeek:{},lastWeek:{}},people:{},plays:{},populations:{},seating:{config:{}}}});
        if(['roadmap_get','habits','list'].includes(body.action))return route.fulfill({json:{}});
        errors.push(body.action);
      }
      return route.fulfill({body:''});
    });
    await page.goto('https://local.test/admin/index.html');
    await page.getByText(/2 of 10 pairs/).waitFor();
    assert.match(await page.innerText('#reviewBody'),/\+10 pp/);
    assert.equal(await page.locator('.reviewDay').count(),7);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.CAPTURE)await page.screenshot({path:'/tmp/overview-'+width+'.png',fullPage:true});
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#reviewExport')]);
    assert.deepEqual(JSON.parse(require('node:fs').readFileSync(await dl.path())),report);
    await page.click('[data-open=plans]');
    assert.ok(await page.isVisible('#app'));
    await page.goBack();
    await page.waitForSelector('#reviewBody');
    for(const section of ['games','matching','activity','communities','onboarding','habits']){
      await page.click('[data-page='+section+']');
      await page.waitForSelector('[data-section='+section+']:visible');
      assert.equal(await page.locator('.adminSection:visible').count(),1);
    }
    await page.click('#tabExperiences');
    await page.waitForSelector('#circleForm');
    await page.click('#sampleChoices button:last-child');
    assert.equal(await page.innerText('#sampleAnswer'),'Reading');
    await page.click('#pairBuilder summary');
    assert.equal(await page.locator('#twoSidesTopic option').count(),50);
    await page.click('#usePair');
    assert.equal(await page.inputValue('#circleForm [name=prompt]'),'How does trust begin?');
    assert.equal(await page.locator('#circleDays button').count(),2);
    await page.selectOption('#twoSidesMode','belief');
    await page.click('#usePair');
    assert.equal(await page.inputValue('#circleForm [name=question]'),'How does trust begin?');
    assert.match(await page.inputValue('#circleForm [name=prompt]'),/new teammate/);
    assert.equal(await page.inputValue('#circleForm [name=audience]'),'testers');
    await page.click('#pairBuilder summary');
    for(const [index,name] of ['Match day','A table in London','Behind the choice'].entries()){
      await page.selectOption('#circleTemplates',String(index+3));
      assert.equal(await page.inputValue('#circleForm input[name=title]'),name);
      assert.equal(await page.inputValue('#circleForm select[name=audience]'),'testers');
      assert.equal(await page.inputValue('#circleForm textarea[name=testers]'),'');
      assert.ok(!(await page.isChecked('#circleForm input[name=contact]')));
      assert.ok(!(await page.isChecked('#circleForm input[name=chat]')));
    }
    await page.selectOption('#circleTemplates','1');
    assert.equal(await page.inputValue('#circleForm select[name=purpose]'),'Discovery');
    assert.ok(!(await page.isChecked('#circleForm input[name=contact]')));
    assert.equal(await page.locator('#circleDays button').count(),2);
    await page.selectOption('#circleTemplates','0');
    await page.click('#openLibrary');
    await page.click('#circleBank button');
    assert.equal(await page.inputValue('#circleForm input[name=question]'),'Where do you unwind?');
    await page.fill('#circleForm textarea[name=choices]','Morning runs\nEvening walks');
    await page.fill('#circleForm input[name=question]','What would you like to try?');
    await page.fill('#circleForm input[name=title]','Find a walking partner');
    await page.click('#circleDays button:nth-child(2)');
    await page.fill('#circleForm input[name=prompt]','When do you walk?');
    async function addTester(name){
      await page.fill('#testerQuery',name);
      await page.click('#testerSearch button');
      await page.click('#testerResult button');
    }
    await addTester('a1');
    await addTester('a2');
    assert.equal(await page.locator('#testerList strong').count(),2);
    await page.click('#circleForm button[value=live]');
    await page.getByText(/Add at least 3 different/).waitFor();
    await page.click('#circleMe');
    assert.match(await page.inputValue('#circleForm textarea[name=testers]'),/editor/);
    await page.click('#circleForm button[value=template]');
    await page.getByText(/Template saved without/).waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#circleExport')]);
    const saved=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
    assert.ok(!('testers' in saved));
    assert.equal(saved.sequence[1].prompt,'When do you walk?');
    await page.click('#circleForm button[value=draft]');
    await page.getByText('Circle settings updated.').waitFor();
    assert.equal(circle.audience,'testers');
    assert.equal(circle.sequence[1].prompt,'When do you walk?');
    assert.deepEqual(circle.choices,['Morning runs','Evening walks']);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.CAPTURE)await page.screenshot({path:'../circles-'+width+'.png',fullPage:true});
    await page.click('#circleForm button[value=live]');
    await page.waitForSelector('#circleForm button[value=paused]');
    assert.ok(await page.isDisabled('#circleForm textarea[name=choices]'));
    assert.deepEqual(sent,[]);
    await page.check('#testerList input[aria-label*="a1"]');
    mode='cancel';
    await page.click('#testerActions button');
    assert.deepEqual(sent,[]);
    mode='normal';
    await addTester('a3');
    await page.click('#testerActions button');
    await page.getByText(/in-app invitation.*sent/).waitFor();
    assert.deepEqual(sent,['a1','a3']);
    await page.getByText('Invited',{exact:true}).first().waitFor();
    assert.equal(await page.locator('#testerList input').count(),2);
    if(process.env.CAPTURE)await page.screenshot({path:'../invite-'+width+'.png'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click('#circleForm button[value=paused]');
    await page.getByText('Resume circles').waitFor();
    await page.click('#pairMode');
    await page.waitForSelector('#pilotForm');
    await page.fill('#pilotForm input','How do you want to get started?');
    await page.click('#pilotForm button[value=draft]');
    await page.getByText('Campaign updated.').waitFor();
    assert.equal(pilot.prompt,'How do you want to get started?');
    await page.click('#pilotForm button[value=live]');
    await page.waitForSelector('#pilotForm button[value=paused]');
    assert.equal(pilot.status,'live');
    assert.ok(await page.isDisabled('#pilotForm input'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click('#pilotForm button[value=paused]');
    await page.getByText('Resume pilot').waitFor();
    await page.click('#tabOrgs');
    await page.waitForSelector('#organizations');
    await page.click('#tabOverview');
    assert.equal(requests.filter(a=>a==='connection_review').length,1);
    mode='error';
    await page.click('#reviewRefresh');
    await page.getByText(/Review unavailable/).waitFor();
    assert.ok(await page.isDisabled('#reviewExport'));
    mode='empty';
    Object.assign(current,{tables:0,participation:null,eligiblePairs:0,returnRate:null});
    report.formats=[];
    await page.click('#reviewRefresh');
    await page.getByText(/No tables to measure/).waitFor();
    mode='missing';
    await page.reload();
    await page.click('#tabExperiences');
    await page.waitForSelector('#circleForm');
    assert.equal(await page.locator('#circleForm button[value=live]').count(),0);
    await page.setInputFiles('#circleFile',{name:'circle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await page.getByText(/Local preview. Export/).waitFor();
    assert.equal(await page.inputValue('#circleForm textarea[name=testers]'),'');
    assert.equal(await page.inputValue('#circleForm input[name=title]'),'Find a walking partner');
    await page.click('#signout');
    assert.equal(await page.textContent('#circleBody'),'');
    assert.equal(await page.textContent('#reviewBody'),'');
    assert.deepEqual(errors,[]);
    console.log(width,'overview, export, navigation, retry and sign out passed');
  }finally{await browser.close()}
}
(async()=>{await test(360);await test(1280)})().catch(e=>{console.error(e);process.exitCode=1});
