<?php
/** Owned loopback About regression. Install temporarily; never ship as a customer plugin. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_menu', static function (): void {
    add_management_page('About modules QA', 'About modules QA', 'manage_options', 'about-modules-qa', static function (): void {
        echo '<div class="wrap"><h1>About modules QA</h1><div id="about-modules-qa" data-nonce="' . esc_attr(wp_create_nonce('about-modules-qa')) . '"></div></div>';
    });
});
add_action('wp_ajax_about_modules_qa', static function (): void {
    check_ajax_referer('about-modules-qa', 'nonce');
    if (!current_user_can('manage_options')) wp_send_json_error(['message' => 'Administrator required'], 403);
    $op = sanitize_key($_POST['operation'] ?? '');
    $marked = get_posts(['post_type' => 'page', 'post_status' => 'any', 'meta_key' => '_about_modules_qa_1002', 'meta_value' => 'owned', 'numberposts' => 1]);
    $id = $marked ? (int) $marked[0]->ID : 0;
    if ($op === 'inspect') {
        $about = get_page_by_path('about');
        if (!$about) wp_send_json_error(['message' => 'About page unavailable']);
        wp_send_json_success(['id' => $about->ID, 'post' => get_post($about->ID, ARRAY_A), 'meta' => get_post_meta($about->ID), 'acf' => get_fields($about->ID), 'php' => PHP_VERSION, 'wordpress' => get_bloginfo('version')]);
    }
    if ($op === 'cleanup') {
        if ($id && get_post_meta($id, '_about_modules_qa_1002', true) === 'owned') wp_trash_post($id);
        wp_send_json_success(['trashed' => $id]);
    }
    if ($op !== 'check') wp_send_json_error(['message' => 'Unknown operation'], 400);
    if (!$id) {
        $created = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Owned About modules QA', 'post_name' => 'about-modules-qa-1002', 'post_content' => '<p>Legacy introduction retained for QA.</p>'], true);
        if (is_wp_error($created)) wp_send_json_error(['message' => $created->get_error_message()]);
        $id = (int) $created;
        update_post_meta($id, '_about_modules_qa_1002', 'owned');
        update_post_meta($id, '_wp_page_template', 'page-templates/about.php');
    }
    $checks = [];
    $check = static function (string $name, bool $pass) use (&$checks): void { $checks[] = ['name' => $name, 'pass' => $pass]; };
    $pictures = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'post_status' => 'inherit', 'numberposts' => 6, 'orderby' => 'ID', 'order' => 'ASC', 'fields' => 'ids']);
    if (count($pictures) < 6) wp_send_json_error(['message' => 'Six installed image attachments required']);
    $first = (int) $pictures[0]; $second = (int) $pictures[1]; $third = (int) $pictures[2];
    $group = acf_get_field_group('group_about_content');
    $fields = acf_get_fields($group);
    $check('one complete About template group', count(array_filter(acf_get_field_groups(), static fn ($g) => $g['key'] === 'group_about_content')) === 1);
    $check('native template location', ($group['location'][0][0]['param'] ?? '') === 'page_template' && ($group['location'][0][0]['value'] ?? '') === 'page-templates/about.php');
    $check('four ordered task tabs', array_values(array_map(static fn ($f) => $f['label'], array_filter($fields, static fn ($f) => $f['type'] === 'tab'))) === ['Company introduction', 'Media & text modules', 'Company gallery', 'FAQ']);
    $check('existing Gallery identity/type retained', acf_get_field('field_about_gallery')['name'] === 'about_gallery' && acf_get_field('field_about_gallery')['type'] === 'gallery');
    $original = $GLOBALS['post'] ?? null;
    $GLOBALS['post'] = get_post($id);
    try {
        update_field('field_about_content_sections', [], $id); update_field('field_about_gallery', [], $id); update_field('field_about_faq_items', [], $id);
        $check('empty modules omitted', Starter\Theme\about_content_sections($id) === []);
        $check('empty photos omitted', Starter\Theme\about_gallery_images($id) === []);
        $check('empty FAQ omitted', Starter\Theme\about_faq_rows($id) === []);
        ob_start(); Starter\Theme\component_about_gallery(['images' => [], 'title' => 'Empty gallery title']); $empty = ob_get_clean();
        $check('empty Gallery has no heading wrapper', $empty === '');
        update_field('field_about_content_sections', [['title' => 'Title only', 'image' => 0, 'body' => '<p>&nbsp;</p>'], ['title' => '', 'image' => $first, 'body' => '']], $id);
        $check('partial modules filtered', Starter\Theme\about_content_sections($id) === []);
        update_field('field_about_content_sections', [['title' => 'First', 'image' => $first, 'body' => '<p>One valid row.</p>', 'image_position' => 'auto']], $id);
        $one = Starter\Theme\about_content_sections($id);
        $check('one valid module visible on left', count($one) === 1 && $one[0]['position'] === 'left' && $one[0]['image'] === $first);
        update_field('field_about_content_sections', [['title' => 'Skipped', 'image' => 0, 'body' => ''], ['title' => 'Second', 'image' => $second, 'body' => 'Text', 'image_position' => 'auto'], ['title' => 'First', 'image' => $first, 'body' => 'Text', 'image_position' => 'auto']], $id);
        $rows = Starter\Theme\about_content_sections($id);
        $check('valid rows preserve reordered titles', array_column($rows, 'title') === ['Second', 'First']);
        $check('alternate positions follow valid rows', array_column($rows, 'position') === ['left', 'right']);
        update_field('field_about_content_sections', [['title' => 'Right', 'image' => $first, 'body' => '', 'image_position' => 'right'], ['title' => 'Text only', 'image' => $id, 'body' => '<p>Text with invalid image.</p>', 'image_position' => 'left']], $id);
        $rows = Starter\Theme\about_content_sections($id);
        $check('explicit position retained', $rows[0]['position'] === 'right');
        $check('invalid image becomes text-only row', $rows[1]['image'] === 0 && $rows[1]['body'] !== '');
        ob_start(); Starter\Theme\component_category_sections($rows); $html = ob_get_clean();
        $check('shared renderer uses text-only geometry', str_contains($html, 'no-media') && substr_count($html, '<h2') === 2);
        update_field('field_about_content_sections', [], $id);
        $check('deleted last module stays hidden', Starter\Theme\about_content_sections($id) === []);
        update_field('field_about_gallery', [$first], $id);
        $check('one Gallery photo visible', array_column(Starter\Theme\about_gallery_images($id), 'id') === [$first]);
        update_field('field_about_gallery', [$third, $first, $second], $id);
        $check('Gallery preserves native saved order', array_column(Starter\Theme\about_gallery_images($id), 'id') === [$third, $first, $second]);
        foreach ([1 => 'is-single', 2 => 'has-two', 3 => '', 5 => 'has-five', 6 => 'has-six'] as $count => $class) {
            update_field('field_about_gallery', array_slice($pictures, 0, $count), $id);
            ob_start(); Starter\Theme\component_about_gallery(['images' => Starter\Theme\about_gallery_images($id)]); $gallery_html = ob_get_clean();
            $check('Gallery count/layout ' . $count, substr_count($gallery_html, 'class="about-gallery-link"') === $count && ($class === '' ? str_contains($gallery_html, 'class="about-gallery-grid"') : str_contains($gallery_html, 'class="about-gallery-grid ' . $class . '"')));
        }
        update_field('field_about_gallery', [$id], $id);
        $check('invalid Gallery attachment omitted', Starter\Theme\about_gallery_images($id) === []);
        update_field('field_about_gallery', [], $id);
        $check('deleted last photo stays hidden', Starter\Theme\about_gallery_images($id) === []);
        update_field('field_about_faq_items', [['question' => 'Question', 'answer' => ''], ['question' => '', 'answer' => 'Answer']], $id);
        $check('partial QA rows omitted', Starter\Theme\about_faq_rows($id) === []);
        update_field('field_about_faq_items', [['question' => 'Second', 'answer' => 'Answer two'], ['question' => 'First', 'answer' => 'Answer one']], $id);
        $check('FAQ saved order retained', array_column(Starter\Theme\about_faq_rows($id), 'label') === ['Second', 'First']);
        update_field('field_about_faq_items', [], $id);
        $check('deleted last QA stays hidden', Starter\Theme\about_faq_rows($id) === []);
        update_field('field_about_story', '', $id);
        $check('explicitly cleared introduction does not resurrect legacy', Starter\Theme\about_data()['story'] === '');
        update_field('field_about_story', '<p>Owned native About editor regression.</p>', $id);
        update_field('field_about_content_sections', [['title' => 'Native left module', 'image' => $first, 'body' => '<p>Saved module content.</p>', 'image_position' => 'left'], ['title' => 'Native right module', 'image' => $second, 'body' => '<p>Saved second module content.</p>', 'image_position' => 'right']], $id);
        update_field('field_about_gallery', [$third, $first, $second], $id);
        update_field('field_about_faq_items', [['question' => 'Native saved question', 'answer' => 'Native saved answer']], $id);
    } finally { $GLOBALS['post'] = $original; }
    wp_send_json_success(['checks' => $checks, 'pass' => !in_array(false, array_column($checks, 'pass'), true), 'id' => $id, 'url' => get_permalink($id), 'images' => [$third, $first, $second]]);
});
