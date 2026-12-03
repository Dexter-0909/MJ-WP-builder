<?php
/** Temporary owned loopback Home checks; no customer seed or production endpoint. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_filter('acf/location/rule_match/page_type', static function ($match, $rule, $screen) {
    $id = (int) ($screen['post_id'] ?? 0);
    return $id && get_post_meta($id, '_home_v2_owned_qa_1002', true) === 'owned' && ($rule['value'] ?? '') === 'front_page' ? true : $match;
}, 10, 3);
add_filter('template_include', static function ($template) {
    return is_page() && get_post_meta(get_queried_object_id(), '_home_v2_owned_qa_1002', true) === 'owned' ? get_theme_file_path('front-page.php') : $template;
});
add_action('wp_enqueue_scripts', static function (): void {
    if (is_page() && get_post_meta(get_queried_object_id(), '_home_v2_owned_qa_1002', true) === 'owned') wp_enqueue_style('starter-home', get_theme_file_uri('assets/css/home.css'), ['starter'], (string) filemtime(get_theme_file_path('assets/css/home.css')));
});
// Request-local visual samples on the owned QA Page only. Never save Business Profile values.
foreach (['factory_stat_items', 'factory_certifications'] as $name) add_filter('acf/format_value/name=' . $name, static function ($value) use ($name) {
    $id = get_queried_object_id();
    if (!is_page() || get_post_meta($id, '_home_v2_owned_qa_1002', true) !== 'owned' || get_post_meta($id, '_home_refine_proof_demo', true) !== '1') return $value;
    return $name === 'factory_stat_items' ? [
        ['label' => '12+', 'value' => 'Example experience'], ['label' => '20,000', 'value' => 'Example workshop area'],
        ['label' => '30+', 'value' => 'Example export coverage'], ['label' => '98%', 'value' => 'Example delivery metric'],
    ] : 'Sample standard | QA layout example, not a certificate';
}, 20);
add_action('admin_menu', static function (): void {
    add_management_page('Home V2 QA', 'Home V2 QA', 'manage_options', 'home-v2-qa', static function (): void {
        echo '<div class="wrap"><h1>Home V2 QA</h1>';
        foreach (['inspect' => 'Back up Home content', 'check' => 'Run Home regression', 'cleanup' => 'Move owned QA page to Trash'] as $operation => $label) {
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
            wp_nonce_field('home-v2-qa');
            echo '<input type="hidden" name="action" value="home_v2_qa"><input type="hidden" name="operation" value="' . esc_attr($operation) . '"><p><button class="button button-primary">' . esc_html($label) . '</button></p></form>';
        }
        echo '</div>';
    });
});
add_action('admin_post_home_v2_qa', static function (): void {
    check_admin_referer('home-v2-qa');
    if (!current_user_can('manage_options')) wp_die('Administrator required');
    $operation = sanitize_key($_POST['operation'] ?? 'inspect');
    $send = static function (array $data): void {
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><title>Home QA result</title><pre>' . esc_html(wp_json_encode(['success' => true, 'data' => $data])) . '</pre>';
        exit;
    };
    if ($operation === 'inspect') {
        $id = (int) get_option('page_on_front');
        if (!$id || get_post_type($id) !== 'page') wp_die('Home identity mismatch');
        $send(['id' => $id, 'post' => get_post($id, ARRAY_A), 'meta' => get_post_meta($id), 'acf' => get_fields($id), 'php' => PHP_VERSION, 'wordpress' => get_bloginfo('version')]);
    }
    $id = (int) get_option('home_v2_owned_qa_1002');
    if ($operation === 'cleanup') {
        if (!$id || get_post_meta($id, '_home_v2_owned_qa_1002', true) !== 'owned') wp_die('Owned QA required');
        wp_trash_post($id); delete_option('home_v2_owned_qa_1002'); $send(['trashed' => $id]);
    }
    if ($operation !== 'check') wp_die('Unknown operation');
    if (!$id) {
        $id = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Owned Home V2 QA', 'post_name' => 'home-v2-qa-1002'], true);
        if (is_wp_error($id)) wp_die($id->get_error_message());
        update_post_meta($id, '_home_v2_owned_qa_1002', 'owned'); update_option('home_v2_owned_qa_1002', $id, false);
    }
    if (get_post_meta($id, '_home_v2_owned_qa_1002', true) !== 'owned') wp_die('Unowned page');
    $checks = [];
    $check = static function (string $name, bool $pass) use (&$checks): void { $checks[] = ['name' => $name, 'pass' => $pass]; };
    $group = acf_get_field_group('group_home_content');
    $check('one complete Home editor', count(array_filter(acf_get_field_groups(), static fn ($g) => $g['key'] === 'group_home_content')) === 1);
    $check('native front page location retained', ($group['location'][0][0]['param'] ?? '') === 'page_type' && ($group['location'][0][0]['value'] ?? '') === 'front_page');
    $check('four existing layout values retained', array_keys(acf_get_field('field_home_template')['choices']) === ['corporate', 'product-led', 'conversion', 'industrial']);
    $check('complete ordered tabs', array_values(array_map(static fn ($f) => $f['label'], array_filter(acf_get_fields($group), static fn ($f) => $f['type'] === 'tab'))) === ['Hero', 'Product ranges', 'Company introduction', 'Manufacturing & delivery', 'Quality & documents', 'Company evidence', 'Applications', 'Cooperation', 'Articles', 'FAQs & inquiry', 'Inquiry']);
    $check('corporate has one combined FAQ and inquiry tab', acf_get_field('field_home_tab_cta')['conditional_logic'][0][0]['operator'] === '!=' && acf_get_field('field_home_tab_faq')['label'] === 'FAQs & inquiry');
    $check('company facts are shared, not duplicate Home repeaters', acf_get_field('field_home_show_facts')['type'] === 'true_false' && !acf_get_field('field_home_proof_metrics'));
    $proof = Starter\Theme\home_v2_proof(['proof' => [['value' => 'Example figure', 'label' => 'Example label'], ['value' => '', 'label' => 'Incomplete'], ['value' => 'Incomplete', 'label' => '']], 'certifications' => ['Example standard | Layout note', ' | Empty name', 'Standalone example']], true, true);
    $check('only complete canonical facts display', count($proof['facts']) === 1);
    $check('certification note is optional and incomplete labels omitted', $proof['certifications'] === [['name' => 'Example standard', 'note' => 'Layout note'], ['name' => 'Standalone example', 'note' => '']]);
    $check('explicit facts and certification toggles hide saved content', Starter\Theme\home_v2_proof(['proof' => [['value' => 'Example', 'label' => 'Label']], 'certifications' => ['Example']], false, false) === ['facts' => [], 'certifications' => []]);
    update_field('field_home_show_facts', 0, $id); update_field('field_home_show_certifications', 0, $id);
    update_field('field_home_proof_title', 'Heading only', $id);
    update_field('field_home_proof_intro', '', $id);
    $check('evidence title alone does not create a banner', !Starter\Theme\home_v2_data($id)['proof']['enabled']);
    update_field('field_home_proof_intro', 'Useful company introduction', $id);
    $check('evidence introduction enables banner without metrics or logos', Starter\Theme\home_v2_data($id)['proof']['enabled']);
    update_field('field_home_proof_intro', '', $id);
    update_field('field_home_proof_title', '', $id);
    $check('explicit evidence introduction clear hides banner', !Starter\Theme\home_v2_data($id)['proof']['enabled']);
    $check('full rich editor with media', acf_get_field('field_home_delivery_body')['toolbar'] === 'full' && acf_get_field('field_home_delivery_body')['media_upload'] === 1);
    $check('article relationship targets native posts', acf_get_field('field_home_articles')['post_type'] === ['post']);
    $pictures = get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'post_status' => 'inherit', 'numberposts' => 1, 'fields' => 'ids']);
    $image = (int) ($pictures[0] ?? 0);
    if (!$image) wp_die('An installed image required');
    update_field('field_home_show_apps', 0, $id); update_field('field_home_show_products', 0, $id);
    foreach (['clients', 'application_items', 'process_items', 'articles', 'faq_items', 'documents'] as $key) update_field('field_home_' . $key, [], $id);
    foreach (['company', 'delivery', 'quality'] as $key) update_field('field_home_' . $key . '_body', '<p>&nbsp;</p>', $id);
    $empty = Starter\Theme\home_v2_data($id);
    $check('empty repeaters do not create modules', !$empty['clients'] && !$empty['applications'] && !$empty['process'] && !$empty['faq'] && !$empty['articles'] && !$empty['documents']);
    $check('rich whitespace does not create proof sections', !Starter\Theme\has_rich_content($empty['company']['body']) && !$empty['sections']['delivery']['enabled'] && !$empty['sections']['quality']['enabled']);
    update_field('field_home_clients', [['name' => 'Missing image', 'image' => 999999], ['name' => 'Example A', 'image' => $image, 'url' => ''], ['name' => '', 'image' => $image]], $id);
    $data = Starter\Theme\home_v2_data($id);
    $check('one valid logo enables strip; invalid rows filtered', count($data['clients']) === 1 && $data['clients'][0]['name'] === 'Example A');
    $check('logo without optional link remains valid', $data['clients'][0]['url'] === '');
    update_field('field_home_clients', [], $id);
    $check('last logo removal hides strip', Starter\Theme\home_v2_data($id)['clients'] === []);
    update_field('field_home_application_items', [['title' => 'Photo only', 'image' => $image], ['title' => 'Text only', 'text' => 'Useful example'], ['title' => 'Heading only'], ['title' => '', 'text' => 'No title']], $id);
    $check('valid photo and text application variants; no heading-only card', count(Starter\Theme\home_v2_data($id)['applications']) === 2);
    update_field('field_home_process_items', [['title' => 'First', 'text' => 'One'], ['title' => 'Second', 'text' => 'Two'], ['title' => 'Incomplete']], $id);
    $check('complete process rows preserve saved order', array_column(Starter\Theme\home_v2_data($id)['process'], 'title') === ['First', 'Second']);
    update_field('field_home_faq_items', [['question' => 'Complete?', 'answer' => 'Yes'], ['question' => 'Incomplete?']], $id);
    $check('one complete QA enables FAQ', count(Starter\Theme\home_v2_data($id)['faq']) === 1);
    update_field('field_home_faq_items', [], $id);
    $check('last QA removal hides FAQ', Starter\Theme\home_v2_data($id)['faq'] === []);
    update_field('field_home_documents', [['title' => 'Missing file', 'file' => 999999]], $id);
    $check('missing document ignored', Starter\Theme\home_v2_data($id)['documents'] === []);
    update_field('field_home_delivery_body', '<p>Manufacturing example</p>', $id);
    $check('saved rich content enables manufacturing section', Starter\Theme\home_v2_data($id)['sections']['delivery']['enabled']);
    update_field('field_home_delivery_body', '', $id);
    $check('explicit rich clear hides section', !Starter\Theme\home_v2_data($id)['sections']['delivery']['enabled']);
    update_field('field_home_show_inquiry', 0, $id);
    $check('explicit inquiry toggle honored', !Starter\Theme\home_v2_data($id)['inquiry']);
    update_field('field_home_show_inquiry', 1, $id);
    $render = static function (int $page): string {
        $GLOBALS['post'] = get_post($page); setup_postdata($GLOBALS['post']);
        ob_start(); include get_theme_file_path('templates/home/corporate.php'); $html = ob_get_clean();
        wp_reset_postdata(); return $html;
    };
    update_field('field_home_faq_items', [['question' => 'Layout?', 'answer' => 'Native shared FAQ']], $id);
    $html = $render($id);
    $check('combined FAQs and inquiry are siblings in one band', substr_count($html, 'home-faq-inquiry') === 1 && strpos($html, 'home-inquiry-layout has-both') !== false && strpos($html, '>FAQs</h2>') !== false);
    $check('retired independent inquiry copy and logo headings never render', strpos($html, 'home-inquiry-band') === false && strpos($html, 'home-client-note') === false);
    update_field('field_home_show_inquiry', 0, $id);
    $html = $render($id);
    $check('FAQ-only uses one column and no inquiry', strpos($html, 'home-inquiry-layout has-one') !== false && strpos($html, 'id="product-inquiry"') === false);
    update_field('field_home_faq_items', [], $id);
    $html = $render($id);
    $check('both empty hide combined wrapper and proof band', strpos($html, 'home-faq-inquiry') === false && strpos($html, 'home-proof-band') === false);
    update_field('field_home_show_inquiry', 1, $id);
    $html = $render($id);
    $check('inquiry-only stays centered with one shared form', strpos($html, 'home-inquiry-layout has-one') !== false && substr_count($html, 'id="product-inquiry"') === 1);
    $check('same shared inquiry instance', (bool) shortcode_exists('starter_rfq_form') && (int) get_option('starter_rfq_form_id') > 0);
    foreach (['clients', 'application_items', 'process_items', 'articles', 'faq_items', 'documents'] as $key) update_field('field_home_' . $key, [], $id);
    update_post_meta($id, '_home_refine_proof_demo', '1');
    update_field('field_home_show_facts', 1, $id); update_field('field_home_show_certifications', 1, $id);
    $send(['id' => $id, 'checks' => $checks, 'pass' => !in_array(false, array_column($checks, 'pass'), true)]);
});
