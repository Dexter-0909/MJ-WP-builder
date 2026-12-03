<?php
/** Synthetic acceptance fixture. Install only in a disposable loopback lab, never in a release. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;

add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) echo '<script>window.wbAttributionNonce=' . wp_json_encode(wp_create_nonce('wb-attribution-acceptance')) . ';</script>';
});

function wb_attribution_fixture_request(): bool {
    $ids = get_option('wb_attribution_acceptance_fixture', []);
    return ($_POST['action'] ?? '') === 'fluentform_submit'
        && in_array(absint($_POST['form_id'] ?? 0), array_map('intval', $ids['forms'] ?? []), true);
}

add_filter('pre_option_fluentmail-settings', static function ($original) {
    if (!wb_attribution_fixture_request()) return $original;
    $port = (int) get_option('wb_attribution_acceptance_smtp_port', 0);
    if ($port < 1024 || $port > 65535) return $original;
    $key = md5('sender@attribution.test');
    return ['connections' => [$key => ['title' => 'Synthetic loopback SMTP', 'provider_settings' => [
        'provider' => 'smtp', 'sender_email' => 'sender@attribution.test', 'sender_name' => 'Acceptance',
        'force_from_email' => 'yes', 'force_from_name' => 'yes', 'host' => '127.0.0.1', 'port' => $port,
        'encryption' => 'none', 'auth' => 'no', 'username' => '', 'password' => '', 'auto_tls' => 'no',
        'key_store' => 'db', 'disable_encryption' => 'yes',
    ]]], 'misc' => ['default_connection' => $key, 'log_emails' => 'yes', 'simulate_emails' => 'no']];
});
add_filter('pre_wp_mail', static function ($original, array $mail) {
    if (!wb_attribution_fixture_request() || !str_starts_with($mail['subject'] ?? '', 'Attribution acceptance ')
        || ($mail['to'] ?? '') !== 'inbox@attribution.test') return $original;
    $mails = get_option('wb_attribution_acceptance_mail', []);
    $mails[] = $mail;
    update_option('wb_attribution_acceptance_mail', $mails, false);
    return get_option('wb_attribution_acceptance_smtp_port', 0) ? null : true;
}, PHP_INT_MAX, 2);
add_action('phpmailer_init', static function ($mailer): void {
    if (wb_attribution_fixture_request()) $mailer->Timeout = 5;
});

add_action('wp_ajax_wb_attribution_acceptance', static function (): void {
    check_ajax_referer('wb-attribution-acceptance');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    global $wpdb;
    $operation = sanitize_key($_POST['operation'] ?? 'inspect');
    $ids = get_option('wb_attribution_acceptance_fixture', []);
    $module = '\\WordPressBuilder\\Attribution\\Module';
    if (!class_exists($module)) wp_send_json_error('Attribution module missing', 409);
    if ($operation === 'setup' && !$ids) {
        $source_id = (int) get_option('starter_rfq_form_id');
        $source = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}fluentform_forms WHERE id=%d", $source_id), ARRAY_A);
        if (!$source) wp_send_json_error('Renderable source form required', 409);
        $definition = json_decode($source['form_fields'], true);
        $definition['fields'] = array_values(array_filter($definition['fields'], static fn($field) => !$module::is_managed_field($field)));
        $ids = ['forms' => [], 'pages' => [], 'original_smtp_hash' => hash('sha256', wp_json_encode(get_option('fluentmail-settings')))];
        foreach (['all', 'custom'] as $kind) {
            $row = $source;
            unset($row['id']);
            $row['title'] = 'Synthetic attribution ' . $kind;
            $row['form_fields'] = wp_json_encode($definition);
            if (!$wpdb->insert($wpdb->prefix . 'fluentform_forms', $row)) wp_send_json_error('Form creation failed', 500);
            $id = (int) $wpdb->insert_id;
            $ids['forms'][$kind] = $id;
            foreach ($wpdb->get_results($wpdb->prepare("SELECT meta_key,value FROM {$wpdb->prefix}fluentform_form_meta WHERE form_id=%d AND meta_key='formSettings'", $source_id), ARRAY_A) as $meta) {
                $meta['form_id'] = $id;
                $wpdb->insert($wpdb->prefix . 'fluentform_form_meta', $meta);
            }
            $feed = ['name' => 'Synthetic notification', 'enabled' => true, 'sendTo' => ['type' => 'email', 'email' => 'inbox@attribution.test'],
                'fromName' => 'Acceptance', 'fromEmail' => 'sender@attribution.test', 'replyTo' => '{inputs.email}', 'cc' => '', 'bcc' => '',
                'subject' => 'Attribution acceptance {inputs.full_name}', 'message' => $kind === 'all' ? '{all_data}' : '<p>Custom inquiry: {inputs.full_name}</p>',
                'conditionals' => ['status' => false, 'type' => 'all', 'conditions' => []], 'email_template' => ''];
            $wpdb->insert($wpdb->prefix . 'fluentform_form_meta', ['form_id' => $id, 'meta_key' => 'notifications', 'value' => wp_json_encode($feed)]);
            $module::ensure_form($id);
        }
        foreach (['entry', 'all', 'custom', 'two'] as $kind) {
            $content = '<p>Synthetic attribution acceptance.</p><a id="fixture-contact" href="/attribution-fixture-all/">Contact</a>';
            if ($kind !== 'entry') $content .= '[fluentform id="' . $ids['forms'][$kind === 'custom' ? 'custom' : 'all'] . '"]';
            if ($kind === 'two') $content .= '[fluentform id="' . $ids['forms']['custom'] . '"]';
            $id = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_name' => 'attribution-fixture-' . $kind, 'post_title' => 'Attribution ' . $kind, 'post_content' => $content]);
            update_post_meta($id, '_wb_attribution_fixture', 1);
            $ids['pages'][$kind] = $id;
        }
        update_option('wb_attribution_acceptance_fixture', $ids, false);
    }
    if (!$ids) wp_send_json_error('Set up the synthetic fixture first', 409);
    if ($operation === 'smtp') {
        $port = absint($_POST['port'] ?? 0);
        if ($port !== 0 && ($port < 1024 || $port > 65535)) wp_send_json_error('Invalid loopback port', 400);
        update_option('wb_attribution_acceptance_smtp_port', $port, false);
        wp_send_json_success(['port' => $port]);
    }
    if ($operation === 'normalize') {
        if (($_POST['storage_allowed'] ?? '') === '0') add_filter('wordpress_builder_attribution_storage_allowed', '__return_false', PHP_INT_MAX);
        $values = json_decode(wp_unslash($_POST['data'] ?? '{}'), true);
        wp_send_json_success($module::normalize_submission($values ?: [], (int) $ids['forms']['all']));
    }
    if ($operation === 'entries') {
        $marker = (string) ($_POST['marker'] ?? '');
        if (!preg_match('/^WB-AT-[a-f0-9-]{36}$/D', $marker)) wp_send_json_error('Synthetic marker required', 400);
        $form_id = absint($_POST['form_id'] ?? 0);
        if (!in_array($form_id, array_map('intval', $ids['forms']), true)) wp_send_json_error('Fixture form required', 403);
        $rows = $wpdb->get_results($wpdb->prepare("SELECT id,form_id,response,source_url FROM {$wpdb->prefix}fluentform_submissions WHERE form_id=%d AND response LIKE %s ORDER BY id", $form_id, '%' . $wpdb->esc_like($marker) . '%'), ARRAY_A);
        foreach ($rows as &$row) $row['response'] = json_decode($row['response'], true);
        unset($row);
        $mails = array_values(array_filter(get_option('wb_attribution_acceptance_mail', []), static fn($mail) => str_contains($mail['subject'] ?? '', $marker)));
        wp_send_json_success(['entries' => $rows, 'mail' => $mails]);
    }
    if ($operation === 'contracts') {
        $results = [];
        foreach ($ids['forms'] as $kind => $id) {
            $before = $wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$wpdb->prefix}fluentform_forms WHERE id=%d", $id));
            $module::ensure_form((int) $id);
            $after = $wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$wpdb->prefix}fluentform_forms WHERE id=%d", $id));
            $backup = get_option('wordpress_builder_attribution_form_backup_' . $id);
            $results[$kind . '-idempotent'] = $before === $after;
            $results[$kind . '-backup'] = isset($backup['form_fields'], $backup['notifications']) && count($backup['notifications']) === 1;
            $results[$kind . '-notifications-preserved'] = $backup['notifications'] === $wpdb->get_results($wpdb->prepare("SELECT id,value FROM {$wpdb->prefix}fluentform_form_meta WHERE form_id=%d AND meta_key='notifications' ORDER BY id", $id), ARRAY_A);
        }
        $results['smtp-settings-preserved'] = $ids['original_smtp_hash'] === hash('sha256', wp_json_encode(get_option('fluentmail-settings')));
        $table = $wpdb->prefix . 'fluentform_forms';
        $source = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id=%d", $ids['forms']['all']), ARRAY_A);
        $original = json_decode($source['form_fields'], true);
        $plain = array_values(array_filter($original['fields'], static fn($field) => !$module::is_managed_field($field)));
        $created = [];
        $entry_hash = hash('sha256', wp_json_encode($wpdb->get_results("SELECT id,response,source_url FROM {$wpdb->prefix}fluentform_submissions ORDER BY id", ARRAY_A)));
        try {
            foreach (['nested', 'newsletter', 'password', 'payment', 'collision', 'legacy-rfq'] as $kind) {
                $definition = $original;
                $definition['fields'] = $plain;
                if ($kind === 'nested') $definition['fields'] = [['element' => 'container', 'attributes' => [], 'columns' => [['fields' => $plain]]]];
                if ($kind === 'newsletter') $definition['fields'] = array_values(array_filter($plain, static fn($field) => $field['element'] !== 'textarea'));
                if ($kind === 'password') $definition['fields'][] = ['element' => 'input_password', 'attributes' => ['name' => 'secret']];
                if ($kind === 'collision') $definition['fields'][] = ['element' => 'input_text', 'attributes' => ['name' => 'wb_first_landing_url']];
                if ($kind === 'legacy-rfq') $definition['fields'] = array_merge(\Starter\Model\default_rfq_form_fields(true), array_values(array_filter($original['fields'], static fn($field) => $module::is_managed_field($field))));
                $row = $source;
                unset($row['id']);
                $row['title'] = 'Temporary attribution contract ' . $kind;
                $row['form_fields'] = wp_json_encode($definition);
                if ($kind === 'payment') $row['has_payment'] = 1;
                if (!$wpdb->insert($table, $row)) throw new RuntimeException('Temporary form creation failed');
                $id = (int) $wpdb->insert_id;
                $created[] = $id;
                if ($kind === 'legacy-rfq') {
                    \Starter\Model\upgrade_default_rfq_form($id);
                    $after = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$table} WHERE id=%d", $id)), true);
                    $results['legacy-rfq-upgrade-preserves-attribution'] = count(array_filter($after['fields'], static fn($field) => $module::is_managed_field($field))) === 9
                        && array_values(array_filter($after['fields'], static fn($field) => !$module::is_managed_field($field))) === \Starter\Model\default_rfq_form_fields();
                } else {
                    $extended = $module::ensure_form($id);
                    $after = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$table} WHERE id=%d", $id)), true);
                    $results[$kind . '-form-scope'] = $kind === 'nested'
                        ? count($after['fields']) === 10 && $after['fields'][0] === $definition['fields'][0]
                        : $extended === null && $after === $definition;
                }
            }
            $results['historical-entries-preserved'] = $entry_hash === hash('sha256', wp_json_encode($wpdb->get_results("SELECT id,response,source_url FROM {$wpdb->prefix}fluentform_submissions ORDER BY id", ARRAY_A)));
        } finally {
            foreach ($created as $id) {
                $wpdb->delete($wpdb->prefix . 'fluentform_form_meta', ['form_id' => $id]);
                $wpdb->delete($table, ['id' => $id]);
                delete_option('wordpress_builder_attribution_form_backup_' . $id);
            }
        }
        wp_send_json_success($results);
    }
    $urls = [];
    foreach ($ids['pages'] as $key => $id) {
        if (!get_post_meta($id, '_wb_attribution_fixture', true)) wp_send_json_error('Fixture ownership mismatch', 409);
        $urls[$key] = get_permalink($id);
    }
    wp_send_json_success(['ids' => $ids, 'urls' => $urls, 'versions' => ['wp' => get_bloginfo('version'), 'php' => PHP_VERSION, 'fluentform' => FLUENTFORM_VERSION, 'module' => $module::VERSION]]);
});
