<?php
/** Scoped category acceptance on retained loopback WordPress. Creates only owned QA records. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) echo '<script>window.starterCategoryNonce=' . wp_json_encode(wp_create_nonce('starter-category-qa')) . ';</script>';
});
add_action('wp_ajax_starter_category_qa', static function (): void {
    check_ajax_referer('starter-category-qa');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $operation = sanitize_key($_POST['operation'] ?? 'inspect');
    $ids = get_option('starter_category_qa_fixture', []);
    if ($operation === 'setup' && !$ids) {
        foreach (['parent', 'term', 'empty'] as $key) {
            $slug = 'category-layout-qa-' . $key;
            if (get_term_by('slug', $slug, 'product_collection')) wp_send_json_error('Existing unowned QA term', 409);
            $created = wp_insert_term('Category layout QA ' . $key, 'product_collection', ['slug' => $slug, 'parent' => $key === 'term' ? $ids['parent'] : 0, 'description' => 'Legacy category description']);
            if (is_wp_error($created)) wp_send_json_error($created->get_error_message(), 409);
            $ids[$key] = $created['term_id'];
            update_term_meta($ids[$key], '_starter_category_qa', 1);
        }
        $ids['products'] = [];
        // Enough products to prove pagination without changing the global option.
        $count = min(100, max(13, (int) get_option('posts_per_page') + 1));
        $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'fields' => 'ids']);
        $ids['image'] = (int) ($images[0] ?? 0);
        foreach (range(1, $count) as $index) {
            $id = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_title' => 'Category QA product ' . $index, 'post_name' => 'category-layout-qa-product-' . $index, 'post_excerpt' => 'Synthetic acceptance product.']);
            $ids['products'][] = $id;
            update_post_meta($id, '_starter_category_qa', 1);
            wp_set_object_terms($id, [$ids['term']], 'product_collection');
            if ($ids['image']) set_post_thumbnail($id, $ids['image']);
            update_field('field_p_quick_specs_rows', [['quick_label' => 'QA weight', 'quick_value' => '0'], ['quick_label' => 'QA class', 'quick_value' => 'Test range'], ['quick_label' => 'Incomplete', 'quick_value' => '']], $id);
            if ($index === 1) {
                update_post_meta($id, '_wp_page_template', 'page-templates/product-simple.php');
                update_field('field_p_details_body', '<p>QA Simple product description.</p>', $id);
            }
        }
        update_option('starter_category_qa_fixture', $ids, false);
    }
    if (!$ids) wp_send_json_error('Create the scoped fixture first', 409);
    foreach (['parent', 'term', 'empty'] as $key) if (!get_term_meta($ids[$key], '_starter_category_qa', true)) wp_send_json_error('Term ownership mismatch', 409);
    foreach ($ids['products'] as $id) if (!get_post_meta($id, '_starter_category_qa', true)) wp_send_json_error('Product ownership mismatch', 409);
    $object = 'product_collection_' . $ids['term'];
    if ($operation === 'seed-import') {
        require_once __DIR__ . '/category-seed-functions.php';
        starter_import_acf([
            'category_content_sections' => [['title' => 'Imported module', 'content_source' => 'custom', 'image' => $ids['image'], 'body' => '<p>Imported rich module.</p>', 'image_position' => 'right', 'link' => ['url' => '#product-inquiry', 'title' => 'Discuss import', 'target' => '']]],
            'category_spec_items' => 'Imported class|0',
        ], $object);
        $rows = get_field('category_content_sections', $object);
        $specs = get_field('category_spec_items', $object);
        $product = $ids['products'][0];
        starter_import_acf(['product_attribute_tables' => [['title' => 'Imported nested table', 'rows' => [['label' => 'Nested zero', 'value' => '0']]]]], $product);
        $tables = get_field('product_attribute_tables', $product);
        $valid = count($rows) === 1 && $rows[0]['image_position'] === 'right' && (int) $rows[0]['image'] === $ids['image']
            && str_contains($rows[0]['body'], 'Imported rich module') && $rows[0]['link']['title'] === 'Discuss import'
            && $specs[0]['value'] === '0' && $tables[0]['title'] === 'Imported nested table' && $tables[0]['rows'][0]['value'] === '0';
        starter_import_acf(['category_content_sections' => []], $object);
        $cleared = get_field('category_content_sections', $object);
        update_field('field_p_attribute_tables', [], $product);
        wp_send_json_success(['structured_import' => $valid, 'explicit_clear' => !$cleared]);
    }
    if ($operation === 'setup') {
        $url = wp_get_attachment_image_url($ids['image'], 'large');
        update_field('field_tc_intro', 'A scoped category layout acceptance example.', $object);
        update_field('field_tc_hero_image', $ids['image'], $object);
        update_field('field_tc_content_sections', [
            ['title' => 'QA features', 'content_source' => 'custom', 'image' => $ids['image'], 'body' => '<p>Saved <strong>rich content</strong>.</p><script>window.untrusted=1;</script>', 'image_position' => 'auto'],
            ['title' => 'Incomplete title only', 'body' => '<p>&nbsp;</p>'],
            ['title' => 'QA applications', 'content_source' => 'custom', 'image' => $ids['image'], 'body' => '<p>Selection content.</p>', 'image_position' => 'auto'],
            ['title' => 'QA factory', 'content_source' => 'shared_factory', 'image_position' => 'auto'],
            ['title' => 'QA text only', 'content_source' => 'custom', 'body' => '<p>Full width text without an image.</p>', 'image_position' => 'auto'],
        ], $object);
        update_field('field_tc_attribute_tables', [
            ['title' => 'QA site measurements', 'rows' => [['label' => 'Clearance', 'value' => '0', 'unit' => 'mm'], ['label' => 'Incomplete', 'value' => '']]],
            ['title' => 'Incomplete named table', 'rows' => []],
        ], $object);
        update_field('field_tc_long_description', '<h3>QA full buying guide</h3><p>Expanded editorial content.</p><img src="' . esc_url($url) . '" alt="Guide image"><video controls></video>', $object);
        update_field('field_tc_spec_items', [['label' => 'QA zero', 'value' => '0'], ['label' => 'Incomplete', 'value' => '']], $object);
        update_field('field_tc_faq_items', [['question' => 'QA question?', 'answer' => 'QA answer.'], ['question' => 'Incomplete FAQ', 'answer' => '']], $object);
    }
    if ($operation === 'empty') {
        foreach (['field_tc_intro', 'field_tc_hero_image', 'field_tc_long_description', 'field_tc_attribute_tables'] as $key) update_field($key, '', $object);
        foreach (['field_tc_content_sections', 'field_tc_spec_items', 'field_tc_faq_items'] as $key) update_field($key, [], $object);
        update_term_meta($ids['term'], 'category_specifications', 'Legacy row | Must stay hidden');
    }
    if ($operation === 'cleanup') {
        foreach ($ids['products'] as $id) wp_delete_post($id, true);
        foreach (['term', 'empty', 'parent'] as $key) wp_delete_term($ids[$key], 'product_collection');
        delete_option('starter_category_qa_fixture');
        wp_send_json_success(['cleaned' => true]);
    }
    $parse = [];
    foreach (['inc/page-data.php', 'inc/components.php', 'parts/card.php', 'templates/categories/standard.php'] as $file) {
        token_get_all(file_get_contents(get_template_directory() . '/' . $file), TOKEN_PARSE);
        $parse[] = $file;
    }
    $profile = \Starter\Model\profile_post_id();
    wp_send_json_success(['ids' => $ids, 'parse' => $parse, 'url' => get_term_link($ids['term'], 'product_collection'), 'empty_url' => get_term_link($ids['empty'], 'product_collection'), 'parent_url' => get_term_link($ids['parent'], 'product_collection'), 'product_url' => get_permalink($ids['products'][0]), 'data' => \Starter\Theme\product_category_data(get_term($ids['term'])), 'profile_hash' => hash('sha256', wp_json_encode(get_post_meta($profile)))]);
});
