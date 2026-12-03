import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, statSync, readdirSync, symlinkSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectFormHtml, inspectStarterMailRoute, inspectFormConfirmation, matchesSubmittedFields,
  prepareRfqVerification, readbackRfqVerification} from '../../harness/lib/form-verify.mjs';
import {attributionFields} from '../../harness/lib/inquiry-attribution.mjs';

const html='<form id="fluentform_9" data-form_id="9"></form>';
const fields={full_name:'Fixture',email:'visitor@example.com',message:'Private inquiry'};
const observedAttribution={...Object.fromEntries(attributionFields.map(key=>[key,''])),wb_submission_url:'https://customer.test/contact/',wb_attribution_status:'captured'};
function fixture(t, options={}) {
  const root=mkdtempSync(join(tmpdir(),'wp-inquiry-readback-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const project={domain:'customer.test',mode:'source',sourceProfile:'custom',theme:'fixture',plugin:'fixture-model'};
  const state={count:3,watermark:20,rows:[],queries:[],confirmation:{redirectTo:'samePage'},...options};
  const wp=args=>{
    assert.equal(args[0],'eval');
    const php=args[1];state.queries.push(php);
    assert.ok(!/\b(?:INSERT|UPDATE|DELETE|DROP)\b/i.test(php),'verification never writes the WordPress database');
    if(php.includes("meta_key='formSettings'"))return JSON.stringify({confirmation:state.confirmation,pageUrl:'https://customer.test/thanks/',hasConditionalConfirmations:state.conditional??false});
    if(php.includes(' AS count'))return JSON.stringify({count:state.count,watermark:state.watermark});
    if(php.includes('SELECT id, form_id')){if(state.readError)throw new Error('Private DB connection details');return JSON.stringify(state.rows);}
    if(php.includes('SELECT token,form_id,entry_id'))return JSON.stringify(state.attachments);
    throw new Error('Unexpected query');
  };
  const input={root,project,base:'https://customer.test',fields,wp,fetchImpl:async()=>new globalThis.Response(state.html??html)};
  const prepare=overrides=>prepareRfqVerification({...input,...overrides});
  const read=operationId=>readbackRfqVerification({...input,operationId,countTimeoutMs:0});
  const saved=(prepared, overrides={})=>({id:21,form_id:9,status:'unread',created_at:'2026-10-18',source_url:'https://customer.test/contact/',response:JSON.stringify({...prepared.fields,...(prepared.attributionUnavailableReason?observedAttribution:prepared.expectedAttribution)}),...overrides});
  return {root,project,state,input,prepare,read,saved};
}

test('rendered form selection requires an unambiguous actual ID',()=>{
  assert.equal(inspectFormHtml('[starter_rfq_form]').pass,false);
  assert.equal(inspectFormHtml('<form id="fluentform_7_2"></form>').formId,7);
  const many=html+'<form id="fluentform_8"></form>';
  assert.equal(inspectFormHtml(many).pass,false);
  assert.equal(inspectFormHtml(many,'/contact/',{formId:8}).formId,8);
  assert.equal(inspectFormHtml(many,'/contact/',{formId:10}).pass,false);
});

test('saved confirmation semantics retain legitimate queries and conditional destinations',()=>{
  assert.deepEqual(inspectFormConfirmation({confirmation:{redirectTo:'customUrl',customUrl:'https://customer.test/thanks/?source=form#done',enable_query_string:'yes'}}),
    {pass:true,mode:'redirect',destination:'https://customer.test/thanks/?source=form#done',queryForwarding:true,browserAcceptance:'not-tested'});
  assert.equal(inspectFormConfirmation({confirmation:{redirectTo:'samePage'},hasConditionalConfirmations:true}).mode,'conditional');
  assert.equal(inspectFormConfirmation({confirmation:{redirectTo:'customPage'},pageUrl:null}).pass,false);
  assert.equal(inspectFormConfirmation({confirmation:{redirectTo:'customPage'},pageUrl:null,hasConditionalConfirmations:true}).mode,'conditional');
  assert.equal(inspectFormConfirmation({}).pass,false);
  assert.equal(inspectFormConfirmation({confirmation:{redirectTo:'invented'}}).pass,false);
});

test('Starter preflight requires a real enabled notification and active unsimulated SMTP',()=>{
  const notifications=[JSON.stringify({enabled:true,sendTo:{type:'email',email:'sales@customer.com'},subject:'Inquiry',message:'{all_data}'})];
  const smtp=Object.fromEntries(['plugin','host','port','encryption','authentication','keyStore','username','password','from'].map(key=>[key,true]));
  assert.equal(inspectStarterMailRoute({notifications,smtp}).pass,true);
  for(const key of Object.keys(smtp))assert.equal(inspectStarterMailRoute({notifications,smtp:{...smtp,[key]:false}}).pass,false,key);
  assert.equal(inspectStarterMailRoute({notifications,smtp:{...smtp,simulated:true}}).pass,false);
  assert.equal(inspectStarterMailRoute({notifications,smtp:{...smtp,legacyMuActive:true}}).smtpConflict,true);
  assert.equal(inspectStarterMailRoute({notifications:[notifications[0].replace('sales@customer.com','test@example.com')],smtp}).pass,false);
  assert.equal(inspectStarterMailRoute({notifications:['not JSON'],smtp}).pass,false);
});

test('preparation fixes a private pre-submit marker, fields and database watermark without submitting',async t=>{
  const f=fixture(t);const prepared=await f.prepare();
  assert.equal(prepared.pass,true);assert.equal(prepared.stage,'prepared');
  assert.equal(prepared.before,3);assert.equal(prepared.watermark,20);
  assert.ok(prepared.fields.message.includes(prepared.operationId));
  assert.deepEqual(fields,{full_name:'Fixture',email:'visitor@example.com',message:'Private inquiry'},'caller fields are not mutated');
  const persisted=JSON.parse(readFileSync(prepared.preparationFile,'utf8'));
  assert.equal(persisted.fields.message,prepared.fields.message);
  assert.equal(persisted.operationId,prepared.operationId);
  if (process.platform !== 'win32') {
    assert.equal(statSync(prepared.preparationFile).mode&0o777,0o600);
    assert.equal(statSync(join(f.root,'.wordpress-builder/form-verification')).mode&0o777,0o700);
  }
  assert.equal(f.state.rows.length,0);assert.equal(prepared.browserStatus,'not-tested');
});

test('readback matches one exact new entry after the saved watermark and exposes no raw response',async t=>{
  const f=fixture(t);const p=await f.prepare();f.state.count++;f.state.rows=[f.saved(p)];
  const r=await f.read(p.operationId);
  assert.equal(r.pass,true);assert.equal(r.scope,'wordpress-entry-readback');assert.equal(r.entry.id,21);
  assert.equal(r.exactEntryMatched,true);assert.equal(r.browserStatus,'not-tested');assert.equal(r.emailDelivery,'not-tested');
  assert.equal(Object.hasOwn(r.entry,'response'),false);assert.equal(Object.hasOwn(r,'fields'),false);
  const repeat=await f.read(p.operationId);assert.equal(repeat.entry.id,21);assert.equal(f.state.count,4);
});

for(const kind of ['count-only','wrong-form','old-row','changed-field','malformed-response','duplicate']) {
  test(`readback rejects ${kind} instead of treating a count increase as acceptance`,async t=>{
    const f=fixture(t);const p=await f.prepare();f.state.count++;
    const row=f.saved(p);
    if(kind==='count-only')f.state.rows=[];
    if(kind==='wrong-form')f.state.rows=[{...row,form_id:8}];
    if(kind==='old-row')f.state.rows=[{...row,id:20}];
    if(kind==='changed-field')f.state.rows=[{...row,response:JSON.stringify({...p.fields,company:'other',full_name:'Someone else'})}];
    if(kind==='malformed-response')f.state.rows=[{...row,response:'{'}];
    if(kind==='duplicate')f.state.rows=[row,{...row,id:22}];
    const r=await f.read(p.operationId);assert.equal(r.pass,false);assert.match(r.reason,/Do not automatically resubmit/);
    if(kind==='duplicate'){assert.equal(r.databaseStatus,'ambiguous');assert.equal(r.matchingEntries,2);}
    assert.equal(JSON.parse(readFileSync(p.preparationFile,'utf8')).operationId,p.operationId);
  });
}

test('unknown read failure preserves intent and can reconcile later without another submission',async t=>{
  const f=fixture(t);const p=await f.prepare();f.state.count++;f.state.rows=[f.saved(p)];f.state.readError=true;
  const unknown=await f.read(p.operationId);assert.equal(unknown.pass,false);assert.equal(unknown.databaseStatus,'error');
  assert.ok(!JSON.stringify(unknown).includes('Private DB connection details'));
  f.state.readError=false;const recovered=await f.read(p.operationId);assert.equal(recovered.pass,true);
  assert.equal(f.state.count,4);assert.equal(readdirSync(join(f.root,'.wordpress-builder/form-verification')).length,1);
});

test('all eight actual attribution values are fixed before submission and compared exactly',async t=>{
  const f=fixture(t);f.project.inquiryAttribution={required:true};
  const expected=Object.fromEntries(attributionFields.map(key=>[key,key.includes('referrer')?'':key+'?a=a%2Bb&repeat=1&repeat=2']));
  await assert.rejects(f.prepare(),/all eight actual attribution fields/);
  const p=await f.prepare({expectedAttribution:expected});f.state.count++;f.state.rows=[f.saved(p)];
  assert.equal((await f.read(p.operationId)).attribution.pass,true);
  const response={...p.fields,...expected,wb_last_landing_url:'different'};
  f.state.rows=[f.saved(p,{response:JSON.stringify(response)})];
  const mismatch=await f.read(p.operationId);assert.equal(mismatch.pass,false);assert.deepEqual(mismatch.attribution.mismatchedFields,['wb_last_landing_url']);
  response.wb_last_landing_url=expected.wb_last_landing_url;response.wb_attribution_payload='internal';
  f.state.rows=[f.saved(p,{response:JSON.stringify(response)})];assert.equal((await f.read(p.operationId)).pass,false);
});

test('explicit tool limitation preserves required attribution and only yields partial same-entry acceptance',async t=>{
  const f=fixture(t);f.project.inquiryAttribution={required:true};
  const reason='Browser tool redacts bound hidden values';
  const p=await f.prepare({attributionUnavailableReason:reason});
  assert.equal(p.pass,true);assert.equal(p.requireAttribution,true);assert.equal(p.expectedAttribution,null);
  assert.match(p.next,/Intent saved only/);assert.match(p.next,/exit 2/);
  assert.equal(JSON.parse(readFileSync(p.preparationFile,'utf8')).attributionUnavailableReason,reason);
  f.state.count++;f.state.rows=[f.saved(p)];
  for(let i=0;i<2;i++){
    const result=await f.read(p.operationId);
    assert.equal(result.pass,false);assert.equal(result.entryPass,true);assert.equal(result.status,'partial');
    assert.deepEqual(result.attribution,{required:true,status:'not-verified',pass:false,reason:'tool-unavailable'});
    assert.equal(result.entry.id,21);assert.equal(result.manualAcceptance.inbox,'not-tested');
    assert.ok(!JSON.stringify(result).includes(reason),'private reason is not copied into the acceptance result');
  }
  assert.deepEqual(f.project.inquiryAttribution,{required:true});assert.equal(f.state.count,4);
  f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,message:'Different inquiry'})})];
  assert.equal((await f.read(p.operationId)).status,'failed');
  f.state.rows=[f.saved(p),f.saved(p,{id:22})];
  assert.equal((await f.read(p.operationId)).databaseStatus,'ambiguous');
  f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,...observedAttribution,wb_attribution_payload:'must not persist'})})];
  assert.equal((await f.read(p.operationId)).status,'failed','a known transport leak cannot pass as a tool limitation');
});

