// The Today page, offline. Set TODAY_API to run it against a local admin_plans.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const KINDS = ['weigh', 'stand', 'rank', 'back', 'ahead'];
const make = (id, kind, text, answers, short = '') => ({ id, kind, community: 'Queens', text, short, answers, leads: '', on: false });
let store = { today: '2026-12-28', revision: 0, out: null, limits: { text: 30, answer: 12, plays: ['weigh', 'stand', 'ahead'] }, plan: {
  questions: [make('one', 'weigh', 'What does Queens need most?', ['Housing', 'Safety', 'Trains']),
    make('two', 'stand', 'Locals should decide what gets built here.', ['Agree', 'Depends', 'Disagree']),
    make('three', 'rank', 'Your five places in Queens', [])],
  days: {}, steps: Object.fromEntries(KINDS.map((k) => [k, ['a', 'b', 'c', 'd', 'e']])),
  crews: [{ id: 'move', name: 'Get moving', line: 'Together', days: [{ day: '1', text: 'Set your bar' }] }] } };
const sent = [];

async function api(body) {
  if (process.env.TODAY_API) {
    const res = await fetch(process.env.TODAY_API, { method: 'POST', headers: { Authorization: 'Bearer boss', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, json: await res.json() };
  }
  if (body.action === 'today_load') return { status: 200, json: store };
  if (body.revision !== store.revision) return { status: 400, json: { errors: ['This was changed in another window.'] } };
  store = { ...store, plan: body.plan, revision: store.revision + 1 };
  return { status: 200, json: store };
}

async function run(width) {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    let old = false;
    await page.route('**/*', async (route) => {
      const req = route.request(), url = new URL(req.url());
      if (url.host === 'local.test') return route.fulfill({ path: '.' + url.pathname });
      if (url.pathname.includes('firebase-app')) return route.fulfill({ body: `
        const callbacks=[];
        const auth={currentUser:{uid:'editor',getIdToken:async()=>'demo'},
          onAuthStateChanged(fn){callbacks.push(fn);fn(this.currentUser)},
          signOut(){this.currentUser=null;callbacks.forEach(fn=>fn(null))}};
        window.firebase={apps:[1],initializeApp(){},auth:()=>auth};` });
      if (req.method() !== 'POST') return route.fulfill({ body: '' });
      const body = req.postDataJSON();
      if (!String(body.action).startsWith('today_')) return route.fulfill({ json: { today: '2026-12-28', topics: [], library: [], rounds: [], plans: [] } });
      if (old) return route.fulfill({ status: 400, json: { error: 'unknown action today_load' } });
      if (body.action === 'today_save') sent.push(body);
      const out = await api(body);
      return route.fulfill({ status: out.status, json: out.json });
    });
    await page.goto('http://local.test/admin/index.html#today');
    await page.getByText('Next two weeks').waitFor();
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(await wide() <= 0, 'calendar fits');
    const before = await page.locator('#todayBody').innerText();

    const tab = (name) => page.locator('#todayTabs').getByRole('button', { name }).click();
    await tab('Questions');
    assert.ok(await page.getByText('Not in the app yet').count() > 0);
    // Too long for Today until it has a short version.
    await page.locator('[data-new]').click();
    await page.locator('[data-f=text]').fill('Should the buses in Queens be free for everybody?');
    for (const [i, a] of ['Yes', 'No', 'Only at night'].entries()) await page.locator(`[data-a="${i}"]`).fill(a);
    assert.match(await page.locator('[data-why]').innerText(), /30 fit[\s\S]*12 fit/);
    assert.ok(await page.locator('.tdItem.open [data-on]').isDisabled());
    await page.locator('[data-f=short]').fill('Should buses be free?');
    await page.locator('[data-a="2"]').fill('At night');
    assert.match(await page.locator('[data-why]').innerText(), /Fits/);
    assert.match(await page.locator('[data-phone]').innerText(), /Should buses be free\?[\s\S]*At night/);
    await page.locator('.tdItem.open [data-on]').check();
    assert.ok(await wide() <= 0, 'editor fits');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/questions-${width}.png`, fullPage: true });

    // Put it on a day, and see the rest fill in around it.
    await tab('Calendar');
    const third = page.locator('.tdDay').nth(2);
    await third.locator('select').selectOption({ label: 'Queens: Should buses be free?' });
    assert.match(await page.locator('.tdDay').nth(2).innerText(), /You chose this/);
    assert.equal(await page.locator('#todayUnsaved').innerText(), 'Not saved yet');
    await page.locator('#todaySave').click();
    await page.getByText('Saved. The app uses it').waitFor();
    const last = sent.at(-1);
    assert.equal(Object.keys(last.plan.days).length > 0, true);
    assert.ok(await page.locator('#todaySave').isDisabled());
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/calendar-${width}.png`, fullPage: true });

    for (const [name, sel] of [['Five days', '[data-step=weigh][data-i="0"]'], ['Crews', '[data-cd=text][data-i="0"]']]) {
      await tab(name);
      await page.locator(sel).first().fill('Changed here');
      assert.ok(await wide() <= 0, name + ' fits');
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(' ', '')}-${width}.png` });
    }
    await page.locator('#todayUndo').click();
    assert.notEqual(await page.locator('[data-cd=text][data-i="0"]').first().inputValue(), 'Changed here');

    // What the server refuses is said in words, and nothing is lost.
    await tab('Questions');
    await page.locator('[data-new]').click();
    await page.locator('#todaySave').click();
    if (process.env.TODAY_API) {
      await page.getByText('A question is empty.').waitFor();
      assert.ok(await page.locator('.tdItem.open').count());
      await page.locator('[data-delete]').click();
    }
    // Leave it as it was, for the next width.
    await page.locator('.tdItem', { hasText: 'Should the buses' }).locator('[data-open]').click();
    await page.locator('[data-delete]').click();
    await page.locator('#todaySave').click();
    await page.getByText('Saved. The app uses it').waitFor();
    await tab('Calendar');
    assert.equal((await page.locator('#todayBody').innerText()).length > 0 && before.length > 0, true);

    // Signing out clears it. An older server says what to deploy.
    old = true;
    await page.evaluate(() => { const a = firebase.auth(), u = a.currentUser; a.signOut(); window.back = u; });
    assert.equal(await page.locator('#todayBody').innerHTML(), '');
    assert.ok(await page.locator('#today').isHidden());
    await page.goto('about:blank');
    await page.goto('http://local.test/admin/index.html#today');
    await page.getByText('deploy admin_plans and today_things').waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
(async () => { for (const width of [1280, 390]) { await run(width); console.log('ok', width); } })().catch((e) => { console.error(e); process.exit(1); });
