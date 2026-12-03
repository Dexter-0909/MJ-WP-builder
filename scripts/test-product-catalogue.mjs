#!/usr/bin/env node
/** Read-only acceptance of the existing native product archive and pagination. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const site=process.env.CATALOGUE_TEST_URL;
assert.ok(site&&['127.0.0.1','localhost'].includes(new URL(site).hostname),'Owned loopback required');
const out=resolve(process.env.CATALOGUE_TEST_OUTPUT||'.lab/evidence/product-catalogue');mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext(),page=await browserContext.newPage();
const pageDisplay=await page.context().newCDPSession(page);
const checks=[],cases=[];function check(name,value){assert.ok(value,name);checks.push(name);console.log('PASS '+name);}
async function nav(url){await page.goto(new URL(url,site).href);await page.bringToFront();}
try{
for(const width of [1440,1024,768,390,320]){
 await page.setViewportSize({width,height:1100});await pageDisplay.send('Emulation.setDeviceMetricsOverride',{width,height:1100,mobile:width<=390,deviceScaleFactor:1});await nav('/products/');
 const result=await page.evaluate(`(()=>{const main=document.querySelector('.product-catalogue'),grid=main?.querySelector('.catalogue-products .grid'),families=[...main?.querySelectorAll('.term-card')||[]];return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,h1:[...main?.querySelectorAll('h1')||[]].map(x=>x.textContent),headingLevels:[...main?.querySelectorAll('h1,h2,h3,h4,h5,h6')||[]].map(x=>Number(x.tagName.slice(1))),oldHero:!!main?.querySelector('.page-head,.breadcrumbs'),first:main?.firstElementChild.className,top:main?.firstElementChild.getBoundingClientRect().top,headerBottom:document.querySelector('.site-header').getBoundingClientRect().bottom,columns:grid?getComputedStyle(grid).gridTemplateColumns.split(' ').length:0,density:main?.querySelector('.catalogue-products').className,cards:[...grid?.querySelectorAll('.card')||[]].map(c=>({width:c.getBoundingClientRect().width,url:c.querySelector('.card-title a')?.href,more:c.querySelector('.more')?.textContent,specs:[...c.querySelectorAll('.category-card-specs>div')].map(x=>({key:x.querySelector('dt').textContent,value:x.querySelector('dd').textContent}))})),families:families.map(c=>({y:Math.round(c.querySelector('.term-media').getBoundingClientRect().top),cta:Math.round(c.querySelector('.term-more').getBoundingClientRect().top),url:c.href})),lastPage:[...main?.querySelectorAll('.pagination a.page-numbers')||[]].filter(x=>/^\\d+$/.test(x.textContent.trim())).sort((a,b)=>Number(b.textContent)-Number(a.textContent))[0]?.href};})()`);
 check(width+' catalogue starts directly with ranges and one visible H1',result.h1.length===1&&result.h1[0]==='Choose a product range'&&!result.oldHero&&result.first.includes('catalogue-families')&&result.top-result.headerBottom>=24&&result.top-result.headerBottom<=64);
 check(width+' visible headings preserve the page hierarchy',result.headingLevels.every((level,i)=>i===0?level===1:level<=result.headingLevels[i-1]+1));
 check(width+' all products uses expected readable columns',result.density.includes('product-columns-4')&&result.columns===(width>=1200?4:width>900?3:width>640?2:1)&&result.cards.length>=4&&!result.overflow&&result.cards.every(c=>c.width>(width<=640?width*.7:150)));
 const rows=new Map();for(const c of result.families){const row=rows.get(c.y)||[];row.push(c.cta);rows.set(c.y,row);}
 check(width+' Explore range aligns within each row without fixed copy height',[...rows.values()].every(v=>Math.max(...v)-Math.min(...v)<=1));
 check(width+' range and product links remain real and parameter rows populated',result.families.length>=4&&result.families.every(c=>c.url.includes('/product-category/'))&&result.cards.every(c=>c.url.includes('/products/')&&!c.more&&c.specs.length>0&&c.specs.every(s=>s.key&&s.value)));
 cases.push(result);if(width===1440||width===390){writeFileSync(resolve(out,'catalogue-'+width+'.png'),await page.screenshot());await page.evaluate("document.querySelector('.catalogue-products').scrollIntoView({behavior:'instant',block:'start'})");await new Promise(r=>setTimeout(r,200));writeFileSync(resolve(out,'products-'+width+'.png'),await page.screenshot());}
}
const last=cases[0].lastPage;if(last){await page.setViewportSize({width:1440,height:1000});await pageDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});await nav(last);check('pagination keeps catalogue density instead of enlarging the final card',await page.evaluate("!!document.querySelector('.product-catalogue .product-columns-4')&&getComputedStyle(document.querySelector('.catalogue-products .grid')).gridTemplateColumns.split(' ').length===4&&!!document.querySelector('.page-numbers.current')"));}
await nav(cases[0].families[0].url);check('category link still reaches the native category template',await page.evaluate("!!document.querySelector('.category-hero h1')"));
await nav(cases[0].cards[0].url);check('product link still reaches the native product template',await page.evaluate("!!document.querySelector('.product-hero h1')"));
writeFileSync(resolve(out,'result.json'),JSON.stringify({site,checks,cases,mode:'read-only; existing objects; no CMS writes'},null,2)+'\n');
}finally{await browser.close();}
