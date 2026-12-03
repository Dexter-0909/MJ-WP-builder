<?php
/**
 * B2B Starter seed. Invoked by harness as:
 * wp eval-file seed.php <staged-media-map> <staged-site-data>
 */

if (!defined('ABSPATH')) {
    exit('CLI only');
}

/** Validate this Starter import contract before any content writes. Parent-first order is intentional. */
function starter_validate_category_input(array $data): void {
    $terms = $data['terms'] ?? [];
    $products = $data['products'] ?? [];
    if (!is_array($terms) || !is_array($products)) throw new RuntimeException('Seed terms and products must be arrays');
    $known = [];
    foreach ($terms as $row) {
        if (!is_array($row) || !is_string($row['slug'] ?? null) || trim($row['slug']) === '' || !is_string($row['name'] ?? null) || trim($row['name']) === '') {
            throw new RuntimeException('Seed category requires a nonempty slug and name');
        }
        $slug = $row['slug'];
        if (isset($known[$slug])) throw new RuntimeException('Duplicate seed category slug: ' . $slug);
        $parent = $row['parent'] ?? '';
        if (!is_string($parent) || ($parent !== '' && !isset($known[$parent]))) throw new RuntimeException('Seed category parent must appear before child: ' . (is_scalar($parent) ? (string) $parent : '(invalid parent)'));
        if (!in_array($row['status'] ?? 'publish', ['publish', 'draft', 'pending', 'private'], true)) throw new RuntimeException('Seed category status must be publish, draft, pending or private; set scheduled publication in the native editor');
        $known[$slug] = true;
    }
    foreach ($products as $product) {
        if (!is_array($product) || !is_array($product['terms'] ?? [])) throw new RuntimeException('Product category references must be an array');
        foreach ($product['terms'] ?? [] as $slug) {
            if (!is_string($slug) || !isset($known[$slug])) throw new RuntimeException('Product references an unknown seed category: ' . (is_scalar($slug) ? (string) $slug : '(invalid reference)'));
        }
    }
}

/** Resolve new article authors before importing identity, catalogue or page data. */
function starter_prepare_news(array $data): array {
    // This explicitly requested initializer may create the example user/portrait.
    // Preflight is not a transaction for that initializer or the entire import.
    $example_author = !empty($data['authors']['starter_example']) && function_exists('Starter\\Model\\Authors\\initialize_example_author')
        ? \Starter\Model\Authors\initialize_example_author() : 0;
    $prepared = [];
    $seen = [];
    foreach ($data['news'] ?? [] as $news) {
        $slug = $news['slug'];
        // A later row for the same slug updates the first row's article; like
        // an already saved article, it does not reassign or revalidate its author.
        if (!isset($seen[$slug]) && !get_page_by_path($slug, OBJECT, ['post'])) {
            if (!empty($news['author'])) {
                $user = $news['author'] === 'starter_example' ? get_userdata($example_author) : get_user_by('login', $news['author']);
                if (!$user || !user_can($user->ID, 'edit_posts')) {
                    throw new InvalidArgumentException("Unknown or ineligible article author for {$slug}");
                }
                $news['post_author'] = (int) $user->ID;
            }
            $author_id = (int) ($news['post_author'] ?? get_current_user_id());
            if (!$author_id || !get_userdata($author_id) || !user_can($author_id, 'edit_posts')) {
                throw new InvalidArgumentException("Seed article {$slug} requires an existing author with edit_posts permission");
            }
            $news['post_author'] = $author_id;
        }
        $seen[$slug] = true;
        $prepared[] = $news;
    }
    return $prepared;
}

function starter_upsert(string $post_type, string $slug, array $payload): int {
    $existing = get_page_by_path($slug, OBJECT, [$post_type]);
    $fields = [
        'post_type' => $post_type,
        'post_status' => $payload['status'] ?? 'publish',
        'post_name' => $slug,
        'post_title' => $payload['title'],
        'post_content' => $payload['content'] ?? '',
        'post_excerpt' => $payload['excerpt'] ?? '',
    ];
    if (!$existing && $post_type === 'post') {
        $author_id = (int) ($payload['post_author'] ?? get_current_user_id());
        if (!$author_id || !get_userdata($author_id) || !user_can($author_id, 'edit_posts')) {
            throw new InvalidArgumentException("Seed article {$slug} requires an existing author with edit_posts permission");
        }
        $fields['post_author'] = $author_id;
    }
    $post_id = $existing instanceof WP_Post
        ? wp_update_post(array_merge($fields, ['ID' => $existing->ID]), true)
        : wp_insert_post($fields, true);
    if (is_wp_error($post_id)) {
        throw new RuntimeException("Seed post {$slug} failed: " . $post_id->get_error_message());
    }
    return (int) $post_id;
}

