<?php
namespace Starter\Model;
defined('ABSPATH') || exit;

function register_category_page_type(): void {
    register_post_type('starter_category', [
        'labels' => content_labels('Product category page', 'Product Category Pages'),
        'public' => true, 'show_in_rest' => true, 'rest_base' => 'product-category-pages',
        'has_archive' => false, 'rewrite' => ['slug' => 'product-category', 'with_front' => false],
        'menu_icon' => 'dashicons-category', 'menu_position' => 21,
        'map_meta_cap' => true, 'capability_type' => 'post',
        'supports' => ['title', 'editor', 'revisions', 'custom-fields'],
    ]);
    // One public path. A listing page number belongs to the product query, not paginated post_content.
    add_rewrite_rule('^product-category/([^/]+)/page/([0-9]+)/?$', 'index.php?starter_category=$matches[1]&paged=$matches[2]', 'top');
    add_rewrite_rule('^product-category/([^/]+)/?$', 'index.php?starter_category=$matches[1]', 'top');
}

/** Include withdrawn objects when resolving ownership; trash is not included by Core's "any". */
function category_pages_for_term(int $term_id, bool $published_only = false): array {
    $ids = get_posts([
        'post_type' => 'starter_category', 'post_status' => $published_only ? 'publish' : ['publish', 'draft', 'pending', 'private', 'future', 'trash'],
        'posts_per_page' => -1, 'fields' => 'ids', 'orderby' => 'ID', 'order' => 'ASC',
        'meta_key' => 'category_collection', 'meta_value' => $term_id,
    ]);
    return array_map('intval', $ids);
}

function category_page_for_term(int $term_id, bool $published_only = true): int {
    $ids = category_pages_for_term($term_id, $published_only);
    return count($ids) === 1 ? $ids[0] : 0;
}

/** A retained content page is not a usable public category without its classification. */
function category_page_term(int $post_id): ?\WP_Term {
    $id = (int) (function_exists('get_field') ? get_field('category_collection', $post_id) : get_post_meta($post_id, 'category_collection', true));
    $term = $id ? get_term($id, 'product_collection') : null;
    return $term instanceof \WP_Term ? $term : null;
}

function protect_orphaned_category_page(): void {
    if (!is_singular('starter_category') || category_page_term(get_queried_object_id())) return;
    // Do not delete the page, clear its saved association or guess a replacement destination.
    $GLOBALS['wp_query']->set_404();
    status_header(404);
    nocache_headers();
    add_filter('redirect_canonical', '__return_false', 99);
}
add_action('wp', __NAMESPACE__ . '\\protect_orphaned_category_page', 1);

// Rank Math skips empty entries; preserve other providers and previously excluded entries.
add_filter('rank_math/sitemap/entry', static function ($url, string $type, $object) {
    if ($type === 'post' && is_object($object) && ($object->post_type ?? '') === 'starter_category' && !category_page_term((int) ($object->ID ?? 0))) return false;
    return $url;
}, 10, 3);

/** Create/open a content draft, never publish or migrate legacy fields. */
function create_category_page_draft(int $term_id): int {
    $term = get_term($term_id, 'product_collection');
    if (!$term instanceof \WP_Term) throw new \RuntimeException('Unknown product classification.');
    if (!function_exists('update_field')) throw new \RuntimeException('ACF must be active before creating category content.');
    $lock = 'starter_category_create_' . $term_id;
    $token = wp_generate_uuid4();
    if (!add_option($lock, $token, '', false)) throw new \RuntimeException('Content creation is already in progress for this category. Refresh its row before retrying.');
    $release = static function () use ($lock, $token): void {
        if (get_option($lock) === $token) delete_option($lock);
    };
    register_shutdown_function($release);
    try {
        $ids = category_pages_for_term($term_id);
        if (count($ids) > 1) throw new \RuntimeException('Multiple content pages claim this category: ' . implode(', ', $ids) . '. Resolve the associations before creating another.');
        if ($ids) {
            if (get_post_status($ids[0]) === 'trash') throw new \RuntimeException('The category content is in Trash (post ' . $ids[0] . '). Restore or resolve that record first.');
            return $ids[0];
        }
        $existing = get_page_by_path($term->slug, OBJECT, ['starter_category']);
        if ($existing) {
            if ((int) get_post_meta($existing->ID, '_starter_category_created_term', true) !== $term_id || get_post_meta($existing->ID, 'category_collection', true)) {
                throw new \RuntimeException('Category content URL is already owned by post ' . $existing->ID . '.');
            }
            $id = (int) $existing->ID; // Resume only our identifiable partial creation.
        } else {
            $id = wp_insert_post(['post_type' => 'starter_category', 'post_title' => $term->name, 'post_name' => $term->slug, 'post_status' => 'draft', 'meta_input' => ['_starter_category_created_term' => $term_id]], true);
            if (is_wp_error($id)) throw new \RuntimeException($id->get_error_message());
            $id = (int) $id;
        }
        update_field('field_category_collection', $term_id, $id);
        if ((int) get_post_meta($id, 'category_collection', true) !== $term_id) throw new \RuntimeException('Draft ' . $id . ' was created but its category association was not saved. Retry from this category to resume it.');
        return $id;
    } finally { $release(); }
}

