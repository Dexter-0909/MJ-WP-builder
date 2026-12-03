import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

const plugin = readFileSync(new URL('../examples/classic-b2b-starter/plugin/starter-model.php', import.meta.url), 'utf8');
const helper = plugin.slice(plugin.indexOf('function ensure_rfq_form_settings('), plugin.indexOf('/** Canonical preset;'));
const mocks = `
namespace Starter\\Model\\InquiryThankYou {function confirmation(){return ['redirectTo'=>'customPage','customPage'=>9];}}
namespace {
function wp_json_encode($value){return json_encode($value);}
class TestDb {
 public $prefix='wp_', $rows=[], $inserts=0, $fail=false, $badReadback=false;
 function prepare($sql,...$args){return [$sql,$args];}
 function get_var($query){[$sql,$args]=$query;$row=$this->rows[$args[0]]??null;if(!$row)return null;return str_contains($sql,'SELECT id')?$row['id']:($this->badReadback?'mismatch':$row['value']);}
 function insert($table,$data){$this->inserts++;if($this->fail)return false;$this->rows[$data['form_id']]=['id'=>$data['form_id'],'value'=>$data['value']];return 1;}
}
$wpdb=new TestDb;
}
`;

test('RFQ missing-settings fallback uses native defaults and preserves every existing record', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    const result = await php.run({code: `<?php
namespace FluentForm\\App\\Models {
 class Form {
  static $calls=[], $override=false;
  static function getFormsDefaultSettings($id){self::$calls[]=$id;return self::$override===false?['layout'=>['labelPlacement'=>'top','errorMessagePlacement'=>'inline'],'restrictions'=>['defaultNativeRule'=>true],'extraNativeDefault'=>['enabled'=>false],'confirmation'=>['message'=>'vendor']]:self::$override;}
 }
}
${mocks}
namespace Starter\\Model {${helper}}
namespace {
Starter\\Model\\ensure_rfq_form_settings(7);
$created=json_decode($wpdb->rows[7]['value'],true);
$nativeCalls=FluentForm\\App\\Models\\Form::$calls;
$preserved=[];
foreach([null,false,'','{}','{"layout":null,"custom":42}'] as $i=>$raw){
 $id=$i+10;$wpdb->rows[$id]=['id'=>$id,'value'=>$raw];$before=$wpdb->rows[$id];
 Starter\\Model\\ensure_rfq_form_settings($id);$preserved[]=$wpdb->rows[$id]===$before;
}
Starter\\Model\\ensure_rfq_form_settings(7);
$afterExistingCalls=FluentForm\\App\\Models\\Form::$calls;
$insertsAfterExisting=$wpdb->inserts;
$invalid=[];
foreach([null,[],['layout'=>null]] as $value){
 FluentForm\\App\\Models\\Form::$override=$value;$before=$wpdb->inserts;
 try{Starter\\Model\\ensure_rfq_form_settings(50);$invalid[]=false;}catch(RuntimeException $e){$invalid[]=$wpdb->inserts===$before;}
}
FluentForm\\App\\Models\\Form::$override=false;
$wpdb->fail=true;
try{Starter\\Model\\ensure_rfq_form_settings(60);$insertFailed=false;}catch(RuntimeException $e){$insertFailed=!isset($wpdb->rows[60]);}
$wpdb->fail=false;$wpdb->badReadback=true;
try{Starter\\Model\\ensure_rfq_form_settings(70);$readbackFailed=false;}catch(RuntimeException $e){$readbackFailed=str_contains($e->getMessage(),'readback');}
echo json_encode(compact('created','nativeCalls','preserved','afterExistingCalls','insertsAfterExisting','invalid','insertFailed','readbackFailed'));
}`});
    assert.equal(result.exitCode, 0, result.errors);
    const data = JSON.parse(result.text);
    assert.deepEqual(data.created, {
      layout: {labelPlacement: 'top', errorMessagePlacement: 'inline'},
      restrictions: {defaultNativeRule: true},
      extraNativeDefault: {enabled: false},
      confirmation: {redirectTo: 'customPage', customPage: 9},
      formExtraClasses: [],
    });
    assert.deepEqual(data.nativeCalls, [7]);
    assert.deepEqual(data.afterExistingCalls, [7]);
    assert.equal(data.insertsAfterExisting, 1);
    assert.deepEqual(data.preserved, [true, true, true, true, true]);
    assert.deepEqual(data.invalid, [true, true, true]);
    assert.equal(data.insertFailed, true);
    assert.equal(data.readbackFailed, true);
  } finally {php.exit();}
});

test('RFQ missing-settings fallback fails without Fluent Forms defaults and does not insert', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    const result = await php.run({code: `<?php ${mocks}
namespace Starter\\Model {${helper}}
namespace {
try{Starter\\Model\\ensure_rfq_form_settings(7);$failed=false;}catch(RuntimeException $e){$failed=str_contains($e->getMessage(),'unavailable');}
echo json_encode(['failed'=>$failed,'inserts'=>$wpdb->inserts]);
}`});
    assert.equal(result.exitCode, 0, result.errors);
    assert.deepEqual(JSON.parse(result.text), {failed: true, inserts: 0});
  } finally {php.exit();}
});
