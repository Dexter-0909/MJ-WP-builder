import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const url=process.env.CATEGORY_RESPONSIVE_TEST_URL;
if(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw new Error('Existing loopback category URL required');
const site=new URL(url).origin,out=process.env.CATEGORY_RESPONSIVE_TEST_OUTPUT||'.lab/evidence/category-responsive';
mkdirSync(out,{recursive:true});
const logged=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), loggedContext = await logged.newContext(),anon=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), anonContext = await anon.newContext(),admin=await loggedContext.newPage(),front=await anonContext.newPage();
const adminDisplay=await admin.context().newCDPSession(admin);
const frontDisplay=await front.context().newCDPSession(front);
const results=[];
try{
await admin.goto(site+'/wp-login.php');await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);await new Promise(r=>setTimeout(r,700));
for(const [state,page]of [['logged-in',admin],['anonymous',front]])for(const width of [320,390,600,601,640,641,761,782,783,900,901,1440]){
await page.setViewportSize({width,height:844});await (page===admin?adminDisplay:frontDisplay).send('Emulation.setDeviceMetricsOverride',{width,height:844,mobile:width<=640,deviceScaleFactor:1});await page.goto(url);await page.evaluate("[...document.images].forEach(i=>i.loading='eager')");await page.evaluate('document.fonts.ready');
const metrics=await page.evaluate(`(()=>{const h=document.querySelector('.site-header'),bar=document.querySelector('#wpadminbar'),right=document.querySelector('.category-content-section.image-right');right.scrollIntoView({block:'center',behavior:'instant'});return {width:innerWidth,bar:bar?{position:getComputedStyle(bar).position,bottom:bar.getBoundingClientRect().bottom}:null,headerTop:h.getBoundingClientRect().top,rows:[...document.querySelectorAll('.category-content-section')].map(e=>({row:e.getBoundingClientRect().width,text:e.querySelector('.category-section-copy').getBoundingClientRect().width,image:e.querySelector('.category-section-media')?.getBoundingClientRect().width||0,stacked:!e.querySelector('.category-section-media')||e.querySelector('.category-section-media').getBoundingClientRect().top>=e.querySelector('.category-section-copy').getBoundingClientRect().bottom-1,columns:getComputedStyle(e).gridTemplateColumns})),nav:[...document.querySelectorAll('.product-section-nav a')].map(a=>a.textContent.trim()),overflow:document.documentElement.scrollWidth>innerWidth+1};})()`);
await new Promise(r=>setTimeout(r,150));metrics.headerTop=await page.evaluate("document.querySelector('.site-header').getBoundingClientRect().top");
await page.evaluate(`(async()=>{await Promise.all([...document.querySelectorAll('.category-section-media img')].map(i=>i.decode()));})()`);
results.push({state,width,...metrics});writeFileSync(out+'/'+'viewport-'+state+'-'+width+'.png',await page.screenshot());
{assert.equal(metrics.overflow,false,state+' '+width+' overflow');const expected=state==='logged-in'&&width>600?(width<=782?46:32):0;assert.ok(Math.abs(metrics.headerTop-expected)<1,state+' '+width+' header top '+metrics.headerTop+' expected '+expected);if(width<=640)assert.ok(metrics.rows.every(r=>r.text>=r.row*.95&&(!r.image||r.image>=r.row*.95)&&r.stacked),state+' '+width+' each module fills mobile column');assert.equal(metrics.nav[0],'Guide');assert.ok(metrics.nav.every(t=>['Guide','Attributes','FAQ'].includes(t)),'short navigation labels');assert.ok(await page.evaluate("[...document.querySelectorAll('.product-section-nav a')].every(a=>document.querySelector(a.getAttribute('href')))"),'rendered navigation targets');}}
writeFileSync(out+'/result.json',JSON.stringify({results,pass:true},null,2));console.log('PASS '+results.length+' logged-in/anonymous viewport scenarios');
}finally{await logged.close();await anon.close();}