test('tool-limited readback reports observed attribution defects as failed while retaining the matched inquiry',async t=>{
  const f=fixture(t);f.project.inquiryAttribution={required:true};
  const p=await f.prepare({attributionUnavailableReason:'Browser redacts hidden values'});f.state.count++;
  for(const field of attributionFields){
    for(const defect of ['missing','non-string']){
      const response={...p.fields,...observedAttribution};
      if(defect==='missing')delete response[field];else response[field]=42;
      f.state.rows=[f.saved(p,{response:JSON.stringify(response)})];
      const result=await f.read(p.operationId);
      assert.equal(result.status,'failed');assert.equal(result.pass,false);assert.equal(result.entryPass,true);
      assert.equal(result.attribution.status,'failed');assert.equal(result.attribution.reason,'invalid-saved-attribution');
      assert.deepEqual(result.attribution.mismatchedFields,[field]);
    }
  }
  for(const status of ['invalid_payload','invalid_url','captured|invalid_url']){
    f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,...observedAttribution,wb_attribution_status:status})})];
    const result=await f.read(p.operationId);
    assert.equal(result.status,'failed');assert.equal(result.entryPass,true);
    assert.deepEqual(result.attribution.mismatchedFields,['wb_attribution_status']);
    assert.match(result.reason,/not a browser-tool limitation/);
  }
  for(const status of ['consent_denied','unavailable','session_only','page_only|first_missing','captured|redacted']){
    f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,...observedAttribution,wb_attribution_status:status})})];
    const result=await f.read(p.operationId);
    assert.equal(result.status,'partial');assert.equal(result.entryPass,true);assert.equal(result.attribution.status,'not-verified');
  }
  assert.equal(f.state.count,4,'all observations reconcile the same submission');
});