// Unmigrated archives remain readable. A migrated page changed to draft must not expose its old term content.
add_filter('request', static function (array $vars): array {
    $slug = (string) ($vars['starter_category'] ?? '');
    if ($slug === '' || get_page_by_path($slug, OBJECT, ['starter_category'])) return $vars;
    $term = get_term_by('slug', $slug, 'product_collection');
    if (!$term instanceof \WP_Term || category_pages_for_term((int) $term->term_id)) return $vars;
    unset($vars['starter_category']);
    // Core expands the CPT query var before this filter; otherwise it still asks for a missing post.
    if (($vars['post_type'] ?? '') === 'starter_category' && ($vars['name'] ?? '') === $slug) {
        unset($vars['post_type'], $vars['name']);
    }
    $vars['product_collection'] = $slug;
    return $vars;
});

add_filter('term_link', static function (string $url, \WP_Term $term, string $taxonomy): string {
    if ($taxonomy !== 'product_collection') return $url;
    $id = category_page_for_term((int) $term->term_id);
    return $id ? (string) get_permalink($id) : $url;
}, 10, 3);

// Legacy taxonomy query URLs canonicalize to the content page, including secondary listing pages.
add_action('template_redirect', static function (): void {
    if (!is_tax('product_collection')) return;
    $term = get_queried_object();
    if (!$term instanceof \WP_Term) return;
    $ids = category_pages_for_term((int) $term->term_id);
    if (!$ids) return;
    $id = count($ids) === 1 ? $ids[0] : 0;
    if ($id && get_post_status($id) === 'publish') {
        $url = (string) get_permalink($id);
        $number = (int) get_query_var('paged');
        if ($number > 1) $url = trailingslashit($url) . 'page/' . $number . '/';
        wp_safe_redirect($url, 301); exit;
    }
    $GLOBALS['wp_query']->set_404(); status_header(404);
});

add_action('template_redirect', static function (): void {
    if (!is_singular('starter_category') || !is_paged()) return;
    $id = get_queried_object_id();
    if (metadata_exists('post', $id, 'category_show_products') && get_post_meta($id, 'category_show_products', true) === '0') {
        wp_safe_redirect(get_permalink($id), 302); exit;
    }
});

/** Sole Standard editor uses Post Type; Core omits the template control when no alternatives exist. */
function register_category_editors(array $library, callable $field): void {
    acf_add_local_field_group($library);
    acf_add_local_field_group([
        'key' => 'group_category_page_standard', 'title' => 'Category content', 'position' => 'acf_after_title',
        'label_placement' => 'top', 'instruction_placement' => 'label', 'show_in_rest' => true,
        'fields' => [$field('field_category_standard_editor', 'category_standard_editor', '', 'clone', [
            'clone' => [
                'field_tc_tab_hero', 'field_tc_intro', 'field_tc_hero_image', 'field_tc_card_image', 'field_tc_show_products',
                'field_tc_tab_sections', 'field_tc_content_sections',
                'field_tc_tab_guide', 'field_tc_guide_title', 'field_tc_long_description',
                'field_tc_tab_selection', 'field_tc_spec_items', 'field_tc_attribute_tables', 'field_tc_faq_items',
                'field_tc_tab_editorial', 'field_tc_cta_title', 'field_tc_cta_text', 'field_tc_cta_button',
            ],
            'display' => 'seamless', 'prefix_name' => 0, 'prefix_label' => 0,
        ])],
        'location' => [[
            ['param' => 'post_type', 'operator' => '==', 'value' => 'starter_category'],
        ]],
    ]);
    acf_add_local_field_group([
        'key' => 'group_category_classification', 'title' => 'Category represented by this page', 'position' => 'side',
        'fields' => [$field('field_category_collection', 'category_collection', 'Represented product category', 'taxonomy', [
            'taxonomy' => 'product_collection', 'field_type' => 'select', 'return_format' => 'id',
            'add_term' => 0, 'save_terms' => 0, 'load_terms' => 0, 'allow_null' => 1, 'required' => 1,
            'instructions' => 'This is the category represented by this content page, not its parent. Manage parents in Products → Categories. Products include descendants at every depth. One content page per category.',
        ])],
        'location' => [[['param' => 'post_type', 'operator' => '==', 'value' => 'starter_category']]],
    ]);
}