function starter_thumbnail(int $post_id, array $map, string $key, string $alt): void {
    if ($key === '' || !isset($map[$key])) {
        return;
    }
    $attachment_id = (int) $map[$key];
    set_post_thumbnail($post_id, $attachment_id);
    if ($alt !== '') {
        update_post_meta($attachment_id, '_wp_attachment_image_alt', $alt);
    }
}

function starter_spec_rows($raw, string $label_key, string $value_key): array {
    if (is_string($raw)) {
        $raw = preg_split('/\r?\n/', $raw) ?: [];
    }
    $rows = [];
    foreach (is_array($raw) ? $raw : [] as $item) {
        if (is_array($item)) {
            $label = trim((string) ($item['label'] ?? $item[$label_key] ?? ''));
            $value = trim((string) ($item['value'] ?? $item[$value_key] ?? ''));
        } else {
            $parts = array_map('trim', explode('|', (string) $item, 2));
            $label = $parts[0] ?? '';
            $value = $parts[1] ?? '';
        }
        if ($label !== '') $rows[] = [$label_key => $label, $value_key => $value];
    }
    return $rows;
}

/** Explicit content imports use field keys and accept structured arrays or legacy text rows. */
function starter_import_acf(array $values, $object_id): void {
    if (!function_exists('update_field')) return;
    static $fields = null;
    if ($fields === null) {
        $fields = [];
        foreach (acf_get_field_groups() as $group) {
            foreach (acf_get_fields($group) ?: [] as $field) {
                // Seamless Clone returns editor-scoped keys, which update_field cannot resolve.
                // Only import through a registered storage definition with the same name.
                $registered = acf_get_field($field['key']);
                if ($registered && $registered['name'] === $field['name']) $fields[$field['name']] = $registered;
            }
        }
    }
    foreach ($values as $name => $value) {
        $field = $fields[$name] ?? null;
        if (!$field) throw new InvalidArgumentException("Unregistered ACF import field {$name}");
        if ($field && $field['type'] === 'repeater') {
            $sub_fields = $field['sub_fields'] ?? [];
            $scalar_types = ['text', 'textarea', 'number', 'select', 'wysiwyg'];
            $legacy_pair = count($sub_fields) === 2
                && in_array($sub_fields[0]['type'], $scalar_types, true)
                && in_array($sub_fields[1]['type'], $scalar_types, true);
            if ($legacy_pair) {
                $value = starter_spec_rows($value, $sub_fields[0]['name'], $sub_fields[1]['name']);
            } elseif ($value === '') {
                $value = [];
            } elseif (!is_array($value)) {
                throw new InvalidArgumentException("Structured repeater {$name} requires an array");
            }
        }
        update_field($field['key'], $value, $object_id);
    }
    if (!function_exists('Starter\\Model\\legacy_row_fields')) return;
    foreach (\Starter\Model\legacy_row_fields() as $name => $legacy) {
        if (array_key_exists($name, $values) || !array_key_exists($legacy, $values) || !isset($fields[$name])) continue;
        $field = $fields[$name];
        update_field($field['key'], starter_spec_rows($values[$legacy], $field['sub_fields'][0]['name'], $field['sub_fields'][1]['name']), $object_id);
    }
}

/** Explicit source keys resolve to the destination map; a blank key clears media. */
function starter_seed_media_id($key, array $media_map, string $context): int {
    if (!is_string($key)) throw new InvalidArgumentException($context . ' requires a media key string');
    if ($key === '') return 0;
    if (empty($media_map[$key]) || (int) $media_map[$key] <= 0) throw new InvalidArgumentException($context . ' references missing media: ' . $key);
    return (int) $media_map[$key];
}

