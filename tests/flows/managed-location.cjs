// Run from the website root with Playwright and Chromium. All traffic is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run(width) {
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
    try {
        const page = await browser.newPage({viewport:{width, height:810}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(4000);
        page.on('dialog', dialog => dialog.accept());
        const org = {id:'location', organizationName:'Fitness', city:'Glendale', claimAvailable:true,
            members:21, description:'An example', updates:[]};
        let status;
        await page.route('**/*', async route => {
            const req = route.request(), url = new URL(req.url());
            if (url.host === 'local.test') return route.fulfill({path:'.'+url.pathname});
            if (url.pathname.includes('firebase-app')) {
                return route.fulfill({body:`
                    const user = {uid:'operator', email:'operator@example.invalid', emailVerified:true,
                        getIdToken:async()=> 'offline', reload:async()=>{}};
                    const fake = {currentUser:user,onAuthStateChanged(fn){fn(user)}};
                    window.firebase = {initializeApp(){},auth:()=>fake,firestore:()=>({
                        collection:()=>({get:async()=>({docs:[{id:'location',data:()=>(${JSON.stringify(org)})}]})})
                    })};`});
            }
            if (url.pathname.endsWith('location_service')) {
                const {data} = req.postDataJSON();
                if (data.action === 'claim') status = 'pending';
                if (data.action === 'update') org.updates.push(data);
                if (data.action === 'edit') org.description = data.description;
                const result = data.action === 'claims' ? {items:status ? [
                    {...org,status,manager:status === 'verified'}] : []} : org;
                return route.fulfill({json:{result}});
            }
            return route.fulfill({body:''});
        });
        await page.goto('https://local.test/organizations-manage.html');
        assert.deepEqual(errors,[]);
        await page.fill('#search','Glendale');
        await page.click('#matches button');
        await page.fill('[name=role]','Manager');
        await page.click('#request button');
        await page.waitForSelector('#requests:has-text("Under review")');
        status = 'verified';
        await page.click('#refresh');
        await page.getByText('Manage location',{exact:true}).click();
        await page.fill('[name=description]', 'Updated');
        await page.click('#about button');
        await page.waitForSelector('#message:text("Published")');
        await page.selectOption('#postKind','Challenge');
        await page.selectOption('[name=goal]','read');
        await page.fill('[name=message]', 'Try a chapter a day');
        await page.click('#post button');
        await page.waitForSelector('#updates:has-text("chapter")');
        assert.equal(org.updates[0].goal,'read');
        assert.equal(org.description,'Updated');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
        assert.deepEqual(errors,[]);
        console.log(width, 'claim, refresh, profile and challenge passed');
    } finally { await browser.close(); }
}
run(375).then(()=>run(1280)).catch(e=>{console.error(e);process.exitCode=1;});
