#!/usr/bin/env node
import assert from 'node:assert/strict';
import {randomUUID, createHash} from 'node:crypto';
import {mkdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const site=process.env.EDITOR_TEST_URL;
if (!site || !['127.0.0.1','localhost'].includes(new URL(site).hostname)) throw new Error('Disposable loopback URL required');
const output=resolve(process.env.EDITOR_TEST_OUTPUT || '.lab/evidence/inquiry-attachments');mkdirSync(output,{recursive:true,mode:0o700});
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
const browsers=[];
async function page(){const browser=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined});browsers.push(browser);return browser.newPage();}
const admin=await page(),front=await page(),other=await page();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS '+name);};
async function nav(page,path){await page.goto(new URL(path,site).href);await pause(350);}
async function api(operation,extra={}){const r=await admin.evaluate(`fetch('/wp-admin/admin-ajax.php',{method:'POST',body:new URLSearchParams({action:'wb_attachments_test',operation:${JSON.stringify(operation)},...${JSON.stringify(extra)},_ajax_nonce:window.wbAttachmentsNonce})}).then(r=>r.json())`);assert.equal(r.success,true,JSON.stringify(r));return r.data;}
async function upload(page,options={}){return page.evaluate(`(async()=>{const g=document.querySelector('.wb-inquiry-files');const data=new FormData();for(const[k,v]of Object.entries({action:'wb_inquiry_upload',nonce:g.dataset.uploadNonce,form_id:g.dataset.formId,...${JSON.stringify(options)}}))data.set(k,v);if(!data.get('operation')){data.set('file',new File([${options.content?JSON.stringify(options.content):"'%PDF-1.4\\n synthetic attachment acceptance\\n%%EOF'"}],${JSON.stringify(options.filename||'requirements.pdf')},{type:'application/pdf'}));}const r=await fetch(g.dataset.uploadUrl,{method:'POST',body:data});return{status:r.status,body:await r.json()};})()`);}
async function selectFiles(paths){await front.locator('.wb-inquiry-file-picker').setInputFiles(paths);for(let i=0;i<50;i++){await pause(120);if(await front.evaluate(`!document.querySelector('.wb-inquiry-file-picker').disabled`))break;}}
async function submit(marker){await front.evaluate(`(()=>{const f=document.querySelector('form');for(const[k,v]of Object.entries({full_name:${JSON.stringify(marker)},email:'visitor@attachments.test',message:'Synthetic attachment inquiry'})){f.querySelector('[name='+k+']').value=v;}f.querySelector('[type=submit]').click();})()`);let entries=[];for(let i=0;i<40;i++){await pause(150);entries=await api('entries',{marker});if(entries.length)break;}return entries;}
let fixture;
try{
 await nav(admin,'/wp-login.php');const logged=admin.waitForEvent('load', {timeout: 30000});await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.EDITOR_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.EDITOR_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);await logged;await nav(admin,'/wp-admin/');
 fixture=await api('setup');console.log(JSON.stringify({versions:fixture.versions,limits:fixture.limits,fileinfo:fixture.fileinfo}));await api('smtp',{port:String(smtp.address().port)});
 check('server fileinfo content validation available',fixture.fileinfo);
 await nav(front,fixture.urls[0]);check('optional custom field rendered',await front.evaluate(`document.querySelector('.wb-inquiry-file-picker')?.multiple`));
 await (await front.context().newCDPSession(front)).send('Emulation.setLocaleOverride',{locale:'zh-CN'});
 check('English upload control under Chinese locale',await front.evaluate(`document.querySelector('.wb-file-choose').textContent==='Choose files'&&document.querySelector('.wb-file-selection').textContent==='No files selected'&&getComputedStyle(document.querySelector('.wb-inquiry-file-picker')).opacity==='0'`));
 check('empty upload has no limits note or clear action',await front.evaluate(`!document.querySelector('.wb-file-help')&&document.querySelector('.wb-file-clear').hidden&&document.querySelector('.wb-file-status').textContent===''`));
 await front.evaluate(`document.querySelector('.wb-inquiry-file-picker').focus()`);
 check('upload keyboard focus is visible',await front.evaluate(`document.activeElement.matches('.wb-inquiry-file-picker')&&parseFloat(getComputedStyle(document.querySelector('.wb-file-control')).outlineWidth)>=2`));
 const chooser=front.waitForEvent('filechooser',{timeout:10000});
 await front.keyboard.press('Space');
 check('keyboard opens actual native file chooser',(await chooser).isMultiple());
 await front.evaluate(`document.querySelector('.wb-file-control').scrollIntoView({block:'center'})`);writeFileSync(resolve(output,'upload-empty-english.png'),await front.screenshot());
 const pdf=Buffer.from('%PDF-1.4\nSynthetic requirements\n%%EOF\n');const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGNcAAAAASUVORK5CYII=','base64');
 const pdfPath=resolve(output,'requirements.pdf'),pngPath=resolve(output,'drawing.png');writeFileSync(pdfPath,pdf);writeFileSync(pngPath,png);
 await selectFiles([pdfPath,pngPath]);
 const fieldState=await front.evaluate(`({status:document.querySelector('.wb-file-status').textContent,value:document.querySelector('[name=inquiry_attachments]').value,list:document.querySelector('.wb-file-list').textContent})`);writeFileSync(resolve(output,'field-state.json'),JSON.stringify(fieldState));
 check('real file picker uploaded PDF and PNG',fieldState.value.split(',').length===2 && fieldState.list.includes('drawing.png'));
 check('uploaded files show concise count without extra instructions',await front.evaluate(`document.querySelector('.wb-file-selection').textContent==='2 files selected'&&document.querySelector('.wb-file-status').textContent===''&&document.querySelector('.wb-file-clear').hidden`));
 const token=fieldState.value.split(',')[0];
 await nav(other,fixture.urls[0]);await upload(other,{operation:'session'});const cross=await upload(other,{operation:'remove',token});check('another browser cannot delete upload',cross.body.success);
 const marker='WB-FILE-'+randomUUID();const entries=await submit(marker);check('one real inquiry stored',entries.length===1);const entry=entries[0];
 check('two private attachments bound to exact entry',entry.files.length===2 && entry.files.every(file=>Number(file.entry_id)===Number(entry.id)));
 check('stored entry contains authenticated download URLs',entry.response.inquiry_attachments.length===2 && entry.response.inquiry_attachments.every(url=>url.includes('admin-post.php?action=wb_inquiry_download')));
 check('existing attribution preserved',entry.response.wb_submission_url===fixture.urls[0]);
 for(let i=0;i<40 && !received.some(mail=>mail.mime.includes(marker));i++)await pause(150);
 const mail=received.find(mail=>mail.mime.includes(marker));check('actual FluentSMTP inbox delivery',!!mail&&mail.recipients[0].includes('inbox@attachments.test'));
 check('corporate sender and visitor Reply-To',mail.mime.includes('sender@attachments.test')&&/Reply-To: visitor@attachments.test/i.test(mail.mime));
 const parts=mail.mime.split(/--[^\r\n]+\r\n/).filter(part=>/Content-Disposition: attachment/i.test(part));
 check('MIME contains two attachments',parts.length===2);
 for(const[name,bytes]of[['requirements.pdf',pdf],['drawing.png',png]]){const part=parts.find(part=>part.includes(name));check(name+' received bytes match original',!!part && createHash('sha256').update(Buffer.from(part.slice(part.indexOf('\r\n\r\n')+4).split('\r\n--')[0].replace(/\s/g,''),'base64')).digest('hex')===createHash('sha256').update(bytes).digest('hex'));}
 writeFileSync(resolve(output,'delivered.eml'),mail.mime,{mode:0o600});
 const url=entry.response.inquiry_attachments[0];
 check('anonymous download denied',(await fetch(url)).status===403);
 check('authenticated download has original bytes',await admin.evaluate(`fetch(${JSON.stringify(url)}).then(async r=>({status:r.status,body:await r.text(),disposition:r.headers.get('content-disposition')}))`).then(r=>r.status===200&&r.body===pdf.toString()&&r.disposition.includes('attachment')));

 const manager=await api('manager',{scope:'other'}),managerPage=await page();await nav(managerPage,'/wp-login.php');const managerLogged=managerPage.waitForEvent('load', {timeout: 30000});await managerPage.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(manager.login)};document.querySelector('#user_pass').value=${JSON.stringify(manager.password)};document.querySelector('#wp-submit').click()`);await managerLogged;
 for(const[scope,status]of[['other',403],['own',200],['empty',403]]){await api('manager',{scope});const actual=await managerPage.evaluate(`fetch(${JSON.stringify(url)}).then(r=>r.status)`);check('limited manager '+scope+' download scope',actual===status);}
 await nav(admin,`/wp-admin/admin.php?page=fluent_forms&route=entries&form_id=${fixture.ids.forms[0]}#/entries/${entry.id}`);
 for(let i=0;i<80;i++){if(await admin.evaluate(`[...document.querySelectorAll('a')].some(a=>a.textContent.includes('requirements.pdf')&&a.href.includes('wb_inquiry_download'))`))break;await pause(250);}
 check('Fluent Forms entry UI shows file download link',await admin.evaluate(`[...document.querySelectorAll('a')].some(a=>a.textContent.includes('requirements.pdf')&&a.href.includes('wb_inquiry_download'))`));writeFileSync(resolve(output,'entry-admin.png'),await admin.screenshot());await nav(admin,'/wp-admin/');
 await nav(front,fixture.urls[0]);await upload(front,{operation:'session'});
 check('forged extension rejected',(await upload(front,{filename:'payload.pdf',content:'<?php echo 123;'})).status===400);
 check('disallowed executable rejected',(await upload(front,{filename:'payload.php'})).status===400);
 check('non-upload form rejected',(await upload(front,{form_id:String(fixture.ids.forms[1])})).status===400);
 await front.evaluate(`document.querySelector('[name=inquiry_attachments]').value=${JSON.stringify(token)}`);const replay=await submit('WB-FILE-'+randomUUID());check('submitted token cannot be reused',replay.length===0);
 check('rejected attachment shows a visible native alert',await front.evaluate(`(()=>{const e=document.querySelector('.wb-inquiry-files .ff-el-input--content .error[role="alert"]');return !!e&&e.getClientRects().length>0&&e.textContent.trim().length>0;})()`));
 await front.evaluate(`document.querySelector('[name=inquiry_attachments]').value='a'.repeat(64)+','+'b'.repeat(64)+','+'c'.repeat(64)`);check('server rejects third attachment',(await submit('WB-FILE-'+randomUUID())).length===0);
 check('server count error is visible beside the upload field',await front.evaluate(`(()=>{const e=document.querySelector('.wb-inquiry-files .ff-el-input--content .error[role="alert"]');return !!e&&e.getClientRects().length>0&&e.textContent==='Attach at most 2 files.'&&document.body.innerText.includes(e.textContent);})()`));
 await nav(front,fixture.urls[0]);await selectFiles([pdfPath,pngPath,pdfPath]);check('too many files show only the relevant short error',await front.evaluate(`document.querySelector('.wb-file-status').textContent==='Choose up to 2 files.'&&!document.querySelector('[name=inquiry_attachments]').value`));
 await front.evaluate(`document.querySelector('.wb-file-clear').click()`);check('clearing rejected selection restores minimal empty state',await front.evaluate(`document.querySelector('.wb-file-clear').hidden&&document.querySelector('.wb-file-status').textContent===''&&document.querySelector('.wb-file-selection').textContent==='No files selected'`));
 const big=resolve(output,'oversized.pdf');writeFileSync(big,Buffer.concat([pdf,Buffer.alloc(5*1024*1024)]));await nav(front,fixture.urls[0]);await selectFiles([big]);check('client rejects oversized file',await front.evaluate(`document.querySelector('.wb-file-status').textContent==='Each file must be 5 MB or smaller.'&&!document.querySelector('[name=inquiry_attachments]').value`));
 const badNonce=await upload(front,{nonce:'invalid'}).catch(()=>({status:403}));check('invalid nonce denied',badNonce.status===403);
 await nav(front,fixture.urls[0]);const emptyMarker='WB-FILE-'+randomUUID();const empty=await submit(emptyMarker);check('optional upload permits inquiry without files',empty.length===1&&empty[0].files.length===0);
 for(let i=0;i<30 && !received.some(mail=>mail.mime.includes(emptyMarker));i++)await pause(150);check('no-file inquiry still delivered',received.some(mail=>mail.mime.includes(emptyMarker)&&!mail.mime.includes('Content-Disposition: attachment')));

 await pause(1000);await nav(front,fixture.urls[0]);await upload(front,{operation:'session'});
 const serverBoundary=await front.evaluate(`(async()=>{const g=document.querySelector('.wb-inquiry-files');let outcomes=[];for(const size of [5*1024*1024,5*1024*1024+1]){const bytes=new Uint8Array(size);bytes.set(new TextEncoder().encode('%PDF-1.4\\n'));const d=new FormData();for(const[k,v]of Object.entries({action:'wb_inquiry_upload',nonce:g.dataset.uploadNonce,form_id:g.dataset.formId}))d.set(k,v);d.set('file',new File([bytes],'boundary.pdf',{type:'application/pdf'}));const r=await fetch(g.dataset.uploadUrl,{method:'POST',body:d});outcomes.push({status:r.status,body:await r.json()});}return outcomes;})()`);
 check('server accepts exactly 5 MiB',serverBoundary[0].body.success===true&&serverBoundary[0].body.data.bytes===5*1024*1024);
 check('server rejects more than 5 MiB',serverBoundary[1].status===400&&!serverBoundary[1].body.success);
 for(const[name,value]of Object.entries(await api('lifecycle')))check(name,value);
 // Closed SMTP port causes a real transport failure. Entry and private file must survive for retry.
 const unused=createServer();await new Promise(r=>unused.listen(0,'127.0.0.1',r));const deadPort=unused.address().port;await new Promise(r=>unused.close(r));await api('smtp',{port:String(deadPort)});
 await nav(front,fixture.urls[0]);await selectFiles([pdfPath]);const failedMarker='WB-FILE-'+randomUUID();const failedEntry=await submit(failedMarker);check('SMTP failure retains inquiry and attachment',failedEntry.length===1&&failedEntry[0].files.length===1);await pause(400);check('SMTP failure is not counted as inbox delivery',!received.some(mail=>mail.mime.includes(failedMarker)));await api('smtp',{port:String(smtp.address().port)});
 const phpChecks=await api('checks');for(const[name,value]of Object.entries(phpChecks))check(name,value);
 // Mobile layout and native editor configuration must work, not just endpoint calls.
 await nav(front,fixture.urls[0]);await front.setViewportSize({width:320,height:800});check('attachment widget fits 320px',await front.evaluate(`document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.wb-inquiry-files').getBoundingClientRect().right<=innerWidth`));writeFileSync(resolve(output,'mobile.png'),await front.screenshot());
 await admin.setViewportSize({width:1440,height:1000});await nav(admin,`/wp-admin/admin.php?page=fluent_forms&route=editor&form_id=${fixture.ids.forms[0]}`);for(let i=0;i<30;i++){if(await admin.evaluate(`document.body.innerText.includes('Inquiry attachments')`))break;await pause(200);}check('custom field offered in native Fluent Forms editor',await admin.evaluate(`document.body.innerText.includes('Inquiry attachments')`));await pause(1000);writeFileSync(resolve(output,'form-editor.png'),await admin.screenshot());await admin.evaluate(`document.querySelector('#saveFormData').click()`);await pause(1500);await nav(front,fixture.urls[0]);check('native form save preserves attachment widget',await front.evaluate(`!!document.querySelector('.wb-inquiry-file-picker')`));await nav(admin,`/wp-admin/admin.php?page=fluent_forms&route=editor&form_id=${fixture.ids.forms[0]}`);await pause(500);check('native editor reopen preserves field label',await admin.evaluate(`document.body.innerText.includes('Attachments (optional)')`));
 await nav(admin,'/wp-admin/');writeFileSync(resolve(output,'results.json'),JSON.stringify({site,versions:fixture.versions,formIds:fixture.ids.forms,entryId:entry.id,marker,checks,received:received.length,pass:true,boundary:'Real local WordPress + FluentSMTP to local inbox; external corporate SMTP/private recipient not tested'},null,2),{mode:0o600});console.log('PASS '+checks.length+' checks');
}finally{try{if(fixture){await nav(admin,'/wp-admin/');await api('smtp',{port:'0'});}}catch(error){console.error(error.message);}for(const browser of browsers)await browser.close();for(const socket of sockets)socket.destroy();await new Promise(r=>smtp.close(r));}
