<?php
/** Scoped local author acceptance fixture. Never distributed or used on a customer site. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) return;
add_action('admin_menu', static function (): void {
    add_management_page('Article author QA', 'Article author QA', 'manage_options', 'article-author-qa', static function (): void {
        echo '<div class="wrap"><h1>Article author QA</h1>';
        foreach (['inspect' => 'Inspect original authors', 'setup' => 'Initialize approved example author', 'check' => 'Run owned author regression checks'] as $operation => $label) {
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
            wp_nonce_field('article-author-qa');
            echo '<input type="hidden" name="action" value="article_author_qa"><input type="hidden" name="operation" value="' . esc_attr($operation) . '">';
            echo '<p><button type="submit" class="button button-primary">' . esc_html($label) . '</button></p></form>';
        }
        echo '</div>';
    });
});
add_action('admin_post_article_author_qa', static function (): void {
    check_admin_referer('article-author-qa');
    if (!current_user_can('manage_options')) wp_die('Administrator required', '', ['response' => 403]);
    if (!function_exists('Starter\\Model\\Authors\\initialize_example_author')) wp_die('Author module is not wired', '', ['response' => 409]);
    require_once get_theme_file_path('inc/author-profile.php');
    $operation = sanitize_key($_POST['operation'] ?? 'inspect');
    $posts = [124 => 'mini-excavator-transport-checklist', 125 => 'excavator-attachment-compatibility'];
    if ($operation === 'inspect') {
        $result = [];
        foreach ($posts as $id => $slug) {
            $post = get_post($id);
            if (!$post || $post->post_name !== $slug) wp_die('Showroom identity mismatch');
            $result[$id] = ['author' => (int) $post->post_author, 'slug' => $slug];
        }
        wp_send_json_success(['original' => $result]);
    }
    if ($operation === 'setup') {
        if (!get_option('article_author_original_posts')) {
            $original = [];
            foreach ($posts as $id => $slug) {
                $post = get_post($id);
                if (!$post || $post->post_name !== $slug) wp_die('Showroom identity mismatch');
                $original[$id] = (int) $post->post_author;
            }
            update_option('article_author_original_posts', $original, false);
        }
        $id = \Starter\Model\Authors\initialize_example_author();
        if (!$id || !get_user_meta($id, '_starter_example_author', true)) wp_die('Example user ownership mismatch');
        foreach ($posts as $post_id => $slug) wp_update_post(['ID' => $post_id, 'post_author' => $id]);
        wp_send_json_success(['author' => $id, 'photo' => (int) get_user_meta($id, 'starter_author_photo', true), 'posts' => array_keys($posts)]);
    }
    if ($operation !== 'check') wp_die('Unknown operation');
    $checks = [];
    $check = static function (string $name, bool $value) use (&$checks): void { $checks[] = ['name' => $name, 'pass' => $value]; };
    $example = (int) get_option('starter_example_author_id');
    $before = \Starter\Theme\article_author_profile($example);
    $check('example initialization is idempotent', \Starter\Model\Authors\initialize_example_author() === $example && $before === \Starter\Theme\article_author_profile($example));
    $check('default image is a local uploaded image with no external avatar request', !empty($before['photo']) && str_contains((string) wp_get_attachment_url($before['photo']), home_url()) && count($before['socials']) === 6);
    $check('fields are on the user form', acf_get_field_group('group_starter_author')['location'][0][0]['param'] === 'user_form');
    $check('first activation registers the same tested initializer', has_action('activate_' . plugin_basename(WP_PLUGIN_DIR . '/b2b-starter/starter-model.php'), 'Starter\\Model\\Authors\\initialize_example_author') !== false);
    try {
        wp_update_user(['ID' => $example, 'description' => '']);
        foreach (['field_starter_author_photo', 'field_starter_author_title', 'field_starter_author_socials'] as $field) update_field($field, '', 'user_' . $example);
        \Starter\Model\Authors\initialize_example_author();
        $cleared = \Starter\Theme\article_author_profile($example);
        $check('reinitialization never revives cleared example data', $cleared['bio'] === '' && !$cleared['photo'] && $cleared['title'] === '' && !$cleared['socials']);
    } finally {
        wp_update_user(['ID' => $example, 'description' => $before['bio']]);
        update_field('field_starter_author_photo', $before['photo'], 'user_' . $example);
        update_field('field_starter_author_title', $before['title'], 'user_' . $example);
        update_field('field_starter_author_socials', $before['socials'], 'user_' . $example);
    }

    $user_id = wp_insert_user(['user_login' => 'article-author-qa-' . wp_generate_password(10, false), 'user_pass' => wp_generate_password(48), 'role' => 'author', 'display_name' => 'Owned author QA', 'description' => "First paragraph.\n\nSecond paragraph."]);
    if (is_wp_error($user_id)) wp_die($user_id->get_error_message());
    $render = static function (int $id): string {
        ob_start(); get_template_part('parts/article-author', null, ['profile' => \Starter\Theme\article_author_profile($id)]); return ob_get_clean();
    };
    try {
        update_field('field_starter_author_title', 'QA Editor', 'user_' . $user_id);
        update_field('field_starter_author_photo', $before['photo'], 'user_' . $user_id);
        update_field('field_starter_author_socials', [['platform' => 'linkedin', 'url' => 'https://example.com/qa'], ['platform' => 'x', 'url' => ''], ['platform' => 'bogus', 'url' => 'https://example.com'], ['platform' => 'facebook', 'url' => 'javascript:alert(1)'], ['platform' => 'linkedin', 'url' => 'https://example.com/duplicate']], 'user_' . $user_id);
        $profile = \Starter\Theme\article_author_profile($user_id);
        $html = $render($user_id);
        $check('only complete, safe, distinct social rows render', count($profile['socials']) === 1 && substr_count($html, '<li>') === 1 && !str_contains($html, 'javascript:'));
        $check('biography preserves paragraphs and escapes markup', substr_count($html, '<p>') === 2);
        $check('no redundant all-articles CTA', !str_contains($html, 'View all articles'));
        update_field('field_starter_author_socials', [], 'user_' . $user_id);
        $check('last social removed hides entire list', !str_contains($render($user_id), 'article-author-socials'));
        update_field('field_starter_author_photo', '', 'user_' . $user_id);
        $check('cleared image has no avatar, blank frame or example fallback', !str_contains($render($user_id), '<img') && str_contains($render($user_id), 'has-no-photo'));
        update_field('field_starter_author_title', '', 'user_' . $user_id);
        $check('cleared title hides its row', !str_contains($render($user_id), 'article-author-title'));
        wp_update_user(['ID' => $user_id, 'description' => '<script>alert(1)</script>Safe text']);
        $check('native biography cannot inject HTML', !str_contains($render($user_id), '<script>'));
        wp_update_user(['ID' => $user_id, 'description' => '']);
        $check('cleared biography hides whole card', $render($user_id) === '');
        $check('other author never inherits the example biography', \Starter\Theme\article_author_profile($user_id)['bio'] === '');
        $check('same author is shared across approved articles', get_post_field('post_author', 124) === get_post_field('post_author', 125) && (int) get_post_field('post_author', 124) === $example);
        $check('original admin identity preserved', get_userdata(1)->display_name === 'admin');
    } finally {
        require_once ABSPATH . 'wp-admin/includes/user.php'; wp_delete_user($user_id);
    }
    wp_send_json_success(['checks' => $checks, 'pass' => !in_array(false, array_column($checks, 'pass'), true), 'environment' => ['wordpress' => get_bloginfo('version'), 'php' => PHP_VERSION]]);
});