add_filter('acf/validate_value/key=field_category_collection', static function ($valid, $value) {
    if ($valid !== true || !$value) return $valid;
    $term = get_term((int) $value, 'product_collection');
    if (!$term instanceof \WP_Term) return __('Choose an existing product classification.', 'b2b-starter');
    // The native AJAX validation request precedes acf/save_post form initialization.
    $post_id = (int) acf_get_form_data('post_id');
    if (!$post_id && isset($_POST['_acf_post_id']) && is_scalar($_POST['_acf_post_id'])) {
        $post_id = absint(wp_unslash((string) $_POST['_acf_post_id']));
    }
    $others = array_diff(category_pages_for_term((int) $value), [$post_id]);
    return $others ? __('This classification already has a category page. Edit that page instead.', 'b2b-starter') : $valid;
}, 10, 2);

add_action('product_collection_edit_form', static function (\WP_Term $term): void {
    $id = category_page_for_term((int) $term->term_id, false);
    if (!$id) return;
    printf('<p>%s <a href="%s">%s</a></p>', esc_html__('This screen manages classification only.', 'b2b-starter'), esc_url(get_edit_post_link($id, 'raw')), esc_html__('Edit category page content', 'b2b-starter'));
});

/** Explicit retirement only: preserve saved content and archive the removed native assignment. */
function retire_category_page_template(int $id): void {
    if (get_post_type($id) !== 'starter_category') return;
    $previous = get_post_meta($id, '_wp_page_template', true);
    if (!in_array($previous, [
        'page-templates/category-catalogue.php', 'page-templates/category-conversion.php', 'page-templates/category-editorial.php',
    ], true)) return;
    // A retired example path may now be a valid customer template for this record.
    if (isset(wp_get_theme()->get_page_templates(get_post($id))[$previous])) return;
    update_post_meta($id, '_starter_retired_category_template', $previous);
    if (get_post_meta($id, '_starter_retired_category_template', true) === $previous) update_post_meta($id, '_wp_page_template', 'default');
}

/** Explicit, additive migration. Caller backs up term metadata; no automatic activation-time database writes. */
function migrate_category_page(int $term_id, string $status = 'publish'): int {
    if (!function_exists('acf_add_local_field_group')) throw new \RuntimeException('ACF must be active before migration.');
    $term = get_term($term_id, 'product_collection');
    if (!$term instanceof \WP_Term) throw new \RuntimeException('Unknown product classification.');
    if (!in_array($status, ['publish', 'draft', 'pending', 'private'], true)) throw new \RuntimeException('Unsupported category import status.');
    $ids = category_pages_for_term($term_id);
    if (count($ids) > 1) throw new \RuntimeException('Multiple content pages claim this category.');
    $existing = $ids[0] ?? 0;
    if ($existing) {
        if (get_post_status($existing) === 'trash') throw new \RuntimeException('Restore the existing category page from Trash before migration.');
        retire_category_page_template($existing);
        return $existing;
    }
    if (get_page_by_path($term->slug, OBJECT, ['starter_category'])) throw new \RuntimeException('Category page slug already owned by another classification.');
    $id = wp_insert_post(['post_type' => 'starter_category', 'post_title' => $term->name, 'post_name' => $term->slug, 'post_status' => 'draft'], true);
    if (is_wp_error($id)) throw new \RuntimeException($id->get_error_message());
    foreach (get_term_meta($term_id) as $key => $values) {
        if (!str_starts_with(ltrim($key, '_'), 'category_') && !str_starts_with($key, 'rank_math_')) continue;
        foreach ($values as $value) add_post_meta($id, $key, maybe_unserialize($value));
    }
    update_field('field_category_collection', $term_id, $id);
    if ((int) get_post_meta($id, 'category_collection', true) !== $term_id) {
        throw new \RuntimeException('Category association was not saved. Draft ' . $id . ' was retained; reconcile the existing page before retrying.');
    }
    update_post_meta($id, '_wp_page_template', 'default');
    update_post_meta($id, '_starter_category_migrated_term', $term_id);
    $published = wp_update_post(['ID' => $id, 'post_status' => $status], true);
    if (is_wp_error($published)) throw new \RuntimeException($published->get_error_message());
    return (int) $id;
}
