#!/usr/bin/env node
/** Run against a disposable loopback WordPress with scripts/fixtures/starter-editing.php installed. */
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as waitForInventory} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

/** Assert saved data, reopened controls and the native preview independently. */
export function assertNativeDraftEvidence(plan, evidence) {
  assert.ok(plan.fields.length > 0 && plan.previewRows.length > 0, 'Expected fields and preview rows are required');
  assert.equal(new Set(plan.fields.map(field => field.name)).size, plan.fields.length, 'Expected field names must be unique');
  const values = Object.fromEntries(plan.fields.map(field => [field.name, field.value]));
  const references = Object.fromEntries(plan.fields.map(field => [field.name, field.key]));
  const {saved, reopened, preview} = evidence;
  assert.ok(Number.isSafeInteger(saved.id) && saved.id > 0, 'Saved record ID is required');
  assert.equal(saved.status, 'draft', 'Record must remain a draft');
  assert.equal(saved.title, plan.title, 'Saved title');
  assert.equal(saved.template, plan.template, 'Saved template');
  assert.deepEqual(saved.fields, values, 'Saved field values');
  assert.deepEqual(saved.references, references, 'Saved field references');
  assert.equal(reopened.id, saved.id, 'Reopened record identity');
  assert.equal(reopened.title, plan.title, 'Reopened title');
  assert.equal(reopened.template, plan.template, 'Reopened template');
  assert.deepEqual(reopened.fields, values, 'Reopened field values');
  if (saved.revision !== null) {
    assert.equal(saved.revision.parent, saved.id, 'Latest revision parent');
    assert.deepEqual(saved.revision.fields, values, 'Latest revision field values');
    assert.deepEqual(saved.revision.references, references, 'Latest revision field references');
  }
  const previewUrl = new URL(preview.url);
  const previewId = previewUrl.searchParams.get('preview_id') ?? previewUrl.searchParams.get('p');
  if (previewId !== null) assert.equal(Number(previewId), saved.id, 'Preview record identity');
  assert.equal(preview.title, plan.title, 'Preview title');
  // Browser results can cross a JavaScript realm; compare primitive row values.
  assert.equal(preview.rows.length, plan.previewRows.length, 'Native preview rows count');
  for (let index = 0; index < plan.previewRows.length; index++) {
    assert.equal(preview.rows[index], plan.previewRows[index], 'Native preview rows at '+index);
  }
}

/** Core autosave uses a CSS disabled guard in addition to HTML disabled. */
export async function saveNativeDraftOnce(editor) {
  const save = editor.playwright.locator('#save-post:not(.disabled):not(:disabled)');
  let waitError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await save.waitFor({state:'visible', timeoutMs:3000});
    } catch (error) {
      waitError = error;
    }
    await editor.playwright.domSnapshot();
    if (await save.count() !== 1 || !await save.isVisible()) continue;
    await save.click();
    return;
  }
  throw new Error('Save Draft did not become ready after bounded observation; no click was attempted', {cause:waitError});
}

/** Reconcile a provider wait error by observing completion, never by saving again. */
export async function waitForNativeDraftSave(editor) {
  const notice = editor.playwright.locator('#message');
  let waitError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await notice.waitFor({state:'visible', timeoutMs:3000});
    } catch (error) {
      waitError = error;
    }
    await editor.playwright.domSnapshot();
    if (await notice.count() !== 1 || !await notice.isVisible()) continue;
    assert.match(await notice.innerText(), /Post draft updated\./, 'Explicit save completion');
    return;
  }
  throw new Error('No verified draft save completion after bounded read-only reconciliation; do not retry the write', {cause:waitError});
}

/** A popup can exist before the browser inventory exposes it. Observe, do not reopen. */
export async function findNativeDraftPreview({editor, browser, previousTabs}) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const opened = (await browser.tabs.list()).filter(tab => !previousTabs.has(tab.id));
    if (opened.length > 0) {
      assert.equal(opened.length, 1, 'Native Preview opens one owned tab');
      return browser.tabs.get(opened[0].id);
    }
    if (attempt < 4) {
      await editor.playwright.domSnapshot();
      // Yield between empty inventory reads; only an observed unique tab completes this step.
      await waitForInventory(500);
    }
  }
  throw new Error('Native Preview was not observed after bounded read-only discovery; do not click Preview again');
}

