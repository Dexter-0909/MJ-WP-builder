import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {main} from '../../harness/cli.mjs';

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'verify-form-cli-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'project.json'),JSON.stringify({title:'Fixture',domain:'fixture.invalid',theme:'fixture-theme',plugin:'fixture-model',
    ssh:{host:'fixture.invalid',user:'fixture',port:'22',keyPath:'/unused',wpPath:'/unused'}}));
  return root;
}

test('retired browser commands fail before project discovery or SSH; no silent screenshot success',async()=>{
  for(const args of [['screenshot'],['verify','--screenshots'],['verify','--screenshots=false'],['verify-form'],['verify-form','prepare','--success-text','Thanks']]){
    const errors=[];let connected=false;
    const code=await main(args,()=>{},value=>errors.push(value),{createSSH:()=>{connected=true;throw new Error('must not connect');}});
    assert.equal(code,1,args.join(' '));assert.equal(connected,false);assert.match(errors.join(' '),/removed/);
  }
});

test('prepare receives actual expectations and writes no aggregate acceptance receipt',async t=>{
  const root=fixture(t),out=[],errors=[];let prepared=0;
  const expectedPath=join(root,'actual-attribution.json');writeFileSync(expectedPath,JSON.stringify({observed:'actual'}));
  const code=await main(['--project',root,'--json','verify-form','prepare','--fields','{"message":"Private"}','--attribution-file',expectedPath],v=>out.push(v),v=>errors.push(v),{
    createSSH:()=>({wp:()=>{throw new Error('unexpected');}}),prepareRfqVerification:async input=>{
      prepared++;assert.deepEqual(input.fields,{message:'Private'});assert.deepEqual(input.expectedAttribution,{observed:'actual'});
      return {pass:true,stage:'prepared',operationId:'one-operation',preparationFile:'/private/prepared.json'};
    }});
  assert.equal(code,0,errors.join('\n'));assert.equal(prepared,1);assert.equal(JSON.parse(out[0]).stage,'prepared');
  assert.equal(existsSync(join(root,'.wordpress-builder/evidence/verify-form.json')),false);
});

test('readback saves WP-only evidence and cannot claim browser submission or inbox delivery',async t=>{
  const root=fixture(t),out=[],errors=[];let reads=0;
  const code=await main(['--project',root,'--json','verify-form','readback','--operation','one-operation'],v=>out.push(v),v=>errors.push(v),{
    createSSH:()=>({wp:()=>{throw new Error('unexpected');}}),readbackRfqVerification:async input=>{
      reads++;assert.equal(input.operationId,'one-operation');return {pass:true,scope:'wordpress-entry-readback',route:'/contact/',operationId:'one-operation',
        databaseStatus:'matched',exactEntryMatched:true,entry:{id:42},formId:9,browserStatus:'not-tested',emailDelivery:'not-tested'};
    }});
  assert.equal(code,0,errors.join('\n'));assert.equal(reads,1);assert.equal(out.length,1);
  const receipt=JSON.parse(readFileSync(join(root,'.wordpress-builder/evidence/verify-form.json'),'utf8'));
  assert.equal(receipt.scope,'wordpress-entry-readback');assert.equal(receipt.checks.entryId,42);
  assert.equal(receipt.checks.browserStatus,'not-tested');assert.equal(receipt.checks.emailDelivery,'not-tested');
  assert.equal(receipt.checks.submitted,'not-tested');
});

test('a limitation must be fixed before submission and malformed options never connect',async()=>{
  for(const args of [
    ['prepare','--attribution-unavailable'], ['prepare','--attribution-unavailable= '],
    ['prepare','--attribution-unavailable','--attribution'],
    ['prepare','--attribution-unavailable=redacted','--attribution-file','private.json'],
    ['readback','--attribution-unavailable=redacted'], ['readback','--attachments-file','private.json'],
    ['prepare','--attachments-file'],
  ]){
    let connected=false;const errors=[];
    const code=await main(['verify-form',...args],()=>{},v=>errors.push(v),{createSSH:()=>{connected=true;throw new Error('must not connect');}});
    assert.equal(code,1);assert.equal(connected,false);assert.ok(errors.length);
  }
});

test('prepare passes an explicit limitation and private attachment manifest without granting acceptance',async t=>{
  const root=fixture(t),out=[],errors=[];
  const manifest={field:'inquiry_attachments',files:[{token:'private'}]};
  const path=join(root,'attachments.json');writeFileSync(path,JSON.stringify(manifest));
  const code=await main(['--project',root,'--json','verify-form','prepare','--attribution','--attribution-unavailable','Browser redacts hidden values','--attachments-file',path],v=>out.push(v),v=>errors.push(v),{
    createSSH:()=>({wp:()=>{throw new Error('unexpected');}}),prepareRfqVerification:async input=>{
      assert.equal(input.requireAttribution,true);assert.equal(input.expectedAttribution,null);
      assert.equal(input.attributionUnavailableReason,'Browser redacts hidden values');assert.deepEqual(input.attachments,manifest);
      return {pass:true,stage:'prepared',attributionUnavailableReason:input.attributionUnavailableReason};
    }});
  assert.equal(code,0,errors.join('\n'));assert.equal(JSON.parse(out[0]).stage,'prepared');
  assert.equal(existsSync(join(root,'.wordpress-builder/evidence/verify-form.json')),false);
});

test('matched limited readback exits 2 and keeps partial evidence distinct from pass or failure',async t=>{
  const root=fixture(t);
  for(const [status,entryPass,expectedCode] of [['partial',true,2],['failed',false,1],['failed',true,1]]){
    const out=[],errors=[];
    const code=await main(['--project',root,'--json','verify-form','readback','--operation','one-operation'],v=>out.push(v),v=>errors.push(v),{
      createSSH:()=>({wp:()=>{throw new Error('unexpected');}}),readbackRfqVerification:async()=>({pass:false,status,entryPass,
        scope:'wordpress-entry-readback',route:'/contact/',operationId:'one-operation',databaseStatus:'matched',exactEntryMatched:true,entry:{id:42},formId:9,
        attribution:status==='failed'&&entryPass
          ? {required:true,status:'failed',pass:false,reason:'invalid-saved-attribution',mismatchedFields:['wb_attribution_status']}
          : {required:true,status:'not-verified',pass:false,reason:'tool-unavailable'},attachments:{status:'matched',pass:true,emailMime:'not-tested'}})});
    assert.equal(code,expectedCode,errors.join('\n'));assert.equal(JSON.parse(out[0]).pass,false);
    const receipt=JSON.parse(readFileSync(join(root,'.wordpress-builder/evidence/verify-form.json'),'utf8'));
    assert.equal(receipt.pass,false);assert.equal(receipt.status,status);assert.equal(receipt.checks.entryPass,entryPass);
    assert.equal(receipt.checks.attribution.status,status==='failed'&&entryPass?'failed':'not-verified');assert.equal(receipt.checks.attachments.emailMime,'not-tested');
    assert.equal(receipt.checks.emailDelivery,'not-tested');
  }
});
