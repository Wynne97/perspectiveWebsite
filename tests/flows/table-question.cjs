// Intercept all traffic. No Firebase access, real profiles or shares.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const catalog = require('../../js/situations.json');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
  try {
    for (const width of [340,1280]) {
      const page=await browser.newPage({viewport:{width,height:740}});
      page.setDefaultTimeout(4000);
      const errors=[], requests=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        const u=new URL(route.request().url());
        requests.push(u.pathname+u.search);
        if (u.host!=='local.test'||route.request().method()!=='GET')return route.abort();
        return route.fulfill({path:'.'+u.pathname});
      });
      await page.clock.setFixedTime(new Date(2026,0,1,12));
      await page.goto('https://local.test/table.html');
      const button=name=>page.getByRole('button',{name,exact:true});
      const tap=async name=>button(name).click();
      const fits=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await fits();
      assert.ok(await page.locator('.qr').evaluate(img=>img.naturalWidth>0));
      if (process.env.CAPTURE_TABLE) {
        await page.screenshot({path:'/tmp/guest-'+width+'.png'});
        if(width===1280) await page.pdf({path:'/tmp/question-table.pdf',format:'Letter',printBackground:true});
      }
      await page.getByText('Try it now').click();
      await page.getByText(catalog.work.prompt).waitFor();
      await page.clock.setFixedTime(new Date(2026,0,2,12));
      await page.reload();
      await page.getByText(catalog.belonging.prompt).waitFor();
      await page.goto('https://local.test/why.html#table/habits');
      const q=catalog.habits;
      await tap(q.actions[1]);
      await tap('Change my choice');
      await tap(q.actions[0]);
      await tap(q.reasons[0][0]);
      await page.getByText(q.followUp).waitFor();
      await fits();
      if (process.env.CAPTURE_TABLE) await page.screenshot({path:'/tmp/answer-'+width+'.png'});
      await tap('Compare face to face');
      assert.ok(!(await page.locator('body').innerText()).includes(q.reasons[0][0]));
      await tap('Show my choice');
      await page.getByText(q.reasons[0][0],{exact:true}).waitFor();
      await tap('Cover my answer');
      await tap('Done');
      assert.ok(!(await page.locator('body').innerText()).includes(q.reasons[0][0]));
      await tap('Pick another question');
      await tap('Community');
      await page.getByText(catalog.community.prompt).waitFor();
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
      assert.deepEqual(errors,[]);
      assert.ok(requests.every(path=>['/table.html','/assets/guess-today.svg','/why.html','/js/why.js','/js/situations.json','/assets/images/logo-wordmark.png'].includes(path)));
      console.log(width,'table card, rotation, two taps, cover, reveal and reset passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
