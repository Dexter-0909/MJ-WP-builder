import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

test('the complete seed rejects every new article author before writing site identity or catalogue content', async () => {
  const source = readFileSync('examples/classic-b2b-starter/scripts/seed.php', 'utf8');
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  const cases = [
    {author: {}, current: 0},
    {author: {author: 'missing'}, current: 0},
    {author: {author: 'reader'}, current: 0},
    {author: {post_author: 0}, current: 7},
    {author: {post_author: 99}, current: 7},
    {author: {author: 'missing', post_author: 7}, current: 7},
    {author: {author: 'starter_example'}, current: 7},
  ];
  try {
    php.writeFile('/seed.php', source);
    php.writeFile('/media-map.json', '{}');
    for (const [index, scenario] of cases.entries()) {
      const data = {
        terms: [{slug: 'family', name: 'Family'}],
        products: [{slug: 'product', title: 'Product', terms: ['family']}],
        news: [{slug: 'valid-first', title: 'Valid first', author: 'writer'}, {slug: 'invalid', title: 'Invalid', ...scenario.author}],
        pages: {after: {slug: 'after', title: 'After'}},
      };
      if (index === 0) data.site_identity = {title: 'Changed identity'};
      php.writeFile('/site-data.json', JSON.stringify(data));
      // Execute the whole seed in its real order. Mutation sentinels stop the old
      // importer at its first write; no miniature copy of the importer is used.
      const result = await php.run({code: `<?php
namespace Starter\\Model { function profile_contact_field_keys(){return [];} }
namespace {
 define('ABSPATH','/'); define('OBJECT','OBJECT');
 $writes=[];$failure=null;
 function get_page_by_path($slug,$output,$types){return null;}
 function get_current_user_id(){return ${scenario.current};}
 function get_userdata($id){return in_array((int)$id,[7,8],true)?(object)['ID'=>(int)$id]:false;}
 function get_user_by($field,$login){return get_userdata($login==='writer'?7:($login==='reader'?8:0));}
 function user_can($id,$cap){return (int)$id===7;}
 function wp_get_theme(){return new class {function get_page_templates($post,$type){return [];}};}
 function term_exists($slug,$taxonomy){return null;}
 function stop_write($kind){global $writes;$writes[]=$kind;throw new \\RuntimeException('unexpected business write: '.$kind);}
 function update_option($name,$value){stop_write('site identity');}
 function wp_insert_term($name,$taxonomy,$args=[]){stop_write('catalogue term');}
 try {(static function(array $args){require '/seed.php';})(['/media-map.json','/site-data.json','false']);}
 catch(\\Throwable $error){$failure=['type'=>get_class($error),'message'=>$error->getMessage()];}
 echo json_encode(['writes'=>$writes,'failure'=>$failure]);
}`});
      assert.equal(result.exitCode, 0, result.errors);
      const observed = JSON.parse(result.text);
      assert.deepEqual(observed.writes, [], `case ${index}: ${JSON.stringify(observed)}`);
      assert.equal(observed.failure?.type, 'InvalidArgumentException');
      assert.match(observed.failure.message, /article.*invalid.*author|article author for invalid/);
    }
  } finally { php.exit(); }
});