/** Explicit identity inputs use destination media; an omitted logo stays untouched. */
function starter_seed_site_identity(array $identity, array $media_map): void {
    $logo_id = null;
    if (array_key_exists('logo_key', $identity)) {
        $logo_id = starter_seed_media_id($identity['logo_key'], $media_map, 'Site logo');
        if ($logo_id && !wp_attachment_is_image($logo_id)) {
            throw new InvalidArgumentException('Site logo must reference an image attachment');
        }
    }
    $site_title = trim((string) ($identity['title'] ?? ''));
    $tagline = trim((string) ($identity['tagline'] ?? ''));
    if ($site_title !== '') update_option('blogname', $site_title);
    if ($tagline !== '') update_option('blogdescription', $tagline);
    if ($logo_id !== null) set_theme_mod('custom_logo', $logo_id);
}

/** Resolve only the declared media fields in an existing structured repeater. */
function starter_seed_media_rows(array $values, string $field, array $keys, array $media_map): array {
    if (isset($values[$field]) && is_array($values[$field])) {
        foreach ($values[$field] as &$row) {
            if (!is_array($row)) continue;
            foreach ($keys as $key => $name) {
                if (!array_key_exists($key, $row)) continue;
                $row[$name] = starter_seed_media_id($row[$key], $media_map, $field . '.' . $key);
                unset($row[$key]);
            }
        }
        unset($row);
    }
    return $values;
}

function starter_category_seed_acf(array $category, array $media_map): array {
    $values = starter_seed_media_rows($category['acf'] ?? [], 'category_content_sections', [
        'image_key' => 'image', 'video_key' => 'video', 'video_poster_key' => 'video_poster',
    ], $media_map);
    unset($values['category_template']); // Retired layout input is not a content field.
    return $values;
}

function starter_product_seed_acf(array $product, array $media_map): array {
    $values = $product['acf'] ?? [];
    foreach ([
        ['product_quick_specs', 'quick_specs', 'quick_label', 'quick_value'],
        ['product_specifications', 'spec_table', 'spec_label', 'spec_value'],
        ['product_faq_items', 'product_faq', 'faq_question', 'faq_answer'],
    ] as [$target, $legacy, $label_key, $value_key]) {
        if (!array_key_exists($target, $values) && array_key_exists($legacy, $values)) {
            $values[$target] = starter_spec_rows($values[$legacy], $label_key, $value_key);
        }
        unset($values[$legacy]);
    }
    $values['product_details_body'] = (string) ($values['product_details_body'] ?? $product['content'] ?? '');
    if (array_key_exists('gallery_keys', $product)) {
        $values['product_gallery'] = array_values(array_filter(array_map(
            static fn ($key): int => starter_seed_media_id($key, $media_map, 'Product gallery'),
            (array) $product['gallery_keys']
        )));
    }
    return starter_seed_media_rows($values, 'product_certificates', [
        'badge_key' => 'badge', 'document_key' => 'document',
    ], $media_map);
}

/** Resolve application media keys on the destination site before writing its record. */
function starter_industry_seed_acf(array $industry, array $media_map): array {
    return starter_seed_media_rows($industry['acf'] ?? [], 'industry_modules', [
        'image_key' => 'image', 'video_key' => 'video', 'video_poster_key' => 'video_poster',
    ], $media_map);
}

/** Resolve explicit Home media/relationship declarations without machine-specific IDs. */
function starter_home_seed_acf(array $page, array $media_map): array {
    $values = $page['acf'] ?? [];
    foreach (['home_clients', 'home_application_items', 'home_documents'] as $name) {
        if (!isset($values[$name]) || !is_array($values[$name])) continue;
        foreach ($values[$name] as &$row) {
            if (!is_array($row)) continue;
            foreach (['image_key' => 'image', 'file_key' => 'file'] as $key => $field_name) {
                if (array_key_exists($key, $row)) { $row[$field_name] = (int) ($media_map[$row[$key]] ?? 0); unset($row[$key]); }
            }
        }
        unset($row);
    }
    foreach ($page['acf_media_keys'] ?? [] as $name => $key) {
        if (in_array($name, ['home_delivery_image', 'home_quality_image', 'home_proof_image'], true)) $values[$name] = (int) ($media_map[$key] ?? 0);
    }
    if (array_key_exists('article_slugs', $page)) {
        $values['home_articles'] = [];
        foreach ($page['article_slugs'] as $slug) {
            $post = get_page_by_path($slug, OBJECT, 'post');
            if ($post instanceof WP_Post && $post->post_status === 'publish') $values['home_articles'][] = (int) $post->ID;
        }
    }
    return $values;
}

