<?php
/** Owned loopback-only fixtures for native category count and listing switch acceptance. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['localhost', '127.0.0.1'], true)) return;
add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) echo '<script>window.categoryListNonce=' . wp_json_encode(wp_create_nonce('category-list-qa')) . ';window.categoryMediaNonce=' . wp_json_encode(wp_create_nonce('wp_rest')) . ';</script>';
});
add_action('wp_ajax_category_list_qa', static function (): void {
    check_ajax_referer('category-list-qa');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $op = sanitize_key($_POST['operation'] ?? 'inspect');
    $ids = get_option('category_list_qa_fixture', []);
    if ($op === 'setup' && !$ids) {
        $counts = [0, 1, 2, 3, 4, max(13, (int) get_option('posts_per_page') + 1)];
        $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'meta_query' => [['key' => '_wp_attached_file', 'value' => 'demo-cab-excavator', 'compare' => 'LIKE']], 'fields' => 'ids']);
        if (!$images) $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'fields' => 'ids']);
        $ids = ['terms' => [], 'products' => [], 'image' => (int) ($images[0] ?? 0)];
        foreach ($counts as $count) {
            $slug = 'category-list-qa-' . $count;
            if (get_term_by('slug', $slug, 'product_collection')) wp_send_json_error('Unowned existing term', 409);
            $term = wp_insert_term('Category list QA ' . $count, 'product_collection', ['slug' => $slug]);
            if (is_wp_error($term)) wp_send_json_error($term->get_error_message(), 409);
            $id = $term['term_id']; $ids['terms'][(string) $count] = $id;
            update_term_meta($id, '_category_list_qa', 1);
            update_field('field_tc_intro', 'A synthetic category listing acceptance fixture.', 'product_collection_' . $id);
            update_field('field_tc_hero_image', $ids['image'], 'product_collection_' . $id);
            update_field('field_tc_long_description', '<p>Editable guide retained when the product listing is disabled.</p>', 'product_collection_' . $id);
            update_field('field_tc_content_sections', [['title' => 'Editorial content remains', 'content_source' => 'custom', 'body' => '<p>Category content without the automatic listing.</p>', 'image_position' => 'auto']], 'product_collection_' . $id);
            update_option('category_list_qa_fixture', $ids, false);
        }
        for ($n = 1; $n <= max($counts); $n++) {
            $id = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_title' => 'Category list QA product ' . $n, 'post_name' => 'category-list-qa-product-' . $n, 'post_excerpt' => 'Synthetic configuration for list layout acceptance.']);
            update_post_meta($id, '_category_list_qa', 1);
            if ($ids['image']) set_post_thumbnail($id, $ids['image']);
            update_field('field_p_quick_specs_rows', [['quick_label' => 'Class', 'quick_value' => 'Demo class'], ['quick_label' => 'Configuration', 'quick_value' => 'QA setup']], $id);
            wp_set_object_terms($id, array_values(array_filter($ids['terms'], static function ($term_id, $count) use ($n): bool { return (int) $count >= $n; }, ARRAY_FILTER_USE_BOTH)), 'product_collection');
            $ids['products'][] = $id; update_option('category_list_qa_fixture', $ids, false);
        }
    }
    if (!$ids) wp_send_json_error('Fixture missing', 409);
    foreach ($ids['terms'] as $id) if (!get_term_meta($id, '_category_list_qa', true)) wp_send_json_error('Term owner mismatch', 409);
    foreach ($ids['products'] as $id) if (!get_post_meta($id, '_category_list_qa', true)) wp_send_json_error('Product owner mismatch', 409);
    if ($op === 'cleanup') {
        foreach ($ids['products'] as $id) wp_delete_post($id, true);
        foreach ($ids['terms'] as $id) wp_delete_term($id, 'product_collection');
        delete_option('category_list_qa_fixture'); wp_send_json_success(['cleaned' => true]);
    }
    $urls = []; foreach ($ids['terms'] as $count => $id) $urls[$count] = get_term_link($id, 'product_collection');
    $parse = []; foreach ([get_template_directory() . '/inc/page-data.php', get_template_directory() . '/templates/categories/standard.php', (new ReflectionFunction('Starter\\Model\\register_model'))->getFileName()] as $file) if (is_file($file)) { token_get_all(file_get_contents($file), TOKEN_PARSE); $parse[] = $file; }
    wp_send_json_success(['ids' => $ids, 'urls' => $urls, 'per_page' => (int) get_option('posts_per_page'), 'parse' => $parse, 'environment' => ['wordpress' => get_bloginfo('version'), 'php' => PHP_VERSION]]);
});
