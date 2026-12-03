<?php
/** Keep native template changes explicit when ACF has unsaved field edits. */
namespace Starter\TemplateSwitch;
defined('ABSPATH') || exit;

add_action('acf/input/admin_enqueue_scripts', static function (): void {
    $screen = get_current_screen();
    if (!$screen || $screen->base !== 'post' || $screen->is_block_editor()) return;
    if (!in_array($screen->post_type, ['page', 'starter_product', 'starter_category', 'starter_industry', 'starter_guide'], true)) return;
    wp_enqueue_script('starter-template-switch', plugins_url('../assets/js/template-switch.js', __FILE__),
        ['acf-input'], (string) filemtime(__DIR__ . '/../assets/js/template-switch.js'), true);
    wp_localize_script('starter-template-switch', 'starterTemplateSwitch', [
        'warning' => __('Switching templates may discard unsaved changes in template fields. Cancel and save first to keep them. Continue switching?', 'b2b-starter'),
    ]);
});