/** Explicit About gallery imports preserve selected media order and explicit clearing. */
function starter_about_seed_acf(array $page, array $media_map): array {
    $values = $page['acf'] ?? [];
    if (array_key_exists('gallery_keys', $page)) {
        $values['about_gallery'] = array_values(array_filter(array_map(
            static fn ($key): int => (int) ($media_map[$key] ?? 0),
            (array) $page['gallery_keys']
        )));
    }
    return $values;
}

function starter_rebuild_nav_enabled(): bool {
    global $args;
    $enabled = isset($args[2]) ? $args[2] : 'true';
    return trim((string) $enabled) !== 'false';
}

function starter_specs(array $rows): array {
    $output = [];
    foreach ($rows as $row) {
        $output[] = [
            'field_starter_spec_label' => (string) ($row['label'] ?? ''),
            'field_starter_spec_value' => (string) ($row['value'] ?? ''),
        ];
    }
    return $output;
}

function starter_add_menu_item(array $item, int $menu_id, int $parent_id = 0): int {
    $args = [
        'menu-item-title' => $item['label'],
        'menu-item-status' => 'publish',
        'menu-item-parent-id' => $parent_id,
    ];

    if (!empty($item['term_id'])) {
        $args['menu-item-type'] = 'taxonomy';
        $args['menu-item-object'] = $item['taxonomy'] ?? 'product_collection';
        $args['menu-item-object-id'] = (int) $item['term_id'];
        $args['menu-item-url'] = (string) get_term_link((int) $item['term_id'], $args['menu-item-object']);
    } elseif (!empty($item['object_id'])) {
        $args['menu-item-type'] = 'post_type';
        $args['menu-item-object'] = 'page';
        $args['menu-item-object-id'] = (int) $item['object_id'];
        $args['menu-item-url'] = (string) get_permalink((int) $item['object_id']);
    } else {
        $args['menu-item-type'] = 'custom';
        $args['menu-item-object'] = 'custom';
        $args['menu-item-url'] = (string) $item['url'];
    }

    $created = wp_update_nav_menu_item($menu_id, 0, $args);
    if (is_wp_error($created)) {
        throw new RuntimeException('Seed menu item failed: ' . $created->get_error_message());
    }
    $item_id = (int) $created;

    foreach ($item['children'] ?? [] as $child) {
        starter_add_menu_item($child, $menu_id, $item_id);
    }

    return $item_id;
}

function starter_rebuild_menu(array $items): void {
    // Fresh acceptance site: remove every nav item, including orphans with empty object_id.
    $all_items = get_posts(['post_type' => 'nav_menu_item', 'numberposts' => -1, 'fields' => 'ids']);
    foreach ($all_items as $item_id) {
        wp_delete_post((int) $item_id, true);
    }

    $menu = wp_get_nav_menu_object('Primary');
    $menu_id = $menu ? (int) $menu->term_id : (int) wp_create_nav_menu('Primary');
    if (is_wp_error($menu_id) || $menu_id <= 0) {
        throw new RuntimeException('Seed menu failed');
    }

    foreach ($items as $item) {
        starter_add_menu_item($item, $menu_id);
    }

    $locations = get_nav_menu_locations();
    $locations['primary'] = $menu_id;
    set_theme_mod('nav_menu_locations', $locations);
}

/* ---------- Load staged inputs ---------- */

$media_map_file = isset($args[0]) ? $args[0] : '';
$data_file = isset($args[1]) ? $args[1] : '';
if ($media_map_file === '' || !file_exists($media_map_file)) {
    throw new RuntimeException('Media map argument is required');
}
if ($data_file === '' || !file_exists($data_file)) {
    throw new RuntimeException('Site data argument is required');
}
$media_map = json_decode((string) file_get_contents($media_map_file), true);
$data = json_decode((string) file_get_contents($data_file), true);
if (!is_array($media_map) || !is_array($data)) {
    throw new RuntimeException('Seed inputs are invalid');
}
starter_validate_category_input($data);

