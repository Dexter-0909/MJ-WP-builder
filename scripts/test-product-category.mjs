#!/usr/bin/env node
/** Native CMS and responsive category acceptance using owned records, never whole-site seed. */
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync, readFileSync, unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const site=process.env.EDITOR_TEST_URL;
if(!site||!['localhost','127.0.0.1'].includes(new URL(site).hostname))throw new Error('Loopback WordPress required; install the scoped product-category.php helper first');
const output=resolve(process.env.EDITOR_TEST_OUTPUT||'.lab/evidence/product-category');
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext();
const admin=await browserContext.newPage(),front=await browserContext.newPage();
const frontDisplay=await front.context().newCDPSession(front);
const checks=[];
const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS '+name);};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function nav(page,path){await page.goto(new URL(path,site).href);}
async function api(operation){const r=await admin.evaluate(`fetch('/wp-admin/admin-ajax.php',{method:'POST',body:new URLSearchParams({action:'starter_category_qa',operation:${JSON.stringify(operation)},_ajax_nonce:window.starterCategoryNonce})}).then(r=>r.json())`);assert.equal(r.success,true,JSON.stringify(r));return r.data;}
async function save(){const loaded=admin.waitForEvent('load', {timeout: 30000});await admin.evaluate(`window.tinymce?.triggerSave();document.querySelector('#edittag input[type=submit]').click()`);await loaded;await pause(300);}
const rowsSelector='[data-name=category_content_sections]>.acf-input>.acf-repeater>table>tbody>.acf-row:not(.acf-clone)';
async function shot(name){writeFileSync(resolve(output,name+'.png'),await front.screenshot());}
const seedHelperDir=process.env.EDITOR_TEST_SEED_HELPER_DIR;
const seedHelper=seedHelperDir?resolve(seedHelperDir,'category-seed-functions.php'):null;
let fixture,cleaned=false,seedHelperCreated=false;
try{
if(seedHelper){
  const seed=readFileSync('examples/classic-b2b-starter/scripts/seed.php','utf8');
  const start=seed.indexOf('function starter_spec_rows('),end=seed.indexOf('function starter_rebuild_nav_enabled(');
  assert.ok(start>=0&&end>start);
  writeFileSync(seedHelper,'<?php\n'+seed.slice(start,end),{flag:'wx'});seedHelperCreated=true;
}
  await admin.setViewportSize({width:1440,height:1000});await front.setViewportSize({width:1440,height:1000});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  await nav(admin,'/wp-login.php');
  await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);
  await pause(800);await nav(admin,'/wp-admin/');
  fixture=await api('setup');
  check('changed PHP parses in the actual WordPress runtime',fixture.parse.length===4);
  const profileHash=fixture.profile_hash;
  check('partial rows omitted and automatic alternation follows valid rows',fixture.data.content_sections.length===4&&fixture.data.content_sections[0].position==='left'&&fixture.data.content_sections[1].position==='right'&&fixture.data.content_sections[2].position==='left');
  check('nested module rich text safely formatted',fixture.data.content_sections[0].body.includes('<strong>rich content</strong>')&&!fixture.data.content_sections[0].body.includes('<script'));
  check('specifications preserve zero and omit incomplete rows',fixture.data.specifications.length===1&&fixture.data.specifications[0].value==='0');
  check('incomplete FAQ omitted',fixture.data.faq.length===1);
  if(seedHelper){const imported=await api('seed-import');check('actual seeder preserves six-field modules, nested tables and legacy zero values',imported.structured_import);check('actual seeder preserves explicit empty module import',imported.explicit_clear);await api('setup');}
  const edit='/wp-admin/term.php?taxonomy=product_collection&post_type=starter_product&tag_ID='+fixture.ids.term;
  await nav(admin,edit);
  check('one complete Category content editor with five Standard tabs',await admin.evaluate(`(()=>{const tabs=[...document.querySelectorAll('.acf-tab-wrap .acf-tab-button')].filter(t=>t.getClientRects().length&&getComputedStyle(t).visibility!=='hidden').map(t=>t.textContent.trim());return document.querySelectorAll('#edittag .acf-tab-wrap').length===1&&JSON.stringify(tabs)===JSON.stringify(['Introduction','Media & text modules','Buying guide','Attributes & FAQ','Inquiry']);})()`));
  await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=category_template] select');e.value='catalogue';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await pause(100);
  check('native ACF conditions switch Standard modules and legacy layout tabs',await admin.evaluate(`(()=>{const visible=[...document.querySelectorAll('.acf-tab-wrap .acf-tab-button')].filter(t=>t.getClientRects().length&&getComputedStyle(t).visibility!=='hidden').map(t=>t.textContent.trim());return !visible.includes('Media & text modules')&&visible.includes('Applications');})()`));
  await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=category_template] select');e.value='standard';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await pause(100);
  await admin.evaluate(`document.querySelector('.acf-tab-button[data-key=field_tc_tab_sections]').click()`);
  check('shared factory mode hides custom media and body fields',await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(rowsSelector)})];const r=rows.find(r=>r.querySelector('[data-name=content_source] select').value==='shared_factory');return r.querySelector('[data-name=image]').classList.contains('acf-hidden')&&r.querySelector('[data-name=body]').classList.contains('acf-hidden');})()`));
  check('native bounded sortable Repeater and full media editor',await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=category_content_sections]');return e.querySelector('.acf-repeater').dataset.max==='20'&&!!e.querySelector('.acf-row-handle.order')&&!!e.querySelector('[data-name=body] .wp-media-buttons');})()`));
  await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=category_content_sections]');e.querySelector('.acf-actions [data-event=add-row]').click();const rows=[...document.querySelectorAll(${JSON.stringify(rowsSelector)})];const added=rows.at(-1);added.querySelector('[data-name=title] input').value='QA newly added module';const body=added.querySelector('[data-name=body] textarea');body.value='<p>Saved newly added module.</p>';window.tinymce?.get(body.id)?.setContent(body.value);added.querySelector('[data-name=image_position] select').value='right';rows[1].remove();})()`);
  await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(rowsSelector)})];rows.forEach(r=>{if(!r.classList.contains('-collapsed'))r.querySelector('[data-event=collapse-row]')?.click();});document.querySelector('[data-name=category_content_sections]').scrollIntoView({block:'start',behavior:'instant'});})()`);
  await pause(200);
  const drag=await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(rowsSelector)})];const a=rows.at(-1).querySelector('.acf-row-handle.order').getBoundingClientRect(),b=rows[0].querySelector('.acf-row-handle.order').getBoundingClientRect();return {x:a.x+a.width/2,from:a.y+a.height/2,to:b.y+4};})()`);
  await admin.mouse.move(drag.x,drag.from);
  await admin.mouse.down();
  for(let step=1;step<=12;step++){await admin.mouse.move(drag.x,drag.from+(drag.to-drag.from)*step/12);await pause(25);}
  await admin.mouse.up();await pause(200);
  check('native ACF mouse dragging reorders the module',await admin.evaluate(`document.querySelector(${JSON.stringify(rowsSelector)}).querySelector('[data-name=title] input').value==='QA newly added module'`));
  await save();await nav(admin,edit);
  check('native save and reopen preserve addition, removal and ordering',await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(rowsSelector)})];return rows.length===5&&rows[0].querySelector('[data-name=title] input').value==='QA newly added module'&&!rows.some(r=>r.querySelector('[data-name=title] input').value==='Incomplete title only');})()`));
  await admin.evaluate(`document.querySelector('.acf-tab-button[data-key=field_tc_tab_selection]').click()`);
  const tableRows='[data-name=category_attribute_tables]>.acf-input>.acf-repeater>table>tbody>.acf-row:not(.acf-clone)';
  await admin.evaluate(`(()=>{const table=document.querySelector('[data-name=category_attribute_tables]');table.querySelector(':scope>.acf-input>.acf-repeater>.acf-actions [data-event=add-row]').click();const rows=[...document.querySelectorAll(${JSON.stringify(tableRows)})];const added=rows.at(-1);added.querySelector('[data-name=title] input').value='QA native added table';added.querySelector('[data-name=rows]>.acf-input>.acf-repeater>.acf-actions [data-event=add-row]').click();const row=added.querySelector('[data-name=rows] .acf-row:not(.acf-clone)');row.querySelector('[data-name=label] input').value='Native attribute';row.querySelector('[data-name=value] input').value='12';row.querySelector('[data-name=unit] input').value='mm';rows.find(r=>r.querySelector('[data-name=title] input').value==='Incomplete named table')?.remove();})()`);
  await save();await nav(admin,edit);
  check('native named tables save and reopen with nested attributes and units',await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(tableRows)})];return rows.length===2&&rows[1].querySelector('[data-name=title] input').value==='QA native added table'&&rows[1].querySelector('[data-name=unit] input').value==='mm';})()`));
  const saved=await api('inspect');
  check('CMS order and explicit image position reach the renderer',saved.data.content_sections[0].title==='QA newly added module'&&saved.data.content_sections[0].position==='right');
  check('named parameter tables filter incomplete rows and preserve units',saved.data.attribute_tables.length===2&&saved.data.attribute_tables[0].rows[0].value==='0 mm'&&saved.data.attribute_tables[1].rows[0].value==='12 mm');
  await admin.evaluate(`document.querySelector('.acf-tab-button[data-key=field_tc_tab_selection]').click();[...document.querySelectorAll(${JSON.stringify(tableRows)})].forEach(r=>{if(!r.classList.contains('-collapsed'))r.querySelector('[data-event=collapse-row]').click();});document.querySelector('[data-name=category_attribute_tables]').scrollIntoView({block:'start',behavior:'instant'});`);
  await pause(150);
  const tableDrag=await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll(${JSON.stringify(tableRows)})];const a=rows[1].querySelector('.acf-row-handle.order').getBoundingClientRect(),b=rows[0].querySelector('.acf-row-handle.order').getBoundingClientRect();return {x:a.x+a.width/2,from:a.y+a.height/2,to:b.y+4};})()`);
  await admin.mouse.move(tableDrag.x,tableDrag.from);
  await admin.mouse.down();
  for(let step=1;step<=12;step++){await admin.mouse.move(tableDrag.x,tableDrag.from+(tableDrag.to-tableDrag.from)*step/12);await pause(25);}
  await admin.mouse.up();await pause(150);await save();await nav(admin,edit);
  check('native named table dragging survives save and reopen',(await api('inspect')).data.attribute_tables[0].title==='QA native added table');
  check('shared factory facts use the existing Business Profile',saved.profile_hash===profileHash&&saved.data.content_sections.some(s=>s.factory.name));
  await nav(front,fixture.url);
  check('hero image, clean category layout and real card specifications',await front.evaluate(`!!document.querySelector('.category-media img[srcset]')&&!document.querySelector('.breadcrumbs,.category-range-nav')&&[...document.querySelectorAll('.category-card-specs')].every(e=>e.querySelectorAll('div').length===2)&&document.querySelectorAll('.category-card-specs').length>0`));
  check('saved modules render in the CMS order, text-only module fills the row',await front.evaluate(`document.querySelector('.category-content-section h2').textContent==='QA newly added module'&&document.querySelector('.category-content-section.no-media .category-section-copy')!==null`));
  check('guide is expanded with saved media and a real shared form',await front.evaluate(`!!document.querySelector('#buying-guide article img')&&!!document.querySelector('#buying-guide video')&&!document.querySelector('details:has(#buying-guide)')&&!!document.querySelector('#product-inquiry form input[name=wb_attribution_payload]')`));
  check('short navigation points only to rendered guide attributes and FAQ',await front.evaluate(`(()=>{const a=[...document.querySelectorAll('.product-section-nav a')];return JSON.stringify(a.map(e=>e.textContent.trim()))===JSON.stringify(['Guide','Attributes','FAQ'])&&a.every(e=>document.querySelector(e.getAttribute('href')))&&document.querySelectorAll('#category-attributes .product-table-group').length===3;})()`));
  await shot('desktop');
  const page2=await front.evaluate(`document.querySelector('.pagination .next')?.href`);
  check('real main-query pagination has a second page',!!page2);
  await nav(front,page2);
  check('later page omits modules, guide and navigation while retaining inquiry',await front.evaluate(`!document.querySelector('.category-content-sections,#buying-guide,.product-section-nav')&&!!document.querySelector('#product-inquiry form')`));
  await nav(front,fixture.parent_url);
  check('parent category query includes child products without range strip',await front.evaluate(`document.querySelectorAll('.category-products .card').length>0&&!document.querySelector('.category-range-nav')`));
  await nav(front,fixture.empty_url);
  check('zero-product range keeps useful empty state and contact form',await front.evaluate(`!!document.querySelector('.category-products .empty-state')&&!document.querySelector('.category-media,.category-content-sections,.product-section-nav')&&!!document.querySelector('#product-inquiry form')`));
  for(const width of [1440,1024,768,390,320]){
    await front.setViewportSize({width,height:1000});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width,height:1000,mobile:width<641,deviceScaleFactor:1});await nav(front,fixture.url);
    check('no horizontal page overflow at '+width,await front.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`));
    await front.evaluate(`document.querySelector('.product-reading-layout').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);
    if(width>900)check('desktop inquiry begins at navigation divider at '+width,await front.evaluate(`(()=>{const n=document.querySelector('.product-section-nav').getBoundingClientRect(),f=document.querySelector('.product-inquiry').getBoundingClientRect();return Math.abs(f.top-(n.bottom-1))<2;})()`));
    else check('mobile form follows the complete guide at '+width,await front.evaluate(`(()=>{const g=document.querySelector('.product-reading').getBoundingClientRect(),f=document.querySelector('#product-inquiry').getBoundingClientRect();return f.top>=g.bottom&&getComputedStyle(document.querySelector('#product-inquiry')).position==='static';})()`));
    if(width===390)await shot('mobile-guide');
  }
  await front.setViewportSize({width:1440,height:520});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:520,mobile:false,deviceScaleFactor:1});await nav(front,fixture.url);await front.evaluate(`document.querySelector('.product-reading-layout').scrollIntoView({behavior:'instant'})`);await pause(100);
  check('short viewport uses page scrolling for a tall form',await front.evaluate(`document.querySelector('.product-inquiry').classList.contains('is-tall')&&getComputedStyle(document.querySelector('.product-inquiry')).position==='static'&&getComputedStyle(document.querySelector('.product-inquiry-card')).overflowY!=='auto'`));
  // Delete every module through the native editor save, proving the last-item contract.
  await nav(admin,edit);await admin.evaluate(`[...document.querySelectorAll(${JSON.stringify(rowsSelector)})].forEach(e=>e.remove())`);await save();await nav(admin,edit);
  await admin.evaluate(`[...document.querySelectorAll(${JSON.stringify(tableRows)})].forEach(e=>e.remove())`);await save();await nav(admin,edit);
  check('deleting the last named table stays empty after save',(await api('inspect')).data.attribute_tables.length===0);
  const cleared=await api('inspect');check('saving the last module deletion remains empty',cleared.data.content_sections.length===0);
  await nav(front,fixture.url);check('last deletion omits the entire region and its dividers',await front.evaluate(`!document.querySelector('.category-content-sections,.category-content-section')`));
  await api('empty');await nav(front,fixture.url);
  check('cleared hero, rich guide, FAQ and table have no empty UI or legacy resurrection',await front.evaluate(`!document.querySelector('.category-media,.category-intro,.product-section-nav,#buying-guide,#category-attributes,#faq')&&!document.body.innerText.includes('Legacy row')&&!document.body.innerText.includes('Legacy category description')&&!!document.querySelector('.no-guide #product-inquiry form')`));
  check('shared profile remains unchanged after all CMS operations',(await api('inspect')).profile_hash===profileHash);
  await front.setViewportSize({width:1440,height:1000});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});await nav(front,fixture.product_url);
  check('existing Simple product retains Description navigation and inquiry',await front.evaluate(`!!document.querySelector('.product-default .product-section-nav a[href="#product-details"]')&&!!document.querySelector('.product-default #product-inquiry form')`));
  await api('cleanup');cleaned=true;
  writeFileSync(resolve(output,'result.json'),JSON.stringify({site,checks,ownedFixtureCleaned:true,uncovered:['External notification and inbox not exercised; no production deployment']},null,2)+'\n');
}finally{
  if(fixture&&!cleaned){try{await api('cleanup');}catch(error){console.error('OWNED FIXTURE CLEANUP FAILED:',error.message);}}
  if(seedHelperCreated)unlinkSync(seedHelper);
  await browser.close();
}