/**
 * One local numeric/text draft case, using caller-owned CUA browser handles.
 * The caller opens a fresh editor and selects its actual template first.
 * readSaved is a read-only record/revision inspector; capture stores private evidence.
 * Importing this entrypoint never launches the separate maintainer Playwright lab suite.
 */
export async function runNativeDraftRegression({editor, browser, plan, readSaved, capture}) {
  const initialUrl = new URL(await editor.url());
  assert.ok(['127.0.0.1', 'localhost'].includes(initialUrl.hostname), 'Native draft case is local-only');
  assert.equal(initialUrl.pathname, '/wp-admin/post-new.php', 'A fresh native editor is required');
  assert.ok(plan.fields.length > 0 && plan.previewRows.length > 0, 'Expected fields and preview rows are required');
  const title = editor.playwright.locator('#title');
  assert.equal(await title.evaluate(element => element.value), '', 'Do not replay into an existing draft');
  const template = await editor.playwright.locator('#page_template').evaluate(element => element.value);
  assert.equal(template, plan.template, 'Selected template');
  await capture('before', editor);
  for (const field of plan.fields) {
    assert.match(field.name, /^[A-Za-z0-9_-]+$/);
    assert.equal(typeof field.value, 'string');
    assert.ok(field.key, 'Actual registered field key is required');
    const control = editor.playwright.locator(`.acf-field[data-name="${field.name}"] input:not([type="hidden"])`);
    assert.equal(await control.count(), 1, 'One actual input for '+field.name);
    assert.ok(await control.isVisible(), 'Initialized visible input for '+field.name);
    assert.ok(['text', 'number'].includes(await control.evaluate(element => element.type)), 'Ordinary text/number input for '+field.name);
    assert.equal(await control.evaluate(element => element.value), '', 'Fresh input for '+field.name);
  }
  await title.pressSequentially(plan.title);
  await title.press('Tab');
  for (const field of plan.fields) {
    const control = editor.playwright.locator(`.acf-field[data-name="${field.name}"] input:not([type="hidden"])`);
    await control.pressSequentially(field.value);
    await control.press('Tab');
  }
  await capture('filled', editor);
  await saveNativeDraftOnce(editor);
  await waitForNativeDraftSave(editor);
  await capture('saved', editor);
  const savedUrl = new URL(await editor.url());
  assert.equal(savedUrl.origin, initialUrl.origin);
  return verifyNativeDraftPreview({editor, browser, plan, readSaved, capture});
}

/** Verify a completed save; a caller must reconcile an uncertain write first. */
export async function verifyNativeDraftPreview({editor, browser, plan, readSaved, capture}) {
  const savedUrl = new URL(await editor.url());
  assert.ok(['127.0.0.1', 'localhost'].includes(savedUrl.hostname), 'Native draft case is local-only');
  assert.equal(savedUrl.pathname, '/wp-admin/post.php');
  const id = Number(savedUrl.searchParams.get('post'));
  assert.ok(Number.isSafeInteger(id) && id > 0, 'Read back the actual saved ID');
  const saved = await readSaved(id);
  await editor.reload();
  await editor.playwright.locator('#title').waitFor({state:'visible', timeoutMs:3000});
  await capture('reopened', editor);
  const reopened = {
    id:Number(new URL(await editor.url()).searchParams.get('post')),
    title:await editor.playwright.locator('#title').evaluate(element => element.value),
    template:await editor.playwright.locator('#page_template').evaluate(element => element.value),
    fields:{},
  };
  for (const field of plan.fields) {
    reopened.fields[field.name] = await editor.playwright.locator(`.acf-field[data-name="${field.name}"] input:not([type="hidden"])`).evaluate(element => element.value);
  }
  const previousTabs = new Set((await browser.tabs.list()).map(tab => tab.id));
  await editor.playwright.getByRole('link', {name:'Preview (opens in a new tab)', exact:true}).click();
  await editor.playwright.domSnapshot();
  const previewTab = await findNativeDraftPreview({editor, browser, previousTabs});
  await previewTab.playwright.getByRole('heading', {name:plan.title, exact:true}).waitFor({state:'visible', timeoutMs:3000});
  await capture('preview', previewTab);
  const previewUrl = await previewTab.url();
  assert.equal(new URL(previewUrl).origin, savedUrl.origin, 'Preview stays on the local target');
  const preview = {
    url:previewUrl,
    title:await previewTab.playwright.getByRole('heading', {name:plan.title, exact:true}).innerText(),
    rows:await previewTab.playwright.locator(plan.previewRowsSelector).evaluateAll(rows => rows.map(row =>
      [...row.querySelectorAll('th,td')].map(cell => cell.textContent.trim()).join(' '))),
  };
  const evidence = {saved, reopened, preview, afterPreview:await readSaved(id)};
  assertNativeDraftEvidence(plan, evidence);
  assertNativeDraftEvidence(plan, {...evidence, saved:evidence.afterPreview});
  return {pass:true, evidence, previewTabId:previewTab.id};
}

