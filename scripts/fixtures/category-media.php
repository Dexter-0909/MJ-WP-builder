<?php
/** Loopback-only owned category media records. Never updates the populated category. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_footer', static function (): void {
    if (current_user_can('manage_options')) echo '<script>window.categoryMediaQaNonce=' . wp_json_encode(wp_create_nonce('category-media-qa')) . ';</script>';
});
add_action('wp_ajax_category_media_qa', static function (): void {
    check_ajax_referer('category-media-qa');
    if (!current_user_can('manage_options')) wp_send_json_error('Administrator required', 403);
    $op = sanitize_key($_POST['operation'] ?? 'inspect');
    $ids = get_option('category_media_qa_fixture', []);
    if ($op === 'setup' && !$ids) {
        if (get_term_by('slug', 'category-media-qa', 'product_collection')) wp_send_json_error('Unowned existing term', 409);
        $term = wp_insert_term('Category media QA', 'product_collection', ['slug' => 'category-media-qa']);
        if (is_wp_error($term)) wp_send_json_error($term->get_error_message(), 409);
        $ids = ['term' => (int) $term['term_id'], 'media' => []];
        update_term_meta($ids['term'], '_category_media_qa', 1);
        update_option('category_media_qa_fixture', $ids, false);
        update_field('field_tc_show_products', 0, 'product_collection_' . $ids['term']);
    }
    if (!$ids || !get_term_meta($ids['term'], '_category_media_qa', true)) wp_send_json_error('Owned fixture required', 409);
    foreach ($ids['media'] as $id) if (!get_post_meta($id, '_category_media_qa', true)) wp_send_json_error('Media ownership mismatch', 409);
    if ($op === 'upload') {
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
        $id = media_handle_upload('video', 0);
        if (is_wp_error($id)) wp_send_json_error($id->get_error_message(), 400);
        update_post_meta($id, '_category_media_qa', 1);
        $ids['media'][] = (int) $id;
        update_option('category_media_qa_fixture', $ids, false);
        wp_send_json_success(['video' => (int) $id, 'url' => wp_get_attachment_url($id), 'mime' => get_post_mime_type($id)]);
    }
    if ($op === 'cleanup') {
        foreach ($ids['media'] as $id) wp_delete_attachment($id, true);
        wp_delete_term($ids['term'], 'product_collection');
        delete_option('category_media_qa_fixture');
        wp_send_json_success(['cleaned' => true]);
    }
    $object = 'product_collection_' . $ids['term'];
    $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'fields' => 'ids', 'meta_query' => [['key' => '_wp_attached_file', 'value' => 'demo-2ton-hero-wide', 'compare' => 'LIKE']]]);
    if (!$images) $images = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 1, 'fields' => 'ids']);
    $image = (int) ($images[0] ?? 0);
    if ($op === 'mixed') {
        $video = (int) ($ids['media'][0] ?? 0);
        if (!$video) wp_send_json_error('Upload owned video first', 409);
        update_field('field_tc_content_sections', [
            ['title' => 'QA image module', 'image' => $image, 'body' => '<p>Existing image and text.</p>', 'image_position' => 'left'],
            ['title' => 'QA video left', 'media_type' => 'video', 'video' => $video, 'video_poster' => $image, 'image' => $image, 'body' => '<p>Video beside text.</p>', 'image_position' => 'left'],
            ['title' => 'QA video right', 'media_type' => 'video', 'video' => $video, 'body' => '<p>Right video content.</p>', 'image_position' => 'right'],
            ['title' => 'QA invalid video', 'media_type' => 'video', 'video' => $image, 'image' => $image, 'body' => '<p>&nbsp;</p>', 'image_position' => 'auto'],
            ['title' => 'QA video without file', 'media_type' => 'video', 'video' => 0, 'image' => $image, 'body' => '<p>Full width copy.</p>', 'image_position' => 'auto'],
            ['title' => 'QA video only', 'media_type' => 'video', 'video' => $video, 'body' => '', 'image_position' => 'auto'],
            ['title' => 'QA non attachment', 'media_type' => 'video', 'video' => 99999999, 'body' => ''],
        ], $object);
    }
    if ($op === 'empty') update_field('field_tc_content_sections', [], $object);
    $reflection = new ReflectionFunction('Starter\\Model\\register_model');
    $plugin = $reflection->getFileName();
    $theme = get_template_directory();
    $parse = [];
    foreach ([$plugin, $theme . '/inc/page-data.php', $theme . '/inc/components.php'] as $file) {
        try { token_get_all(file_get_contents($file), TOKEN_PARSE); $parse[] = basename($file); }
        catch (ParseError $e) { wp_send_json_error($e->getMessage(), 500); }
    }
    $data = \Starter\Theme\category_content_sections($ids['term']);
    wp_send_json_success(['term' => $ids['term'], 'url' => get_term_link($ids['term'], 'product_collection'), 'image' => $image, 'raw' => get_field('field_tc_content_sections', $object), 'data' => $data, 'parse' => $parse, 'environment' => ['wordpress' => get_bloginfo('version'), 'php' => PHP_VERSION]]);
});
