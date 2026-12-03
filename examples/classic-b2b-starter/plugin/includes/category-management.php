<?php
namespace Starter\Model;
defined('ABSPATH') || exit;

function category_structure_url(int $parent = 0): string {
    return add_query_arg(['taxonomy' => 'product_collection', 'post_type' => 'starter_product', 'starter_parent' => $parent], admin_url('edit-tags.php')) . '#addtag';
}

function category_term_path(\WP_Term $term): string {
    $names = [];
    foreach (array_reverse(get_ancestors($term->term_id, 'product_collection', 'taxonomy')) as $id) {
        $ancestor = get_term($id, 'product_collection');
        if ($ancestor instanceof \WP_Term) $names[] = $ancestor->name;
    }
    $names[] = $term->name;
    return implode(' › ', $names);
}

function can_create_category_content(): bool {
    $taxonomy = get_taxonomy('product_collection');
    $type = get_post_type_object('starter_category');
    return $taxonomy && $type && current_user_can($taxonomy->cap->assign_terms) && current_user_can($type->cap->create_posts);
}

/** External forms avoid nesting a second form inside Core's taxonomy list form. */
function category_draft_button(int $term_id): string {
    return '<button type="submit" class="button-link" form="starter-category-draft" name="term_id" value="' . $term_id . '">' . esc_html__('Create content draft', 'b2b-starter') . '</button>';
}

function category_content_action(int $term_id): string {
    $ids = category_pages_for_term($term_id);
    if (count($ids) > 1) return esc_html__('Conflicting content pages:', 'b2b-starter') . ' ' . esc_html(implode(', ', $ids));
    if (!$ids) return can_create_category_content() ? category_draft_button($term_id) : esc_html__('No content page', 'b2b-starter');
    $id = $ids[0];
    if (get_post_status($id) === 'trash') {
        return '<a href="' . esc_url(admin_url('edit.php?post_type=starter_category&post_status=trash')) . '">' . esc_html__('Content is in Trash — review or restore it', 'b2b-starter') . '</a>';
    }
    $status = get_post_status_object(get_post_status($id));
    $label = $status ? $status->label : get_post_status($id);
    if (!current_user_can('edit_post', $id)) return esc_html($label);
    return '<a href="' . esc_url(get_edit_post_link($id, 'raw')) . '">' . esc_html__('Edit content', 'b2b-starter') . '</a> (' . esc_html($label) . ')';
}

add_filter('product_collection_row_actions', static function (array $actions, \WP_Term $term): array {
    $taxonomy = get_taxonomy('product_collection');
    if ($taxonomy && current_user_can($taxonomy->cap->manage_terms)) {
        $actions['starter_child'] = '<a href="' . esc_url(category_structure_url($term->term_id)) . '">' . esc_html__('Add child category', 'b2b-starter') . '</a>';
    }
    $actions['starter_content'] = category_content_action($term->term_id);
    return $actions;
}, 10, 2);

add_filter('manage_edit-product_collection_columns', static function (array $columns): array {
    $columns['starter_path'] = __('Category path', 'b2b-starter');
    $columns['starter_content'] = __('Content page / template', 'b2b-starter');
    if (isset($columns['posts'])) $columns['posts'] = __('Products (direct)', 'b2b-starter');
    return $columns;
});

add_filter('manage_product_collection_custom_column', static function (string $content, string $column, int $term_id): string {
    if ($column === 'starter_path') {
        $term = get_term($term_id, 'product_collection');
        return $term instanceof \WP_Term ? esc_html(category_term_path($term)) : '';
    }
    if ($column !== 'starter_content') return $content;
    $content = category_content_action($term_id);
    $id = category_page_for_term($term_id, false);
    if ($id && get_post_status($id) !== 'trash') {
        $template = get_page_template_slug($id);
        $templates = wp_get_theme()->get_page_templates(get_post($id), 'starter_category');
        $label = !$template || $template === 'default' ? __('Default', 'b2b-starter') : ($templates[$template] ?? __('Unavailable template', 'b2b-starter'));
        $content .= '<br>' . esc_html($label);
    }
    return $content;
}, 10, 3);