// Explicit imports write contacts to the shared Profile, not both storage locations.
// Canonical values, including a blank, override the older theme_mods input shape.
$profile_values = $data['global_options'] ?? [];
if (!is_array($profile_values)) throw new RuntimeException('global_options must be an object');
$theme_values = $data['theme_mods'] ?? [];
if (!is_array($theme_values)) throw new RuntimeException('theme_mods must be an object');
if (!function_exists('Starter\\Model\\profile_contact_field_keys')) throw new RuntimeException('Business profile contact fields are unavailable');
foreach (\Starter\Model\profile_contact_field_keys() as $name => $_key) {
    if (!array_key_exists($name, $profile_values) && array_key_exists($name, $theme_values)) {
        $profile_values[$name] = $theme_values[$name];
    }
    if (!array_key_exists($name, $profile_values)) continue;
    $value = $profile_values[$name];
    if (!is_string($value) || ($name === 'contact_email' && $value !== '' && !is_email($value))) {
        throw new InvalidArgumentException("Invalid public contact value {$name}");
    }
    $profile_values[$name] = $name === 'contact_address' ? sanitize_textarea_field($value) : sanitize_text_field($value);
}
if ($profile_values && !function_exists('update_field')) throw new RuntimeException('ACF is unavailable for Business profile values');

// Validate the effective native Page mappings before this import writes data.
// Keep legacy defaults; explicit map entries can override them with a client
// template or "default" without depending on Starter's labels or filenames.
$declared_templates = $data['page_templates'] ?? [];
if (!is_array($declared_templates)) throw new RuntimeException('page_templates must be an object');
$page_templates = array_replace([
    'about' => 'page-templates/about.php',
    'contact' => 'page-templates/contact.php',
], $declared_templates);
$available_templates = wp_get_theme()->get_page_templates(null, 'page');
foreach ($data['pages'] ?? [] as $key => $_page) {
    if (!array_key_exists($key, $page_templates)) continue;
    $choice = $page_templates[$key];
    if (!is_string($choice) || ($choice !== '' && $choice !== 'default' && !isset($available_templates[$choice]))) {
        throw new RuntimeException("Seed page {$key} has an unavailable native Page template");
    }
}

$prepared_news = starter_prepare_news($data);

/* ---------- Verified site identity ---------- */

if (is_array($data['site_identity'] ?? null)) {
    starter_seed_site_identity($data['site_identity'], $media_map);
}

/* ---------- Product categories ---------- */

$term_ids = [];
foreach ($data['terms'] ?? [] as $row) {
    $parent_slug = (string) ($row['parent'] ?? '');
    if ($parent_slug !== '' && !isset($term_ids[$parent_slug])) {
        throw new RuntimeException('Seed category parent must appear before child: ' . $parent_slug);
    }
    $parent_id = $parent_slug !== '' ? $term_ids[$parent_slug] : 0;
    $existing = term_exists($row['slug'], 'product_collection');
    if (is_array($existing)) {
        $term_id = (int) reset($existing);
        $updated = wp_update_term($term_id, 'product_collection', ['name' => $row['name'], 'description' => $row['description'] ?? '', 'parent' => $parent_id]);
        if (is_wp_error($updated)) throw new RuntimeException('Seed term update failed: ' . $updated->get_error_message());
    } else {
        $created = wp_insert_term($row['name'], 'product_collection', ['slug' => $row['slug'], 'description' => $row['description'] ?? '', 'parent' => $parent_id]);
        if (is_wp_error($created)) {
            throw new RuntimeException('Seed term failed: ' . $created->get_error_message());
        }
        $term_id = (int) $created['term_id'];
    }
    // Migration is additive; an explicit seed imports supplied values into the content owner.
    $linked_pages = \Starter\Model\category_pages_for_term($term_id);
    if (count($linked_pages) > 1) throw new RuntimeException('Multiple content pages claim seed category: ' . $row['slug']);
    $category_page = $linked_pages[0] ?? \Starter\Model\migrate_category_page($term_id, 'draft');
    if (get_post_status($category_page) === 'trash') throw new RuntimeException('Restore the existing seed category page from Trash before importing');
    $category_acf = starter_category_seed_acf($row, $media_map);
    starter_import_acf($category_acf, $category_page);
    // Existing explicit template assignments are content; ordinary imports preserve them.
    if (function_exists('update_field') && !empty($row['hero_image_key']) && isset($media_map[$row['hero_image_key']])) {
        update_field('field_tc_hero_image', (int) $media_map[$row['hero_image_key']], $category_page);
    }
    $saved_category = wp_update_post(['ID' => $category_page, 'post_title' => $row['name'], 'post_status' => $row['status'] ?? 'publish'], true);
    if (is_wp_error($saved_category)) throw new RuntimeException('Seed category page failed: ' . $saved_category->get_error_message());
    $term_ids[$row['slug']] = $term_id;
}

