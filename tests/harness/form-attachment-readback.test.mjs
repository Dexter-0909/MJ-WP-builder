import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';
import {matchesSubmittedFields, prepareRfqVerification, readbackRfqVerification} from '../../harness/lib/form-verify.mjs';
import {attributionFields} from '../../harness/lib/inquiry-attribution.mjs';

test('PHP 8.3 owned adapter converts tokens, binds one entry, and read-only verifier hashes only its private files', async t => {
  const root=mkdtempSync(join(tmpdir(),'form-attachment-adapter-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const data='%PDF-1.4\nSynthetic inquiry attachment\n';
  const file={token:'a'.repeat(64),name:'drawing.pdf',mime:'application/pdf',bytes:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex')};
  const url='https://fixture.test/wp-admin/admin-post.php?action=wb_inquiry_download&file='+file.token;
  const observedAttribution={...Object.fromEntries(attributionFields.map(key=>[key,''])),wb_attribution_status:'captured'};
  let entryId=0;const queries=[];
  const project={domain:'fixture.test',mode:'source',sourceProfile:'custom',theme:'fixture',plugin:'fixture-model',inquiryAttribution:{required:true}};
  const input={root,project,base:'https://fixture.test',fields:{message:'Inquiry',inquiry_attachments:file.token},
    attributionUnavailableReason:'Browser redacts attribution',attachments:{field:'inquiry_attachments',files:[file]},
    fetchImpl:async()=>new globalThis.Response('<form id="fluentform_9"></form>'),wp:([,query])=>{
      if(query.includes("meta_key='formSettings'"))return JSON.stringify({confirmation:{redirectTo:'samePage'}});
      if(query.includes(' AS count'))return JSON.stringify({count:entryId?4:3,watermark:20});
      if(query.includes('SELECT id, form_id'))return JSON.stringify([{id:21,form_id:9,response:JSON.stringify({...prepared.fields,...observedAttribution,inquiry_attachments:[url]})}]);
      if(query.includes('SELECT token,form_id,entry_id')){queries.push(query);return JSON.stringify({supported:true,files:[{...file,formId:9,entryId,actualBytes:file.bytes,url}]});}
      throw new Error('Unexpected query');
    }};
  const prepared=await prepareRfqVerification(input);entryId=21;
  assert.equal((await readbackRfqVerification({...input,operationId:prepared.operationId,countTimeoutMs:0})).status,'partial');
  assert.equal(queries.length,2);
  for(const query of queries)assert.ok(!/\b(?:INSERT|UPDATE|DELETE|DROP|chmod|wp_mkdir_p)\b|::storage\(/i.test(query),'readback does not write or initialize storage');

  const php=new PHP(await loadNodeRuntime('8.3',{emscriptenOptions:{processId:8}}));
  try {
    php.mkdir('/wordpress');php.mkdir('/wordpress-builder-private/1/'+file.token);
    php.writeFile('/wordpress-builder-private/1/'+file.token+'/'+file.name,data);
    php.writeFile('/adapter.php',readFileSync(new URL('../../examples/classic-b2b-starter/plugin/includes/inquiry-attachments.php',import.meta.url),'utf8'));
    php.writeFile('/before.php','<?php '+queries[0]);php.writeFile('/after.php','<?php '+queries[1]);
    php.writeFile('/file.json',JSON.stringify(file));
    const result=await php.run({code:`<?php
      define('ABSPATH','/wordpress/'); define('ARRAY_A','ARRAY_A'); define('DAY_IN_SECONDS',86400);
      function get_current_blog_id(){return 1;}
      function wp_json_encode($value){return json_encode($value);}
      function wp_salt($scheme){return 'fixture-'.$scheme;}
      function wp_mkdir_p($path){return is_dir($path);}
      function admin_url($path){return 'https://fixture.test/wp-admin/'.$path;}
      function add_query_arg($args,$url){return $url.'?'.http_build_query($args);}
      function wp_send_json_error($data,$status){throw new RuntimeException('Unexpected rejected submission');}
      class FixtureDb {
        public string $prefix='wp_'; public array $rows; public int $writes=0;
        function __construct(){
          $file=json_decode(file_get_contents('/file.json'),true);
          $this->rows=[['token'=>$file['token'],'filename'=>$file['name'],'mime'=>$file['mime'],'bytes'=>$file['bytes'],
            'form_id'=>9,'entry_id'=>0,'claim_id'=>'','session_hash'=>hash_hmac('sha256',str_repeat('b',64),wp_salt('auth')),'created_at'=>time()]];
        }
        function prepare($sql,...$values){foreach($values as $value)$sql=preg_replace_callback('/%[ds]/',fn($m)=>$m[0]==='%d'?(string)(int)$value:"'".addslashes($value)."'",$sql,1);return $sql;}
        function get_row($sql){
          if(str_contains($sql,'fluentform_forms'))return (object)['status'=>'published','form_fields'=>json_encode(['fields'=>[['element'=>'wb_inquiry_files','attributes'=>['name'=>'inquiry_attachments']]]])];
          foreach($this->rows as $row)if(str_contains($sql,"token='".$row['token']."'")&&str_contains($sql,'form_id=9')&&$row['entry_id']===0&&$row['claim_id']==='')return (object)$row;
          return null;
        }
        function get_results($sql,$format){
          preg_match('/form_id=(\\d+) AND entry_id=(\\d+)/',$sql,$matches);
          return array_values(array_filter($this->rows,fn($row)=>$row['form_id']===(int)$matches[1]&&$row['entry_id']===(int)$matches[2]
            &&((int)$matches[2]>0||$row['claim_id']===''&&str_contains($sql,"'".$row['token']."'"))));
        }
        function query($sql){$this->writes++;preg_match("/SET claim_id='([^']+)'/",$sql,$matches);$this->rows[0]['claim_id']=$matches[1];return 1;}
        function update($table,$values,$where){$this->writes++;foreach($this->rows as &$row){if(array_intersect_assoc($row,$where)===$where){$row=array_merge($row,$values);return 1;}}return 0;}
      }
      $wpdb=new FixtureDb(); $_COOKIE['wb_inquiry_upload_session']=str_repeat('b',64);
      require '/adapter.php';
      function read_fixture($path){ob_start();try{require $path;return json_decode(ob_get_contents(),true);}finally{ob_end_clean();}}
      $before=read_fixture('/before.php'); $before_writes=$wpdb->writes;
      $submitted=['message'=>'Fixture','inquiry_attachments'=>$wpdb->rows[0]['token']];
      $saved=\\WordPressBuilder\\Attachments\\Module::claim($submitted,9);
      \\WordPressBuilder\\Attachments\\Module::bind(21,$saved,(object)['id'=>9]);
      $after_writes=$wpdb->writes; $after=read_fixture('/after.php'); $again=read_fixture('/after.php');
      $file='/wordpress-builder-private/1/'.$wpdb->rows[0]['token'].'/'.$wpdb->rows[0]['filename'];
      file_put_contents($file,'changed');clearstatcache();$changed=read_fixture('/after.php');
      $wpdb->rows[0]['entry_id']=22;$wrong_entry=read_fixture('/after.php');$wpdb->rows[0]['entry_id']=21;
      unlink($file);symlink('/file.json',$file);$escaped=false;try{read_fixture('/after.php');}catch(RuntimeException $e){$escaped=true;}
      echo json_encode(['before'=>$before,'submitted'=>$submitted,'saved'=>$saved,'after'=>$after,'again'=>$again,'changed'=>$changed,'wrongEntry'=>$wrong_entry,
        'blockedSymlink'=>$escaped,'prepareWrites'=>$before_writes,'submitWrites'=>$after_writes,'writesAfterReadback'=>$wpdb->writes]);
    `});
    assert.equal(result.exitCode,0,result.errors);assert.equal(result.errors,'');
    const actual=JSON.parse(result.text);
    assert.equal(actual.prepareWrites,0);assert.equal(actual.submitWrites,2);assert.equal(actual.writesAfterReadback,2);
    assert.equal(actual.before.files[0].entryId,0);assert.equal(actual.after.files[0].entryId,21);
    assert.equal(actual.after.files[0].sha256,file.sha256);assert.equal(actual.after.files[0].actualBytes,file.bytes);
    assert.deepEqual(actual.saved.inquiry_attachments,[url]);
    assert.equal(matchesSubmittedFields(actual.saved,actual.submitted),false,'the prior direct token-to-saved-field comparison necessarily rejects this valid adapter conversion');
    assert.deepEqual(actual.again,actual.after);assert.notEqual(actual.changed.files[0].sha256,file.sha256);
    assert.deepEqual(actual.wrongEntry.files,[]);assert.equal(actual.blockedSymlink,true);
  } finally {php.exit();}
});