test('limited attribution is explicit, reasoned and cannot replace known expected values',async t=>{
  const f=fixture(t);
  await assert.rejects(f.prepare({attributionUnavailableReason:'redacted'}),/requires declared attribution/);
  f.project.inquiryAttribution={required:true};
  for(const reason of ['', '  ', true, 'x'.repeat(1001)]) await assert.rejects(f.prepare({attributionUnavailableReason:reason}),/specific tool limitation/);
  const expected=Object.fromEntries(attributionFields.map(key=>[key,'observed']));
  await assert.rejects(f.prepare({attributionUnavailableReason:'redacted',expectedAttribution:expected}),/cannot be combined/);
  assert.equal(f.state.queries.length,0);
  await assert.rejects(f.prepare(),/all eight actual attribution fields/,'strict remains the default');
});

test('owned attachments match pre-submit fingerprints and the exact entry after token-to-URL conversion',async t=>{
  const f=fixture(t);f.project.inquiryAttribution={required:true};
  const file={token:'a'.repeat(64),name:'specification.pdf',mime:'application/pdf',bytes:123,sha256:'b'.repeat(64)};
  const upload={...file,formId:9,entryId:0,actualBytes:123,url:'https://customer.test/wp-admin/admin-post.php?action=wb_inquiry_download&file='+file.token};
  f.state.attachments={supported:true,files:[upload]};
  const p=await f.prepare({fields:{...fields,inquiry_attachments:file.token},attributionUnavailableReason:'redacted',attachments:{field:'inquiry_attachments',files:[file]}});
  f.state.count++;
  f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,...observedAttribution,inquiry_attachments:[upload.url]})})];
  f.state.attachments.files=[{...upload,entryId:21}];
  const result=await f.read(p.operationId);
  assert.equal(result.status,'partial');assert.equal(result.entryPass,true);assert.equal(result.attachments.pass,true);
  assert.equal(result.attachments.emailMime,'not-tested');assert.equal((await f.read(p.operationId)).entry.id,21);
  assert.ok(!JSON.stringify(result).includes(file.token));assert.ok(!JSON.stringify(result).includes(file.name));
  for(const changed of [{entryId:22},{formId:8},{name:'other.pdf'},{mime:'image/jpeg'},{bytes:122},{actualBytes:122},{sha256:'c'.repeat(64)}]){
    f.state.attachments.files=[{...upload,entryId:21,...changed}];
    const failed=await f.read(p.operationId);
    assert.equal(failed.pass,false);assert.equal(failed.entryPass,false);assert.equal(failed.status,'failed');
  }
  f.state.attachments.files=[{...upload,entryId:21},{...upload,entryId:21,token:'d'.repeat(64)}];
  assert.equal((await f.read(p.operationId)).status,'failed','an extra file on the same entry is not an exact match');
  f.state.attachments.files=[{...upload,entryId:21}];
  f.state.rows=[f.saved(p,{response:JSON.stringify({...p.fields,inquiry_attachments:['https://other.test/file']})})];
  assert.equal((await f.read(p.operationId)).attachments.linksPass,false);
});

