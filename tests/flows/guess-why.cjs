// No production traffic or messages. Exercise the static invite as a recipient.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const catalog = require('../../js/situations.json');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  try {
    for (const width of [340, 1280]) {
      const page = await browser.newPage({viewport:{width,height:750}});
      const errors = [], requests = [];
      page.on('pageerror',e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        requests.push(url.pathname + url.search);
        if (url.host !== 'local.test') return route.abort();
        return route.fulfill({path:'.'+url.pathname});
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', {value:async ({text}) => { window.reply = text; }});
      });
      await page.goto('https://local.test/why.html#habits');
      const click = name => page.getByRole('button',{name,exact:true}).click({timeout:3500});
      const q = catalog.habits;
      await click(q.actions[0]);
      await click('Back');
      await click(q.actions[1]);
      await click(q.reasons[1][0]);
      await click(q.actions[1]);
      await click(q.reasons[1][1]);
      assert.equal(await page.evaluate(()=>window.reply),undefined);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await click('Share my reply');
      const reply=await page.evaluate(()=>window.reply);
      assert.ok(reply.includes(q.followUp) && reply.includes(q.reasons[1][0]) && reply.includes(q.reasons[1][1]));
      await click('Choose a different topic');
      await click('Friendship');
      await page.getByText('Play this one with someone you know and trust.').waitFor({timeout:3000});
      assert.deepEqual(errors,[]);
      assert.ok(requests.every(path=>['/why.html','/js/why.js','/js/situations.json','/assets/images/logo-wordmark.png'].includes(path)));
      console.log(width,'private picks, preview, deliberate share and reset passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