add_action('product_collection_pre_add_form', static function (): void {
    echo '<p>' . esc_html__('Create the category structure here, then open its content draft to write the landing page. Product assignments and website menus are managed separately. Open Help above for the steps.', 'b2b-starter') . '</p>';
    echo '<p><a class="button" href="' . esc_url(category_structure_url()) . '">' . esc_html__('Add top-level category', 'b2b-starter') . '</a></p>';
});

add_action('admin_enqueue_scripts', static function (): void {
    $screen = get_current_screen();
    if (!$screen || $screen->id !== 'edit-product_collection') return;
    wp_enqueue_style('starter-category-management', plugins_url('assets/css/category-management.css', dirname(__DIR__) . '/starter-model.php'), [], '2.22.40');
});

add_filter('taxonomy_parent_dropdown_args', static function (array $args, string $taxonomy, string $context): array {
    if ($taxonomy !== 'product_collection' || $context !== 'new' || !isset($_GET['starter_parent']) || !is_scalar($_GET['starter_parent'])) return $args;
    $parent = absint(wp_unslash((string) $_GET['starter_parent']));
    if ($parent && !(get_term($parent, 'product_collection') instanceof \WP_Term)) return $args;
    $args['selected'] = $parent ?: -1;
    return $args;
}, 10, 3);

add_action('admin_footer', static function (): void {
    $screen = get_current_screen();
    if (!$screen || $screen->taxonomy !== 'product_collection') return;
    echo '<form id="starter-category-draft" method="post" action="' . esc_url(admin_url('admin-post.php')) . '" hidden><input type="hidden" name="action" value="starter_category_draft">';
    wp_nonce_field('starter_category_draft');
    echo '</form>';
});

add_action('admin_post_starter_category_draft', static function (): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || !can_create_category_content()) wp_die(esc_html__('You cannot create category content.', 'b2b-starter'), '', ['response' => 403]);
    $term_id = isset($_POST['term_id']) && is_scalar($_POST['term_id']) ? absint(wp_unslash((string) $_POST['term_id'])) : 0;
    check_admin_referer('starter_category_draft');
    try {
        $ids = category_pages_for_term($term_id);
        foreach ($ids as $id) if (!current_user_can('edit_post', $id)) wp_die(esc_html__('You cannot edit the existing content page.', 'b2b-starter'), '', ['response' => 403]);
        $id = create_category_page_draft($term_id);
        wp_safe_redirect(get_edit_post_link($id, 'raw'));
        exit;
    } catch (\RuntimeException $error) {
        wp_die(esc_html($error->getMessage()), esc_html__('Category content was not created', 'b2b-starter'), ['response' => 409, 'back_link' => true]);
    }
});

add_filter('acf/fields/taxonomy/result/key=field_category_collection', static function ($text, $term): string {
    return $term instanceof \WP_Term ? category_term_path($term) : (is_scalar($text) ? (string) $text : '');
}, 10, 2);

add_action('edit_form_after_title', static function ($post): void {
    if ($post->post_type !== 'starter_category') return;
    $term = category_page_term((int) $post->ID);
    if (!$term && $post->post_status !== 'auto-draft') {
        echo '<div class="notice notice-warning inline"><p>' . esc_html__('This page has no valid product category. Choose an existing category in “Category represented by this page” and save. Its public URL returns 404 until the association is repaired; the page content and fields are retained.', 'b2b-starter') . '</p></div>';
    }
    echo '<p>' . esc_html__('Category structure and content are saved separately.', 'b2b-starter') . ' ';
    if ($term instanceof \WP_Term) echo '<strong>' . esc_html(category_term_path($term)) . '</strong> — ';
    echo '<a href="' . esc_url(category_structure_url()) . '">' . esc_html__('Manage categories / add a top-level or child category', 'b2b-starter') . '</a></p>';
});
