<?php
/** Product detail acceptance fixture. Local disposable WordPress only; never distributed. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('wp_ajax_starter_product_detail', static function (): void {
    check_ajax_referer('starter-editing');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $operation = sanitize_key($_POST['operation'] ?? 'inspect');
    $ids = get_option('starter_product_detail_fixture', []);
    if ($operation === 'setup' && !$ids) {
        foreach (['product', 'second', 'cross', 'empty', 'single'] as $key) {
            $ids[$key] = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_name' => 'product-detail-fixture-' . $key, 'post_title' => 'Demo detail — ' . $key, 'post_excerpt' => 'Synthetic product detail acceptance example.', 'post_content' => '<h2>Preserved legacy description</h2><p>Legacy body remains stored.</p>']);
            update_post_meta($ids[$key], '_starter_product_detail_fixture', 1);
        }
        $term = wp_insert_term('Detail fixture category', 'product_collection', ['slug' => 'product-detail-fixture']);
        $ids['term'] = is_wp_error($term) ? (int) get_term_by('slug', 'product-detail-fixture', 'product_collection')->term_id : $term['term_id'];
        foreach (['product', 'second', 'single'] as $key) wp_set_object_terms($ids[$key], [$ids['term']], 'product_collection');
        $ids['profile'] = \Starter\Model\ensure_profile_post();
        $editing = get_option('starter_editing_fixture');
        $ids['images'] = $editing['images'] ?? [];
        if (count($ids['images']) < 2) wp_send_json_error('Install and set up starter-editing.php first', 409);
        update_option('starter_product_detail_fixture', $ids);
    }
    if (!$ids) wp_send_json_error('Run --setup in a disposable local lab', 409);
    foreach (['product', 'second', 'cross', 'empty', 'single'] as $key) {
        if (!get_post_meta($ids[$key], '_starter_product_detail_fixture', true)) wp_send_json_error('Fixture ownership mismatch', 409);
    }
    $product = $ids['product'];
    if ($operation === 'submissions') {
        global $wpdb;
        $form_id = absint($_POST['form_id'] ?? 0);
        if ($form_id !== (int) get_option('starter_rfq_form_id')) wp_send_json_error('Fixture form required', 403);
        $table = $wpdb->prefix . 'fluentform_submissions';
        $kind = sanitize_key($_POST['kind'] ?? '');
        if ($kind === 'count') $result = (string) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$table} WHERE form_id=%d", $form_id));
        elseif ($kind === 'watermark') $result = (string) ((int) $wpdb->get_var($wpdb->prepare("SELECT MAX(id) FROM {$table} WHERE form_id=%d", $form_id)));
        elseif ($kind === 'entries') {
            $marker = (string) ($_POST['marker'] ?? '');
            if (!preg_match('/^[a-f0-9-]{36}$/', $marker)) wp_send_json_error('Verification marker required', 400);
            $result = wp_json_encode($wpdb->get_results($wpdb->prepare("SELECT id, form_id, status, created_at, source_url, response FROM {$table} WHERE form_id=%d AND id>%d AND response LIKE %s ORDER BY id", $form_id, absint($_POST['watermark'] ?? 0), '%' . $wpdb->esc_like($marker) . '%'), ARRAY_A));
        } else wp_send_json_error('Unknown submission query', 400);
        wp_send_json_success(['output' => $result]);
    }
    if ($operation === 'rfq-upgrade') {
        global $wpdb;
        $table = $wpdb->prefix . 'fluentform_forms';
        $meta_table = $wpdb->prefix . 'fluentform_form_meta';
        $source = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id=%d", (int) get_option('starter_rfq_form_id')), ARRAY_A);
        $created = [];
        $results = [];
        $entries_before = hash('sha256', wp_json_encode($wpdb->get_results("SELECT id, response, source_url FROM {$wpdb->prefix}fluentform_submissions ORDER BY id", ARRAY_A)));
        try {
            foreach (['canonical', 'custom-placeholder', 'custom-required'] as $kind) {
                $definition = json_decode($source['form_fields'], true);
                $definition['fields'] = \Starter\Model\default_rfq_form_fields(true);
                if ($kind === 'custom-placeholder') $definition['fields'][4]['attributes']['placeholder'] = 'Customer-configured product prompt';
                if ($kind === 'custom-required') $definition['fields'][4]['settings']['validation_rules'] = ['required' => ['value' => true, 'message' => 'Custom requirement']];
                $row = $source;
                unset($row['id']);
                $row['title'] = 'Synthetic RFQ upgrade ' . $kind;
                $row['form_fields'] = wp_json_encode($definition);
                if (!$wpdb->insert($table, $row)) throw new RuntimeException('Temporary form insert failed');
                $id = (int) $wpdb->insert_id;
                $created[] = $id;
                $feed = ['name' => 'Admin notification', 'enabled' => true, 'sendTo' => ['type' => 'email', 'email' => 'fixture@example.test'], 'message' => '<p>{all_data}</p>'];
                $wpdb->insert($meta_table, ['form_id' => $id, 'meta_key' => 'notifications', 'value' => wp_json_encode($feed)]);
                \Starter\Model\upgrade_default_rfq_form($id);
                $after = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT form_fields FROM {$table} WHERE id=%d", $id)), true);
                $feed_after = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT value FROM {$meta_table} WHERE form_id=%d AND meta_key='notifications'", $id)), true);
                if ($kind === 'canonical') {
                    $definition['fields'] = \Starter\Model\default_rfq_form_fields();
                    $feed['message'] .= '<p>Inquiry page: {submission.source_url}</p>';
                }
                $results[$kind] = $after === $definition && $feed_after === $feed;
            }
            $results['entries-preserved'] = $entries_before === hash('sha256', wp_json_encode($wpdb->get_results("SELECT id, response, source_url FROM {$wpdb->prefix}fluentform_submissions ORDER BY id", ARRAY_A)));
        } finally {
            foreach ($created as $id) {
                $wpdb->delete($meta_table, ['form_id' => $id]);
                $wpdb->delete($table, ['id' => $id]);
            }
        }
        wp_send_json_success($results);
    }
    if ($operation === 'inquiry-origin') {
        global $wpdb;
        $marker = (string) ($_POST['marker'] ?? '');
        if (!preg_match('/^[a-f0-9-]{36}$/', $marker)) wp_send_json_error('Marker required', 400);
        $form_id = (int) get_option('starter_rfq_form_id');
        $entry = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}fluentform_submissions WHERE id=%d AND form_id=%d", absint($_POST['entry_id'] ?? 0), $form_id));
        if (!$entry || !str_contains($entry->response, $marker)) wp_send_json_error('Marked entry required', 403);
        $feed = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT value FROM {$wpdb->prefix}fluentform_form_meta WHERE form_id=%d AND meta_key='notifications' ORDER BY id LIMIT 1", $form_id)), true);
        $notification = \FluentForm\App\Services\FormBuilder\ShortCodeParser::parse($feed['message'], $entry, json_decode($entry->response, true));
        wp_send_json_success(['source_url' => $entry->source_url, 'notification' => $notification]);
    }
    if (in_array($operation, ['setup', 'reset'], true)) {
        update_post_meta($product, '_wp_page_template', 'default');
        foreach (['product', 'second', 'single'] as $key) {
            update_field('field_p_show_factory', 1, $ids[$key]);
            update_field('field_p_details_body', '<h2>Demo description</h2><p>Rich content for this fixture.</p>', $ids[$key]);
        }
        // Self-contained, explicitly synthetic PDF; no real certificate/claim is seeded.
        if (empty($ids['document']) || !get_post($ids['document'])) {
            $stream = "BT /F1 18 Tf 60 720 Td (SAMPLE - NOT A CERTIFICATE) Tj ET";
            $objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>', "<< /Length " . strlen($stream) . " >>\nstream\n" . $stream . "\nendstream", '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
            $pdf = "%PDF-1.4\n"; $offsets = [0];
            foreach ($objects as $i => $object) { $offsets[] = strlen($pdf); $pdf .= ($i + 1) . " 0 obj\n" . $object . "\nendobj\n"; }
            $xref = strlen($pdf); $pdf .= "xref\n0 6\n0000000000 65535 f \n";
            foreach (array_slice($offsets, 1) as $offset) $pdf .= sprintf("%010d 00000 n \n", $offset);
            $pdf .= "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
            $upload = wp_upload_bits('synthetic-product-document.pdf', null, $pdf);
            if ($upload['error']) wp_send_json_error($upload['error'], 500);
            $ids['document'] = wp_insert_attachment(['post_title' => 'Synthetic document - not a certificate', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit'], $upload['file']);
            if (!$ids['document']) wp_send_json_error('Synthetic attachment failed', 500);
            update_option('starter_product_detail_fixture', $ids);
        }
        update_field('field_p_certificates', [
            ['name' => 'Fixture PDF document', 'description' => 'Synthetic acceptance document, not a certificate.', 'badge' => $ids['images'][0], 'document' => $ids['document']],
            ['name' => 'Fixture image document', 'description' => 'Synthetic image, not certification evidence.', 'badge' => 0, 'document' => $ids['images'][1]],
            ['name' => 'Fixture mark without file', 'description' => 'Label-only acceptance example.', 'badge' => 0, 'document' => 0],
        ], $product);
        update_field('field_p_gallery', $ids['images'], $product);
        update_field('field_p_quick_specs_rows', [
            ['quick_label' => 'Model', 'quick_value' => 'Synthetic fixture model'],
            ['quick_label' => 'Configuration', 'quick_value' => 'Synthetic cab'],
            ['quick_label' => 'Operating weight', 'quick_value' => '2000 kg (fixture)'],
            ['quick_label' => 'Engine power', 'quick_value' => '18.5 kW (fixture)'],
            ['quick_label' => 'Digging depth', 'quick_value' => '2400 mm (fixture)'],
            ['quick_label' => 'Overall width', 'quick_value' => '1100 mm (fixture)'],
            ['quick_label' => 'Incomplete overview', 'quick_value' => ''],
        ], $product);
        set_post_thumbnail($product, $ids['images'][0]);
        update_field('field_p_gallery', [], $ids['single']);
        set_post_thumbnail($ids['single'], $ids['images'][0]);
        update_field('field_p_show_factory', 0, $ids['empty']);
        update_field('field_p_details_body', '', $ids['empty']);
        update_field('field_p_services', [['title' => 'Technical support', 'content' => '<p>Acceptance service details with <strong>rich text</strong>.</p><script>window.unsafeService=1;</script>'], ['title' => 'Documentation available', 'content' => '']], $product);
        update_field('field_p_specifications', [['spec_label' => 'Model', 'spec_value' => 'Acceptance model'], ['spec_label' => 'Incomplete', 'spec_value' => '']], $product);
        update_field('field_p_attribute_tables', [['title' => 'Technical attributes', 'rows' => [['label' => 'Width', 'value' => '1200', 'unit' => 'mm'], ['label' => 'Incomplete', 'value' => '', 'unit' => '']]], ['title' => 'Empty table', 'rows' => []]], $product);
        update_field('field_p_packaging_tables', [['title' => 'Packaging', 'rows' => [['label' => 'Packing method', 'value' => 'Demo crate', 'unit' => '']]]], $product);
        update_field('field_p_lead_times', [['quantity' => '1–5 units', 'time' => '7 days'], ['quantity' => '6–10 units', 'time' => '15 days'], ['quantity' => '>10 units', 'time' => 'To be agreed'], ['quantity' => 'Incomplete', 'time' => '']], $product);
        update_field('field_p_faq_items', [['faq_question' => 'How do I request this demo?', 'faq_answer' => 'Send quantity and delivery requirements.']], $product);
        update_field('field_p_related', [$ids['cross'], $product, $ids['second']], $product);
        update_field('field_f_company_name', 'Demo factory profile', $ids['profile']);
        update_field('field_f_location', 'Illustrative location', $ids['profile']);
        update_field('field_f_intro', 'Shared factory profile used for local acceptance only.', $ids['profile']);
        update_field('field_f_card_image', $ids['images'][1], $ids['profile']);
        update_field('field_f_stat_items', [['label' => '2010', 'value' => 'Illustrative founding year'], ['label' => '120', 'value' => 'Illustrative team size']], $ids['profile']);
        update_field('field_f_card_link', ['url' => home_url('/about/'), 'title' => 'Explore our factory', 'target' => ''], $ids['profile']);
    } elseif ($operation === 'certificates-only') {
        foreach (['field_p_specifications', 'field_p_attribute_tables', 'field_p_packaging_tables', 'field_p_lead_times'] as $field) update_field($field, [], $product);
    } elseif ($operation === 'factory-off') {
        update_field('field_p_show_factory', 0, $product);
    } elseif ($operation === 'factory-clear') {
        foreach (['field_f_card_image', 'field_f_logo', 'field_f_company_name', 'field_f_location', 'field_f_intro', 'field_f_stat_items', 'field_f_card_link'] as $field) update_field($field, '', $ids['profile']);
    } elseif ($operation === 'empty') {
        foreach (['field_p_quick_specs_rows', 'field_p_services', 'field_p_specifications', 'field_p_attribute_tables', 'field_p_packaging_tables', 'field_p_lead_times', 'field_p_certificates', 'field_p_faq_items', 'field_p_details_body'] as $field) update_field($field, '', $product);
        update_field('field_p_show_factory', 0, $product);
    } elseif ($operation === 'youtube') {
        update_field('field_p_details_body', "<h2>YouTube acceptance</h2>\n\nhttps://www.youtube.com/watch?v=aqz-KE-bpKQ\n", $product);
    } elseif ($operation === 'layout') {
        $layout = sanitize_key($_POST['value'] ?? '');
        if (!in_array($layout, ['standard', 'simple'], true)) wp_send_json_error('Unknown product template', 400);
        update_post_meta($product, '_wp_page_template', $layout === 'standard' ? 'default' : 'page-templates/product-' . $layout . '.php');
    } elseif ($operation === 'defaults') {
        delete_field('product_show_factory', $product);
    } elseif ($operation === 'inspect') {
        // Read only.
    } else {
        wp_send_json_error('Unknown fixture operation', 400);
    }
    $GLOBALS['post'] = get_post($product);
    setup_postdata($GLOBALS['post']);
    $data = \Starter\Theme\product_data();
    $urls = [];
    foreach (['product', 'second', 'cross', 'empty', 'single'] as $key) $urls[$key] = get_permalink($ids[$key]);
    $parse = [];
    foreach (['/themes/b2b-starter/inc/page-data.php', '/themes/b2b-starter/inc/components.php', '/themes/b2b-starter/templates/products/standard.php', '/themes/b2b-starter/templates/products/simple.php', '/themes/b2b-starter/page-templates/product-simple.php', '/themes/b2b-starter/inc/template-loader.php', '/themes/b2b-starter/parts/product-reading.php', '/plugins/b2b-starter/starter-model.php'] as $path) {
        token_get_all(file_get_contents(WP_CONTENT_DIR . $path), TOKEN_PARSE); $parse[] = $path;
    }
    wp_send_json_success(['ids' => $ids, 'urls' => $urls, 'data' => $data, 'parse' => $parse, 'legacy' => get_post_field('post_content', $product), 'runtime' => ['wp' => get_bloginfo('version'), 'php' => PHP_VERSION, 'acf' => ACF_VERSION]]);
});
