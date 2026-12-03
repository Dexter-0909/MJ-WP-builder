#!/usr/bin/env node
/** Read-only UI acceptance on an existing local WordPress product route. */
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const url = process.env.GALLERY_TEST_URL;
if (!url || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('GALLERY_TEST_URL must be an existing loopback WordPress product route');
const output = resolve(process.env.GALLERY_TEST_OUTPUT || '.lab/evidence/product-gallery');
mkdirSync(output, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), browserContext = await browser.newContext();
const page = await browserContext.newPage();
const pageDisplay=await page.context().newCDPSession(page);
const checks = [];
const check = (name, value) => {assert.ok(value, name); checks.push(name); console.log('PASS ' + name);};
const pause = ms => new Promise(r => setTimeout(r, ms));
async function key(name) {
  await page.keyboard.press(name);
}
async function painted() {
  await page.evaluate(`(async()=>{await Promise.all([...document.querySelectorAll('.gallery-dialog img')].map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));})()`);
  await pause(100);
}
try {
  for (const [width,height] of [[1440,1000],[1119,837],[1024,600],[390,844],[320,640],[900,400]]) {
    await page.setViewportSize({width,height});await pageDisplay.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<641,deviceScaleFactor:1});
    await page.goto(url);
    check(width+' product has a genuine multiple-image gallery',await page.evaluate(`document.querySelectorAll('.gallery-thumb').length>1&&!!document.querySelector('.gallery-main')`));
    if (process.env.GALLERY_REQUIRE_SQUARE === '1') {
      await page.evaluate(`Promise.all([...document.querySelectorAll('.gallery-main img,.gallery-thumb img')].map(i=>i.decode()))`);
      check(width+' delivered product image is naturally square',await page.evaluate(`(()=>{const i=document.querySelector('.gallery-main img');return i.naturalWidth>0&&i.naturalWidth===i.naturalHeight;})()`));
    }
    await page.evaluate(`document.querySelector('.gallery-thumb:nth-child(2)').click();document.querySelector('.gallery-main').click()`);
    await painted();
    if (process.env.GALLERY_REQUIRE_SQUARE === '1') check(width+' selected full original is naturally square',await page.evaluate(`(()=>{const i=document.querySelector('.gallery-viewer-image');return i.naturalWidth>0&&i.naturalWidth===i.naturalHeight;})()`));
    check(width+' fullscreen transparent dialog and dark backdrop',await page.evaluate(`(()=>{const d=document.querySelector('.gallery-dialog'),r=d.getBoundingClientRect(),s=getComputedStyle(d),b=getComputedStyle(d,'::backdrop');return d.open&&Math.abs(r.left)<1&&Math.abs(r.top)<1&&Math.abs(r.width-innerWidth)<1&&Math.abs(r.height-innerHeight)<1&&s.backgroundColor==='rgba(0, 0, 0, 0)'&&b.backgroundColor==='rgba(0, 0, 0, 0.88)';})()`));
    check(width+' selected original, counter and thumbnails agree',await page.evaluate(`(()=>{const d=document.querySelector('.gallery-dialog'),t=d.querySelector('.gallery-viewer-thumb.is-active');return d.querySelector('.gallery-viewer-image').src===document.querySelector('.gallery-main').href&&t?.dataset.index==='1'&&t.getAttribute('aria-current')==='true'&&d.querySelector('.gallery-viewer-count').textContent==='2 / '+document.querySelectorAll('.gallery-thumb').length;})()`));
    check(width+' image and close control fit the viewport',await page.evaluate(`(()=>{const d=document.querySelector('.gallery-dialog'),i=d.querySelector('.gallery-viewer-image'),r=i.getBoundingClientRect(),c=d.querySelector('.gallery-close').getBoundingClientRect();return i.naturalWidth>0&&r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight&&c.width>=44&&c.height>=44;})()`));
    check(width+' thumbnail rail is left on desktop and below on mobile',await page.evaluate(`(()=>{const d=document.querySelector('.gallery-dialog'),t=d.querySelector('.gallery-viewer-thumbs').getBoundingClientRect(),s=d.querySelector('.gallery-viewer-stage').getBoundingClientRect();return innerWidth>640?t.right<s.left:t.top>=s.bottom&&t.right<=innerWidth&&t.left>=0;})()`));
    check(width+' native modal traps keyboard focus',await page.evaluate(`document.activeElement.matches('.gallery-close')&&document.documentElement.classList.contains('viewer-open')`));
    await key('Tab');
    check(width+' tab stays within the modal',await page.evaluate(`document.querySelector('.gallery-dialog').contains(document.activeElement)`));
    await page.evaluate(`document.querySelector('.gallery-viewer-thumb').click()`);
    check(width+' enlarged thumbnail changes the original image',await page.evaluate(`document.querySelector('.gallery-viewer-thumb.is-active').dataset.index==='0'&&document.querySelector('.gallery-viewer-image').src===document.querySelector('.gallery-thumb').dataset.full`));
    await key('ArrowRight');
    check(width+' keyboard changes enlarged image and counter',await page.evaluate(`document.querySelector('.gallery-viewer-thumb.is-active').dataset.index==='1'&&document.querySelector('.gallery-viewer-count').textContent==='2 / '+document.querySelectorAll('.gallery-thumb').length`));
    await page.evaluate(`document.querySelector('.gallery-viewer-thumb:last-child').focus()`);await key('ArrowDown');
    check(width+' thumbnail keyboard follows its active selection',await page.evaluate(`document.activeElement.matches('.gallery-viewer-thumb.is-active')&&document.activeElement.dataset.index==='0'`));
    await painted();writeFileSync(resolve(output,'viewer-'+width+'x'+height+'.png'),await page.screenshot());
    const scroll = await page.evaluate('scrollY');
    await page.evaluate(`document.querySelector('.gallery-next').click()`);
    check(width+' image switching leaves the background page still',await page.evaluate(`scrollY===${scroll}`));
    await key('Escape');
    check(width+' escape restores focus and page scrolling',await page.evaluate(`!document.querySelector('.gallery-dialog').open&&document.activeElement.matches('.gallery-main')&&!document.documentElement.classList.contains('viewer-open')`));
    await page.evaluate(`document.querySelector('.gallery-main').click();document.querySelector('.gallery-close').click()`);await pause(80);
    check(width+' close cross restores focus',await page.evaluate(`!document.querySelector('.gallery-dialog').open&&document.activeElement.matches('.gallery-main')`));
    await page.evaluate(`document.querySelector('.gallery-main').click()`);
    await page.mouse.click(8,height-8);await pause(80);
    check(width+' clicking the backdrop closes the viewer',await page.evaluate(`!document.querySelector('.gallery-dialog').open`));
  }
  writeFileSync(resolve(output,'results.json'),JSON.stringify({url,checks,passed:checks.length,scope:'local-existing-route-read-only',viewportCases:6},null,2));
  console.log(JSON.stringify({passed:checks.length,url}));
} catch (error) {
  writeFileSync(resolve(output,'failure.json'),JSON.stringify({message:error.message,checks},null,2));
  writeFileSync(resolve(output,'failure.png'),await page.screenshot());throw error;
} finally {await browser.close();}
