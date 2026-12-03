import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkInquiryAttributionSource,compareAttributionResponse,attributionProbeUrl,defaultAttributionContract,attributionFields} from '../../harness/lib/inquiry-attribution.mjs';

test('declared source attribution fails for dropped JS, missing bootstrap and escaped paths',()=>{
  const root=mkdtempSync(join(tmpdir(),'wp-attribution-contract-'));
  const project={plugin:'model',pluginMain:'model.php',paths:{plugin:'plugin'},requiredPlugins:['fluentform'],inquiryAttribution:{...defaultAttributionContract}};
  try {
    mkdirSync(join(root,'plugin/includes'),{recursive:true});mkdirSync(join(root,'plugin/assets/js'),{recursive:true});
    writeFileSync(join(root,'plugin/model.php'),'<?php \\WordPressBuilder\\Attribution\\Module::boot("asset-url");');
    writeFileSync(join(root,'plugin/includes/inquiry-attribution.php'),'<?php');
    assert.equal(checkInquiryAttributionSource(root,project).pass,false);
    writeFileSync(join(root,'plugin/assets/js/inquiry-attribution.js'),'window.WordPressBuilderAttribution={};');
    assert.equal(checkInquiryAttributionSource(root,project).pass,true);
    writeFileSync(join(root,'plugin/model.php'),'<?php // no boot');
    assert.equal(checkInquiryAttributionSource(root,project).pass,false);
    assert.equal(checkInquiryAttributionSource(root,{...project,inquiryAttribution:{...project.inquiryAttribution,module:'../../other-plugin/file.php'}}).pass,false);
    assert.equal(checkInquiryAttributionSource(root,{...project,inquiryAttribution:undefined}).status,'not-required');
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('probe URL preserves configured entry query while adding duplicate encoded evidence on the same origin',()=>{
  const url=attributionProbeUrl('https://customer.test','/learn/?unknown=a%20b#section','unique-id');
  assert.equal(url,'https://customer.test/learn/?unknown=a%20b&utm_source=wordpress-builder-verification&gclid=wb-unique-id&wb_probe=a%2Bb&wb_probe=two%20words#section');
  for(const route of ['https://external.test/','//external.test/','/\\external.test/']) assert.throws(()=>attributionProbeUrl('https://customer.test',route,'id'),/verified site origin/);
});

test('entry attribution matcher requires every original byte and forbids stored transport',()=>{
  const expected=Object.fromEntries(attributionFields.map(key=>[key,key.includes('url')?'https://customer.test/?x=a%2Bb&x=two%20words':'original-value']));
  assert.equal(compareAttributionResponse(expected,expected).pass,true);
  assert.deepEqual(compareAttributionResponse({...expected,wb_first_landing_url:'https://customer.test/?x=ab'},expected).mismatchedFields,['wb_first_landing_url']);
  assert.equal(compareAttributionResponse({...expected,wb_attribution_payload:'transport'},expected).pass,false);
  assert.equal(compareAttributionResponse({},{}).pass,false);
});