/* ---------- Products ---------- */

$product_ids = [];
foreach ($data['products'] ?? [] as $product) {
    $product_acf = starter_product_seed_acf($product, $media_map);
    // New Starter products own this section in ACF; existing live products keep
    // their main-editor body until an explicitly requested content replacement.
    $product['content'] = '';
    $product_id = starter_upsert('starter_product', $product['slug'], $product);
    $product_ids[] = $product_id;
    $assigned = array_values(array_intersect_key($term_ids, array_flip($product['terms'] ?? [])));
    if ($assigned) {
        wp_set_object_terms($product_id, $assigned, 'product_collection', false);
    }
    starter_thumbnail($product_id, $media_map, $product['image_key'] ?? '', $product['image_alt'] ?? '');
    if (function_exists('update_field')) {
        starter_import_acf($product_acf, $product_id);
        // Remove v1 lighting-specific scalar fields so admin sees one generic contract.
        foreach (['wattage', 'efficacy', 'ip_rating', 'field_starter_wattage', 'field_starter_efficacy', 'field_starter_ip'] as $legacy) {
            delete_post_meta($product_id, $legacy);
        }
    }
}

/* ---------- Industries ---------- */

$industry_ids = [];
foreach ($data['industries'] ?? [] as $industry) {
    if (array_key_exists('product_slugs', $industry)) {
        $selected = [];
        foreach ((array) $industry['product_slugs'] as $slug) {
            $product = get_page_by_path((string) $slug, OBJECT, 'starter_product');
            if (!$product || $product->post_status !== 'publish') {
                throw new InvalidArgumentException('Industry example references a missing published product: ' . (string) $slug);
            }
            $selected[] = (int) $product->ID;
        }
        $industry['acf']['industry_products'] = array_values(array_unique($selected));
    }
    $industry['acf'] = starter_industry_seed_acf($industry, $media_map);
    $industry['acf']['industry_body'] = (string) ($industry['acf']['industry_body'] ?? $industry['content'] ?? '');
    $industry['content'] = '';
    $industry_id = starter_upsert('starter_industry', $industry['slug'], $industry);
    $industry_ids[] = $industry_id;
    starter_thumbnail($industry_id, $media_map, $industry['image_key'] ?? '', $industry['image_alt'] ?? '');
    starter_import_acf($industry['acf'] ?? [], $industry_id);
}

/* ---------- Guides and news ---------- */

$guide_ids = [];
foreach ($data['guides'] ?? [] as $guide) {
    $guide_id = starter_upsert('starter_guide', $guide['slug'], $guide);
    $guide_ids[] = $guide_id;
    starter_thumbnail($guide_id, $media_map, $guide['image_key'] ?? '', $guide['image_alt'] ?? '');
}

$news_ids = [];
foreach ($prepared_news as $news) {
    $news_id = starter_upsert('post', $news['slug'], $news);
    $news_ids[] = $news_id;
    starter_thumbnail($news_id, $media_map, $news['image_key'] ?? '', $news['image_alt'] ?? '');
    $category_ids = [];
    foreach ($news['categories'] ?? [] as $category_name) {
        $category = term_exists($category_name, 'category');
        if (!$category) $category = wp_insert_term($category_name, 'category');
        if (is_array($category)) $category_ids[] = (int) $category['term_id'];
    }
    if ($category_ids) wp_set_post_terms($news_id, $category_ids, 'category');
}

/* ---------- Pages ---------- */

