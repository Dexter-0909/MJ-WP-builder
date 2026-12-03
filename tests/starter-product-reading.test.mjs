import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

test('product reading collapses empty content but retains factory-only and specification-only layouts', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions:{processId:1}}));
  try {
    php.writeFile('/reading.php',readFileSync('examples/classic-b2b-starter/theme/parts/product-reading.php'));
    const result = await php.run({code:`<?php
namespace Starter\\Theme {
 function component_product_inquiry($p){echo '<aside id="product-inquiry">Same inquiry</aside>';}
 function component_product_factory($p){if($p) echo '<section class="factory-card">Factory</section>';}
 function component_spec_table($p){echo '<table><tr><td>Specification</td></tr></table>';}
 function component_product_lead_times($p){} function component_product_certificates($p){}
 function component_faq($p){echo '<dl>FAQ</dl>';}
 function component_section_heading($p){echo '<h2>FAQs</h2>';}
 function component_rich_description($p){echo '<section>'.$p['content'].'</section>';}
 function component_related_products($p){}
}
namespace {
 function esc_url($v){return $v;}function esc_html($v){return $v;}function get_the_ID(){return 1;}
 $base=['specifications'=>[],'attribute_tables'=>[],'packaging_tables'=>[],'lead_times'=>[],
 'certificates'=>[],'details'=>['has_content'=>false,'title'=>'Description','content'=>''],
 'faq'=>[],'services'=>[],'factory_card'=>[],'title'=>'Product','cta'=>['url'=>'/contact/','note'=>''], 'related_ids'=>[]];
 $cases=[];
 foreach(['simple-empty','standard-empty','simple-body','standard-factory','standard-specs','standard-faq','standard-services','simple-ignores-standard-fields'] as $case){
  $p=$base;
  if($case==='simple-body')$p['details']=['has_content'=>true,'title'=>'Description','content'=>'<p>Saved description</p>'];
  if($case==='standard-factory'||$case==='simple-ignores-standard-fields')$p['factory_card']=['name'=>'Factory'];
  if($case==='standard-specs')$p['specifications']=[['label'=>'Power','value'=>'5 kW']];
  if($case==='standard-faq')$p['faq']=[['question'=>'Q','answer'=>'A']];
  if($case==='standard-services')$p['services']=[['question'=>'Q','answer'=>'A']];
  $args=['product'=>$p,'layout'=>str_starts_with($case,'simple-')?'simple':'standard'];
  ob_start();require '/reading.php';$cases[$case]=ob_get_clean();
 }
 echo json_encode($cases);
}`});
    assert.equal(result.exitCode,0,result.errors);
    const cases=JSON.parse(result.text);
    for(const [name,html] of Object.entries(cases)) {
      assert.equal((html.match(/id="product-inquiry"/g)||[]).length,1,name);
      const empty=name.endsWith('-empty')||name==='simple-ignores-standard-fields';
      assert.equal(html.includes('product-reading-layout no-guide'),empty,name);
      assert.equal(html.includes('class="product-reading"'),!empty,name);
    }
    assert.match(cases['standard-factory'],/class="factory-card"/);
    assert.match(cases['standard-specs'],/<table>/);
    assert.match(cases['simple-body'],/Saved description/);
  } finally {php.exit();}
});
