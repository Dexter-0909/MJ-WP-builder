#!/usr/bin/env node
// Maintainer local experiment; invoke with node --import tsx. Not a customer uploader.
import {parseArgs} from "node:util";
import {resolve} from "node:path";
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { WordPressClient } from '../src/client.js';
import { discoverContentModel, contentVersion, readContent } from '../src/content-model.js';
import { planContent, applyContent } from '../src/content.js';
import { Journal } from '../src/journal.js';
const args = parseArgs({options:{'lab-dir':{type:'string'}}});
if (!args.values['lab-dir']) throw new Error('Supply --lab-dir for an owned, separately registered local fixture.');
const dir=resolve(args.values['lab-dir']);
const client=new WordPressClient(JSON.parse(await readFile(`${dir}/artifacts/connection.json`,'utf8')));
const ids=JSON.parse(await readFile(`${dir}/artifacts/ids.json`,'utf8'));
const url = new URL(client.site);
if (url.protocol !== 'http:' || !['127.0.0.1','localhost'].includes(url.hostname)) throw new Error('Local fixture only; public/customer sites are prohibited.');
if (new Set(Object.values(ids)).size !== 3 || !Object.values(ids).every(id => Number.isInteger(id) && id > 0)) throw new Error('Three distinct fixture IDs required.');
const identity=await client.request(`/research/v1/state/${ids.default}`);
if (identity.fixture !== 'heterogeneous-content-local') throw new Error('Missing local research fixture identity.');
const checks={};
const errors={};
const journal=new Journal(`${dir}/artifacts/after-task`,client.identity);
const current=async(id)=>readContent(client,await discoverContentModel(client,'field_sample',id),id);
const patch=async(id,acf)=>{
 const before=await current(id);
 const p=await planContent(client,journal,{type:'field_sample',id,expectedVersion:contentVersion(before),acf});
 return {plan:p,after:await applyContent(client,journal,p.planId)};
};
async function run(name,fn){try{await fn();checks[name]=true;}catch(e){checks[name]=false;errors[name]=e instanceof Error?e.message:String(e);}}
await run('other_template_rejected_before_write',async()=>{
 const before=await current(ids.variant);
 await assert.rejects(planContent(client,journal,{type:'field_sample',id:ids.variant,expectedVersion:contentVersion(before),acf:{zero_number:3}}),/not explicitly writable/);
});
await run('single_page_specific_field',async()=>{
 const {after}=await patch(ids.exclusive,{exclusive_copy:'Only this page'});assert.equal(after.values.acf.exclusive_copy,'Only this page');
});
await run('three_distinct_resolved_schemas',async()=>{
 const shapes=await Promise.all(Object.values(ids).map(async id=>Object.keys((await discoverContentModel(client,'field_sample',Number(id))).args.acf.properties??{}).sort().join(',')));
 assert.equal(new Set(shapes).size,3);
});
await run('nested_group_repeater_and_zero_false',async()=>{
 const values={zero_number:0,enabled:false,matrix:{description:'Parts catalogue',rows:[{row_name:'Primary',parts:[{part_code:'A',quantity:0},{part_code:'B',quantity:2}]},{row_name:'Secondary',parts:[{part_code:'C',quantity:1}]}]}};
 const {plan,after}=await patch(ids.default,values);const result=after.values.acf;
 for(const [key,value] of Object.entries(values)) assert.deepEqual(result[key],value);
 const again=await applyContent(client,journal,plan.planId);assert.deepEqual(again,after);
});
await run('flexible_layouts_and_order',async()=>{
 const values=[{acf_fc_layout:'list_panel',entries:[{entry:'First'},{entry:'Second'}]},{acf_fc_layout:'text_panel',panel_title:'Final'}];
 const {after}=await patch(ids.default,{sections:values});assert.deepEqual(after.values.acf.sections,values);
});
await run('invalid_flexible_layout_before_write',async()=>{
 const before=await current(ids.default);
 await assert.rejects(planContent(client,journal,{type:'field_sample',id:ids.default,expectedVersion:contentVersion(before),acf:{sections:[{acf_fc_layout:'not_registered',panel_title:'Invalid'}]}}));
});
await run('group_and_seamless_clone',async()=>{
 const values={group_clone:{shared_note:'Group value'},seam_clone_shared_note:'Expanded value'};
 const {after}=await patch(ids.default,values);const result=after.values.acf;
 assert.deepEqual(result.group_clone,values.group_clone);assert.equal(result.seam_clone_shared_note,'Expanded value');
});
await run('clear_top_level_and_omitted_preserved',async()=>{
 const before=await current(ids.default);const {after}=await patch(ids.default,{sections:[],zero_number:0});
 assert.equal(after.values.acf.sections,null);
 assert.deepEqual(after.values.acf.matrix,before.values.acf.matrix);
});
await run('nested_nullable_collection_clear',async()=>{
 const {after}=await patch(ids.default,{matrix:{description:'Clear nested rows',rows:[]}});
 assert.deepEqual(after.values.acf.matrix,{description:'Clear nested rows',rows:null});
});
await run('rest_hidden_and_filtered_fields_rejected',async()=>{
 const before=await current(ids.default);
 for(const name of ['hidden_record','private_note']) await assert.rejects(planContent(client,journal,{type:'field_sample',id:ids.default,expectedVersion:contentVersion(before),acf:{[name]:'Must not write'}}),/not explicitly writable/);
});
await run('raw_key_vs_light_name_recorded',async()=>{
 const raw=await client.request(`/research/v1/state/${ids.default}`);
 assert.ok(Object.hasOwn(raw.raw.matrix,'field_research_rows'));// Raw field keys must differ from REST light's resolved names.
});
await run('rest_does_not_run_native_business_validation',async()=>{
 const state=await client.request(`/research/v1/state/${ids.default}`);assert.equal(state.nativeValidation,false);
 const {after}=await patch(ids.default,{native_rule:'blocked'});assert.equal(after.values.acf.native_rule,'blocked');
});
await run('rest_light_explicit_over_site_standard_default',async()=>{
 const image=await client.upload(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5d8AAAAASUVORK5CYII=','base64'),'research-pixel.png','image/png',{title:'Research pixel',alt_text:'Local synthetic pixel',caption:''});
 checks.mediaId=image.id;
 const {after}=await patch(ids.default,{photo:image.id});assert.equal(after.values.acf.photo,image.id);
 const standard=await client.request(`/wp/v2/field_sample/${ids.default}?context=edit`);
 assert.equal(typeof standard.acf.photo,'string');assert.ok(String(standard.acf.photo).startsWith(client.site));
});
const state=await client.request(`/research/v1/state/${ids.default}`);
await writeFile(`${dir}/artifacts/content-context.json`,JSON.stringify({time:new Date().toISOString(),checks,errors,versions:{wp:state.wp,php:state.php,acf:state.acf}},null,2),{mode:0o600});
console.log(JSON.stringify({checks,errors,versions:{wp:state.wp,php:state.php,acf:state.acf}}));
if (Object.values(checks).some(value => value === false)) process.exitCode=1;