// Execute the actual importer functions/loop; isolated native API doubles keep the database synthetic.
test('seed binds authors before insert and preserves existing choices on repeat imports', async () => {
  const source = readFileSync('examples/classic-b2b-starter/scripts/seed.php', 'utf8');
  const helpers = source.slice(source.indexOf('function starter_prepare_news('), source.indexOf('function starter_spec_rows('));
  const news = '$prepared_news = starter_prepare_news($data);\n' + source.slice(source.indexOf('$news_ids ='), source.indexOf('/* ---------- Pages ---------- */'));
  const php = new PHP(await loadNodeRuntime('8.1', {emscriptenOptions: {processId: 1}}));
  try {
    php.writeFile('/helpers.php', '<?php\n' + helpers);
    php.writeFile('/news.php', '<?php\n' + news);
    const result = await php.run({code: `<?php
namespace Starter\\Model\\Authors { function initialize_example_author(){return 2;} }
namespace {
 define('ABSPATH','/'); define('OBJECT','OBJECT');
 class WP_Post {public $ID; public $post_author; public $post_name; function __construct($id,$author,$slug){$this->ID=$id;$this->post_author=$author;$this->post_name=$slug;}}
 $posts=[]; $writes=0; $current=0;
 function get_page_by_path($slug,$output,$types){global $posts;return $posts[$slug]??null;}
 function get_current_user_id(){global $current;return $current;}
 function get_userdata($id){return in_array($id,[2,7,8],true)?(object)['ID'=>$id]:false;}
 function get_user_by($field,$login){return $login==='writer'?get_userdata(7):($login==='reader'?get_userdata(8):false);}
 function user_can($id,$cap){return in_array((int)$id,[2,7],true);}
 function wp_insert_post($fields,$error){global $posts,$writes;check(!empty($fields['post_author']),'insert hook saw author0');$id=100+count($posts);$posts[$fields['post_name']]=new WP_Post($id,$fields['post_author'],$fields['post_name']);$writes++;return $id;}
 function wp_update_post($fields,$error=false){global $posts,$writes;foreach($posts as $post){if($post->ID===$fields['ID']){if(isset($fields['post_author']))$post->post_author=$fields['post_author'];$writes++;return $post->ID;}}throw new Exception('missing post');}
 function is_wp_error($id){return false;}
 function check($ok,$message){if(!$ok)throw new Exception($message);}
 require '/helpers.php';
 $media_map=[];
 $data=['authors'=>['starter_example'=>true],'news'=>[['slug'=>'example','title'=>'Example','author'=>'starter_example'],['slug'=>'real','title'=>'Real','author'=>'writer']]];
 require '/news.php';
 check($posts['example']->post_author===2&&$posts['real']->post_author===7,'explicit mapping failed');
 $posts['example']->post_author=7;
 require '/news.php';check($posts['example']->post_author===7,'repeat seed changed chosen author');
 $posts['example']->post_author=0;
 require '/news.php';check($posts['example']->post_author===0,'repeat import secretly repaired historical data');
 foreach([null,'missing','reader'] as $author){$before=$writes;$item=['slug'=>'bad','title'=>'Bad'];if($author!==null)$item['author']=$author;$data['news']=[$item];try{require '/news.php';throw new Exception('invalid author accepted');}catch(\\InvalidArgumentException $e){}check($writes===$before&&!isset($posts['bad']),'invalid author wrote post');}
 $current=7;$data=['news'=>[['slug'=>'authenticated','title'=>'Authenticated']]];require '/news.php';check($posts['authenticated']->post_author===7,'authenticated author default failed');
 $current=0;$data=['news'=>[['slug'=>'numeric','title'=>'Numeric','post_author'=>7]]];require '/news.php';check($posts['numeric']->post_author===7,'explicit destination author ID failed');
 $data=['news'=>[['slug'=>'precedence','title'=>'Precedence','author'=>'writer','post_author'=>8]]];require '/news.php';check($posts['precedence']->post_author===7,'login must precede numeric author');
 $data=['news'=>[['slug'=>'duplicate','title'=>'First','author'=>'writer'],['slug'=>'duplicate','title'=>'Second','author'=>'missing'],['slug'=>'duplicate','title'=>'Third']]];require '/news.php';check($posts['duplicate']->post_author===7,'duplicate slug changed first author');
 $data=['news'=>[['slug'=>'example','title'=>'Existing','author'=>'missing']]];require '/news.php';check($posts['example']->post_author===0,'invalid replacement must not reject or change existing author0');
 echo json_encode(['pass'=>true,'checked'=>11]);
}`});
    assert.equal(result.exitCode, 0, result.errors);
    assert.equal(JSON.parse(result.text).pass, true);
  } finally { php.exit(); }
});

test('the CLI PHP writer rejects unknown authors and binds valid users without replacing existing authors', async () => {
  const source = readFileSync('harness/lib/maintenance.mjs', 'utf8');
  const writer = source.match(/const UPDATE_POST_PHP = `([\s\S]*?)`;/)[1];
  const php = new PHP(await loadNodeRuntime('8.1', {emscriptenOptions: {processId: 1}}));
  try {
    php.writeFile('/writer.php', writer);
    for (const [login, existing, expected] of [['missing', false, 1], ['reader', false, 1], ['writer', false, 0], ['writer', true, 0]]) {
      php.writeFile('/payload.json', JSON.stringify({type: 'post', mode: 'create', slug: 'news', title: 'News', content: '<p>Body</p>', author: login}));
      const result = await php.run({code: `<?php
 define('ABSPATH','/');define('OBJECT','OBJECT');define('STDERR',fopen('php://stderr','w'));$args=['/payload.json'];$existing=${existing ? 'true' : 'false'};$stored=$existing?12:0;
 function post_type_exists($type){return $type==='post';}
 function get_page_by_path($slug,$o,$t){global $existing;return $existing?(object)['ID'=>9]:null;}
 function get_current_user_id(){return 0;}
 function get_user_by($field,$login){return $login==='writer'?(object)['ID'=>7]:($login==='reader'?(object)['ID'=>8]:false);}
 function user_can($id,$cap){return $id===7;}
 function wp_slash($value){return is_array($value)?array_map('wp_slash',$value):(is_string($value)?addslashes($value):$value);}
 function wp_insert_post($data,$error){global $stored;if($data['post_author']!==7)throw new Exception('author missing at insert');$stored=$data['post_author'];return 9;}
 function wp_update_post($data,$error){if(isset($data['post_author']))throw new Exception('existing author overwritten');return 9;}
 function get_post_field($field,$id){global $stored;return $stored;}
 function is_wp_error($value){return false;}function wp_json_encode($value){return json_encode($value);}
 require '/writer.php';`}).catch(error => { assert.ok(error.response, error.message); return error.response; });
      assert.equal(result.exitCode, expected, result.errors);
      if (!expected) assert.equal(JSON.parse(result.text).author, existing ? 12 : 7);
      else assert.match(result.errors, /article-author-not-found-or-ineligible/);
    }
  } finally { php.exit(); }
});
