<?php
/** Loopback-only fixture: isolated forms, actual local FluentSMTP, never external recipients. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1','localhost'], true)) return;
add_action('admin_footer', static function () { if (current_user_can('manage_options')) echo '<script>window.wbAttachmentsNonce=' . wp_json_encode(wp_create_nonce('wb-attachments-test')) . ';</script>'; });
function wb_attachments_test_submission(): bool { return ($_POST['action'] ?? '') === 'fluentform_submit' && in_array(absint($_POST['form_id'] ?? 0), get_option('wb_attachments_test_ids', [])['forms'] ?? [], true); }
add_filter('pre_option_fluentmail-settings', static function ($original) {
    if (!wb_attachments_test_submission()) return $original;
    $port = (int) get_option('wb_attachments_test_smtp', 0);
    if (!$port) return $original;
    $key = md5('sender@attachments.test');
    return ['connections'=>[$key=>['title'=>'Attachment acceptance','provider_settings'=>[
        'provider'=>'smtp','sender_email'=>'sender@attachments.test','sender_name'=>'Acceptance','force_from_email'=>'yes','force_from_name'=>'yes','host'=>'127.0.0.1','port'=>$port,'encryption'=>'none','auth'=>'no','username'=>'','password'=>'','auto_tls'=>'no','key_store'=>'db','disable_encryption'=>'yes',
    ]]],'misc'=>['default_connection'=>$key,'log_emails'=>'yes','simulate_emails'=>'no']];
});
add_action('phpmailer_init', static function ($mailer) { if (wb_attachments_test_submission()) $mailer->Timeout=3; });
add_action('wp_ajax_wb_attachments_test', static function () {
    check_ajax_referer('wb-attachments-test'); if (!current_user_can('manage_options')) wp_send_json_error('Denied',403);
    global $wpdb; $module='\\WordPressBuilder\\Attachments\\Module'; $ids=get_option('wb_attachments_test_ids',[]); $op=$_POST['operation']??'inspect';
    if ($op==='setup' && !$ids) {
        $source_id=\Starter\Model\ensure_rfq_form();
        $source=$wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}fluentform_forms WHERE id=%d",$source_id),ARRAY_A);
        $ids=['forms'=>[],'pages'=>[],'smtp_hash'=>hash('sha256',wp_json_encode(get_option('fluentmail-settings')))];
        foreach (['with','without'] as $kind) {
            $row=$source;unset($row['id']);$row['title']='Synthetic attachments '.$kind;
            $def=json_decode($row['form_fields'],true);
            $def['fields']=\Starter\Model\default_rfq_form_fields(false,$kind==='with');
            $row['form_fields']=wp_json_encode($def);$wpdb->insert($wpdb->prefix.'fluentform_forms',$row);$id=(int)$wpdb->insert_id;$ids['forms'][]=$id;
            \Starter\Model\ensure_rfq_form_settings($id);\WordPressBuilder\Attribution\Module::ensure_form($id);
            $feed=['name'=>'Admin notification','wb_inquiry_attachments'=>true,'enabled'=>true,'sendTo'=>['type'=>'email','email'=>'inbox@attachments.test'],'fromName'=>'Acceptance','fromEmail'=>'sender@attachments.test','replyTo'=>'{inputs.email}','cc'=>'','bcc'=>'','subject'=>'Attachments acceptance {inputs.full_name}','message'=>'{all_data}','conditionals'=>['status'=>false,'type'=>'all','conditions'=>[]],'email_template'=>''];
            $wpdb->insert($wpdb->prefix.'fluentform_form_meta',['form_id'=>$id,'meta_key'=>'notifications','value'=>wp_json_encode($feed)]);
            $page=wp_insert_post(['post_type'=>'page','post_status'=>'publish','post_title'=>'Attachment acceptance '.$kind,'post_name'=>'attachments-acceptance-'.$kind,'post_content'=>'[fluentform id="'.$id.'"]']);
            update_post_meta($page,'_wb_attachment_test',1);$ids['pages'][]=$page;
        }
        update_option('wb_attachments_test_ids',$ids,false);
    }
    if ($op==='smtp') { $port=absint($_POST['port']??0);if ($port && ($port<1024||$port>65535)) wp_send_json_error('Invalid port',400);update_option('wb_attachments_test_smtp',$port,false);wp_send_json_success(); }
    if ($op==='entries') {
        $marker=sanitize_text_field(wp_unslash($_POST['marker']??''));if (!str_starts_with($marker,'WB-FILE-')) wp_send_json_error('Marker required',400);
        $rows=$wpdb->get_results($wpdb->prepare("SELECT id,form_id,response FROM {$wpdb->prefix}fluentform_submissions WHERE response LIKE %s",'%'.$wpdb->esc_like($marker).'%'),ARRAY_A);
        foreach ($rows as &$row) { $row['response']=json_decode($row['response'],true);$row['files']=$wpdb->get_results($wpdb->prepare('SELECT token,filename,bytes,entry_id FROM '.$module::table().' WHERE entry_id=%d',$row['id']),ARRAY_A); }
        wp_send_json_success($rows);
    }
    if ($op==='checks') {
        $checks=[];$original=get_option('starter_rfq_form_id');$created=[];
        foreach (['old','legacy','custom'] as $kind) {
            $row=$wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}fluentform_forms WHERE id=%d",$ids['forms'][0]),ARRAY_A);unset($row['id']);
            $def=json_decode($row['form_fields'],true);$def['fields']=\Starter\Model\default_rfq_form_fields($kind==='legacy',false);if ($kind==='custom') $def['fields'][0]['settings']['label']='Custom buyer';
            $row['form_fields']=wp_json_encode($def);$wpdb->insert($wpdb->prefix.'fluentform_forms',$row);$id=(int)$wpdb->insert_id;$created[]=$id;
            \WordPressBuilder\Attribution\Module::ensure_form($id);$before=$wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$wpdb->prefix}fluentform_forms WHERE id=%d",$id));
            \Starter\Model\upgrade_default_rfq_form($id);$after=$wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$wpdb->prefix}fluentform_forms WHERE id=%d",$id));
            $checks[$kind.'-migration']=$kind==='custom'?$before===$after:$module::has_field($id);
            $checks[$kind.'-attribution']=str_contains($after,'wb_first_landing_url');
        }
        foreach ($created as $id) {$wpdb->delete($wpdb->prefix.'fluentform_form_meta',['form_id'=>$id]);$wpdb->delete($wpdb->prefix.'fluentform_forms',['id'=>$id]);}
        $checks['smtp-preserved']=$ids['smtp_hash']===hash('sha256',wp_json_encode(get_option('fluentmail-settings')));
        $checks['private-storage-outside-webroot']=!str_starts_with($module::storage(),ABSPATH);
        $checks['scheduled-cleanup']=(bool)wp_next_scheduled('wb_inquiry_attachment_cleanup');
        wp_send_json_success($checks);
    }


    if ($op==='manager') {
        $id=(int)get_option('wb_attachments_test_manager',0);
        if (!$id) { $password=wp_generate_password(24,false);$id=wp_create_user('wb-attachments-test-manager',$password,'manager@attachments.test');if (is_wp_error($id)) wp_send_json_error('Cannot create owned manager',500);update_option('wb_attachments_test_manager',$id,false);update_option('wb_attachments_test_manager_password',$password,false); }
        $user=new WP_User($id);$user->set_role('subscriber');$user->add_cap('fluentform_entries_viewer');update_user_meta($id,'_fluent_forms_has_role',1);update_user_meta($id,'_fluent_forms_has_specific_forms_permission','yes');
        $scope=$_POST['scope']??'other';update_user_meta($id,'_fluent_forms_allowed_forms',$scope==='empty'?[]:[$ids['forms'][$scope==='own'?0:1]]);
        $token=$wpdb->get_var($wpdb->prepare('SELECT token FROM '.$module::table().' WHERE form_id=%d AND entry_id>0 LIMIT 1',$ids['forms'][0]));
        wp_send_json_success(['login'=>'wb-attachments-test-manager','password'=>get_option('wb_attachments_test_manager_password'),'url'=>$module::url($token)]);
    }
    if ($op==='lifecycle') {
        $checks=[];$table=$module::table();$source=$wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE form_id=%d AND entry_id>0 LIMIT 1",$ids['forms'][0]),ARRAY_A);
        if (!$source) wp_send_json_error('Submitted attachment required',409);
        foreach (['pending','expired','retained'] as $kind) {
            $row=$source;$row['token']=bin2hex(random_bytes(32));$row['entry_id']=$kind==='pending'?0:999999;$row['claim_id']='';$row['created_at']=time()-($kind==='pending'?2:($kind==='expired'?91:2))*DAY_IN_SECONDS;
            $dir=$module::storage().'/'.$row['token'];wp_mkdir_p($dir);copy($module::storage().'/'.$source['token'].'/'.$source['filename'],$dir.'/'.$row['filename']);$wpdb->insert($table,$row);$testRows[$kind]=$row;
        }
        $module::cleanup();
        foreach ($testRows as $kind=>$row) {$exists=(bool)$wpdb->get_var($wpdb->prepare("SELECT token FROM $table WHERE token=%s",$row['token']));$file=is_file($module::storage().'/'.$row['token'].'/'.$row['filename']);$checks[$kind.'-retention']=$kind==='retained'?($exists&&$file):(!$exists&&!$file);}
        $module::delete_entry(999999);$checks['entry-deletion-removes-files']=!is_dir($module::storage().'/'.$testRows['retained']['token']);
        wp_send_json_success($checks);
    }
    if ($op==='cleanup') {
        foreach ($ids['forms']??[] as $id) {
            foreach ($wpdb->get_col($wpdb->prepare("SELECT id FROM {$wpdb->prefix}fluentform_submissions WHERE form_id=%d",$id)) as $entry) { $module::delete_entry($entry);$wpdb->delete($wpdb->prefix.'fluentform_entry_details',['submission_id'=>$entry]);$wpdb->delete($wpdb->prefix.'fluentform_submission_meta',['response_id'=>$entry]);$wpdb->delete($wpdb->prefix.'fluentform_submissions',['id'=>$entry]); }
            $wpdb->delete($wpdb->prefix.'fluentform_form_meta',['form_id'=>$id]);$wpdb->delete($wpdb->prefix.'fluentform_forms',['id'=>$id]);
        }
        foreach ($ids['pages']??[] as $page) if (get_post_meta($page,'_wb_attachment_test',true)) wp_delete_post($page,true);
        $user_id=(int)get_option('wb_attachments_test_manager');if ($user_id && get_userdata($user_id)->user_login==='wb-attachments-test-manager') { require_once ABSPATH.'wp-admin/includes/user.php';wp_delete_user($user_id); }delete_option('wb_attachments_test_manager');delete_option('wb_attachments_test_manager_password');
        delete_option('wb_attachments_test_ids');delete_option('wb_attachments_test_smtp');wp_send_json_success();
    }
    wp_send_json_success(['ids'=>$ids,'urls'=>array_map('get_permalink',$ids['pages']),'versions'=>['wp'=>get_bloginfo('version'),'php'=>PHP_VERSION,'fluentforms'=>defined('FLUENTFORM_VERSION')?FLUENTFORM_VERSION:'','smtp'=>defined('FLUENTMAIL_PLUGIN_VERSION')?FLUENTMAIL_PLUGIN_VERSION:''],'limits'=>['upload'=>ini_get('upload_max_filesize'),'post'=>ini_get('post_max_size')],'fileinfo'=>class_exists('finfo')]);
});