$page_ids = [];
foreach ($data['pages'] ?? [] as $key => $page) {
    $page = array_merge($page, ['status' => 'publish']);
    if ($key === 'about') {
        $page['acf']['about_story'] = (string) ($page['acf']['about_story'] ?? $page['content'] ?? '');
        $page['content'] = '';
    }
    $page_ids[$key] = starter_upsert('page', $page['slug'], $page);
    starter_thumbnail($page_ids[$key], $media_map, $page['image_key'] ?? '', $page['image_alt'] ?? '');
    if (isset($page_templates[$key])) {
        update_post_meta($page_ids[$key], '_wp_page_template', $page_templates[$key]);
    }
    if ($key === 'home') $page['acf'] = starter_home_seed_acf($page, $media_map);
    if ($key === 'about') $page['acf'] = starter_about_seed_acf($page, $media_map);
    if (!empty($page['company_image_key']) && isset($media_map[$page['company_image_key']])) $page['acf']['home_company_image'] = (int) $media_map[$page['company_image_key']];
    starter_import_acf($page['acf'] ?? [], $page_ids[$key]);
}
// Partial explicit imports must not reset bindings for omitted Home/Blog pages.
if (isset($page_ids['home'])) {
    update_option('show_on_front', 'page');
    update_option('page_on_front', $page_ids['home']);
}
if (isset($page_ids['news'])) update_option('page_for_posts', $page_ids['news']);

/* ---------- Editable global options ---------- */

if (function_exists('update_field') && !empty($profile_values)) {
    $profile_id = function_exists('Starter\\Model\\ensure_profile_post') ? \Starter\Model\ensure_profile_post() : 0;
    if (!$profile_id) throw new RuntimeException('Business profile is unavailable');
    starter_import_acf($profile_values, $profile_id);
}

/* ---------- Verified site settings from the client plan ---------- */
foreach ($theme_values as $name => $value) {
    if (in_array($name, ['brand_primary', 'brand_accent', 'brand_surface'], true)) {
        $value = sanitize_hex_color((string) $value);
    } else {
        continue;
    }
    if (is_string($value) && $value !== '') set_theme_mod($name, $value);
}

/* ---------- Navigation ---------- */

/** Preserve public destinations; promote descendants past unpublished content without changing the taxonomy. */
function starter_category_menu_items(array $term_ids, int $parent_id = 0): array {
    $items = [];
    foreach ($term_ids as $term_id) {
        $term = get_term($term_id, 'product_collection');
        if (!$term || is_wp_error($term) || (int) $term->parent !== $parent_id) continue;
        $children = starter_category_menu_items($term_ids, (int) $term_id);
        $pages = \Starter\Model\category_pages_for_term((int) $term_id);
        if ($pages && (count($pages) !== 1 || get_post_status($pages[0]) !== 'publish')) {
            array_push($items, ...$children);
            continue;
        }
        $items[] = [
            'label' => $term->name,
            'term_id' => $term_id,
            'taxonomy' => 'product_collection',
            'children' => $children,
        ];
    }
    return $items;
}
$product_children = starter_category_menu_items($term_ids);
$industry_children = array_values(array_map(
    static fn (int $post_id): array => [
        'label' => get_the_title($post_id),
        'url' => get_permalink($post_id),
    ],
    array_values(array_filter($industry_ids, static fn (int $id): bool => get_post_status($id) === 'publish'))
));
$guide_children = array_values(array_map(
    static fn (int $post_id): array => [
        'label' => get_the_title($post_id),
        'url' => get_permalink($post_id),
    ],
    $guide_ids
));

if (starter_rebuild_nav_enabled()) {
$primary_items = [
    ['label' => 'Home', 'object_id' => $page_ids['home']],
    [
        'label' => 'Products',
        'url' => (string) get_post_type_archive_link('starter_product'),
        'children' => $product_children,
    ],
    ['label' => 'About us', 'object_id' => $page_ids['about']],
    ['label' => 'Blog', 'object_id' => $page_ids['news']],
    ['label' => 'Contact', 'object_id' => $page_ids['contact']],
];
$industry_type = get_post_type_object('starter_industry');
$industry_archive = get_post_type_archive_link('starter_industry');
if ($industry_type && $industry_type->show_in_nav_menus && $industry_archive) {
    array_splice($primary_items, 2, 0, [[
        'label' => 'Industry',
        'url' => (string) $industry_archive,
        'children' => $industry_children,
    ]]);
}
starter_rebuild_menu($primary_items);
}

flush_rewrite_rules();
wp_cache_flush();

echo wp_json_encode([
    'result' => 'ok',
    'products' => count($product_ids),
    'categories' => count($term_ids),
    'industries' => count($industry_ids),
    'guides' => count($guide_ids),
    'news' => count($news_ids),
    'pages' => count($page_ids),
]) . "\n";
