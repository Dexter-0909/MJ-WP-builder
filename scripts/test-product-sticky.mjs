#!/usr/bin/env node
/** Read-only regression for a short Simple and long Standard reading region. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
const site=process.env.PRODUCT_STICKY_TEST_URL;
if(!site||!['localhost','127.0.0.1'].includes(new URL(site).hostname))throw Error('Existing loopback site required');
const paths=(process.env.PRODUCT_STICKY_TEST_PATHS||'/products/m20-utility-setup-excavator/,/products/m20-enclosed-cab-excavator/').split(',');
const out=process.env.PRODUCT_STICKY_TEST_OUTPUT||'.lab/evidence/product-sticky';mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), bContext = await b.newContext(),p=await bContext.newPage(),rows=[];
const pDisplay=await p.context().newCDPSession(p);
const pause=()=>new Promise(r=>setTimeout(r,150));
try{
for(const state of ['anonymous','logged-in']){
 if(state==='logged-in'){await p.goto(new URL('/wp-login.php',site).href);await p.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);await new Promise(r=>setTimeout(r,600));}
 for(const path of paths){
  await p.setViewportSize({width:1440,height:1000});await pDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});await p.goto(new URL(path,site).href);await pause();
  const start=await p.evaluate(`document.querySelector('.product-reading-layout').getBoundingClientRect().top+scrollY`);
  for(const [phase,y]of [['reading',start+200],['end',1e6]]){
   await p.evaluate(`scrollTo({top:${y},behavior:'instant'})`);await pause();
   const m=await p.evaluate(`(()=>{const n=document.querySelector('.product-section-nav'),i=document.querySelector('.product-inquiry'),r=n.getBoundingClientRect();return{navBottom:r.bottom-parseFloat(getComputedStyle(n).borderBottomWidth),formTop:i.getBoundingClientRect().top,tall:i.classList.contains('is-tall'),scroll:scrollY};})()`);
   assert.equal(m.tall,false,`${state} ${path} normal viewport`);assert.ok(Math.abs(m.navBottom-m.formTop)<1,`${state} ${path} ${phase}: divider ${m.navBottom} form ${m.formTop}`);rows.push({state,path,phase,...m});
  }
  await p.setViewportSize({width:1440,height:500});await pDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:500,mobile:false,deviceScaleFactor:1});await pause();
  const tallGeometry=()=>p.evaluate(`(()=>{const i=document.querySelector('.product-inquiry'),c=i.firstElementChild,r=document.querySelector('.product-reading-layout');return{scroll:scrollY,top:i.getBoundingClientRect().top,bottom:i.getBoundingClientRect().bottom,height:c.getBoundingClientRect().height,regionBottom:r.getBoundingClientRect().bottom,stop:parseFloat(getComputedStyle(document.querySelector('main')).getPropertyValue('--product-inquiry-top')),position:getComputedStyle(i).position,tall:i.classList.contains('is-tall'),overflow:getComputedStyle(c).overflowY};})()`);
  await p.evaluate(`scrollTo({top:${start+500},behavior:'instant'})`);await pause();
  const down=await tallGeometry();
  assert.equal(down.tall,true,'short viewport detects long form');assert.equal(down.position,'sticky','long form keeps directional sticky');assert.equal(down.overflow,'visible','no nested form scrollbar');assert.ok(down.bottom<=down.regionBottom+1,'form stays inside reading region');
  await p.evaluate(`scrollTo({top:${down.scroll-40},behavior:'instant'})`);await pause();
  const up=await tallGeometry();
  const expected=Math.min(down.top+(down.scroll-up.scroll),up.stop,up.regionBottom-up.height);
  assert.ok(Math.abs(up.top-expected)<1,`${state} ${path} reversal does not jump: ${up.top} vs ${expected}`);
  await p.evaluate(`scrollTo({top:${start+70},behavior:'instant'})`);await pause();
  const returned=await tallGeometry();
  const divider=await p.evaluate(`(()=>{const n=document.querySelector('.product-section-nav');return n.getBoundingClientRect().bottom-parseFloat(getComputedStyle(n).borderBottomWidth);})()`);
  if (returned.regionBottom-returned.height>=returned.stop) {
    assert.ok(Math.abs(returned.top-divider)<1,`${state} ${path} upward return aligns at divider`);
  } else {
    assert.ok(Math.abs(returned.bottom-returned.regionBottom)<1,`${state} ${path} short region releases the form at its boundary`);
  }
  rows.push({state,path,phase:'tall-down',...down},{state,path,phase:'tall-reversal',...up},{state,path,phase:'tall-up',...returned});
  await p.setViewportSize({width:390,height:844});await pDisplay.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});await pause();assert.ok(await p.evaluate(`document.documentElement.scrollWidth<=innerWidth+1&&getComputedStyle(document.querySelector('.product-inquiry')).position!=='sticky'&&document.querySelector('.product-section-nav').style.transform===''`),'mobile stack resets release transform');rows.push({state,path,phase:'mobile'});
 }
}
writeFileSync(out+'/result.json',JSON.stringify({pass:true,rows},null,2)+'\n');console.log('PASS '+rows.length+' sticky geometry/tall/mobile scenarios');
}finally{await b.close();}
