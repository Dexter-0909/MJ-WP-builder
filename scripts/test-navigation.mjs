#!/usr/bin/env node
/** Read-only UI checks; optional CMS round trip only on an explicitly owned lab. */
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const site = process.env.NAVIGATION_TEST_URL;
if (!site || !['127.0.0.1', 'localhost'].includes(new URL(site).hostname)) {
  throw new Error('NAVIGATION_TEST_URL must name a loopback WordPress site');
}
const out = resolve(process.env.NAVIGATION_TEST_OUTPUT || '.lab/navigation-evidence');
mkdirSync(out, {recursive: true});
const checks = [];
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext();
const page = await browserContext.newPage();
// A headless background target must receive focus for native button default actions.
await page.bringToFront();
const pageInput=await page.context().newCDPSession(page);
const pause = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
const parent = '#primary-nav li.has-submenu';
const disclosure = parent + ' > .submenu-toggle';
const submenu = parent + ' > ul';
function check(name, value) { assert.ok(value, name); checks.push(name); console.log('PASS ' + name); }
async function nav(target = site) { await page.goto(target); }
async function state() {
  return page.evaluate(`({expanded:document.querySelector('${disclosure}')?.getAttribute('aria-expanded'),visible:getComputedStyle(document.querySelector('${submenu}')).visibility,display:getComputedStyle(document.querySelector('${submenu}')).display})`);
}
async function point(selector) {
  return page.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
}
async function mouse(selector) { const p=await point(selector);await page.mouse.move(p.x,p.y); await pause(80); }
async function click(selector) {
  const p = await point(selector);
  await page.mouse.click(p.x,p.y);
  await pause(80);
}
async function touch(selector) {
  const p = await point(selector);
  await pageInput.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[p]});
  await pageInput.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  await pause(120);
}
async function key(keyValue) {
  await page.keyboard.press(keyValue===' '?'Space':keyValue);
  await pause(50);
}