test('attachment preparation refuses unsupported fields, file paths, unbound tokens and mismatched uploads',async t=>{
  const f=fixture(t);
  const file={token:'a'.repeat(64),name:'drawing.pdf',mime:'application/pdf',bytes:123,sha256:'b'.repeat(64)};
  const input={fields:{...fields,inquiry_attachments:file.token},attachments:{field:'inquiry_attachments',files:[file]}};
  for(const manifest of [{field:'other',files:[file]}, {field:'inquiry_attachments',files:[]},
    {field:'inquiry_attachments',files:[file,file]}, ...[{name:'../private.pdf'},{name:'folder\\file.pdf'},{name:'..'},{mime:'text/plain'},{bytes:0},{token:'wrong'},{sha256:'wrong'},
      {token:[file.token]},{sha256:[file.sha256]}].map(change=>({field:'inquiry_attachments',files:[{...file,...change}]}))]){
    await assert.rejects(f.prepare({...input,attachments:manifest}));
  }
  await assert.rejects(f.prepare({...input,fields:{...fields,inquiry_attachments:'other'}}),/exact submitted upload tokens/);
  assert.equal(f.state.queries.length,0);
  f.state.attachments={supported:false,files:[]};
  await assert.rejects(f.prepare(input),/fingerprints do not match/);
  assert.equal(readdirSync(f.root).length,0,'no ready intent is written for an unsupported adapter');
});

