<?php
/** Owned loopback Contact regression. Installed temporarily, never shipped to customers. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_menu', static function (): void {
    add_management_page('Contact layout QA', 'Contact layout QA', 'manage_options', 'contact-layout-qa', static function (): void {
        echo '<div class="wrap"><h1>Contact layout QA</h1>';
        foreach (['inspect' => 'Back up Contact content', 'check' => 'Run Contact regression', 'cleanup' => 'Move owned QA page to Trash'] as $op => $label) {
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
            wp_nonce_field('contact-layout-qa');
            echo '<input type="hidden" name="action" value="contact_layout_qa"><input type="hidden" name="operation" value="' . esc_attr($op) . '"><p><button class="button button-primary">' . esc_html($label) . '</button></p></form>';
        }
        echo '</div>';
    });
});
add_action('admin_post_contact_layout_qa', static function (): void {
    check_admin_referer('contact-layout-qa');
    if (!current_user_can('manage_options')) wp_die('Administrator required');
    $op = sanitize_key($_POST['operation'] ?? 'inspect');
    $send = static function (array $data): void {
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><title>Contact QA result</title><pre>' . esc_html(wp_json_encode(['success' => true, 'data' => $data])) . '</pre>';
        exit;
    };
    if ($op === 'inspect') {
        $page = get_page_by_path('contact');
        if (!$page || get_page_template_slug($page) !== 'page-templates/contact.php') wp_die('Contact identity mismatch');
        $meta = [];
        foreach (get_post_meta($page->ID) as $name => $values) {
            if (preg_match('/^_?(?:contact_|form_title$|form_note$)/', $name)) $meta[$name] = $values;
        }
        $send(['id' => $page->ID, 'title' => $page->post_title, 'body' => $page->post_content, 'meta' => $meta]);
    }
    $id = (int) get_option('contact_layout_owned_qa');
    if ($op === 'cleanup') {
        if (!$id || !get_post_meta($id, '_contact_layout_owned_qa', true)) wp_die('Owned QA required');
        wp_trash_post($id); delete_option('contact_layout_owned_qa');
        $send(['trashed' => $id]);
    }
    if ($op !== 'check') wp_die('Unknown operation');
    if (!$id) {
        $id = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Owned Contact layout QA', 'post_name' => 'contact-layout-qa-' . strtolower(wp_generate_password(10, false))]);
        update_post_meta($id, '_contact_layout_owned_qa', 1);
        update_post_meta($id, '_wp_page_template', 'page-templates/contact.php');
        update_option('contact_layout_owned_qa', $id, false);
    }
    if (!get_post_meta($id, '_contact_layout_owned_qa', true)) wp_die('Unowned page');
    $checks = [];
    $check = static function ($name, $pass) use (&$checks): void { $checks[] = ['name' => $name, 'pass' => (bool) $pass]; };
    $original = $GLOBALS['post'] ?? null;
    $GLOBALS['post'] = get_post($id);
    try {
        $check('Contact group uses native template location', acf_get_field_group('group_contact_content')['location'][0][0]['value'] === 'page-templates/contact.php');
        $check('full rich editor with media', acf_get_field('field_contact_body')['toolbar'] === 'full' && acf_get_field('field_contact_body')['media_upload'] === 1);
        $check('FAQ is a sortable question/answer Repeater', acf_get_field('field_contact_faq_items')['type'] === 'repeater' && count(acf_get_field('field_contact_faq_items')['sub_fields']) === 2);
        $check('legacy editor group is inactive', acf_get_field_group('group_contact_legacy')['active'] === false);
        delete_post_meta($id, 'contact_body'); delete_post_meta($id, '_contact_body');
        update_post_meta($id, 'contact_checklist', "Legacy access\nLegacy timing");
        update_field('field_contact_process_items', [['label' => 'Legacy review', 'value' => 'Legacy response']], $id);
        $legacy = (string) get_field('field_contact_body', $id);
        $check('unsaved rich editor preloads legacy checklist and structured steps', str_contains($legacy, 'Legacy access') && str_contains($legacy, 'Legacy review'));
        update_field('field_contact_body', '<h2>Saved narrative</h2><p>Editable contact text.</p>', $id);
        $data = Starter\Theme\contact_data();
        $check('saved narrative supersedes old fields', str_contains($data['body'], 'Saved narrative') && !str_contains($data['body'], 'Legacy access'));
        update_field('field_contact_body', '', $id);
        $check('saved clear never revives legacy copy', metadata_exists('post', $id, 'contact_body') && Starter\Theme\contact_data()['body'] === '');
        update_field('field_contact_body', '<p>&nbsp;</p>', $id);
        $check('blank editor markup hides content', Starter\Theme\contact_data()['body'] === '');
        update_field('field_contact_faq_items', [['question' => 'Partial question', 'answer' => ''], ['question' => '', 'answer' => 'Partial answer']], $id);
        $check('partial FAQ rows do not render', Starter\Theme\contact_data()['faq'] === []);
        update_field('field_contact_faq_items', [['question' => 'Valid question', 'answer' => 'Valid answer']], $id);
        $check('one complete QA enables FAQ', count(Starter\Theme\contact_data()['faq']) === 1);
        update_field('field_contact_faq_items', [['question' => 'Second', 'answer' => 'Second answer'], ['question' => 'First', 'answer' => 'First answer']], $id);
        $check('FAQ respects saved order', array_column(Starter\Theme\contact_data()['faq'], 'label') === ['Second', 'First']);
        update_field('field_contact_faq_items', [], $id);
        $check('last QA cleared hides FAQ', Starter\Theme\contact_data()['faq'] === []);
        update_field('field_contact_intro', '', $id); update_field('field_form_note', '', $id);
        $check('optional introduction and form note stay cleared', Starter\Theme\contact_data()['intro'] === '' && Starter\Theme\contact_data()['form_note'] === '');
        wp_update_post(['ID' => $id, 'post_content' => '[fluentform id="3"]']);
        $check('legacy custom form is not duplicated into narrative', !str_contains(Starter\Model\contact_legacy_body($id), '[fluentform'));
        wp_update_post(['ID' => $id, 'post_content' => '']);
        update_field('field_contact_body', '<p>Owned native editor QA.</p>', $id);
        update_field('field_contact_faq_items', [['question' => 'Native saved question', 'answer' => 'Native saved answer']], $id);
    } finally { $GLOBALS['post'] = $original; }
    $send(['checks' => $checks, 'pass' => !in_array(false, array_column($checks, 'pass'), true), 'id' => $id, 'url' => get_permalink($id)]);
});
