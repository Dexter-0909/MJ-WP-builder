<?php
/** Disposable loopback fixture only. Never shipped with the Starter or installed on a customer site. */
if (!defined('ABSPATH')) exit;
if (!in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;

add_filter('starter_enable_guide', static fn($enabled) => $enabled || (bool) get_option('starter_editing_enable_guide', false));

add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) {
        echo '<script>window.starterEditingNonce=' . wp_json_encode(wp_create_nonce('starter-editing')) . ';</script>';
    }
});

add_action('wp_ajax_starter_editing', static function (): void {
    check_ajax_referer('starter-editing');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $action = sanitize_key($_POST['operation'] ?? '');
    $ids = get_option('starter_editing_fixture', []);
    if ($action === 'setup') {
        if ($ids) wp_send_json_error('Fixture already exists: inspect it or use another disposable lab.', 409);
        $ids = [];
        foreach (['product' => 'starter_product', 'about' => 'page', 'home' => 'page', 'contact' => 'page', 'landing' => 'page', 'factory' => 'page', 'catalogue' => 'page', 'resources' => 'page', 'industry' => 'starter_industry', 'blog' => 'post', 'guide' => 'starter_guide', 'plain' => 'page'] as $key => $type) {
            $ids[$key] = wp_insert_post(['post_type' => $type, 'post_status' => 'publish', 'post_title' => 'Fixture ' . $key, 'post_name' => 'editor-fixture-' . $key,
                'post_content' => in_array($key, ['home', 'contact', 'catalogue', 'resources'], true) ? '' : '<h2>Legacy ' . $key . ' details</h2><p>Preserved ' . $key . ' content.</p>',
                'post_excerpt' => 'Synthetic acceptance content.'], true);
            if (is_wp_error($ids[$key])) wp_send_json_error($ids[$key]->get_error_message(), 500);
        }
        foreach (['about' => 'about', 'contact' => 'contact', 'landing' => 'landing', 'factory' => 'factory-capability', 'catalogue' => 'product-catalogue', 'resources' => 'resource-center'] as $key => $template) {
            update_post_meta($ids[$key], '_wp_page_template', 'page-templates/' . $template . '.php');
        }
        update_option('show_on_front', 'page');
        update_option('page_on_front', $ids['home']);
        update_option('posts_per_page', 1);
        update_option('blog_public', 0);
        $term = wp_insert_term('Fixture components', 'product_collection', ['slug' => 'editor-fixture-components']);
        if (is_wp_error($term)) wp_send_json_error($term->get_error_message(), 500);
        $ids['term'] = $term['term_id'];
        wp_set_object_terms($ids['product'], [$ids['term']], 'product_collection');
        $ids['second'] = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_title' => 'Fixture second product', 'post_name' => 'editor-fixture-second']);
        wp_set_object_terms($ids['second'], [$ids['term']], 'product_collection');
        update_post_meta($ids['product'], 'spec_table', "Legacy size | 20 mm\nLegacy grade | A");
        update_post_meta($ids['product'], 'quick_specs', 'Legacy quick | 20 mm');
        update_post_meta($ids['product'], 'product_faq', 'Legacy question? | Legacy answer.');
        foreach (['category_key_facts', 'category_features', 'category_selection_guide', 'category_specifications', 'category_use_cases', 'category_process', 'category_faq'] as $name) {
            update_term_meta($ids['term'], $name, 'Legacy ' . $name . ' | Preserved value');
        }
        $ids['profile'] = \Starter\Model\ensure_profile_post();
        update_field('field_f_stats', '3 lines | Production lines', $ids['profile']);
        update_field('field_f_caps', 'Precision assembly | Synthetic capability', $ids['profile']);
        update_field('field_f_process', 'Review | Review drawings', $ids['profile']);
        update_field('field_contact_process', 'Review | Review request', $ids['contact']);
        update_field('field_landing_features', 'Fixture benefit | Fixture description', $ids['landing']);
        $uploads = wp_upload_dir();
        // One-second generated blue video; no external media dependency.
        file_put_contents($uploads['basedir'] . '/fixture.mp4', base64_decode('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'));
        $ids['images'] = [];
        foreach (['Red', 'Blue'] as $index => $color) {
            // Tiny local PNGs test attachment order, loading and captions without external assets.
            $png = base64_decode($index ? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6S1sAAAAASUVORK5CYII=' : 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBApWl9AAAAABJRU5ErkJggg==');
            $upload = wp_upload_bits('editor-fixture-' . $index . '.png', null, $png);
            $id = wp_insert_attachment(['post_mime_type' => 'image/png', 'post_title' => $color . ' fixture', 'post_excerpt' => $index ? 'Second image caption' : '', 'post_status' => 'inherit'], $upload['file']);
            update_post_meta($id, '_wp_attachment_image_alt', $color . ' fixture view');
            $ids['images'][] = $id;
            update_post_meta($ids['product'], 'product_gallery_' . ($index + 1), $id);
        }
        $menu = wp_create_nav_menu('Editor fixture navigation');
        foreach (['home', 'product', 'contact'] as $key) wp_update_nav_menu_item($menu, 0, ['menu-item-object-id' => $ids[$key], 'menu-item-object' => get_post_type($ids[$key]), 'menu-item-type' => 'post_type', 'menu-item-status' => 'publish']);
        set_theme_mod('nav_menu_locations', ['primary' => $menu]);
        update_option('starter_editing_fixture', $ids);
        flush_rewrite_rules();
    } elseif ($action === 'reset' && $ids) {
        foreach (['product_details_body', 'product_gallery', 'product_quick_specs', 'product_specifications', 'product_faq_items'] as $name) delete_field($name, $ids['product']);
        foreach (\Starter\Model\legacy_row_fields() as $name => $legacy) {
            if (str_starts_with($name, 'category_')) delete_field($name, 'product_collection_' . $ids['term']);
        }
        foreach (['category_long_description', 'category_guide_title'] as $name) delete_field($name, 'product_collection_' . $ids['term']);
        foreach (['factory_stat_items', 'factory_capability_items', 'factory_process_items'] as $name) delete_field($name, $ids['profile']);
        update_field('field_f_stats', '3 lines | Production lines', $ids['profile']);
        update_field('field_f_caps', 'Precision assembly | Synthetic capability', $ids['profile']);
        update_field('field_f_process', 'Review | Review drawings', $ids['profile']);
        foreach (['about' => 'about_story', 'landing' => 'landing_body', 'factory' => 'factory_body', 'industry' => 'industry_body'] as $key => $name) delete_field($name, $ids[$key]);
    } elseif ($action === 'seed' && $ids) {
        // Mount the newly initialized project's seed.php at /artifacts/seed.php before this check.
        if (!is_file('/artifacts/seed.php')) wp_send_json_error('Missing mounted seed.php', 400);
        $seed_data = [
            'terms' => [['slug' => 'editor-seed-category', 'name' => 'Seed category', 'acf' => ['category_specifications' => 'Legacy voltage | 24 V', 'category_spec_items' => [['label' => 'Voltage', 'value' => '48 V']], 'category_selection_guide' => 'Choose | By application']]],
            'products' => [['slug' => 'editor-seed-product', 'title' => 'Seed product', 'content' => '<h2>Seed detail</h2>', 'terms' => ['editor-seed-category'], 'acf' => ['quick_specs' => 'Voltage | 48 V', 'product_specifications' => [['spec_label' => 'Size', 'spec_value' => '30 mm']]]]],
            'industries' => [['slug' => 'editor-seed-industry', 'title' => 'Seed industry', 'content' => '<h2>Seed solution</h2>', 'acf' => ['challenge' => 'Seed challenge']]],
            'pages' => [],
            'global_options' => ['factory_capabilities' => 'Seed capability | Seed proof', 'factory_process_items' => [['label' => 'Inspect', 'value' => 'Seed inspection']]],
        ];
        foreach (['home', 'about', 'contact', 'news'] as $key) $seed_data['pages'][$key] = ['slug' => 'editor-seed-' . $key, 'title' => 'Seed ' . $key, 'content' => $key === 'about' ? '<p>Seed about story</p>' : '', 'acf' => $key === 'contact' ? ['contact_process_items' => [['label' => 'Reply', 'value' => 'Seed reply']]] : []];
        file_put_contents('/artifacts/seed-data.json', wp_json_encode($seed_data));
        file_put_contents('/artifacts/seed-media.json', '{}');
        global $args;
        $args = ['/artifacts/seed-media.json', '/artifacts/seed-data.json', 'false'];
        ob_start();
        require '/artifacts/seed.php';
        $seed_output = json_decode(ob_get_clean(), true);
        $product = get_page_by_path('editor-seed-product', OBJECT, 'starter_product');
        $industry = get_page_by_path('editor-seed-industry', OBJECT, 'starter_industry');
        $contact = get_page_by_path('editor-seed-contact', OBJECT, 'page');
        $term = get_term_by('slug', 'editor-seed-category', 'product_collection');
        $checks = [
            'completed' => ($seed_output['result'] ?? '') === 'ok',
            'product_body_owner' => $product->post_content === '' && str_contains((string) get_field('product_details_body', $product->ID), 'Seed detail'),
            'industry_body_owner' => $industry->post_content === '' && str_contains((string) get_field('industry_body', $industry->ID), 'Seed solution'),
            'product_array' => get_field('product_specifications', $product->ID)[0]['spec_value'] === '30 mm',
            'category_array_wins' => get_field('category_spec_items', 'product_collection_' . $term->term_id)[0]['value'] === '48 V',
            'category_legacy_converted' => get_field('category_selection_items', 'product_collection_' . $term->term_id)[0]['label'] === 'Choose',
            'contact_array' => get_field('contact_process_items', $contact->ID)[0]['label'] === 'Reply',
            'factory_legacy_converted' => get_field('factory_capability_items', $ids['profile'])[0]['label'] === 'Seed capability',
            'factory_array' => get_field('factory_process_items', $ids['profile'])[0]['value'] === 'Seed inspection',
        ];
        update_option('page_on_front', $ids['home']);
        wp_send_json_success(['checks' => $checks]);
    } elseif ($action === 'migration-contract' && $ids) {
        $product = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'draft', 'post_title' => 'Migration contract']);
        $profile = wp_insert_post(['post_type' => 'starter_profile', 'post_status' => 'draft', 'post_title' => 'Migration profile contract']);
        $previous_profile = get_option('starter_profile_post_id');
        $previous_marker = get_option('starter_profile_migrated');
        $previous_legacy = get_option('options_factory_intro', null);
        $previous_legacy_key = get_option('_options_factory_intro', null);
        try {
            update_post_meta($product, 'product_template', 'technical');
            update_post_meta($product, '_wp_page_template', 'default');
            \Starter\Theme\migrate_product_template_choices();
            $checks['explicit_default_preserved'] = get_post_meta($product, '_wp_page_template', true) === 'default';
            $checks['legacy_choice_archived'] = get_post_meta($product, '_starter_legacy_product_template', true) === 'technical';
            update_option('starter_profile_post_id', $profile);
            delete_option('starter_profile_migrated');
            update_field('factory_intro', 'Legacy migration contract', 'option');
            update_field('factory_intro', '', $profile);
            \Starter\Model\ensure_profile_post();
            $checks['saved_empty_preserved'] = get_field('factory_intro', $profile) === '';
        } finally {
            update_option('starter_profile_post_id', $previous_profile);
            if ($previous_marker === false) delete_option('starter_profile_migrated'); else update_option('starter_profile_migrated', $previous_marker);
            if ($previous_legacy === null) delete_option('options_factory_intro'); else update_option('options_factory_intro', $previous_legacy);
            if ($previous_legacy_key === null) delete_option('_options_factory_intro'); else update_option('_options_factory_intro', $previous_legacy_key);
            wp_delete_post($product, true);
            wp_delete_post($profile, true);
        }
        wp_send_json_success($checks);
    } elseif ($action === 'field-contract') {
        $probe = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'draft', 'post_title' => 'Field contract probe']);
        update_post_meta($probe, 'quick_specs', 'Legacy dimension | 32 mm');
        $checks = [];
        set_error_handler(static function ($severity, $message, $file, $line) {
            if ($severity === E_WARNING || $severity === E_NOTICE) throw new ErrorException($message, 0, $severity, $file, $line);
            return false;
        });
        try {
            $checks['unresolved_definition'] = apply_filters('acf/load_value/name=product_quick_specs', null, $probe, ['name' => 'product_quick_specs']) === null;
            update_field('field_p_quick_specs_rows', [['quick_label' => 'New dimension', 'quick_value' => '48 mm']], $probe);
            $rows = get_field('product_quick_specs', $probe);
            $checks['first_save'] = $rows[0]['quick_value'] === '48 mm';
            update_field('field_p_quick_specs_rows', [], $probe);
            $checks['clear_stays_empty'] = !get_field('product_quick_specs', $probe);
        } finally {
            restore_error_handler();
            wp_delete_post($probe, true);
        }
        wp_send_json_success(['checks' => $checks]);
    } elseif ($action === 'guide-enable') {
        update_option('starter_editing_enable_guide', ($_POST['enabled'] ?? '') === '1');
    } elseif ($action === 'layout') {
        $kind = sanitize_key($_POST['kind'] ?? '');
        $value = sanitize_key($_POST['value'] ?? '');
        $choices = ['product' => ['standard', 'technical', 'project', 'compact'], 'home' => ['corporate', 'product-led', 'conversion', 'industrial']];
        if (!isset($choices[$kind]) || !in_array($value, $choices[$kind], true)) wp_send_json_error('Unknown layout', 400);
        if ($kind === 'product') {
            $template = $value === 'standard' ? 'default' : 'page-templates/product-' . $value . '.php';
            update_post_meta($ids['product'], '_wp_page_template', $template);
            if (get_post_meta($ids['product'], '_wp_page_template', true) !== $template) wp_send_json_error('Native assignment failed', 500);
        } else {
            update_field('field_home_template', $value, $ids[$kind]);
        }
    } elseif ($action !== 'inspect') {
        wp_send_json_error('Unknown operation', 400);
    }
    $urls = [];
    foreach ($ids as $key => $id) if (is_int($id) && !in_array($key, ['term', 'profile'], true)) $urls[$key] = get_permalink($id);
    if (!empty($ids['term'])) $urls['term'] = get_term_link($ids['term'], 'product_collection');
    $fields = [];
    foreach (['product_details_body', 'product_specifications', 'product_gallery'] as $name) $fields[$name] = get_field($name, $ids['product']);
    $fields['category_spec_items'] = get_field('category_spec_items', 'product_collection_' . $ids['term']);
    $fields['category_long_description'] = get_field('category_long_description', 'product_collection_' . $ids['term']);
    wp_send_json_success(['ids' => $ids, 'urls' => $urls, 'fields' => $fields, 'legacyProductBody' => get_post_field('post_content', $ids['product']), 'imageUrls' => array_map('wp_get_attachment_url', $ids['images']), 'wordpress' => get_bloginfo('version'), 'php' => PHP_VERSION, 'acf' => ACF_VERSION]);
});