test('target, SSH path and source drift stop readback before any database query',async t=>{
  const f=fixture(t);const p=await f.prepare();const calls=f.state.queries.length;
  await assert.rejects(readbackRfqVerification({...f.input,base:'https://other.test',operationId:p.operationId}),/target or local contract changed/);
  f.project.ssh={host:'same',wpPath:'/different'};await assert.rejects(f.read(p.operationId),/target or local contract changed/);
  delete f.project.ssh;mkdirSync(join(f.root,'theme'));writeFileSync(join(f.root,'theme/index.php'),'<?php echo "changed";');
  await assert.rejects(f.read(p.operationId),/target or local contract changed/);assert.equal(f.state.queries.length,calls);
});

test('operation paths and symlinked private directories cannot redirect stored expectations',async t=>{
  const f=fixture(t);await assert.rejects(f.read('../../other'),/operation UUID/);
  const external=mkdtempSync(join(tmpdir(),'wp-external-evidence-'));t.after(()=>rmSync(external,{recursive:true,force:true}));
  // operationPath validation above creates no directories.
  symlinkSync(external,join(f.root,'.wordpress-builder'));
  await assert.rejects(f.prepare(),/project-owned directories/);assert.equal(readdirSync(external).length,0);
});

test('invalid rendered form, ID, fields and watermarks cannot produce a ready operation',async t=>{
  const f=fixture(t,{html:html+'<form id="fluentform_8"></form>'});assert.equal((await f.prepare()).pass,false);
  assert.equal((await f.prepare({formId:8})).formId,8);
  assert.equal((await f.prepare({formId:11})).pass,false);
  await assert.rejects(f.prepare({formId:-1}),/valid Fluent Forms ID/);
  await assert.rejects(f.prepare({fields:{message:'Question',invalid:undefined}}),/JSON values/);
  await assert.rejects(f.prepare({route:'//other.test/contact/'}),/selected WordPress origin/);
  f.state.watermark=-1;await assert.rejects(f.prepare({formId:9}),/Invalid submission count or watermark/);
});

test('custom text marker and native structured fields prepare and read back exactly', async t => {
  const f = fixture(t);
  const actual = {contact_email:'visitor@example.com', inquiry_text:'Question', names:{first_name:'Ada',last_name:'Lovelace'}, products:['A','B'], optional:null};
  const original = JSON.parse(JSON.stringify(actual));
  const p = await f.prepare({fields:actual, markerField:'inquiry_text'});
  assert.equal(p.version, 1, 'existing version1 intents retain their readback contract');
  assert.ok(p.fields.inquiry_text.includes(p.operationMarker));
  assert.deepEqual(actual, original);
  actual.names.first_name = 'Caller changed later';
  assert.equal(p.fields.names.first_name, 'Ada');
  f.state.count++; f.state.rows = [f.saved(p)];
  assert.equal((await f.read(p.operationId)).pass, true);
  for (const changed of [
    {...p.fields, products:['B','A']},
    {...p.fields, names:{first_name:'Ada',last_name:'Lovelace',extra:'unexpected'}},
    {...p.fields, optional:[]},
  ]) {
    f.state.rows = [f.saved(p, {response:JSON.stringify(changed)})];
    assert.equal((await f.read(p.operationId)).pass, false);
  }
});

test('explicit email marker uses an existing custom field without changing other email inputs', async t => {
  const f = fixture(t);
  const p = await f.prepare({fields:{contact_email:'visitor@example.com',email:'unchanged@example.com'}, markerEmailField:'contact_email'});
  assert.ok(p.fields.contact_email.includes(p.operationMarker));
  assert.equal(p.fields.email, 'unchanged@example.com');
  f.state.count++; f.state.rows = [f.saved(p)];
  assert.equal((await f.read(p.operationId)).pass, true);
});

