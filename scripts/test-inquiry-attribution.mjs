#!/usr/bin/env node
/** Real WordPress + Fluent Forms + FluentSMTP acceptance in an owned, disposable loopback lab. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {attributionFields} from '../harness/lib/inquiry-attribution.mjs';

const site = process.env.EDITOR_TEST_URL;
if (!site || !['127.0.0.1', 'localhost'].includes(new URL(site).hostname)) throw new Error('EDITOR_TEST_URL must be a disposable loopback WordPress');
const output = resolve(process.env.EDITOR_TEST_OUTPUT || '.lab/evidence/inquiry-attribution');
mkdirSync(output, {recursive:true, mode:0o700});
const received = [], sockets = new Set(), checks = [];
const smtp = createServer(socket => {
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
  socket.setEncoding('utf8');socket.write('220 loopback.acceptance ESMTP\r\n');
  let buffer = '', data = false, mail = '', recipients = [];
  socket.on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\r\n')) {
      const end = buffer.indexOf('\r\n'), line = buffer.slice(0,end);buffer = buffer.slice(end+2);
      if (data) {
        if (line === '.') {received.push({recipients:[...recipients],mime:mail});data=false;mail='';socket.write('250 accepted\r\n');}
        else mail += line.replace(/^\.\./,'.')+'\r\n';
      } else if (/^(EHLO|HELO)/i.test(line)) socket.write('250-loopback.acceptance\r\n250 8BITMIME\r\n');
      else if (/^MAIL FROM:/i.test(line)) {recipients=[];socket.write('250 sender OK\r\n');}
      else if (/^RCPT TO:/i.test(line)) {recipients.push(line);socket.write('250 recipient OK\r\n');}
      else if (/^DATA$/i.test(line)) {data=true;socket.write('354 end with dot\r\n');}
      else if (/^QUIT$/i.test(line)) socket.end('221 bye\r\n');
      else socket.write('250 OK\r\n');
    }
  });
});
await new Promise(r=>smtp.listen(0,'127.0.0.1',r));
const browsers = [];
const openContext = async () => {const b=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});browsers.push(b);return b.newContext();};
const admin = await (await openContext()).newPage();
const front = await (await openContext()).newPage();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS '+name);};
async function nav(page,url,referrer) {
  await page.goto(new URL(url,site).href,{waitUntil:'load',...(referrer?{referer:referrer}:{})});
  await pause(250);
}
async function api(operation,extra={}) {
  const result=await admin.evaluate(`fetch('/wp-admin/admin-ajax.php',{method:'POST',body:new URLSearchParams({action:'wb_attribution_acceptance',operation:${JSON.stringify(operation)},...${JSON.stringify(extra)},_ajax_nonce:window.wbAttributionNonce})}).then(r=>r.json())`);
  assert.equal(result.success,true,JSON.stringify(result));return result.data;
}
async function submit(page,id,expected,label) {
  const marker='WB-AT-'+randomUUID();
  writeFileSync(resolve(output,marker+'.intent.json'),JSON.stringify({marker,formId:id,expected,label},null,2),{mode:0o600});
  await page.evaluate(`(()=>{const f=document.querySelector('form[data-form_id="${id}"]');if(!f)throw new Error('Form missing');for(const [name,value] of Object.entries({full_name:${JSON.stringify(marker)},email:'visitor@attribution.test',message:'Synthetic acceptance inquiry'})){const e=f.querySelector('[name="'+name+'"]');e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));}f.querySelector('[type=submit]').click();})()`);
  let result;
  for(let i=0;i<30;i++){await pause(250);result=await api('entries',{marker,form_id:String(id)});if(result.entries.length&&result.mail.length)break;}
  check(label+' actual submission stored once',result.entries.length===1);
  const entry=result.entries[0];
  for(const [key,value] of Object.entries(expected))check(label+' database '+key,entry.response[key]===value);
  check(label+' transport omitted from stored entry',!Object.hasOwn(entry.response,'wb_attribution_payload'));
  check(label+' actual notification emitted once',result.mail.length===1);
  const body=result.mail[0].message;
  check(label+' email attribution appears once',(body.match(/Inquiry attribution/g)||[]).length===1);
  for(const key of ['wb_first_landing_url','wb_last_landing_url','wb_submission_url']) {
    const escaped=expected[key]?.replace(/&/g,'&amp;');
    if(escaped)check(label+' email preserves '+key,body.includes(escaped)&&body.includes('href="'+escaped+'"'));
  }
  check(label+' email omits transport internals',!body.includes('Attribution transport (internal)'));
  const incoming=received.filter(m=>m.mime.includes(marker));
  check(label+' FluentSMTP delivered to loopback inbox',incoming.length===1&&incoming[0].recipients.length===1&&incoming[0].recipients[0].includes('inbox@attribution.test'));
  const separator=incoming[0].mime.indexOf('\r\n\r\n');
  const mimeHeaders=incoming[0].mime.slice(0,separator), rawBody=incoming[0].mime.slice(separator+4);
  check(label+' inbox contains HTML email',/Content-Type: text\/html/i.test(mimeHeaders));
  const inboxBody=/Content-Transfer-Encoding: quoted-printable/i.test(mimeHeaders)
    ? rawBody.replace(/=\r\n/g,'').replace(/=([a-f\d]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
    : /Content-Transfer-Encoding: base64/i.test(mimeHeaders) ? Buffer.from(rawBody,'base64').toString('utf8') : rawBody;
  check(label+' received body has one attribution section',(inboxBody.match(/Inquiry attribution/g)||[]).length===1);
  for(const key of ['wb_first_landing_url','wb_last_landing_url','wb_submission_url']) {
    const escaped=expected[key]?.replace(/&/g,'&amp;');
    if(escaped)check(label+' received body preserves '+key,inboxBody.includes(escaped)&&inboxBody.includes('href="'+escaped+'"'));
  }
  writeFileSync(resolve(output,marker+'.eml'),incoming[0].mime,{mode:0o600});
  return entry;
}
let fixture;
try {
  await nav(admin,'/wp-login.php');
  const signedIn=admin.waitForEvent('load', {timeout: 30000});
  await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER || 'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD || 'password')};document.querySelector('#wp-submit').click()`);
  await signedIn;await pause(100);
  writeFileSync(resolve(output,'login.json'),JSON.stringify(await admin.evaluate(`({url:location.href,message:document.querySelector('#login_error')?.innerText})`)),{mode:0o600});
  await nav(admin,'/wp-admin/');
  const authentication=await admin.evaluate(`({url:location.href,fixture:!!window.wbAttributionNonce,oldFixture:!!window.starterEditingNonce,message:document.querySelector('#login_error')?.innerText})`);
  writeFileSync(resolve(output,'authentication.json'),JSON.stringify(authentication),{mode:0o600});
  check('administrator authenticated and fixture nonce loaded',authentication.fixture);
  fixture=await api('setup');
  await api('smtp',{port:String(smtp.address().port)});
  const landing=fixture.urls.entry+'?utm_source=google&utm_medium=cpc&gclid=synthetic-1&unknown=a%2Bb&unknown=two%20words&encoded_line=%0A&encoded_quote=%22#section';
  await nav(front,landing,'http://www.google.com/');
  check('global capture on a page without forms',await front.evaluate(`!!window.WordPressBuilderAttribution && !document.querySelector('form[id^=fluentform_]') && window.WordPressBuilderAttribution.getData().wb_first_landing_url===${JSON.stringify(landing)}`));
  check('simulated external referrer observed by real browser',await front.evaluate(`document.referrer==='http://www.google.com/'`));
  await front.evaluate(`document.querySelector('#fixture-contact').click()`);await pause(600);
  const contact=await front.evaluate('location.href');
  const firstData=await front.evaluate('window.WordPressBuilderAttribution.getData()');
  check('internal navigation retains acquisition URL',firstData.wb_first_landing_url===landing&&firstData.wb_last_landing_url===landing&&firstData.wb_submission_url===contact);
  check('nine registered hidden fields render',await front.evaluate(`document.querySelectorAll('form[id^=fluentform_] input[name^=wb_]').length===9`));
  const entry=await submit(front,fixture.ids.forms.all,{wb_first_landing_url:landing,wb_last_landing_url:landing,wb_first_referrer:'http://www.google.com/',wb_submission_url:contact},'Default all_data');
  const bing=fixture.urls.entry+'?utm_source=bing&msclkid=synthetic-2&encoded=%E4%B8%AD%E6%96%87';
  await nav(front,bing,'http://www.bing.com/');
  await nav(front,fixture.urls.custom,bing);
  check('new campaign updates last while retaining first',await front.evaluate(`(()=>{const d=window.WordPressBuilderAttribution.getData();return d.wb_first_landing_url===${JSON.stringify(landing)}&&d.wb_last_landing_url===${JSON.stringify(bing)};})()`));
  await submit(front,fixture.ids.forms.custom,{wb_first_landing_url:landing,wb_last_landing_url:bing,wb_last_referrer:'http://www.bing.com/',wb_submission_url:fixture.urls.custom},'Custom notification');
  await nav(front,fixture.urls.two);
  check('direct return keeps last non-direct',await front.evaluate(`window.WordPressBuilderAttribution.getData().wb_last_landing_url===${JSON.stringify(bing)}`));
  check('both forms receive identical current history',await front.evaluate(`(()=>{const fs=[...document.querySelectorAll('form[id^=fluentform_]')];return fs.length===2&&fs.every(f=>f.querySelector('[name=wb_last_landing_url]').value===${JSON.stringify(bing)}&&f.querySelector('[name=wb_attribution_payload]').value);})()`));
  await front.evaluate(`(()=>{const f=document.querySelector('form[id^=fluentform_]').cloneNode(true);f.id='fluentform_dynamic_acceptance';for(const e of f.querySelectorAll('[name^=wb_]'))e.value='';document.body.append(f);})()`);await pause(50);
  check('dynamically inserted form receives attribution',await front.evaluate(`document.querySelector('#fluentform_dynamic_acceptance [name=wb_first_landing_url]').value===${JSON.stringify(landing)}`));
  await front.evaluate(`window.dispatchEvent(new CustomEvent('MJ-WP-builder:attribution-consent',{detail:{granted:false}}))`);
  check('consent revocation clears history and all form values',await front.evaluate(`!localStorage.getItem(window.WordPressBuilderAttribution.storageKey)&&[...document.querySelectorAll('[name=wb_first_landing_url]')].every(e=>e.value==='')&&window.WordPressBuilderAttribution.getData().wb_attribution_status==='consent_denied'`));
  await submit(front,fixture.ids.forms.all,{wb_first_landing_url:'',wb_last_landing_url:'',wb_submission_url:'',wb_attribution_status:'consent_denied'},'Consent denied');
  const fallback=await (await openContext()).newPage();
  await fallback.addInitScript(`Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked by acceptance','SecurityError')}});`);
  const longLanding=fixture.urls.entry+'?gclid=synthetic-click-only&unknown='+('x'.repeat(9000))+'&encoded=%E4%B8%AD%E6%96%87&unknown=a%2Bb';
  await nav(fallback,longLanding,'http://www.google.com/');
  await nav(fallback,fixture.urls.all,longLanding);
  check('real browser falls back to session storage',await fallback.evaluate(`window.WordPressBuilderAttribution.getData().wb_attribution_status==='session_only'`));
  await submit(fallback,fixture.ids.forms.all,{wb_first_landing_url:longLanding,wb_last_landing_url:longLanding,wb_submission_url:fixture.urls.all,wb_attribution_status:'session_only'},'Click ID only and long URL');
  const noTracker=await (await openContext()).newPage();
  await noTracker.route('**/*inquiry-attribution.js*',route=>route.abort());
  await nav(noTracker,fixture.urls.custom);
  check('attribution script unavailable in real browser',await noTracker.evaluate(`!window.WordPressBuilderAttribution`));
  await submit(noTracker,fixture.ids.forms.custom,{wb_first_landing_url:'',wb_last_landing_url:'',wb_submission_url:'',wb_attribution_status:'unavailable'},'Tracker unavailable');
  const current={...firstData,wb_submission_url:contact};
  const payload=values=>Buffer.from(JSON.stringify({version:1,data:values})).toString('base64');
  const valid=await api('normalize',{data:JSON.stringify({full_name:'Preserved visitor',wb_attribution_payload:payload(current)})});
  check('server decodes full encoded URLs without WordPress percent stripping',valid.wb_first_landing_url===landing&&valid.full_name==='Preserved visitor');
  const invalids=[['malformed transport','not base64!','invalid_payload'],['wrong schema',Buffer.from('{}').toString('base64'),'invalid_payload'],['oversized payload','x'.repeat(131073),'invalid_payload'],['untrusted external landing',payload({...current,wb_first_landing_url:'https://external.test/'}),'invalid_url'],['expired history',payload({...current,wb_first_touch_at:'2000-01-01T00:00:00.000Z'}),'invalid_url'],['array URL',payload({...current,wb_first_landing_url:[]}), 'invalid_payload']];
  for(const [name,transport,status] of invalids){const r=await api('normalize',{data:JSON.stringify({message:'Retained inquiry',wb_attribution_payload:transport})});check('server rejects '+name+' while retaining inquiry',r.wb_attribution_status===status&&r.message==='Retained inquiry'&&!r.wb_first_landing_url);}
  const redacted=await api('normalize',{data:JSON.stringify({wb_attribution_payload:payload({...current,wb_first_landing_url:landing+'&access_token=secret'})})});
  check('server independently redacts credential parameters',redacted.wb_first_landing_url.includes('access_token=REDACTED')&&!redacted.wb_first_landing_url.includes('secret')&&redacted.wb_attribution_status.includes('redacted'));
  const denied=await api('normalize',{data:JSON.stringify({wb_attribution_payload:payload({...current,wb_attribution_status:'consent_denied|redacted'})})});
  check('server discards all attribution for flagged consent denial',denied.wb_attribution_status==='consent_denied'&&!denied.wb_first_landing_url&&!denied.wb_submission_url);
  const policyDenied=await api('normalize',{data:JSON.stringify({message:'Permitted ordinary inquiry',wb_attribution_payload:payload(current)}),storage_allowed:'0'});
  check('server storage policy overrides supplied captured data',policyDenied.wb_attribution_status==='consent_denied'&&!policyDenied.wb_first_landing_url&&!policyDenied.wb_submission_url&&policyDenied.message==='Permitted ordinary inquiry');
  const missing=await api('normalize',{data:JSON.stringify({message:'No JavaScript inquiry'})});
  check('missing JavaScript retains inquiry with unavailable attribution',missing.message==='No JavaScript inquiry'&&missing.wb_attribution_status==='unavailable');
  for(const [name,value] of Object.entries(await api('contracts')))check('WordPress contract '+name,value);
  const inquiryPage=await (await openContext()).newPage();
  const verificationLanding=fixture.urls.entry+'?utm_source=wordpress-builder-verification&gclid=fixture-'+randomUUID();
  await nav(inquiryPage,verificationLanding);
  await nav(inquiryPage,fixture.urls.two);
  const expected=await inquiryPage.evaluate('window.WordPressBuilderAttribution.getData()');
  assert.equal(expected.wb_first_landing_url,verificationLanding);
  assert.equal(expected.wb_last_landing_url,verificationLanding);
  assert.equal(expected.wb_submission_url,fixture.urls.two);
  const attribution=Object.fromEntries(attributionFields.map(key=>[key,expected[key]]));
  check('all eight attribution expectations are fixed before submission',attributionFields.every(key=>typeof attribution[key]==='string'));
  writeFileSync(resolve(output,'selected-form-intent.json'),JSON.stringify({formId:fixture.ids.forms.custom,route:fixture.urls.two,expected:attribution},null,2),{mode:0o600});
  const selectedEntry=await submit(inquiryPage,fixture.ids.forms.custom,attribution,'Selected multi-form inquiry');
  check('browser selects requested form on a page with two forms',Number(selectedEntry.form_id)===fixture.ids.forms.custom);
  check('all eight attribution fields match the actual database',attributionFields.every(key=>selectedEntry.response[key]===attribution[key]));
  writeFileSync(resolve(output,'selected-form-verification.json'),JSON.stringify({formId:selectedEntry.form_id,entryId:selectedEntry.id,expected:attribution,matched:true,emailDelivery:'loopback-only'},null,2),{mode:0o600});
  await nav(admin,`/wp-admin/admin.php?page=fluent_forms&route=entries&form_id=${fixture.ids.forms.all}#/entries/${entry.id}`);
  for(let i=0;i<30;i++){if(await admin.evaluate(`document.body.innerText.includes('First landing URL')`))break;await pause(250);}
  writeFileSync(resolve(output,'entry-admin.html'),await admin.evaluate('document.documentElement.outerHTML'),{mode:0o600});
  writeFileSync(resolve(output,'entry-admin.txt'),await admin.evaluate('document.body.innerText'),{mode:0o600});
  writeFileSync(resolve(output,'entry-admin.png'),await admin.screenshot());
  check('actual Fluent Forms entry UI displays first and last URL',await admin.evaluate(`document.body.innerText.includes('First landing URL')&&document.body.innerText.includes('Last non-direct landing URL')&&document.body.innerText.includes('synthetic-1')`));
  check('entry UI link retains exact encoded URL',await admin.evaluate(`[...document.querySelectorAll('.wpf_entry_details a')].some(a=>a.href===${JSON.stringify(landing)})`));
  await nav(admin,'/wp-admin/');await api('smtp',{port:'0'});
  writeFileSync(resolve(output,'results.json'),JSON.stringify({site,versions:fixture.versions,checks,received:received.length,boundary:'Synthetic ad referrers; real local SMTP transport; no external mailbox or paid campaign verified'},null,2),{mode:0o600});
  console.log(`PASS ${checks.length} real WordPress checks, ${received.length} SMTP inbox deliveries`);
} finally {
  try{if(fixture){await nav(admin,'/wp-admin/');await api('smtp',{port:'0'});}}catch(error){console.error('SMTP fixture reset failed: '+error.message);}
  await Promise.all(browsers.map(b=>b.close()));sockets.forEach(s=>s.destroy());await new Promise(r=>smtp.close(r));
}
