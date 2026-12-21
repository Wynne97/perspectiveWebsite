// Offline admin flow. Every network request is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
async function test(width) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  try {
    const page = await browser.newPage({viewport:{width,height:830}});
    page.setDefaultTimeout(4000);
    const errors=[], updates=[];
    let conflict=true, confirm=false;
    page.on('pageerror',err=>errors.push(err.message));
    page.on('dialog',dialog=>confirm?dialog.accept():dialog.dismiss());
    const item={id:'item',version:'v1',type:'identity',role:'bond',axis:'identity.isParent',
      prompt:'Do you have children?',active:true,sequence:1,audience:['universal'],
      options:[{text:'Yes',count:14},{text:'No',count:16}],flags:[],
      stats:{delivered:40,answered:31,refused:1,unknown:0,valid:30,balance:100}};
    const rows=[item,...Array.from({length:21},(_,i)=>({...item,id:'p'+i,type:'poll',
      role:'',axis:'',prompt:'Sample '+i+' <b>text</b>',active:false,canActivate:true,
      options:[{text:'Evenings'},{text:'Mornings'}],audience:['interests/general'],
      flags:['Repeated prompt'],stats:{delivered:2,answered:1,balance:null}}))];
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
        if(body.action==='connection_review')return route.fulfill({status:503,json:{error:'Offline fixture'}});
        if(body.action==='load')return route.fulfill({json:{today:'2026-01-01',topics:[],library:[],rounds:[],plans:[]}});
        if(body.action==='question_report')return route.fulfill({json:{questions:rows,minPeople:10}});
        if(body.action==='question_update'){
          updates.push(body);
          if(conflict)return route.fulfill({status:409,json:{error:'Question changed. Refresh before editing.'}});
          item.sequence=body.sequence;
          return route.fulfill({json:{ok:true}});
        }
        throw Error(body.action);
      }
      return route.fulfill({body:''});
    });
    await page.goto('https://local.test/admin/index.html');
    await page.click('#tabQuestions');
    await page.waitForSelector('#qiRows summary');
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await fits();
    assert.equal(await page.locator('#qiRows summary').count(),20);
    await page.click('#qiNext');
    assert.equal(await page.locator('#qiRows summary').count(),2);
    await page.selectOption('#qiShow','review');
    await page.selectOption('#qiAudience','interests/general');
    assert.equal(await page.textContent('#qiCount'),'21 of 22 questions');
    await page.locator('#qiRows summary').first().click();
    await page.getByText(/Breakdown requires/).first().waitFor();
    assert.equal(await page.locator('#qiRows summary b').count(),0);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#qiExport')]);
    const exported = JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
    assert.equal(exported.questions.length,21);
    assert.ok(exported.questions.every(q=>!('version' in q) && !('count' in q.options[0])));
    await page.click('#qiClear');
    await page.fill('#qiSearch','isParent');
    await page.selectOption('#qiType','identity');
    await page.click('#qiRows summary');
    await fits();
    await page.getByText(/31 of 40/).waitFor();
    if(process.env.QI_SCREEN)await page.screenshot({path:'/tmp/qi-'+width+'.png'});
    await page.fill('#qiRows input','3');
    await page.click('.qiEdit button');
    assert.equal(updates.length,0);
    confirm=true;
    await page.click('.qiEdit button');
    await page.getByText(/Question changed/).waitFor();
    conflict=false;
    await page.click('.qiEdit button');
    await page.getByText(/Saved settings/).waitFor();
    assert.deepEqual(updates[1],{action:'question_update',id:'item',version:'v1',sequence:3,active:true});
    await page.getByText(/Order 3/).waitFor();
    await page.click('#tabPlans');
    assert.equal(await page.isVisible('#questions'),false);
    await page.click('#signout');
    assert.equal(await page.textContent('#qiRows'),'');
    assert.deepEqual(errors,[]);
    console.log(width,'admin filters, privacy, paging, confirmation, conflict and save passed');
  }finally{await browser.close()}
}
(async()=>{await test(360);await test(1280)})().catch(e=>{console.error(e);process.exitCode=1});
