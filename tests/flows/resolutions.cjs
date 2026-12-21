const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  for(const width of [360,1280]){
   const page=await browser.newPage({viewport:{width,height:840}});
   const errors=[];
   page.setDefaultTimeout(3000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
     assert.equal(new URL(route.request().url()).pathname,'/resolutions.html');
     return route.fulfill({path:'resolutions.html'});
   });
   await page.goto('https://local.test/resolutions.html');
   assert.ok(await page.isDisabled('.primary'));
   if(process.env.CAPTURE)await page.screenshot({path:'../pilot-'+width+'.png',fullPage:true});
   for(const choice of ['Meet new people','Time']){
     await page.getByText(choice,{exact:true}).click();
     await page.click('.primary');
   }
   await page.fill('textarea','<b>Walk</b>');
   await page.click('.primary');
   await page.getByText('<b>Walk</b>').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.click('.primary');
   assert.ok(await page.isDisabled('.primary'));
   assert.deepEqual(errors,[]);
   console.log(width,'resolution demo passed');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
