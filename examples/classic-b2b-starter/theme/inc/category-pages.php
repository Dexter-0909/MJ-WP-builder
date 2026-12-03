<?php
namespace Starter\Theme;
defined('ABSPATH') || exit;

function category_current_term(): ?\WP_Term {
    $object = get_queried_object();
    if ($object instanceof \WP_Term) return $object;
    if (!$object instanceof \WP_Post || $object->post_type !== 'starter_category') return null;
    $id = (int) get_field('category_collection', $object->ID);
    $term = $id ? get_term($id, 'product_collection') : null;
    return $term instanceof \WP_Term ? $term : null;
}

/** The page is the sole owner after migration. Saved empties never fall back to term metadata. */
function category_content_object(int $term_id) {
    if (is_singular('starter_category')) {
        $current = category_current_term();
        if ($current && $current->term_id === $term_id) return get_queried_object_id();
    }
    $id = \Starter\Model\category_page_for_term($term_id);
    return $id ?: 'product_collection_' . $term_id;
}

function category_meta_exists(int $term_id, string $name): bool {
    $object = category_content_object($term_id);
    return metadata_exists(is_int($object) ? 'post' : 'term', is_int($object) ? $object : $term_id, $name);
}

function category_product_query(): \WP_Query {
    if (!is_singular('starter_category')) return $GLOBALS['wp_query'];
    $term = category_current_term();
    return new \WP_Query([
        'post_type' => 'starter_product', 'post_status' => 'publish',
        'posts_per_page' => max(1, (int) get_option('posts_per_page')), 'paged' => max(1, (int) get_query_var('paged')),
        'tax_query' => [['taxonomy' => 'product_collection', 'field' => 'term_id', 'terms' => $term ? [$term->term_id] : [0], 'include_children' => true]],
    ]);
}

// A category content post has a separate product query; Core cannot infer its last listing page.
add_action('wp', static function (): void {
    if (!is_singular('starter_category') || (int) get_query_var('paged') < 2) return;
    $id = get_queried_object_id();
    if (metadata_exists('post', $id, 'category_show_products') && get_post_meta($id, 'category_show_products', true) === '0') return;
    $products = category_product_query();
    if ((int) get_query_var('paged') <= max(1, (int) $products->max_num_pages)) return;
    $GLOBALS['wp_query']->set_404();
    status_header(404);
    nocache_headers();
    add_filter('redirect_canonical', '__return_false', 99); // Do not guess the first page for a known out-of-range request.
}, 5);

/** Use the category's product-page number rather than singular post-content pagination. */
function category_listing_canonical(string $canonical, ?\WP_Post $post = null): string {
    $page = (int) get_query_var('paged');
    if ($canonical === '' || !is_singular('starter_category') || $page < 2) return $canonical;
    $id = get_queried_object_id();
    if ($post && $post->ID !== $id) return $canonical;
    $base = (string) get_permalink($id);
    if ($canonical !== $base) return $canonical; // Preserve another explicit canonical owner.
    global $wp_rewrite;
    return $wp_rewrite->using_permalinks()
        ? user_trailingslashit(trailingslashit($base) . $wp_rewrite->pagination_base . '/' . $page, 'paged')
        : add_query_arg('paged', $page, $base);
}
add_filter('get_canonical_url', __NAMESPACE__ . '\\category_listing_canonical', 20, 2);
add_filter('rank_math/frontend/canonical', static function (string $canonical): string {
    if (get_post_meta(get_queried_object_id(), 'rank_math_canonical_url', true) !== '') return $canonical;
    return category_listing_canonical($canonical);
}, 20);
add_filter('rank_math/frontend/title', static function (string $title): string {
    $page = (int) get_query_var('paged');
    return $title !== '' && is_singular('starter_category') && $page > 1
        ? $title . ' — ' . sprintf(__('Page %d', 'b2b-starter'), $page)
        : $title;
}, 20);

function render_category_page(string $layout = 'standard'): void {
    if (!category_current_term()) {
        get_template_part('404');
        return;
    }
    render_category_archive($layout);
}