test('invalid marker selection and non-JSON values stop before remote reads or ready evidence', async t => {
  const f = fixture(t);
  for (const overrides of [
    {markerField:'message',markerEmailField:'email'},
    {markerField:'missing'}, {markerField:'toString'}, {markerField:'wb_first_source'},
    {markerEmailField:'message'}, {markerField:'names',fields:{names:{first:'Ada'}}},
    ...[NaN, Infinity, undefined, 1n, new Date(), () => 'value', Array(2)].map(value => ({fields:{message:'Question',value}})),
  ]) await assert.rejects(f.prepare(overrides));
  const circular = {message:'Question'}; circular.self = circular;
  await assert.rejects(f.prepare({fields:circular}), /JSON values/);
  let accessed = false;
  const accessor = Object.defineProperty({message:'Question'}, 'derived', {enumerable:true,get:() => {accessed=true;return 'value';}});
  const serializer = Object.defineProperty({message:'Question'}, 'toJSON', {value:() => {accessed=true;return {message:'Changed'};}});
  for (const value of [accessor,serializer]) await assert.rejects(f.prepare({fields:value}), /JSON values/);
  assert.equal(accessed, false);
  assert.equal(f.state.queries.length, 0);
  assert.equal(readdirSync(f.root).length, 0);
});

test('structured comparisons preserve own keys, scalar types and empty distinctions', () => {
  assert.equal(matchesSubmittedFields({name:{last:'B',first:'A'}, choices:['A','B'],meta:'FF'}, {name:{first:'A',last:'B'},choices:['A','B']}), true);
  for (const [actual, expected] of [[{v:'1'},{v:1}], [{v:false},{v:0}], [{v:null},{v:[]}], [{v:{}},{v:[]}], [{v:{}},{v:{missing:null}}], [{},{v:null}], [{v:['a','b']},{v:['b','a']}]] ) {
    assert.equal(matchesSubmittedFields(actual, expected), false);
  }
  assert.equal(matchesSubmittedFields(JSON.parse('{"name":{"__proto__":"actual"}}'), JSON.parse('{"name":{"__proto__":"expected"}}')), false);
  assert.equal(matchesSubmittedFields({name:{copy:'a\r\nb'}}, {name:{copy:'a\nb'}}), true);
});

test('email-only forms receive a unique marker and field matching tolerates CRLF only',async t=>{
  const f=fixture(t);const p=await f.prepare({fields:{email:'visitor@example.com'}});
  assert.ok(p.fields.email.includes(p.operationMarker));
  assert.equal(matchesSubmittedFields({message:'a\r\nb'}, {message:'a\nb'}),true);
  assert.equal(matchesSubmittedFields({message:'a b'}, {message:'a\nb'}),false);
});

// A same-origin redirect is still a different form route; do not prepare the wrong page.
test('preparation rejects a same-origin wrong-route redirect before writing ready evidence',async t=>{
  const f=fixture(t);const response=new globalThis.Response(html);Object.defineProperty(response,'url',{value:'https://customer.test/'});
  const result=await f.prepare({fetchImpl:async()=>response});assert.equal(result.pass,false);
  assert.equal(f.state.queries.length,0);
});

test('a second entry with the same marker is ambiguous even when its other fields differ',async t=>{
  const f=fixture(t);const p=await f.prepare();f.state.count+=2;
  f.state.rows=[f.saved(p),f.saved(p,{id:22,response:JSON.stringify({...p.fields,full_name:'Different visitor'})})];
  const result=await f.read(p.operationId);assert.equal(result.pass,false);assert.equal(result.databaseStatus,'ambiguous');
});

test('malformed count or watermark is unknown, never an invented zero',async t=>{
  const f=fixture(t);
  for(const name of ['count','watermark'])for(const value of [null,'',false,[],{},'not-a-count','1.5']){
    f.state.count=3;f.state.watermark=20;f.state[name]=value;
    await assert.rejects(f.prepare(),/Invalid submission count or watermark/);
  }
  f.state.count='0';f.state.watermark=0;
  const prepared=await f.prepare();assert.equal(prepared.before,0);assert.equal(prepared.watermark,0);
});