async function runStarterEditing() {
const site = process.env.EDITOR_TEST_URL;
if (!site || !['127.0.0.1', 'localhost'].includes(new URL(site).hostname)) throw new Error('EDITOR_TEST_URL must name a disposable loopback WordPress');
const out = resolve(process.env.EDITOR_TEST_OUTPUT || '.lab/evidence/starter-editing');
mkdirSync(out, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext();
const admin = await browserContext.newPage();
const publicBrowser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), publicBrowserContext = await publicBrowser.newContext();
const front = await publicBrowserContext.newPage();
const checks = [];
const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log('PASS '+name); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const frontDisplay=await front.context().newCDPSession(front);
async function nav(page, url) { await page.goto(new URL(url, site).href); }
async function api(operation, extra = {}) {
  const payload = {action: 'starter_editing', operation, ...extra};
  const result = await admin.evaluate(`fetch('/wp-admin/admin-ajax.php',{method:'POST',body:new URLSearchParams({...${JSON.stringify(payload)},_ajax_nonce:window.starterEditingNonce})}).then(r=>r.json())`);
  assert.equal(result.success, true, JSON.stringify(result));
  return result.data;
}
async function tab(key) {
  await admin.evaluate(`document.querySelector('.acf-tab-wrap .acf-tab-button[data-key="${key}"]').click()`);
}
async function rich(name, value) {
  await admin.evaluate(`(() => {const e=document.querySelector('.acf-field[data-name="${name}"] textarea');e.value=${JSON.stringify(value)};const editor=window.tinymce?.get(e.id);if(editor)editor.setContent(e.value);e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
}
async function save(term = false) {
  const target = await admin.evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(term ? '#edittag input[type=submit]' : '#publish')});
    if (!button || button.disabled || !button.form) throw new Error('Native save button unavailable');
    button.scrollIntoView({block:'center'});
    const box = button.getBoundingClientRect();
    if (!box.width || !box.height) throw new Error('Native save button hidden');
    return {x:box.x+box.width/2,y:box.y+box.height/2,action:button.form.action};
  })()`);
  const requests=[];
  const observe=request=>{if(request.method()==='POST'&&request.url()===target.action)requests.push(request);};
  admin.on('request',observe);
  const loaded = admin.waitForEvent('load', {timeout: 30000});
  // DOM .click() keeps a JS stack around submission and can hide native-event
  // microtask re-entry. Exercise the same trusted input as an editor user.
  try {await admin.mouse.click(target.x,target.y);await loaded;}
  finally {admin.off('request',observe);}
  await pause(400);
  check('save '+(term?'category':'post')+' submits exactly once', requests.length === 1);
  check('save '+(term?'category':'post')+' returns editor', await admin.evaluate(`!!document.querySelector(${JSON.stringify(term?'#edittag':'#post')}) && !document.body.innerText.includes('There has been a critical error')`));
}
async function frontCheck(url, marker, filename) {
  await nav(front,url);
  check(filename+' HTML and media', await front.evaluate(`document.querySelectorAll('h1').length===1 && document.body.innerText.includes(${JSON.stringify(marker)}) && !/Fatal error|Warning:.*on line/.test(document.body.innerText)`));
  check(filename+' no horizontal overflow', await front.evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
  await front.evaluate(`(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=Math.max(200,innerHeight-100)){scrollTo({top:y,behavior:'instant'});await new Promise(r=>setTimeout(r,100));}scrollTo({top:0,behavior:'instant'});})()`);
  await front.evaluate(`Promise.all([...document.images].map(i=>{if(i.complete)return;return new Promise(r=>{i.onload=r;i.onerror=r;setTimeout(r,4000)})}))`);
  const unloaded = await front.evaluate('[...document.images].filter(i=>!i.complete || !i.naturalWidth).map(i=>({src:i.src,loading:i.loading,complete:i.complete}))');
  if (unloaded.length) console.log('Unloaded images', JSON.stringify(unloaded));
  check(filename+' images loaded', unloaded.length === 0);
  writeFileSync(resolve(out,filename+'.png'),await front.screenshot());
}
let fixture;
try {
  await admin.setViewportSize({width:1440,height:1000});
  await front.setViewportSize({width:1440,height:1000});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  await nav(admin,'/wp-login.php');
  await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER || 'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD || 'password')};document.querySelector('#wp-submit').click()`);
  await pause(1000);
  await nav(admin,'/wp-admin/');
  check('local administrator fixture available',await admin.evaluate('!!window.starterEditingNonce'));
  fixture = await api(process.argv.includes('--setup')?'setup':'inspect');
  const migrations = await api('migration-contract');
  for (const [name, pass] of Object.entries(migrations)) check('migration '+name, pass);
  const fieldContract = await api('field-contract');
  for (const [name, pass] of Object.entries(fieldContract.checks)) check('field contract '+name, pass);
  fixture = await api('reset');
  const {ids,urls}=fixture;
  const edit = key => '/wp-admin/post.php?post='+ids[key]+'&action=edit';
  await nav(admin,edit('product'));
  check('product has one module editor',await admin.evaluate(`!document.querySelector('#postdivrich') && !!document.querySelector('[data-name=product_details_body]') && !document.querySelector('[data-name=spec_table]')`));
  check('legacy product details and rows preload',await admin.evaluate(`document.querySelector('[data-name=product_details_body] textarea').value.includes('Legacy product details') && document.querySelector('[data-name=product_specifications] input[type=text]').value==='Legacy size'`));
  check('legacy gallery preloads two images',await admin.evaluate(`document.querySelectorAll('[data-name=product_gallery] .acf-gallery-attachment').length===2`));
  await tab('field_p_tab_details');
  const image=fixture.imageUrls[0];
  const html='<h2>Edited product details</h2><p>Selection instructions with <a href="/contact/">contact link</a>.</p><figure><img src="'+image+'" alt="Inline acceptance image"><figcaption>Inline caption</figcaption></figure>[video src="'+site+'/wp-content/uploads/fixture.mp4"]';
  await rich('product_details_body',html);
  await tab('field_p_tab_specs');
  await admin.evaluate(`document.querySelector('[data-name=product_specifications] input[type=text]').value='Edited size';document.querySelector('[data-name=product_specifications] .acf-actions [data-event=add-row]').click()`);
  await admin.evaluate(`(()=>{const rows=[...document.querySelectorAll('[data-name=product_specifications] .acf-row:not(.acf-clone)')];const row=rows.at(-1);row.querySelector('[data-name=spec_label] input').value='Added grade';row.querySelector('[data-name=spec_value] input').value='B';})()`);
  await save();
  await nav(admin,edit('product'));
  check('saved product details and added row reopen',await admin.evaluate(`document.querySelector('[data-name=product_details_body] textarea').value.includes('Edited product details') && document.querySelector('[data-name=product_specifications] input').value!==null && [...document.querySelectorAll('[data-name=spec_label] input')].some(e=>e.value==='Added grade')`));
  await tab('field_p_tab_details');
  writeFileSync(resolve(out,'product-details-admin.png'),await admin.screenshot());
  for(const layout of ['standard','technical','project','compact']) {
    await api('layout',{kind:'product',value:layout});
    await frontCheck(urls.product,'Edited product details','product-'+layout);
    const label = {standard:'Product overview',technical:'Technical product',project:'Application product',compact:'Compact product'}[layout];
    check('product '+layout+' native renderer selected', await front.evaluate(`document.querySelector('.product-hero')?.getAttribute('aria-label')===${JSON.stringify(label)}`));
    check('product '+layout+' video shortcode preserved',await front.evaluate('!!document.querySelector("video")'));
    check('product '+layout+' has one footer',await front.evaluate('document.querySelectorAll(".site-footer").length===1'));
    check('product '+layout+' anonymous frontend',await front.evaluate('!document.querySelector("#wpadminbar")'));
    check('product '+layout+' local video loads',await front.evaluate(`(async()=>{const v=document.querySelector('video');v.load();await new Promise(r=>{v.onloadedmetadata=r;v.onerror=r;setTimeout(r,5000)});return v.readyState>0&&!v.error})()`));
  }
  await front.setViewportSize({width:390,height:844});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
  await frontCheck(urls.product,'Edited size','product-mobile');
  check('gallery switches image and caption',await front.evaluate(`(()=>{document.querySelectorAll('.gallery-thumb')[1].click();return document.querySelector('.gallery-caption').textContent==='Second image caption' && !document.querySelector('.gallery-caption').hidden && document.querySelector('.gallery-main img').alt==='Blue fixture view';})()`));
  check('gallery hides absent caption',await front.evaluate(`(()=>{document.querySelector('.gallery-thumb').click();return document.querySelector('.gallery-caption').hidden;})()`));
  check('mobile menu opens and Escape restores focus',await front.evaluate(`(()=>{const t=document.querySelector('.nav-toggle');t.click();const open=t.getAttribute('aria-expanded')==='true';document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return open&&t.getAttribute('aria-expanded')==='false'&&document.activeElement===t;})()`));
  check('gallery opens an accessible modal',await front.evaluate(`(()=>{document.querySelector('.gallery-main').click();return document.querySelector('.gallery-dialog').open && document.activeElement.classList.contains('gallery-close');})()`));
  check('gallery modal next changes image and counter',await front.evaluate(`(()=>{document.querySelector('.gallery-next').click();return document.querySelector('.gallery-viewer img').alt==='Blue fixture view' && document.querySelector('.gallery-viewer-caption').textContent.includes('2 / 2');})()`));
  await front.keyboard.press('Escape');
  await pause(100);
  check('Escape closes viewer and restores focus',await front.evaluate(`!document.querySelector('.gallery-dialog').open && document.activeElement.classList.contains('gallery-main') && !document.documentElement.classList.contains('viewer-open')`));
  // Native category publishing/Standard editor coverage lives in test-category-content.mjs.
  for(const [key,name] of [['about','about_story'],['landing','landing_body'],['factory','factory_body'],['industry','industry_body']]) {
    await nav(admin,edit(key));
    check(key+' has ACF body and no duplicate editor',await admin.evaluate(`!document.querySelector('#postdivrich') && document.querySelector('[data-name=${name}] textarea').value.includes('Legacy ${key} details')`));
    await rich(name,'<h2>Updated '+key+' story</h2><p>Saved module.</p>');
    await save();
    await nav(admin,edit(key));
    check(key+' saved value reopens',await admin.evaluate(`document.querySelector('[data-name=${name}] textarea').value.includes('Updated ${key} story')`));
    await frontCheck(urls[key],'Updated '+key+' story',key+'-mobile');
  }
  await front.setViewportSize({width:1440,height:1000});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  await frontCheck(urls.term,'Edited buying guide','category-desktop');
  await nav(admin,edit('home'));
  await admin.evaluate(`document.querySelector('[data-name=home_description] textarea').value='Edited homepage introduction'`);
  await rich('home_company_body','<h2>Editable company module</h2><p>Verified local save.</p>');
  await save();
  for (const layout of ['corporate','product-led','conversion','industrial']) {
    await api('layout',{kind:'home',value:layout});
    await frontCheck('/', 'Edited homepage introduction','home-'+layout);
    if (layout==='corporate') check('homepage company module reflects saved rich field',await front.evaluate(`document.querySelector('.company-intro').textContent.includes('Editable company module')`));
  }
  await front.setViewportSize({width:390,height:844});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
  await frontCheck('/', 'Edited homepage introduction','home-mobile');
  await nav(admin,edit('profile'));
  check('factory facts and capabilities preload as rows',await admin.evaluate(`document.querySelector('[data-name=factory_stat_items] input[type=text]').value==='3 lines' && document.querySelector('[data-name=factory_capability_items] input[type=text]').value==='Precision assembly'`));
  await admin.evaluate(`document.querySelector('[data-name=factory_capability_items] input[type=text]').value='Updated manufacturing capability'`);
  await save();
  await frontCheck(urls.about,'Updated manufacturing capability','about-shared-proof');
  for(const key of ['home','contact','catalogue','resources']) {
    await nav(admin,edit(key));
    check(key+' has no unused main editor',await admin.evaluate(`!document.querySelector('#postdivrich')`));
  }
  await nav(admin,'/wp-admin/');
  check('Guides default hidden even with saved records', await admin.evaluate(`!document.querySelector('#menu-posts-starter_guide')`));
  await api('guide-enable',{enabled:'1'});
  await nav(admin,edit('guide'));
  check('explicitly enabled guide retains classic main editor', await admin.evaluate(`!!document.querySelector('#postdivrich') && !!document.querySelector('#content') && !!document.querySelector('#menu-posts-starter_guide')`));
  await api('guide-enable',{enabled:'0'});
  await nav(admin,'/wp-admin/');
  check('Guides hide again without deleting the record', !await admin.evaluate(`!!document.querySelector('#menu-posts-starter_guide')`) && (await api('inspect')).ids.guide===ids.guide);
  for(const key of ['blog','plain']) {
    await nav(admin,edit(key));
    check(key+' retains classic main editor',await admin.evaluate(`!!document.querySelector('#postdivrich') && !!document.querySelector('#content')`));
  }
  await nav(admin,edit('product'));
  await rich('product_details_body','');
  await admin.evaluate(`(()=>{const field=acf.getField('field_p_specifications');field.$el.find('.acf-row:not(.acf-clone)').remove();const gallery=acf.getField('field_p_gallery');gallery.$el.find('.acf-gallery-attachment').remove();})()`);
  await save();
  await nav(front,urls.product);
  check('cleared details and specs do not resurrect legacy text',await front.evaluate(`!document.body.innerText.includes('Legacy product details') && !document.body.innerText.includes('Legacy size') && !document.body.innerText.includes('Edited size')`));
  check('cleared gallery shows useful placeholder',await front.evaluate(`!document.querySelector('.gallery-thumb') && !!document.querySelector('.product-gallery.is-placeholder [role=img]') && document.body.innerText.includes('Image not available')`));
  fixture = await api('inspect');
  check('legacy product body remains stored', fixture.legacyProductBody.includes('Legacy product details'));
  if (process.argv.includes('--seed')) {
    const seeded = await api('seed');
    for (const [name, pass] of Object.entries(seeded.checks)) check('seed '+name, pass);
  }
  writeFileSync(resolve(out,'results.json'),JSON.stringify({recordedAt:new Date().toISOString(),wordpress:fixture.wordpress,php:fixture.php,acf:fixture.acf,checks,pass:true},null,2)+'\n');
  console.log(JSON.stringify({pass:true,count:checks.length,output:out}));
} catch(error) {
  writeFileSync(resolve(out,'failure-admin.png'),await admin.screenshot().catch(()=>Buffer.alloc(0)));
  writeFileSync(resolve(out,'failure-front.png'),await front.screenshot().catch(()=>Buffer.alloc(0)));
  writeFileSync(resolve(out,'failure.json'),JSON.stringify({recordedAt:new Date().toISOString(),checks,error:error.message},null,2));
  throw error;
} finally { await browser.close(); await publicBrowser.close(); }
}

if (typeof process !== 'undefined' && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runStarterEditing();
