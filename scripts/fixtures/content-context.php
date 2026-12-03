<?php
/** Plugin Name: Heterogeneous Content Research (local fixture only) */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
// Maintainer fixture only. Do not install on a customer or public site.
add_filter('wp_is_application_passwords_available', '__return_true');
add_action('init', function () {
 register_post_type('field_sample', ['public'=>true,'show_in_rest'=>true,'supports'=>['title','excerpt','author','revisions','custom-fields']]);
});
add_action('acf/init', function () {
 $f = function($name,$type,$extra=[]) {return array_merge(['key'=>'field_research_'.$name,'name'=>$name,'label'=>ucwords(str_replace('_',' ',$name)),'type'=>$type],$extra);};
 $group = function($key,$fields,$rules,$rest=true) {acf_add_local_field_group(['key'=>'group_research_'.$key,'title'=>'Research '.$key,'show_in_rest'=>$rest,'fields'=>$fields,'location'=>[$rules]]);};
 $shared = $f('shared_note','text');
 $group('shared',[$shared],[['param'=>'post_type','operator'=>'==','value'=>'post']]);
 $group('default',[
  $f('zero_number','number'),$f('enabled','true_false'),
  $f('matrix','group',['sub_fields'=>[$f('description','text'),$f('rows','repeater',['sub_fields'=>[$f('row_name','text'),$f('parts','repeater',['sub_fields'=>[$f('part_code','text'),$f('quantity','number')]])]])]]),
  $f('sections','flexible_content',['layouts'=>[
   'layout_research_text'=>['key'=>'layout_research_text','name'=>'text_panel','label'=>'Text','display'=>'block','sub_fields'=>[$f('panel_title','text')]],
   'layout_research_list'=>['key'=>'layout_research_list','name'=>'list_panel','label'=>'List','display'=>'block','sub_fields'=>[$f('entries','repeater',['sub_fields'=>[$f('entry','text')]])]]
  ]]),
  $f('group_clone','clone',['clone'=>['field_research_shared_note'],'display'=>'group','prefix_name'=>0]),
  $f('seam_clone','clone',['clone'=>['field_research_shared_note'],'display'=>'seamless','prefix_name'=>1]),
  $f('native_rule','text'),$f('private_note','text'),$f('photo','image',['return_format'=>'url']),
 ],[['param'=>'post_type','operator'=>'==','value'=>'field_sample'],['param'=>'post_template','operator'=>'==','value'=>'default']]);
 $group('variant',[$f('variant_copy','textarea')],[['param'=>'post_type','operator'=>'==','value'=>'field_sample'],['param'=>'post_template','operator'=>'==','value'=>'variant.php']]);
 $special=(int)get_option('research_special_id');
 if($special) $group('single',[$f('exclusive_copy','text')],[['param'=>'post','operator'=>'==','value'=>(string)$special]]);
 $group('rest_hidden',[$f('hidden_record','text')],[['param'=>'post_type','operator'=>'==','value'=>'field_sample']],false);
});
add_filter('acf/validate_value/name=native_rule',function($valid,$value){return $value==='blocked'?'Native business rule':$valid;},10,2);
add_filter('acf/rest/get_fields',function($fields,$resource,$method){
 if($resource['sub_type']==='field_sample') return array_values(array_filter($fields,function($field){return $field['name']!=='private_note';}));
 return $fields;
},10,3);
add_action('rest_api_init',function(){
 register_rest_route('research/v1','/state/(?P<id>\d+)',[
  'methods'=>'GET','permission_callback'=>function(){return current_user_can('manage_options');},
  'callback'=>function($r){$id=(int)$r['id'];return ['wp'=>get_bloginfo('version'),'php'=>PHP_VERSION,'acf'=>acf_get_setting('version'),'fixture'=>'heterogeneous-content-local','groups'=>array_column(acf_get_field_groups(['post_id'=>$id]),'key'),'raw'=>get_fields($id,false),'template'=>get_page_template_slug($id),'nativeValidation'=>acf_validate_value('blocked',acf_get_field('field_research_native_rule'),'acf[field_research_native_rule]')];}
 ]);
});

add_filter('acf/settings/rest_api_format',function(){return 'standard';});