let error;
try {
  const response = await fetch(site);
  check('original WordPress route returns 200', response.ok);
  const html = await response.text();
  check('native WordPress menu and separate navigation assets are server output', html.includes('id="primary-nav"') && html.includes('assets/css/navigation.css') && html.includes('assets/js/navigation.js'));
  await page.setViewportSize({width:1440,height:900});await pageInput.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
  await nav();
  check('enhancement installed once', await page.evaluate(`document.querySelectorAll('.header-sentinel').length===1 && document.querySelector('#primary-nav').classList.contains('is-enhanced')`));
  check('actual child lists alone get disclosure buttons; all leaves have none', await page.evaluate(`(()=>{const items=[...document.querySelectorAll('#primary-nav li')];return items.some(i=>i.classList.contains('has-submenu'))&&items.every(i=>{const has=[...i.children].some(c=>c.tagName==='UL'&&c.querySelector('a'));return i.querySelectorAll(':scope > .submenu-toggle').length===(has?1:0);});})()`));
  check('all navigation links omit text underlines', await page.evaluate(`Array.from(document.querySelectorAll('#primary-nav a')).every(a=>getComputedStyle(a).textDecorationLine==='none')`));
  check('dropdown initially hidden with collapsed ARIA', (await state()).expanded==='false' && (await state()).visible==='hidden');
  check('native list/link semantics retained without application menu roles', await page.evaluate(`!document.querySelector('#primary-nav [role=menu],#primary-nav [role=menuitem]')`));
  await mouse(parent + ' > a');
  check('real mouse hover opens dropdown', (await state()).expanded==='true' && (await state()).visible==='visible');
  check('open parent and arrow use the same accent', await page.evaluate(`getComputedStyle(document.querySelector('${parent} > a')).color===getComputedStyle(document.querySelector('${disclosure}')).color&&getComputedStyle(document.querySelector('${parent} > a')).color===getComputedStyle(document.querySelector('.header-cta')).backgroundColor`));
  await mouse(submenu + ' a');
  check('pointer can move directly into dropdown without closing', (await state()).expanded==='true');
  check('compact rounded panel and soft item hover', await page.evaluate(`(()=>{const p=document.querySelector('${submenu}'),a=p.querySelector('a'),c=getComputedStyle(p);return parseFloat(c.borderRadius)>=6&&p.getBoundingClientRect().width<=340&&getComputedStyle(a).backgroundColor!=='rgba(0, 0, 0, 0)'&&getComputedStyle(a).textDecorationLine==='none';})()`));
  writeFileSync(resolve(out,'desktop-open.png'),await page.screenshot());
  await mouse('.brand a');
  check('moving outside parent and panel closes dropdown', (await state()).expanded==='false' && (await state()).visible==='hidden');
  await page.evaluate(`document.querySelector('${disclosure}').focus()`);
  await key('Enter','Enter',13);
  check('Enter on disclosure opens dropdown', (await state()).expanded==='true');
  await key('ArrowDown','ArrowDown',40);
  check('ArrowDown moves focus to first submenu link', await page.evaluate(`document.activeElement===document.querySelector('${submenu} a')`));
  await key('Escape','Escape',27);
  check('Escape collapses and restores disclosure focus without reopening', (await state()).expanded==='false' && await page.evaluate(`document.activeElement===document.querySelector('${disclosure}')`));
  await key(' ','Space',32);
  check('Space opens disclosure using native button behavior', (await state()).expanded==='true');
  await key('ArrowDown','ArrowDown',40);
  const childUrl=await page.evaluate(`document.activeElement.href`);
  const childLoaded=page.waitForEvent('load', {timeout: 30000});
  await key('Enter','Enter',13);await childLoaded;
  check('keyboard activates a real child destination',await page.evaluate('location.href')===childUrl);
  await nav();
  await page.evaluate(`document.querySelector('${disclosure}').focus()`);
  await key('Enter','Enter',13);
  await click('main');
  check('outside click closes dropdown', (await state()).expanded==='false');
  const parentUrl = await page.evaluate(`document.querySelector('${parent} > a').href`);
  const loaded=page.waitForEvent('load', {timeout: 30000});
  await click(parent+' > a');
  await loaded;
  check('parent text remains a working navigation link', await page.evaluate('location.href')===parentUrl);
  check('active parent links still have no underline', await page.evaluate(`[...document.querySelectorAll('#primary-nav .current-menu-item > a')].every(a=>getComputedStyle(a).textDecorationLine==='none')`));
  for (const width of [901,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});await pageInput.send('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:false,deviceScaleFactor:1});
    await nav();
    await mouse(parent+' > a');
    check(width+' desktop dropdown and header fit viewport', await page.evaluate(`(()=>{const r=document.querySelector('${submenu}').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth+1;})()`));
  }
  for (const width of [320,390,768,900]) {
    await page.setViewportSize({width,height:844});await pageInput.send('Emulation.setDeviceMetricsOverride',{width,height:844,mobile:true,deviceScaleFactor:1});
    await pageInput.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await nav();
    await touch('.nav-toggle');
    check(width+' touch opens mobile panel once', await page.evaluate(`document.querySelector('.nav-toggle').getAttribute('aria-expanded')==='true'&&getComputedStyle(document.querySelector('#primary-nav')).display!=='none'`));
    check(width+' child links stay collapsed initially', (await state()).display==='none' && (await state()).expanded==='false');
    await touch(disclosure);
    check(width+' touch arrow expands child list without navigating', (await state()).display!=='none' && (await state()).expanded==='true' && await page.evaluate('location.href')===new URL(site).href);
    check(width+' controls and content fit viewport', await page.evaluate(`(()=>{const r=document.querySelector('${disclosure}').getBoundingClientRect();return r.width>=44&&r.height>=44&&document.documentElement.scrollWidth<=innerWidth+1;})()`));
    if (width===390) writeFileSync(resolve(out,'mobile-open.png'),await page.screenshot());
    await key('Escape','Escape',27);
    check(width+' first Escape closes child list and retains mobile panel', (await state()).display==='none' && await page.evaluate(`document.querySelector('.nav-toggle').getAttribute('aria-expanded')==='true'&&document.activeElement===document.querySelector('${disclosure}')`));
    await key('Escape','Escape',27);
    check(width+' second Escape closes panel and restores hamburger focus', await page.evaluate(`document.querySelector('.nav-toggle').getAttribute('aria-expanded')==='false'&&document.activeElement===document.querySelector('.nav-toggle')`));
  }
  await touch('.nav-toggle');
  await touch(disclosure);
  await page.setViewportSize({width:1440,height:900});await pageInput.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
  await pause(120); // matchMedia change is delivered after the device metrics response.
  check('breakpoint change resets panel and submenu ARIA', await page.evaluate(`document.querySelector('.nav-toggle').getAttribute('aria-expanded')==='false'&&document.querySelector('${disclosure}').getAttribute('aria-expanded')==='false'`));

  if (process.env.NAVIGATION_OWNED_LAB==='1') {
    // Explicitly supplied fixture menu only. No seed, reset or unknown menu writes.
    const menuId=process.env.NAVIGATION_TEST_MENU_ID;
    if (!/^\d+$/.test(menuId||'')) throw new Error('NAVIGATION_TEST_MENU_ID required for owned CMS round trip');
    const admin=await browserContext.newPage();
    await admin.goto(new URL('/wp-login.php',site).href);
    await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.NAVIGATION_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.NAVIGATION_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);
    await pause(800);
    const editor=new URL('/wp-admin/nav-menus.php?menu='+menuId,site).href;
    await admin.goto(editor);
    const input=await admin.evaluate(`[...document.querySelectorAll('.edit-menu-item-title')].find(i=>i.value==='Products')?.id`);
    check('native Appearance menu editor owns the parent label', !!input);
    async function saveLabel(value) {
      await admin.evaluate(`document.getElementById(${JSON.stringify(input)}).value=${JSON.stringify(value)}`);
      const saved=admin.waitForEvent('load', {timeout: 30000});
      await admin.evaluate(`document.querySelector('#save_menu_header').click()`);await saved;await pause(250);
      await admin.goto(editor);
      check('native menu saved value reopens: '+value,await admin.evaluate(`document.getElementById(${JSON.stringify(input)}).value===${JSON.stringify(value)}`));
      await nav();
      check('frontend reads saved native label: '+value,await page.evaluate(`document.querySelector('${parent} > a').textContent===${JSON.stringify(value)}`));
    }
    try { await saveLabel('Product range QA'); }
    finally { await saveLabel('Products'); }
    const relationship=await admin.evaluate(`(()=>{const input=document.getElementById(${JSON.stringify(input)}),parent=input.closest('li'),id=parent.querySelector('.menu-item-data-db-id').value;return {parent:parent.id,children:[...document.querySelectorAll('#menu-to-edit > li')].filter(n=>n.querySelector('.menu-item-data-parent-id').value===id).map(n=>n.id)};})()`);
    check('owned fixture has at least two native child items',relationship.children.length>=2);
    async function saveRelationship(count) {
      await admin.evaluate(`(()=>{const data=${JSON.stringify(relationship)},parent=document.getElementById(data.parent);let previous=parent;data.children.forEach((id,index)=>{const node=document.getElementById(id),child=index<${count};node.classList.remove('menu-item-depth-0','menu-item-depth-1');node.classList.add('menu-item-depth-'+(child?1:0));if(child){previous.after(node);previous=node;}else document.querySelector('#menu-to-edit').append(node);window.jQuery(node).updateParentMenuItemDBId();});})()`);
      const saved=admin.waitForEvent('load', {timeout: 30000});
      await admin.evaluate(`document.querySelector('#save_menu_header').click()`);await saved;await pause(250);
      await admin.goto(editor);
      check('native submenu relationship reopens with '+count+' children',await admin.evaluate(`(()=>{const data=${JSON.stringify(relationship)},id=document.getElementById(data.parent).querySelector('.menu-item-data-db-id').value;return [...document.querySelectorAll('#menu-to-edit > li')].filter(n=>n.querySelector('.menu-item-data-parent-id').value===id).length===${count};})()`));
      await nav();
      check('frontend disclosure follows '+count+' saved children',await page.evaluate(`(()=>{const a=[...document.querySelectorAll('#primary-nav a')].find(a=>a.textContent==='Products'),li=a.parentElement;return li.querySelectorAll(':scope > .submenu-toggle').length===${count>0?1:0}&&li.querySelectorAll(':scope > ul > li').length===${count};})()`));
    }
    try { await saveRelationship(0); await saveRelationship(1); }
    finally { await saveRelationship(relationship.children.length); }
    await admin.close();
  }
} catch (caught) { error=caught; console.error(caught); process.exitCode=1; }
finally {
  writeFileSync(resolve(out,'results.json'),JSON.stringify({site,checks,status:error?'failed':'passed',error:error?.message||null,ownedCms:process.env.NAVIGATION_OWNED_LAB==='1'},null,2)+'\n');
  await browser.close();
}
