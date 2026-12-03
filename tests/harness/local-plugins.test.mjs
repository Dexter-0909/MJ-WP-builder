import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localPluginContract, prepareLocalPlugins} from '../../harness/lib/local-plugins.mjs';
import {readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';
const starter=JSON.parse(readFileSync(new URL('../../examples/classic-b2b-starter/project.example.json',import.meta.url)));
const project={...starter,acfPro:{version:'6.8.12'}};
test('missing project ACF PRO archive has actionable guidance',()=>{
 assert.throws(()=>localPluginContract(starter),/official ACF PRO ZIP.*acf pro use/);
});
test('local Starter consumes the same required plugin versions as deployment',()=>{
 const contract=localPluginContract(project);
 assert.deepEqual(contract.map(p=>p.slug),project.requiredPlugins);
 assert.equal(contract.find(p=>p.slug==='fluent-smtp').version,project.pluginVersions['fluent-smtp']);
 assert.equal(contract.find(p=>p.slug==='gtranslate').version,'5.0.1');
 assert.equal(contract.find(p=>p.slug==='tidio-live-chat').version,'8.0.1');
 assert.equal(contract.find(p=>p.slug==='litespeed-cache').version,'7.9.2');
 assert.equal(contract.find(p=>p.slug==='advanced-custom-fields-pro').version,project.acfPro.version);
});
test('local provisioning refuses external projects and incomplete locks',()=>{
 assert.throws(()=>localPluginContract({...project,mode:'external'}),/source project/);
 assert.throws(()=>localPluginContract({...project,pluginVersions:{}}),/fixed plugin version/);
 assert.throws(()=>localPluginContract({...project,requiredPlugins:['../escape']}),/fixed plugin version/);
});

test('interrupted local plugin downloads identify the pinned package and resume without consuming partial bytes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'local-plugin-download-'));
 const selected={...project,requiredPlugins:['fluentform']};
 const url=`https://downloads.wordpress.org/plugin/fluentform.${selected.pluginVersions.fluentform}.zip`;
 const archive=join(dir,'fluentform.zip'),ready=join(dir,'plugins-ready.json');
 const prior=Buffer.from('previous complete package'),complete=Buffer.from('complete controlled response');
 writeFileSync(archive,prior);writeFileSync(ready,'{"pass":true}');
 let phase='truncated',requests=0;
 const server=createServer((_request,response)=>{
  requests++;
  if(phase==='truncated'){
   response.writeHead(200,{'Content-Length':'100','Connection':'close'});response.end('partial');
  }else if(phase==='unavailable'){
   response.writeHead(503,{'Connection':'close'});response.end('Unavailable');
  }else response.end(complete);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const nativeFetch=globalThis.fetch;
 t.mock.method(globalThis,'fetch',(request,options)=>{
  assert.equal(request,url);
  return nativeFetch(`http://127.0.0.1:${server.address().port}/fixture`,options);
 });
 try{
  await assert.rejects(prepareLocalPlugins(dir,selected,dir),error=>{
   assert.match(error.message,/Plugin download failed: fluentform@6\.2\.14/);
   assert.ok(error.message.includes(url));assert.match(error.message,/HTTP 200; declared bytes 100/);
   assert.ok(error.cause instanceof TypeError);
   assert.match(error.cause.cause.code,/^UND_ERR_/);
   assert.ok(error.message.includes(error.cause.cause.code));return true;
  });
  assert.equal(requests,1,'No automatic replay');
  assert.deepEqual(readFileSync(archive),prior);
  assert.equal(existsSync(ready),false);
  assert.equal(existsSync(join(dir,'plugin-contract.json')),false);
  phase='unavailable';
  await assert.rejects(prepareLocalPlugins(dir,selected,dir),error=>{
   assert.ok(error.message.includes(url));assert.match(error.message,/HTTP 503/);return true;
  });
  assert.equal(requests,2);assert.deepEqual(readFileSync(archive),prior);
  phase='complete';
  const step=await prepareLocalPlugins(dir,selected,dir);
  assert.equal(requests,3);assert.equal(step.step,'runPHP');
  assert.deepEqual(readFileSync(archive),complete);
  assert.equal(JSON.parse(readFileSync(join(dir,'plugin-contract.json'))).plugins[0].version,'6.2.14');
  assert.equal(existsSync(ready),false,'Only actual WordPress activation can mark plugins ready');
 }finally{
  await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  rmSync(dir,{recursive:true,force:true});
 }
});

test('local activation failure preserves native error code and never writes a ready receipt',async()=>{
 const php=new PHP(await loadNodeRuntime('8.3',{emscriptenOptions:{processId:1}}));
 try {
  for(const dir of ['/artifacts','/wordpress','/wordpress/wp-admin','/wordpress/wp-admin/includes']) php.mkdir(dir);
  for(const file of ['plugin','file','class-wp-upgrader']) php.writeFile('/wordpress/wp-admin/includes/'+file+'.php','<?php');
  php.writeFile('/artifacts/plugin-contract.json',JSON.stringify({plugins:[],disabled:[],business:'custom-model'}));
  php.writeFile('/artifacts/plugins-ready.json','{"pass":true}');
  php.writeFile('/fixture.php',readFileSync('scripts/fixtures/local-plugins.php','utf8'));
  const result=await php.run({code:`<?php
define('ABSPATH','/wordpress/');define('WPMU_PLUGIN_DIR','/wordpress/wp-content/mu-plugins');
function home_url(){return 'http://127.0.0.1:9496';}function wp_parse_url($url,$part){return parse_url($url,$part);}
function get_plugins(){return ['custom-model/custom-model.php'=>['Version'=>'1.0.0']];}
class WP_Error{function get_error_code(){return 'plugin_wp_incompatible';}}
function activate_plugin($file){return new WP_Error();}function is_wp_error($value){return $value instanceof WP_Error;}
function is_plugin_active($file){return false;}function wp_json_encode($value){return json_encode($value);}
try{require '/fixture.php';}catch(Throwable $error){echo json_encode(['error'=>$error->getMessage(),'ready'=>file_exists('/artifacts/plugins-ready.json')]);}`});
  assert.equal(result.exitCode,0,result.errors);
  assert.deepEqual(JSON.parse(result.text),{error:'Project business plugin activation failed: custom-model (plugin_wp_incompatible)',ready:false});
 }finally{php.exit();}
});

for (const state of ['new', 'saved-inactive', 'saved-active']) {
 test(`Tidio ${state} activation continues the batch and preserves account settings`,async()=>{
  const php=new PHP(await loadNodeRuntime('8.3',{emscriptenOptions:{processId:1}}));
  const tidio='tidio-live-chat/tidio-elements.php';
  const saved=state!=='new';
  const options=saved?{'tidio-one-public-key':'synthetic-project','tidio-async-load':false,'tidio-refresh-token':'synthetic-token'}:{};
  try {
   for(const dir of ['/artifacts','/wordpress','/wordpress/wp-admin','/wordpress/wp-admin/includes']) php.mkdir(dir);
   for(const file of ['plugin','file','class-wp-upgrader']) php.writeFile(`/wordpress/wp-admin/includes/${file}.php`,'<?php');
   php.writeFile('/artifacts/plugin-contract.json',JSON.stringify({plugins:[{slug:'tidio-live-chat',version:'8.0.1'},{slug:'next-plugin',version:'1.0.0'}],disabled:[],business:'custom-model'}));
   php.writeFile('/artifacts/plugins-ready.json','{"pass":true}');
   php.writeFile('/fixture.php',readFileSync('scripts/fixtures/local-plugins.php','utf8'));
   const result=await php.run({code:`<?php
define('ABSPATH','/wordpress/');define('WPMU_PLUGIN_DIR','/wordpress/wp-content/mu-plugins');
$state=json_decode('${JSON.stringify({options,active:state==='saved-active'?[tidio]:[],hooks:[],calls:[]})}',true);
function home_url(){return 'http://127.0.0.1:9496';}function wp_parse_url($url,$part){return parse_url($url,$part);}
function get_plugins(){return ['tidio-live-chat/tidio-elements.php'=>['Version'=>'8.0.1'],'next-plugin/next.php'=>['Version'=>'1.0.0'],'custom-model/model.php'=>['Version'=>'1.0.0']];}
function is_plugin_active($file){return in_array($file,$GLOBALS['state']['active'],true);}
function persist_state(){file_put_contents('/artifacts/state.json',json_encode($GLOBALS['state']));}
function activate_plugin($file,$redirect='',$network_wide=false,$silent=false){
    $GLOBALS['state']['calls'][]=[$file,$silent];$GLOBALS['state']['active'][]=$file;
    // Tidio 8.0.1 exits from activated_plugin; other plugins still need their hooks.
    if(!$silent && $file==='tidio-live-chat/tidio-elements.php'){
        $GLOBALS['state']['options']['tidio-async-load']=true;persist_state();exit;
    }
    if(!$silent)$GLOBALS['state']['hooks'][]=$file;
    persist_state();
}
function is_wp_error($value){return false;}function wp_json_encode($value){return json_encode($value);}
require '/fixture.php';`});
   assert.equal(result.exitCode,0,result.errors);
   assert.equal(php.fileExists('/artifacts/plugins-ready.json'),true,'Tidio must not exit before the ready receipt');
   const actual=JSON.parse(php.readFileAsText('/artifacts/state.json'));
   assert.deepEqual(actual.options,saved?options:[],'Existing binding, tokens and deliberate async setting remain untouched');
   assert.deepEqual(actual.hooks,['next-plugin/next.php','custom-model/model.php']);
   assert.deepEqual(actual.calls,state==='saved-active'?[['next-plugin/next.php',false],['custom-model/model.php',false]]:[[tidio,true],['next-plugin/next.php',false],['custom-model/model.php',false]]);
   const receipt=JSON.parse(php.readFileAsText('/artifacts/plugins-ready.json'));
   assert.equal(receipt.pass,true);
   assert.deepEqual(receipt.plugins.map(plugin=>plugin.slug),['tidio-live-chat','next-plugin','custom-model']);
  }finally{php.exit();}
 });
}

test('local SEO reuses deployed configuration and preserves already-configured settings',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {prepareLocalSeo}=await import('../../harness/lib/local-plugins.mjs');
 const {rankMathConfig,rankMathSetupPhp}=await import('../../harness/lib/seo.mjs');
 const dir=mkdtempSync(join(tmpdir(),'local-seo-'));
 try {
  assert.ok(prepareLocalSeo(project,dir));
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'rankmath-config.json'))),rankMathConfig(project));
  assert.equal(readFileSync(join(dir,'rankmath-setup.php'),'utf8'),rankMathSetupPhp());
  assert.match(readFileSync(join(dir,'local-seo.php'),'utf8'),/if \(!get_option\('rank_math_is_configured'\)\)/);
  assert.equal(prepareLocalSeo({...project,requiredPlugins:[]},dir),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
