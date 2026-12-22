// Only the static HTML is served. No assets, accounts or network services.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  try{
    for(const width of [360,1280]){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(3000);
      const errors=[],requests=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        requests.push(route.request().url());
        return route.fulfill({path:'discover.html'});
      });
      await page.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:async x=>window.shared=x});});
      await page.clock.install();
      await page.goto('https://local.test/discover.html');
      const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const click=async i=>{await page.locator('.actions button').nth(i).click();await fits()};
      const shot=async name=>{if(process.env.CAPTURE)await page.screenshot({path:'../discover-'+name+width+'.png',fullPage:true})};
      const choose=async id=>{await page.click('[data-id='+id+']');await page.waitForSelector('.play');await fits()};
      const home=async()=>{await page.click('#home');await page.waitForSelector('.cards')};
      await fits();await shot('home');
      await choose('match');await click(0);await click(1);await page.click('.nums button:nth-child(4)');
      await page.getByText('You read the room!').waitFor();
      await click(0);await shot('fan');await click(0);
      await page.getByText('A question for Pine').waitFor();
      await click(1);await click(0);
      await page.clock.fastForward(301000);
      await page.getByText('Time’s up').waitFor();
      await home();
      await choose('london');await click(1);await click(0);await shot('food');
      await page.getByText(/Sesame noodles/).waitFor();
      await click(2);await click(0);await click(1);await click(1);
      await page.getByText('Keep exploring.').waitFor();
      await home();
      await choose('why');await click(1);await click(1);await click(0);await click(2);
      await page.getByText('Pass to Player 2').waitFor();
      assert.doesNotMatch(await page.innerText('body'),/Time to recharge|four-day week/);
      await click(0);await click(0);await click(1);await click(2);
      await page.getByText('Pass to Player 1').waitFor();
      await click(0);await click(1);
      await page.getByText('Same choice, different reasons.').waitFor();
      assert.equal(await page.getByText('Guessed correctly!').count(),2);
      await shot('reveal');await page.click('#share');
      assert.equal(await page.evaluate(()=>window.shared.url),'https://iperspective.app/discover.html#why');
      await click(1);await click(0);await click(2);await click(0);await click(1);await click(2);
      await page.getByText('Keep talking').waitFor();
      await home();
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,['https://local.test/discover.html']);
      console.log(width,'discovery, timeout, private handoff, local play and clean links passed');
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
