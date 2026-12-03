<?php
namespace Starter\Model;
defined('ABSPATH') || exit;

// Empty associations can be stored as zero by metadata clients. Normalize only the editor value, not saved data.
add_filter('acf/load_value/key=field_category_collection', static function ($value) {
    $empty = static fn($item): bool => in_array($item, ['', null, 0, '0'], true);
    if ($empty($value) || (is_array($value) && count(array_filter($value, static fn($item): bool => !$empty($item))) === 0)) return null;
    return $value;
});

/** Enforce the category-page identity at the WordPress metadata boundary, including Save Draft. */
$category_binding_locks = [];
$release_category_binding = static function (int $term_id) use (&$category_binding_locks): void {
    if (!isset($category_binding_locks[$term_id])) return;
    $key = 'starter_category_bind_' . $term_id;
    if (get_option($key) === $category_binding_locks[$term_id]) delete_option($key);
    unset($category_binding_locks[$term_id]);
};
$category_binding_notice = static function (int $post_id, string $message): void {
    $user = get_current_user_id();
    if ($user) set_transient('starter_category_binding_notice_' . $user, ['post' => $post_id, 'message' => $message], 60);
};
$guard_category_binding = static function ($check, int $post_id, string $key, $value) use (&$category_binding_locks, $release_category_binding, $category_binding_notice) {
    if ($check !== null || $key !== 'category_collection' || get_post_type($post_id) !== 'starter_category') return $check;
    if (in_array($value, ['', null, 0, '0'], true)) return $check; // Explicitly unassigning a draft can resolve an existing conflict.
    $reject = static function (string $message) use ($post_id, $category_binding_notice) {
        $category_binding_notice($post_id, $message);
        return false;
    };
    if ((!is_int($value) && !is_string($value)) || !preg_match('/^[1-9][0-9]*$/', (string) $value)) {
        return $reject(__('Choose one existing product category. The previous association was kept.', 'b2b-starter'));
    }
    $term_id = (int) $value;
    if (!(get_term($term_id, 'product_collection') instanceof \WP_Term)) {
        return $reject(__('The product category no longer exists. The previous association was kept.', 'b2b-starter'));
    }
    if (!isset($category_binding_locks[$term_id])) {
        $token = wp_generate_uuid4();
        if (!add_option('starter_category_bind_' . $term_id, $token, '', false)) {
            return $reject(__('Another category association is being saved. Check the existing page before retrying; the previous association was kept.', 'b2b-starter'));
        }
        $category_binding_locks[$term_id] = $token;
    }
    // Identity checks include every status and do not depend on the writer's private-post visibility or query cache.
    global $wpdb;
    $owners = $wpdb->get_col($wpdb->prepare(
        "SELECT DISTINCT p.ID FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} m ON p.ID=m.post_id WHERE p.post_type=%s AND m.meta_key=%s AND m.meta_value=%s AND p.ID<>%d",
        'starter_category', 'category_collection', (string) $term_id, $post_id
    ));
    if ($wpdb->last_error !== '' || $owners) {
        $release_category_binding($term_id);
        return $reject($owners
            ? __('This category already has another content page. Your page content and previous association were kept. Edit the existing page, choose another category, or unassign a draft to resolve the conflict.', 'b2b-starter')
            : __('The category association could not be checked. Your page content and previous association were kept.', 'b2b-starter'));
    }
    return $check;
};
add_filter('add_post_metadata', $guard_category_binding, PHP_INT_MAX, 4);
add_filter('update_post_metadata', $guard_category_binding, PHP_INT_MAX, 4);
$finish_category_binding = static function ($meta_id, int $post_id, string $key, $value) use ($release_category_binding): void {
    if ($key === 'category_collection' && get_post_type($post_id) === 'starter_category') $release_category_binding((int) $value);
};
add_action('added_post_meta', $finish_category_binding, 10, 4);
add_action('updated_post_meta', $finish_category_binding, 10, 4);
register_shutdown_function(static function () use (&$category_binding_locks, $release_category_binding): void {
    foreach (array_keys($category_binding_locks) as $id) $release_category_binding($id);
});
add_action('admin_notices', static function (): void {
    $key = 'starter_category_binding_notice_' . get_current_user_id();
    $notice = get_transient($key);
    if (!is_array($notice)) return;
    delete_transient($key);
    if (!current_user_can('edit_post', (int) $notice['post'])) return;
    echo '<div class="notice notice-error"><p>' . esc_html__('Category association was not saved.', 'b2b-starter') . ' ' . esc_html($notice['message']) . '</p></div>';
});
