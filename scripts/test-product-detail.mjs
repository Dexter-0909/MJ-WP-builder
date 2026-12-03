#!/usr/bin/env node
/** Actual WordPress acceptance; install both local fixture PHP files first. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {URLSearchParams} from 'node:url';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const site = process.env.EDITOR_TEST_URL;
if (!site || !['127.0.0.1', 'localhost'].includes(new URL(site).hostname)) throw new Error('EDITOR_TEST_URL must be a disposable loopback WordPress');
const output = resolve(process.env.EDITOR_TEST_OUTPUT || '.lab/evidence/product-detail');
mkdirSync(output, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext();
const publicBrowser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), publicBrowserContext = await publicBrowser.newContext();
const admin = await browserContext.newPage(), front = await publicBrowserContext.newPage();
const frontInput = await front.context().newCDPSession(front);
const checks = [];
const check = (name, value) => {assert.ok(value, name); checks.push(name); console.log('PASS '+name);};
const pause = ms => new Promise(r => setTimeout(r, ms));
async function nav(page, path) {await page.goto(new URL(path, site).href);}
async function api(operation, extra = {}) {
  const r = await admin.evaluate(`fetch('/wp-admin/admin-ajax.php',{method:'POST',body:new URLSearchParams({action:'starter_product_detail',operation:${JSON.stringify(operation)},...${JSON.stringify(extra)},_ajax_nonce:window.starterEditingNonce})}).then(r=>r.json())`);
  assert.equal(r.success, true, JSON.stringify(r)); return r.data;
}
async function tab(key) {await admin.evaluate(`document.querySelector('.acf-tab-button[data-key="${key}"]').click()`);await pause(100);}
async function productTabs() {
  return admin.evaluate(`[...document.querySelectorAll('#acf-group_starter_product .acf-tab-button,#acf-group_starter_product_simple .acf-tab-button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>e.textContent.trim())`);
}
async function completeProductEditor(expected) {
  check('one complete '+expected+' content editor',await admin.evaluate(`(()=>{const groups=[...document.querySelectorAll('#acf-group_starter_product,#acf-group_starter_product_simple')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');return groups.length===1&&groups[0].id===${JSON.stringify('acf-'+expected)};})()`));
}
async function selectProductTemplate(value) {
  await admin.evaluate(`(()=>{const e=document.querySelector('#page_template');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  for(let i=0;i<80;i++) {
    const tabs=await productTabs();
    if(value==='default'?tabs.includes('Services')&&tabs.includes('Related products'):JSON.stringify(tabs)===JSON.stringify(['Gallery','Overview','Description']))return;
    await pause(150);
  }
  throw new Error('Native ACF template location refresh timed out: '+JSON.stringify(await productTabs()));
}
async function savedProductFields(id) {
  return admin.evaluate(`(async()=>{const r=await fetch('/wp-json/wp/v2/products/'+${id}+'?context=edit',{headers:{'X-WP-Nonce':wpApiSettings.nonce}});if(!r.ok)throw new Error('Product REST read '+r.status);return (await r.json()).acf;})()`);
}
async function save() {
  const loaded=admin.waitForEvent('load', {timeout: 30000});
  await admin.evaluate(`document.querySelector('#publish').click()`);await loaded;await pause(300);
  check('backend save returns editor',await admin.evaluate(`!!document.querySelector('#post')&&!document.body.innerText.includes('critical error')`));
}
async function screenshot(name) {
  await front.evaluate(`(async()=>{await Promise.all([...document.images].filter(i=>i.complete).map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));})()`);
  await pause(150);
  writeFileSync(resolve(output,name+'.png'),await front.screenshot());
}
let fixture;
try {
  await admin.setViewportSize({width:1440,height:1000});await front.setViewportSize({width:1440,height:1000});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  await nav(admin,'/wp-login.php');
  await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER || 'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD || 'password')};document.querySelector('#wp-submit').click()`);
  await pause(1000);await nav(admin,'/wp-admin/');
  fixture=await api(process.argv.includes('--setup')?'setup':'reset');
  check('actual PHP parses product sources including Simple and native loader',fixture.parse.length===8);
  check('nested tables retain unit and skip incomplete rows',fixture.data.attribute_tables.length===1&&fixture.data.attribute_tables[0].rows.length===1&&fixture.data.attribute_tables[0].rows[0].value==='1200 mm');
  check('lead time ignores incomplete rows',fixture.data.lead_times.length===3);
  check('all six complete overview specifications survive the data adapter',fixture.data.value_chips.length===6&&!fixture.data.value_chips.some(row=>row.label==='Incomplete overview'));
  check('nested service rich text is safely formatted',!fixture.data.services[0].value.includes('<script')&&fixture.data.services[0].value.includes('<strong>rich text</strong>'));
  const upgrade=await api('rfq-upgrade');
  for(const [name,pass] of Object.entries(upgrade))check('RFQ preset upgrade '+name,pass);
  const {ids,urls}=fixture;
  const edit=id=>'/wp-admin/post.php?post='+id+'&action=edit';
  await nav(admin,edit(ids.product));
  check('native product chooser exposes exactly Standard and Simple',await admin.evaluate(`(()=>{const options=[...document.querySelectorAll('#page_template option')];return options.length===2&&options[0].value==='default'&&options[0].textContent.trim()==='Product: Standard'&&options[1].value==='page-templates/product-simple.php';})()`));
  check('editor fields exist with one rich description',await admin.evaluate(`['product_services','product_attribute_tables','product_packaging_tables','product_lead_times','product_show_factory','product_details_body','product_certificates'].every(n=>!!document.querySelector('[data-name="'+n+'"]'))&&!document.querySelector('#postdivrich')`));
  await admin.evaluate(`(()=>{const box=document.querySelector('[data-name=product_quick_specs]').closest('.postbox');if(box.classList.contains('closed'))box.querySelector('.handlediv').click();})()`);
  await tab('field_p_tab_overview');
  check('Overview exposes an editable bounded repeater and the inquiry label',await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=product_quick_specs]');return e.dataset.type==='repeater'&&e.querySelector('.acf-repeater').dataset.max==='12'&&e.getBoundingClientRect().height>0&&document.querySelector('[data-name=product_cta_label]').getBoundingClientRect().height>0;})()`));
  await admin.evaluate(`(()=>{const f=document.querySelector('[data-name=product_quick_specs]');f.querySelector('.acf-actions [data-event=add-row]').click();const body=f.querySelector('.acf-repeater>table>tbody');const rows=[...body.querySelectorAll(':scope>.acf-row:not(.acf-clone)')];const added=rows.at(-1);added.querySelector('[data-name=quick_label] input').value='Auxiliary flow';added.querySelector('[data-name=quick_value] input').value='24 L/min (fixture)';rows[1].remove();body.prepend(added);})()`);
  await tab('field_p_tab_certificates');
  check('certificate editor separates optional logo and PDF/image document uploads',await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=product_certificates]');return e.querySelector('[data-name=badge][data-type=image]')&&e.querySelector('[data-name=document][data-type=file]')&&e.innerText.includes('Scope / explanation');})()`));
  await admin.evaluate(`document.querySelector('[data-name=product_certificates] .acf-row:not(.acf-clone) [data-name=description] textarea').value='Edited model-specific document scope';`);
  await tab('field_p_tab_services');
  await admin.evaluate(`document.querySelector('[data-name=product_services] [data-name=title] input').value='Edited support';const e=document.querySelector('[data-name=product_services] [data-name=content] textarea');e.value='<p>Saved service detail with <strong>formatting</strong>.</p>';window.tinymce?.get(e.id)?.setContent(e.value);`);
  await tab('field_p_tab_specs');
  await admin.evaluate(`document.querySelector('[data-name=product_packaging_tables] > .acf-input > .acf-repeater > .acf-actions [data-event=add-row]').click()`);
  await admin.evaluate(`(()=>{const field=document.querySelector('[data-name=product_packaging_tables]');const row=field.querySelectorAll(':scope > .acf-input > .acf-repeater > table > tbody > .acf-row:not(.acf-clone)');const added=row[row.length-1];added.querySelector('[data-name=title] input').value='Shipping dimensions';added.querySelector('[data-name=rows] > .acf-input > .acf-repeater > .acf-actions [data-event=add-row]').click();})()`);
  await admin.evaluate(`(()=>{const outer=document.querySelector('[data-name=product_packaging_tables]');const tables=outer.querySelectorAll(':scope > .acf-input > .acf-repeater > table > tbody > .acf-row:not(.acf-clone)');const table=tables[tables.length-1];const row=table.querySelector('[data-name=rows] .acf-row:not(.acf-clone)');row.querySelector('[data-name=label] input').value='Crate length';row.querySelector('[data-name=value] input').value='220';row.querySelector('[data-name=unit] input').value='cm';})()`);
  await tab('field_p_tab_details');
  const image=fixture.data.gallery[0].url;
  const content='<h2>Edited rich description</h2><p>Saved text with <strong>emphasis</strong> and a <a href="/contact/">contact link</a>.</p><figure><img src="'+image+'" alt="Description acceptance image"><figcaption>Saved image caption</figcaption></figure>[video src="'+site+'/wp-content/uploads/fixture.mp4"]';
  await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=product_details_body] textarea');e.value=${JSON.stringify(content)};window.tinymce?.get(e.id)?.setContent(e.value);})()`);
  await save();await nav(admin,edit(ids.product));
  check('overview addition, removal and order persist after real editor save',await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll('[data-name=product_quick_specs]>.acf-input>.acf-repeater>table>tbody>.acf-row:not(.acf-clone)')];return rows[0].querySelector('[data-name=quick_label] input').value==='Auxiliary flow'&&rows[0].querySelector('[data-name=quick_value] input').value==='24 L/min (fixture)'&&!rows.some(r=>r.querySelector('[data-name=quick_label] input').value==='Configuration');})()`));
  check('added packaging table and row reopen',await admin.evaluate(`[...document.querySelectorAll('[data-name=product_packaging_tables] [data-name=title] input')].some(e=>e.value==='Shipping dimensions')&&[...document.querySelectorAll('[data-name=product_packaging_tables] [data-name=unit] input')].some(e=>e.value==='cm')`));
  check('certificate scope and separate media IDs reopen after save',await admin.evaluate(`(()=>{const e=document.querySelector('[data-name=product_certificates] .acf-row:not(.acf-clone)');return e.querySelector('[data-name=description] textarea').value==='Edited model-specific document scope'&&e.querySelector('[data-name=badge] input[type=hidden]').value===String(${ids.images[0]})&&e.querySelector('[data-name=document] input[type=hidden]').value===String(${ids.document});})()`));
  await completeProductEditor('group_starter_product');
  const beforeTemplates=await savedProductFields(ids.product);
  await selectProductTemplate('page-templates/product-simple.php');
  check('unsaved Simple selector immediately limits CMS to shared tabs',JSON.stringify(await productTabs())===JSON.stringify(['Gallery','Overview','Description']));
  await save();await nav(admin,edit(ids.product));
  await completeProductEditor('group_starter_product_simple');
  check('saved Simple reopens with only shared tabs',JSON.stringify(await productTabs())===JSON.stringify(['Gallery','Overview','Description']));
  await admin.evaluate(`(()=>{const group=document.querySelector('#acf-group_starter_product_simple');group.querySelector('.acf-tab-button[data-key="field_p_tab_details"]').click();const e=group.querySelector('[data-name=product_details_body] textarea');const body=(window.tinymce?.get(e.id)?.getContent()||e.value)+'<p>Saved through Simple template.</p>';e.value=body;window.tinymce?.get(e.id)?.setContent(body);group.querySelector('.acf-tab-button[data-key="field_p_tab_overview"]').click();group.querySelector('[data-name=product_quick_specs] .acf-row:not(.acf-clone) [data-name=quick_value] input').value='24 L/min (Simple edit fixture)';})()`);
  await save();await nav(admin,edit(ids.product));
  const simpleEdits=await savedProductFields(ids.product);
  check('Simple complete editor saves shared rich text and repeater using original business names',simpleEdits.product_details_body.includes('Saved through Simple template.')&&simpleEdits.product_quick_specs[0].quick_value==='24 L/min (Simple edit fixture)');
  beforeTemplates.product_details_body=simpleEdits.product_details_body;
  beforeTemplates.product_quick_specs=simpleEdits.product_quick_specs;
  await selectProductTemplate('default');await save();await nav(admin,edit(ids.product));
  await completeProductEditor('group_starter_product');
  check('saved Standard restores exclusive CMS tabs',(await productTabs()).includes('Services')&&(await productTabs()).includes('Related products'));
  const afterTemplates=await savedProductFields(ids.product);
  for(const name of ['product_services','product_specifications','product_attribute_tables','product_packaging_tables','product_lead_times','product_certificates','product_show_factory','product_faq_items','product_details_body','product_quick_specs']) {
    assert.deepEqual(afterTemplates[name],beforeTemplates[name],name+' preserved through native template saves');
    check(name+' preserved through native template saves',true);
  }
  await tab('field_p_tab_specs');writeFileSync(resolve(output,'attributes-admin.png'),await admin.screenshot());
  await nav(admin,edit(ids.profile));
  check('factory has photo upload and shared editable facts',await admin.evaluate(`['factory_card_image','factory_company_name','factory_location','factory_card_link','factory_stat_items'].every(n=>!!document.querySelector('[data-name="'+n+'"]'))`));
  await admin.evaluate(`document.querySelector('[data-name=factory_company_name] input').value='Updated shared factory';document.querySelector('[data-name=factory_location] input').value='Shared location';`);
  await save();
  writeFileSync(resolve(output,'factory-admin.png'),await admin.screenshot());
  for (const [name,url] of [['product',urls.product],['second',urls.second]]) {
    await nav(front,url);
    check(name+' sees shared factory update',await front.evaluate(`document.querySelector('.factory-card')?.innerText.includes('Updated shared factory')`));
  }
  await nav(front,urls.product);
  check('edited overview displays every complete row in saved order',await front.evaluate(`(()=>{const e=document.querySelector('.product-value-chips');return e.tagName==='DL'&&e.querySelectorAll(':scope>div').length===6&&e.querySelector('dt').textContent==='Auxiliary flow'&&!e.innerText.includes('Configuration')&&!e.innerText.includes('Incomplete overview');})()`));
  check('three navigation entries only',await front.evaluate(`JSON.stringify([...document.querySelectorAll('.product-section-nav a')].map(a=>a.textContent))===JSON.stringify(['Services','Attributes','Description'])`));
  check('FAQ and related headings have no redundant labels',await front.evaluate(`document.querySelector('#product-questions h2').textContent==='FAQs'&&!document.querySelector('.related-section .eyebrow')&&!document.querySelector('.related-section .card-body>.more')`));
  check('factory precedes description and related products are last',await front.evaluate(`!!(document.querySelector('.factory-card').compareDocumentPosition(document.querySelector('#product-details'))&Node.DOCUMENT_POSITION_FOLLOWING)&&document.querySelector('main').lastElementChild.matches('.related-section')`));
  check('description has a visible divider below the factory',await front.evaluate(`(()=>{const e=document.querySelector('#product-details'),s=getComputedStyle(e);return s.borderTopStyle==='solid'&&parseFloat(s.borderTopWidth)>=1&&parseFloat(s.paddingTop)>=24;})()`));
  check('certificate cards follow attributes and precede company information',await front.evaluate(`(()=>{const e=document.querySelector('#product-certificates');return e.closest('#product-attributes')&&!!(e.compareDocumentPosition(document.querySelector('.factory-card'))&Node.DOCUMENT_POSITION_FOLLOWING)&&e.querySelectorAll('.certificate-card').length===3;})()`));
  check('PDF link, image thumbnail fallback and label-only state render without verification badges',await front.evaluate(`(()=>{const cards=[...document.querySelectorAll('.certificate-card')];return cards[0].querySelector('.certificate-image img')&&cards[0].querySelector('a').textContent.includes('View PDF')&&cards[0].querySelector('a').target==='_blank'&&cards[1].querySelector('.certificate-image img').src.includes('uploads')&&cards[1].querySelector('a').textContent.includes('View image')&&!cards[2].querySelector('a')&&cards[2].querySelector('.certificate-image svg');})()`));
  const documentLinks=await front.evaluate(`[...document.querySelectorAll('.certificate-link')].map(a=>a.href)`);
  for (const file of documentLinks) {const response=await fetch(file);check('uploaded proof document is publicly readable: '+new URL(file).pathname,response.ok&&['application/pdf','image/png','image/jpeg','image/webp'].some(t=>response.headers.get('content-type')?.startsWith(t)));}

  check('manual cross-category products retain order and exclude self',await front.evaluate(`JSON.stringify([...document.querySelectorAll('.related-section .card-title a')].map(a=>a.href))===${JSON.stringify(JSON.stringify([urls.cross,urls.second]))}`));
  check('no empty rows or tables render',await front.evaluate(`!document.querySelector('#product-attributes').innerText.includes('Incomplete')&&!document.querySelector('#product-attributes').innerText.includes('Empty table')`));
  check('service save renders rich text and title-only service has no disclosure',await front.evaluate(`document.querySelector('#product-services summary')?.textContent==='Edited support'&&document.querySelector('#product-services .faq-content strong')?.textContent==='formatting'&&document.querySelector('#product-services .faq-plain')?.textContent==='Documentation available'`));
  await front.evaluate(`document.querySelector('#product-services summary').click();document.querySelector('#product-questions summary').click()`);
  check('service and QA expand independently',await front.evaluate(`document.querySelector('#product-services details').open&&document.querySelector('#product-questions details').open`));
  check('saved packaging unit appears',await front.evaluate(`document.querySelector('#product-attributes').innerText.includes('220 cm')`));
  check('real shared form omits redundant product field and has native page origin',await front.evaluate(`document.querySelectorAll('#product-inquiry form').length===1&&!document.querySelector('#product-inquiry input[name=product]')&&document.querySelector('#product-inquiry input[name=_wp_http_referer]').value===location.pathname`));
  await front.evaluate(`document.querySelector('.gallery-thumb:nth-child(2)').click();document.querySelector('.gallery-main').click()`);
  check('image viewer opens selected original',await front.evaluate(`document.querySelector('.gallery-dialog').open&&document.querySelector('.gallery-dialog img').src===document.querySelector('.gallery-main').href`));
  await front.keyboard.press('Escape');
  await pause(100); // Native dialog close and focus restoration run in a queued browser task.
  check('Escape closes viewer and restores focus',await front.evaluate(`!document.querySelector('.gallery-dialog').open&&document.activeElement.matches('.gallery-main')`));
  await front.evaluate(`document.querySelector('.gallery-thumb').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`);
  check('thumbnail keyboard navigation updates focus and count',await front.evaluate(`document.activeElement.matches('.gallery-thumb.is-active')&&document.querySelector('.gallery-count').textContent==='1 / 2'`));
  const movie=await front.evaluate(`(async()=>{const v=document.querySelector('.rich-description video');if(!v)return {present:false};v.scrollIntoView();v.muted=true;try{await v.play();await new Promise(r=>setTimeout(r,350));return {present:true,time:v.currentTime,width:v.videoWidth,paused:v.paused};}catch(e){return {present:true,error:e.message};}})()`);
  check('uploaded MP4 actually plays',movie.present&&movie.time>0&&movie.width>0&&!movie.paused);
  for (const layout of ['standard','simple']) {
    await api('layout',{value:layout});await nav(front,urls.product);
    if (layout === 'standard') {
      check('Standard retains full details, shared factory and related products',await front.evaluate(`!!document.querySelector('#product-services')&&!!document.querySelector('.factory-card')&&!!document.querySelector('#product-certificates')&&document.querySelector('main').lastElementChild.matches('.related-section')`));
    } else {
      check('Simple omits all modules except hero, rich Description and inquiry',await front.evaluate(`!!document.querySelector('.product-simple .product-hero')&&!document.querySelector('#product-services,#product-attributes,.factory-card,#product-questions,.related-section')`));
      check('Simple retains only the valid Description navigation and no duplicate divider',await front.evaluate(`(()=>{const n=document.querySelector('.product-section-nav'),d=document.querySelector('#product-details');return JSON.stringify([...n.querySelectorAll('a')].map(e=>e.textContent))===JSON.stringify(['Description'])&&n.querySelector('a').getAttribute('href')==='#product-details'&&parseFloat(getComputedStyle(d).borderTopWidth)===0;})()`));
      await front.evaluate(`(()=>{const r=document.querySelector('.product-reading-layout'),h=document.querySelector('.site-header');window.scrollTo({top:r.getBoundingClientRect().top+scrollY-h.getBoundingClientRect().bottom+150,behavior:'instant'});})()`);await pause(150);
      check('Simple sticky inquiry aligns with Description divider below the header',await front.evaluate(`(()=>{const n=document.querySelector('.product-section-nav'),c=document.querySelector('.product-inquiry-card'),h=document.querySelector('.site-header');return Math.abs(c.getBoundingClientRect().top-(n.getBoundingClientRect().bottom-parseFloat(getComputedStyle(n).borderBottomWidth)))<1&&c.getBoundingClientRect().top>h.getBoundingClientRect().bottom+40;})()`));
    }
    check(layout+' preserves rich video and exactly one real inquiry',await front.evaluate(`!!document.querySelector('.rich-description video')&&document.querySelectorAll('#product-inquiry form').length===1`));
    check(layout+' does not silently truncate editable overview rows',await front.evaluate(`document.querySelectorAll('.product-value-chips>div').length===6`));
  }
  await api('layout',{value:'standard'});
  for(const width of [1440,1024,768,390,320]) {
    await front.setViewportSize({width,height:1000});await frontInput.send('Emulation.setDeviceMetricsOverride',{width,height:1000,mobile:width<640,deviceScaleFactor:1});await nav(front,urls.product);
    check(width+' no page overflow',await front.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`));
    check(width+' overview labels and values align in two columns',await front.evaluate(`(()=>{const rows=[...document.querySelectorAll('.product-value-chips>div')];const first=rows[0].querySelector('dd').getBoundingClientRect();return rows.every(row=>{const label=row.querySelector('dt').getBoundingClientRect(),value=row.querySelector('dd').getBoundingClientRect();return Math.abs(value.left-first.left)<1&&value.left>=label.right;});})()`));
    check(width+' inquiry card, controls and submit use neutral colors',await front.evaluate(`(()=>{const e=document.querySelector('.product-inquiry-card'),f=e.querySelector('.ff-el-form-control'),b=e.querySelector('[type=submit]');return [getComputedStyle(e).borderTopColor,getComputedStyle(f).borderTopColor,getComputedStyle(b).backgroundColor].every(color=>{const channels=color.match(/\\d+/g).slice(0,3).map(Number);return Math.max(...channels)-Math.min(...channels)<2;});})()`));
    check(width+' section navigation has no internal vertical overflow',await front.evaluate(`(()=>{const t=document.querySelector('.product-section-nav .anchor-track');return t.scrollHeight<=t.clientHeight;})()`));
    check(width+' square gallery without visible counter row',await front.evaluate(`(()=>{const r=document.querySelector('.gallery-main').getBoundingClientRect();return Math.abs(r.width-r.height)<1&&!document.querySelector('.gallery-enlarge')&&document.querySelector('.gallery-meta').getBoundingClientRect().height<1;})()`));
    check(width+' responsive form placement',await front.evaluate(`(()=>{const r=document.querySelector('.product-reading').getBoundingClientRect(),f=document.querySelector('.product-inquiry').getBoundingClientRect();return innerWidth>900?f.left>=r.right:f.top>=r.bottom-1;})()`));
    await screenshot('product-'+width);
    await front.evaluate(`(async()=>{const image=document.querySelector('.factory-card-photo img');image.scrollIntoView({block:'center',behavior:'instant'});await image.decode();})()`);
    check(width+' factory photograph renders and responds',await front.evaluate(`(()=>{const p=document.querySelector('.factory-card-photo img'),c=document.querySelector('.factory-card-copy'),r=p.getBoundingClientRect();return p.complete&&p.naturalWidth>0&&r.width>0&&(innerWidth<641?c.getBoundingClientRect().top>=r.bottom-1:true);})()`));
    check(width+' certificate cards fit and use uncropped thumbnail images',await front.evaluate(`(()=>{const e=document.querySelector('#product-certificates'),r=e.getBoundingClientRect();return [...e.querySelectorAll('.certificate-card')].every(c=>c.getBoundingClientRect().width<=r.width+1)&&[...e.querySelectorAll('.certificate-image img')].every(i=>getComputedStyle(i).objectFit==='contain');})()`));
    await screenshot('factory-'+width);
  }
  await front.setViewportSize({width:240,height:900});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:240,height:900,mobile:true,deviceScaleFactor:1});await nav(front,urls.product);
  await front.bringToFront(); // Headless inactive targets change activeElement without firing focus.
  await front.evaluate(`document.querySelector('.product-section-nav a:last-child').focus({preventScroll:true})`);
  check('narrow section navigation reveals the keyboard-focused last label',await front.evaluate(`(()=>{const t=document.querySelector('.product-section-nav .anchor-track'),a=document.activeElement,r=a.getBoundingClientRect(),b=t.getBoundingClientRect();return t.scrollWidth>t.clientWidth&&t.scrollLeft>0&&r.left>=b.left-.5&&r.right<=b.right+.5&&t.scrollHeight<=t.clientHeight;})()`));
  await front.setViewportSize({width:1119,height:837});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:1119,height:837,mobile:false,deviceScaleFactor:1});await nav(front,urls.product);
  check('hero has no partially visible inquiry card',await front.evaluate(`getComputedStyle(document.querySelector('.product-inquiry')).visibility==='hidden'`));
  await screenshot('hero-1119');
  await front.evaluate(`document.querySelector('#product-services').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);
  check('sticky navigation meets header without a transparent gap',await front.evaluate(`Math.abs(document.querySelector('.product-section-nav').getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom)<1`));
  check('inquiry is visible when reading details',await front.evaluate(`getComputedStyle(document.querySelector('.product-inquiry')).visibility==='visible'`));
  check('inquiry top aligns with the navigation divider while sticky',await front.evaluate(`Math.abs(document.querySelector('.product-inquiry').getBoundingClientRect().top-document.querySelector('.product-section-nav').getBoundingClientRect().bottom+parseFloat(getComputedStyle(document.querySelector('.product-section-nav')).borderBottomWidth))<.5`));
  await screenshot('services-1119');
  await front.evaluate(`document.querySelector('#product-inquiry [type=submit]').click()`);await pause(400);
  check('blank inquiry shows all three required field errors',await front.evaluate(`document.querySelectorAll('#product-inquiry .ff-el-is-error').length===3`));
  check('validation errors do not introduce nested form scrolling',await front.evaluate(`getComputedStyle(document.querySelector('.product-inquiry-card')).overflowY==='visible'`));
  await nav(front,urls.product);await front.evaluate(`document.querySelector('#product-services').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);
  const resize=await front.evaluate(`(()=>{const r=document.querySelector('#product-inquiry textarea').getBoundingClientRect();return {x:r.right-4,y:r.bottom-4};})()`);
  await front.mouse.move(resize.x,resize.y);
  await front.mouse.down();
  await front.mouse.move(resize.x,resize.y+290);
  await front.mouse.up();await pause(200);
  check('resizing requirements beyond the viewport switches to page scrolling',await front.evaluate(`(()=>{const a=document.querySelector('.product-inquiry'),t=a.querySelector('textarea');return t.getBoundingClientRect().height>300&&a.classList.contains('is-tall')&&getComputedStyle(a).position==='static'&&getComputedStyle(a.firstElementChild).overflowY==='visible';})()`));
  await front.evaluate(`document.querySelector('#product-inquiry [type=submit]').scrollIntoView({block:'center',behavior:'instant'})`);await pause(150);
  check('resized form submit remains visible by page scrolling',await front.evaluate(`(()=>{const r=document.querySelector('#product-inquiry [type=submit]').getBoundingClientRect();return r.top>=document.querySelector('.site-header').getBoundingClientRect().bottom&&r.bottom<=innerHeight;})()`));
  await nav(front,urls.product);await front.evaluate(`document.querySelector('#product-services').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);

  await front.evaluate(`document.querySelector('.factory-card').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);
  check('factory photo uses the full reading column above its copy',await front.evaluate(`(()=>{const p=document.querySelector('.factory-card-photo').getBoundingClientRect(),c=document.querySelector('.factory-card-copy').getBoundingClientRect(),l=document.querySelector('.product-reading').getBoundingClientRect();return Math.abs(p.width-l.width)<1&&c.top>=p.bottom;})()`));
  await screenshot('factory-1119');
  await nav(front,urls.product);
  await front.evaluate(`document.querySelector('.hero-conversion a[href="#product-inquiry"]').click()`);await pause(800);
  check('hero inquiry link reaches a visible usable form',await front.evaluate(`(()=>{const a=document.querySelector('.product-inquiry'),r=a.getBoundingClientRect();return getComputedStyle(a).visibility==='visible'&&r.top>=document.querySelector('.site-header').getBoundingClientRect().bottom-1&&r.top<innerHeight-100;})()`));
  await front.evaluate(`document.querySelector('.related-section .card').scrollIntoView({block:'center',behavior:'instant'})`);await pause(150);
  check('related image and card retain their clickable product destination',await front.evaluate(`(()=>{const c=document.querySelector('.related-section .card'),r=c.querySelector('.card-media').getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a');return !!hit&&hit.href===c.querySelector('.card-title a').href;})()`));
  await front.setViewportSize({width:390,height:844});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});await nav(front,urls.product);
  const touch = await front.evaluate(`(()=>{const r=document.querySelector('.gallery-main').getBoundingClientRect();return {x:r.x+r.width*.8,y:r.y+r.height*.5};})()`);
  await frontInput.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
  await frontInput.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touch.x-120,y:touch.y}]});
  await frontInput.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(100);
  check('mobile swipe selects next gallery image',await front.evaluate(`document.querySelector('.gallery-count').textContent==='2 / 2'`));
  await frontInput.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
  await frontInput.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(100);
  check('tap after swipe opens image viewer',await front.evaluate(`document.querySelector('.gallery-dialog').open`));
  await front.setViewportSize({width:1024,height:600});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:1024,height:600,mobile:false,deviceScaleFactor:1});await nav(front,urls.product);
  check('short desktop uses page scrolling with no inner form scrollbar',await front.evaluate(`(()=>{const a=document.querySelector('.product-inquiry'),c=a.firstElementChild;return getComputedStyle(a).position==='static'&&getComputedStyle(c).overflowY==='visible'&&c.scrollHeight<=c.clientHeight+1;})()`));
  await front.evaluate(`document.querySelector('#product-inquiry [type=submit]').scrollIntoView({block:'center',behavior:'instant'})`);await pause(150);
  check('short desktop reaches submit by scrolling the page',await front.evaluate(`(()=>{const b=document.querySelector('#product-inquiry [type=submit]'),r=b.getBoundingClientRect();return r.top>=document.querySelector('.site-header').getBoundingClientRect().bottom&&r.bottom<=innerHeight&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('[type=submit]')===b;})()`));
  check('short desktop inquiry remains stable',await front.evaluate(`new Promise(resolve=>{const a=document.querySelector('.product-inquiry');let changes=0;const o=new MutationObserver(()=>changes++);o.observe(a,{attributes:true,attributeFilter:['class']});setTimeout(()=>{o.disconnect();resolve(changes===0&&a.classList.contains('is-tall'));},250);})`));
  // Reproduce the user's admin-bar viewport and compare the painted borders.
  await admin.setViewportSize({width:1410,height:846});
  await (await admin.context().newCDPSession(admin)).send('Emulation.setDeviceMetricsOverride',{width:1410,height:846,mobile:false,deviceScaleFactor:2});await nav(admin,urls.product);
  await admin.evaluate(`document.querySelector('#product-services').scrollIntoView({block:'start',behavior:'instant'})`);await pause(150);
  check('admin-bar navigation and inquiry painted borders align',await admin.evaluate(`(()=>{const n=document.querySelector('.product-section-nav'),c=document.querySelector('.product-inquiry-card');return !!document.querySelector('#wpadminbar')&&Math.abs(c.getBoundingClientRect().top-(n.getBoundingClientRect().bottom-parseFloat(getComputedStyle(n).borderBottomWidth)))<.5;})()`));
  check('admin-bar viewport shows submit without nested scrolling',await admin.evaluate(`(()=>{const c=document.querySelector('.product-inquiry-card'),r=c.querySelector('[type=submit]').getBoundingClientRect();return getComputedStyle(c).overflowY==='visible'&&r.bottom<innerHeight;})()`));
  writeFileSync(resolve(output,'form-admin-1410.png'),await admin.screenshot());
  await nav(admin,'/wp-admin/');
  await api('youtube');await nav(front,urls.product);
  check('plain YouTube link becomes a responsive embed',await front.evaluate(`(()=>{const f=document.querySelector('.rich-description iframe');return !!f&&f.src.startsWith('https://www.youtube.com/embed/')&&f.title.includes('Big Buck Bunny')&&f.getBoundingClientRect().width<=f.closest('.product-reading').getBoundingClientRect().width;})()`));
  await screenshot('youtube-embed');
  await front.setViewportSize({width:1440,height:1000});await frontInput.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  for(const [name,url] of [['single',urls.single],['empty',urls.empty]]) {
    await nav(front,url);
    check(name+' image state and no overflow',await front.evaluate(`document.documentElement.scrollWidth<=innerWidth+1&&document.querySelectorAll('.gallery-thumb').length===0`));
    if(name==='empty')check('empty product hides all navigation and detail modules',await front.evaluate(`!document.querySelector('.product-section-nav')&&!document.querySelector('.factory-card')&&!document.querySelector('#product-details')`));
  }
  await api('factory-off');await nav(front,urls.product);check('per-product factory switch hides card',await front.evaluate(`!document.querySelector('.factory-card')`));
  await api('defaults');await nav(front,urls.product);check('unsaved factory switch defaults on',await front.evaluate(`!!document.querySelector('.factory-card')`));
  await api('factory-clear');await nav(front,urls.second);check('empty shared profile hides card',await front.evaluate(`!document.querySelector('.factory-card')`));
  await api('certificates-only');await nav(front,urls.product);check('certificate-only attributes retain their navigation and module',await front.evaluate(`!!document.querySelector('.product-section-nav a[href="#product-attributes"]')&&!!document.querySelector('#product-certificates')&&!document.querySelector('#product-attributes .spec-table')`));
  const empty=await api('empty');check('clearing description does not revive legacy body',empty.legacy.includes('Preserved legacy description')&&!empty.data.details.has_content);
  await nav(front,urls.product);check('saved empty modules hide their navigation',await front.evaluate(`!document.querySelector('.product-section-nav')&&!document.querySelector('#product-services')&&!document.querySelector('#product-attributes')&&!document.querySelector('#product-details')`));
  await api('reset');
  await nav(front,urls.product);
  const inquiry=front.locator('form[id^=fluentform_]');
  assert.equal(await inquiry.count(),1,'one product inquiry form');
  const formId=Number(await inquiry.getAttribute('data-form_id'));
  assert.ok(Number.isSafeInteger(formId)&&formId>0);
  const operationId=randomUUID();
  const fields={full_name:'Product detail acceptance',email:'detail-acceptance@example.com',company:'Synthetic fixture',country:'Test',message:'Product inquiry acceptance '+operationId};
  const count=Number((await api('submissions',{form_id:String(formId),kind:'count'})).output);
  const watermark=Number((await api('submissions',{form_id:String(formId),kind:'watermark'})).output);
  assert.ok(Number.isSafeInteger(count)&&count>=0&&Number.isSafeInteger(watermark)&&watermark>=0);
  writeFileSync(resolve(output,'form-intent.json'),JSON.stringify({operationId,formId,route:urls.product,count,watermark,fields},null,2),{mode:0o600});
  for(const [name,value] of Object.entries(fields))await inquiry.locator('[name='+name+']').fill(value);
  const submitted=front.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes('admin-ajax.php')&&new URLSearchParams(response.request().postData()||'').get('action')==='fluentform_submit',{timeout:20000})
    .then(response=>response.json()).then(value=>({value}),error=>({error:error.message}));
  let clickError;
  try{await inquiry.locator('[type=submit]').click();}catch(error){clickError=error.message;}
  const confirmation=await submitted;
  // Even an unobserved click may have reached WordPress. Only read; never click again.
  let entries=[];
  for(let attempt=0;attempt<24;attempt++){entries=JSON.parse((await api('submissions',{form_id:String(formId),kind:'entries',watermark:String(watermark),marker:operationId})).output);if(entries.length)break;await pause(250);}
  const matching=entries.filter(entry=>Number(entry.form_id)===formId&&Number(entry.id)>watermark&&Object.entries(fields).every(([key,value])=>JSON.parse(entry.response)[key]===value));
  const exactEntryMatched=entries.length===1&&matching.length===1;
  const after=Number((await api('submissions',{form_id:String(formId),kind:'count'})).output);
  const browserConfirmed=!clickError&&!confirmation.error&&confirmation.value?.success===true;
  const form={pass:browserConfirmed&&exactEntryMatched,exactEntryMatched,operationId,entry:matching[0]??null,emailDelivery:'not-tested',browserStatus:browserConfirmed?'confirmed':'observation-failed',browserError:clickError??confirmation.error??null,count,after,watermark};
  writeFileSync(resolve(output,'form.json'),JSON.stringify(form,null,2),{mode:0o600});
  check('product inquiry creates the exact matching entry',exactEntryMatched);
  check('the product form count increases after the matched submission',Number.isSafeInteger(after)&&after>count);
  check('native Fluent Forms submission accepted',browserConfirmed);
  check('entry automatically records its product page URL',form.entry.source_url===urls.product);
  const origin=await api('inquiry-origin',{entry_id:String(form.entry.id),marker:form.operationId});
  check('notification includes the native source URL',origin.source_url===urls.product&&origin.notification.includes(urls.product)&&!origin.notification.includes('{submission.source_url}'));
  writeFileSync(resolve(output,'results.json'),JSON.stringify({runtime:fixture.runtime,checks,form:{pass:form.pass,emailDelivery:form.emailDelivery},urls},null,2));
  console.log(JSON.stringify({passed:checks.length,runtime:fixture.runtime}));
} catch(error) {
  writeFileSync(resolve(output,'failure.json'),JSON.stringify({message:error.message,stack:error.stack,checks},null,2));
  writeFileSync(resolve(output,'failure-front.png'),await front.screenshot());writeFileSync(resolve(output,'failure-admin.png'),await admin.screenshot());throw error;
} finally {await browser.close();await publicBrowser.close();}
