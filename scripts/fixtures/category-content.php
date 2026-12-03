<?php
/** Owned local fixtures for category content/publishing; never imported into a customer seed. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) echo '<script>window.categoryContentTestNonce=' . wp_json_encode(wp_create_nonce('category-content-test')) . ';</script>';
});
add_action('wp_ajax_category_content_test', static function (): void {
    check_ajax_referer('category-content-test');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $op = sanitize_key($_POST['operation'] ?? 'inspect');
    $owned = get_option('category_content_test_owned', []);
    if ($op === 'setup' && !$owned) {
        $owned = ['terms' => [], 'pages' => [], 'products' => [], 'hashes' => []];
        update_option('category_content_test_owned', $owned, false);
        $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'fields' => 'ids']);
        foreach ([0, 1, 2, 3, 4, max(13, (int) get_option('posts_per_page') + 1)] as $count) {
            $slug = 'category-content-test-' . $count;
            if (get_term_by('slug', $slug, 'product_collection') || get_page_by_path($slug, OBJECT, 'starter_category')) wp_send_json_error('Unowned existing fixture', 409);
            $created = wp_insert_term('Category content test ' . $count, 'product_collection', ['slug' => $slug]);
            if (is_wp_error($created)) wp_send_json_error($created->get_error_message(), 409);
            $term = (int) $created['term_id']; $owned['terms'][$count] = $term;
            update_term_meta($term, '_category_content_test', 1);
            update_field('field_tc_intro', 'Original saved category introduction.', 'product_collection_' . $term);
            update_field('field_tc_hero_image', (int) ($images[0] ?? 0), 'product_collection_' . $term);
            update_field('field_tc_show_products', 1, 'product_collection_' . $term);
            update_field('field_tc_long_description', '<h3>Complete buying guide</h3><p>Original complete guide.</p>', 'product_collection_' . $term);
            update_field('field_tc_content_sections', [['title' => 'Saved module', 'content_source' => 'custom', 'media_type' => 'image', 'image' => (int) ($images[0] ?? 0), 'body' => '<p>Saved module body.</p>', 'image_position' => 'left']], 'product_collection_' . $term);
            update_field('field_tc_attribute_tables', [['title' => 'Saved table', 'rows' => [['label' => 'Zero', 'value' => '0', 'unit' => 'mm']]]], 'product_collection_' . $term);
            if ($count === 0) update_term_meta($term, 'category_template', 'editorial');
            $owned['hashes'][$count] = hash('sha256', serialize(get_term_meta($term)));
            $page = \Starter\Model\migrate_category_page($term);
            $owned['pages'][$count] = $page;
            update_post_meta($page, '_category_content_test', 1);
            if ($count <= 2) {
                $retired = ['catalogue', 'conversion', 'editorial'][$count];
                update_post_meta($page, '_wp_page_template', 'page-templates/category-' . $retired . '.php');
                \Starter\Model\migrate_category_page($term);
            }
            for ($i = 0; $i < $count; $i++) {
                $id = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_title' => 'Category content test model ' . $count . '-' . $i]);
                $owned['products'][] = $id; update_post_meta($id, '_category_content_test', 1);
                wp_set_object_terms($id, [$term], 'product_collection');
                if ($images) set_post_thumbnail($id, $images[0]);
                update_field('field_p_quick_specs_rows', [['quick_label' => 'Class', 'quick_value' => 'Test class'], ['quick_label' => 'Configuration', 'quick_value' => 'Test setup']], $id);
            }
            update_option('category_content_test_owned', $owned, false);
        }
        // Parent membership is classification hierarchy, never the content page's post_parent.
            $parent = wp_insert_term('Category content test parent', 'product_collection', ['slug' => 'category-content-test-parent']);
        if (is_wp_error($parent)) wp_send_json_error($parent->get_error_message(), 409);
        $owned['parent_term'] = (int) $parent['term_id'];
        update_term_meta($owned['parent_term'], '_category_content_test', 1);
        wp_update_term($owned['terms'][3], 'product_collection', ['parent' => $owned['parent_term']]);
        $owned['parent_page'] = \Starter\Model\migrate_category_page($owned['parent_term']);
        update_post_meta($owned['parent_page'], '_category_content_test', 1);
        update_option('category_content_test_owned', $owned, false);
        flush_rewrite_rules();
    }
    if (!$owned) wp_send_json_error('Run setup first', 409);
    if ($op === 'cleanup') {
        foreach (array_merge($owned['pages'], [$owned['parent_page'] ?? 0]) as $id) if (get_post_meta($id, '_category_content_test', true)) wp_delete_post($id, true);
        foreach ($owned['products'] as $id) if (get_post_meta($id, '_category_content_test', true)) wp_delete_post($id, true);
        foreach (array_merge($owned['terms'], [$owned['parent_term'] ?? 0]) as $id) if (get_term_meta($id, '_category_content_test', true)) wp_delete_term($id, 'product_collection');
        delete_option('category_content_test_owned'); wp_send_json_success(['cleaned' => true]);
    }
    $result = ['owned' => $owned, 'pages' => [], 'parent_url' => !empty($owned['parent_page']) ? get_permalink($owned['parent_page']) : get_permalink($owned['pages'][0])];
    foreach ($owned['pages'] as $count => $id) {
        $term = $owned['terms'][$count];
        $result['pages'][$count] = ['id' => $id, 'url' => get_permalink($id), 'status' => get_post_status($id), 'template' => get_page_template_slug($id), 'template_options' => get_page_templates(get_post($id)), 'retired_assignment' => get_post_meta($id, '_starter_retired_category_template', true), 'intro' => get_field('category_intro', $id), 'show_products' => get_field('category_show_products', $id), 'guide' => get_field('category_long_description', $id), 'modules' => get_field('category_content_sections', $id), 'tables' => get_field('category_attribute_tables', $id), 'term_unchanged' => $owned['hashes'][$count] === hash('sha256', serialize(get_term_meta($term))), 'idempotent' => $id === \Starter\Model\migrate_category_page($term), 'revisions' => count(wp_get_post_revisions($id))];
    }
    wp_send_json_success($result);
});
