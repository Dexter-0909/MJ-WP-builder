import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const site=process.env.FOOTER_TEST_URL;
if(!site)throw Error('Set FOOTER_TEST_URL to the actual site');
const base=new URL(site);if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname))throw Error('This maintainer fixture is loopback only');
const out=resolve(process.env.FOOTER_TEST_OUTPUT||'.lab/footer-verification');mkdirSync(out,{recursive:true});
const owned=process.env.FOOTER_OWNED_CMS==='1',profile=Number(process.env.FOOTER_PROFILE_ID||0);
if(owned&&!profile)throw Error('Owned CMS checks require explicit FOOTER_PROFILE_ID and scoped authorization');
const b=await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}), bContext = await b.newContext(),front=await bContext.newPage(),admin=await bContext.newPage();
const frontDisplay=await front.context().newCDPSession(front);
const results=[];function check(name,value){assert.ok(value,name);results.push({name,pass:true});console.log('PASS '+name);}
async function nav(p,path){await p.bringToFront();await p.goto(new URL(path,base).href);}
const field='[data-name=footer_social_links]',rows=field+'>.acf-input>.acf-repeater>table>tbody>.acf-row:not(.acf-clone)';
async function edit(){await nav(admin,'/wp-admin/post.php?post='+profile+'&action=edit');for(let i=0;i<30;i++){if(await admin.evaluate(`!!document.querySelector('${field}')`))return;await new Promise(r=>setTimeout(r,200));}throw Error('Social editor missing');}
async function save(){
 // Submit the native editor while excluding unrelated profile fields from this scoped write.
 await admin.evaluate(`document.querySelectorAll('#post [name^="acf["]').forEach(i=>{if(!i.name.startsWith('acf[field_footer_social_links]'))i.disabled=true;})`);
 const loaded=admin.waitForEvent('load',{timeout:30000});await admin.evaluate(`document.querySelector('#publish').click()`);await loaded;await new Promise(r=>setTimeout(r,300));await edit();
}
async function add(platform,url,label='',icon=0){await admin.evaluate(`(()=>{const f=document.querySelector('${field}');f.querySelector(':scope>.acf-input>.acf-repeater>.acf-actions [data-event=add-row]').click();const r=[...document.querySelectorAll('${rows}')].at(-1);r.querySelector('[data-name=platform] select').value=${JSON.stringify(platform)};r.querySelector('[data-name=url] input').value=${JSON.stringify(url)};r.querySelector('[data-name=label] input').value=${JSON.stringify(label)};r.querySelector('[data-name=icon] input[type=hidden]').value=${icon};})()`);}
let changed=false;
try{
 if(owned){await nav(admin,'/wp-login.php');await admin.evaluate(`document.querySelector('#user_login').value=${JSON.stringify(process.env.FOOTER_TEST_USER||'admin')};document.querySelector('#user_pass').value=${JSON.stringify(process.env.FOOTER_TEST_PASSWORD||'password')};document.querySelector('#wp-submit').click()`);await new Promise(r=>setTimeout(r,800));await edit();
 const old=await admin.evaluate(`[...document.querySelectorAll('${rows}')].map(r=>({platform:r.querySelector('[data-name=platform] select').value,url:r.querySelector('[data-name=url] input').value,label:r.querySelector('[data-name=label] input').value,icon:r.querySelector('[data-name=icon] input[type=hidden]').value}))`);
 writeFileSync(out+'/social-before.json',JSON.stringify({profile,rows:old,time:new Date().toISOString()},null,2));assert.equal(old.length,0,'Fixture requires an empty owned list; preserve populated customer data');
 check('native social editor provides platform, URL, label and upload',await admin.evaluate(`['platform','url','label','icon'].every(n=>document.querySelector('${field} [data-name='+n+']'))&&!!document.querySelector('${field} .acf-image-uploader')`));
 changed=true;await add('linkedin','https://example.com/footer-qa-linkedin');await add('youtube','');await add('other','https://example.com/footer-qa-other');await save();
 check('native save/reopen retains complete and partial rows',await admin.evaluate(`document.querySelectorAll('${rows}').length===3`));await nav(front,'/');
 check('one valid social item renders; blank URL and unnamed Other omitted',await front.evaluate(`document.querySelectorAll('.footer-social a').length===1&&document.querySelector('.footer-social a').getAttribute('aria-label').startsWith('LinkedIn')`));
 await edit();const icon=Number(process.env.FOOTER_TEST_ICON_ID||0);await add('whatsapp','https://example.com/footer-qa-whatsapp','QA WhatsApp',icon);await admin.evaluate(`const tbody=document.querySelector('${rows}').parentNode;tbody.prepend([...document.querySelectorAll('${rows}')].at(-1));`);await save();await nav(front,'/');
 check('native row order is reflected on the front end',await front.evaluate(`document.querySelectorAll('.footer-social a').length===2&&document.querySelector('.footer-social a').getAttribute('aria-label').startsWith('QA WhatsApp')`));
 if(icon){const imageState=await front.evaluate(`(()=>{const i=document.querySelector('.footer-social img');return {src:i.src,currentSrc:i.currentSrc,srcset:i.srcset,sizes:i.sizes,complete:i.complete,naturalWidth:i.naturalWidth,loading:i.loading};})()`);writeFileSync(out+'/custom-icon-before.json',JSON.stringify(imageState,null,2));console.log('ICON '+JSON.stringify(imageState));await front.evaluate(`document.querySelector('.site-footer').scrollIntoView({block:'end',behavior:'instant'})`);await new Promise(r=>setTimeout(r,350));await front.evaluate(`Promise.race([document.querySelector('.footer-social img').decode(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Custom footer icon did not decode')),6000))])`);check('saved custom attachment renders at icon size',await front.evaluate(`document.querySelector('.footer-social img').naturalWidth>0&&document.querySelector('.footer-social img').getBoundingClientRect().width===18`));}
 check('all social links have safe new-tab behavior and accessible names',await front.evaluate(`[...document.querySelectorAll('.footer-social a')].every(a=>a.target==='_blank'&&a.rel.includes('noopener')&&a.rel.includes('noreferrer')&&a.getAttribute('aria-label'))`));
 await front.setViewportSize({width:390,height:844});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});await front.evaluate(`document.querySelector('.site-footer').scrollIntoView({block:'end'})`);writeFileSync(out+'/social-populated-mobile.png',await front.screenshot());
 await edit();await admin.evaluate(`document.querySelectorAll('${rows}').forEach(r=>r.remove())`);await save();await nav(front,'/');
 check('removing last valid item removes complete social wrapper',await front.evaluate(`!document.querySelector('.footer-social')`));check('cleared list stays empty after reopening CMS',await admin.evaluate(`document.querySelectorAll('${rows}').length===0`));changed=false;
 writeFileSync(out+'/cms.png',await admin.screenshot());
 }
 const paths=(process.env.FOOTER_TEST_ROUTES||'/,/product-category/2-ton-mini-excavators/,/products/m20-enclosed-cab-excavator/').split(',');
 for(const path of paths)for(const width of [320,390,768,1440]){await front.setViewportSize({width,height:900});await frontDisplay.send('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:width<600,deviceScaleFactor:1});await nav(front,path);await front.evaluate(`document.querySelector('.site-footer').scrollIntoView({block:'end',behavior:'instant'})`);
 const state=await front.evaluate(`(()=>{const f=document.querySelector('.site-footer-minimal');return {footer:!!f,critical:document.body.innerText.includes('critical error'),background:getComputedStyle(f).backgroundColor,columns:[...f.querySelector('.footer-grid').children].map(e=>({width:e.getBoundingClientRect().width,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})),links:[...f.querySelectorAll('a')].map(a=>({url:a.href,decoration:getComputedStyle(a).textDecorationLine,color:getComputedStyle(a).color})),overflow:document.documentElement.scrollWidth>innerWidth+1,css:document.querySelector('#starter-footer-css')?.href};})()`);
 check(path+' '+width+' complete footer and neutral background',state.footer&&!state.critical&&state.background==='rgb(245, 245, 245)');
 check(path+' '+width+' usable columns and no overflow',!state.overflow&&state.columns.every(c=>c.width>=100&&c.left>=-1&&c.right<=width+1));check(path+' '+width+' neutral links without underline',state.links.every(a=>a.decoration==='none'&&['rgb(102, 102, 102)','rgb(41, 41, 41)'].includes(a.color)));
 const response=await fetch(state.css);check(path+' '+width+' actual CSS readable',response.ok&&response.headers.get('content-type')?.includes('text/css'));
 if(path==='/')writeFileSync(out+'/footer-'+width+'.png',await front.screenshot());
 }
 check('footer menus are real assigned links',await front.evaluate(`document.querySelectorAll('.footer-navigation .footer-links a').length>0`));
 writeFileSync(out+'/results.json',JSON.stringify({pass:true,count:results.length,ownedCms:owned,profile:owned?profile:null,base:base.href,time:new Date().toISOString(),results},null,2));console.log(JSON.stringify({pass:true,count:results.length,out}));
}finally{if(changed){try{await edit();await admin.evaluate(`document.querySelectorAll('${rows}').forEach(r=>r.remove())`);await save();console.log('RESTORED owned empty social list');}catch(error){console.error('RESTORE FAILED',error);}}await b.close();}
