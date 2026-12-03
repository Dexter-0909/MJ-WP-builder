<?php
/** Local WordPress integration probe for the six ACF PRO feature families. */

add_action('acf/init', static function (): void {
    if (!function_exists('acf_add_options_page')) return;

    $parent_page = acf_add_options_page([
        'page_title' => 'ACF Lab Options', 'menu_title' => 'ACF Lab Options',
        'menu_slug' => 'acf-lab-options', 'redirect' => false,
    ]);
    $child_page = acf_add_options_sub_page([
        'page_title' => 'ACF Lab Child Options', 'menu_title' => 'Child Options',
        'menu_slug' => 'acf-lab-options-child', 'parent_slug' => 'acf-lab-options',
    ]);

    acf_add_local_field_group([
        'key' => 'group_acf_lab_clone_sources', 'title' => 'ACF lab clone sources', 'active' => false,
        'fields' => [
            ['key' => 'field_acf_lab_clone_source', 'name' => 'acf_lab_clone_source', 'label' => 'Clone source', 'type' => 'text'],
            ['key' => 'field_acf_lab_clone_source_inline', 'name' => 'acf_lab_clone_source_inline', 'label' => 'Seamless clone source', 'type' => 'text'],
        ],
    ]);
    acf_add_local_field_group([
        'key' => 'group_acf_lab_options', 'title' => 'ACF lab options',
        'fields' => [['key' => 'field_acf_lab_note', 'name' => 'acf_lab_note', 'label' => 'Global note', 'type' => 'text']],
        'location' => [[['param' => 'options_page', 'operator' => '==', 'value' => 'acf-lab-options']]],
    ]);
    acf_add_local_field_group([
        'key' => 'group_acf_lab_options_child', 'title' => 'ACF lab child options',
        'fields' => [['key' => 'field_acf_lab_child_note', 'name' => 'acf_lab_child_note', 'label' => 'Child page note', 'type' => 'text']],
        'location' => [[['param' => 'options_page', 'operator' => '==', 'value' => 'acf-lab-options-child']]],
    ]);
    acf_add_local_field_group([
        'key' => 'group_acf_lab_pro', 'title' => 'ACF PRO lab',
        'fields' => [
            ['key' => 'field_acf_lab_note_post', 'name' => 'acf_lab_note_post', 'label' => 'Probe stamp', 'type' => 'text'],
            ['key' => 'field_acf_lab_repeat', 'name' => 'acf_lab_repeat', 'label' => 'Repeat', 'type' => 'repeater',
                'layout' => 'table', 'min' => 2, 'max' => 4, 'pagination' => 1, 'rows_per_page' => 2,
                'collapsed' => 'field_acf_lab_repeat_label', 'sub_fields' => [
                    ['key' => 'field_acf_lab_repeat_label', 'name' => 'label', 'label' => 'Label', 'type' => 'text'],
                    ['key' => 'field_acf_lab_repeat_value', 'name' => 'value', 'label' => 'Value', 'type' => 'text'],
                    ['key' => 'field_acf_lab_repeat_nested', 'name' => 'details', 'label' => 'Details', 'type' => 'repeater', 'sub_fields' => [
                        ['key' => 'field_acf_lab_detail_item', 'name' => 'item', 'label' => 'Item', 'type' => 'text'],
                    ]],
                ],
            ],
            ['key' => 'field_acf_lab_gallery', 'name' => 'acf_lab_gallery', 'label' => 'Gallery', 'type' => 'gallery',
                'return_format' => 'array', 'min' => 2, 'max' => 4, 'preview_size' => 'thumbnail', 'insert' => 'append', 'library' => 'all'],
            ['key' => 'field_acf_lab_gallery_ids', 'name' => 'acf_lab_gallery_ids', 'label' => 'Gallery IDs', 'type' => 'gallery', 'return_format' => 'id'],
            ['key' => 'field_acf_lab_flexible', 'name' => 'acf_lab_flexible', 'label' => 'Flexible', 'type' => 'flexible_content',
                'min' => 2, 'max' => 4, 'button_label' => 'Add probe layout', 'layouts' => [
                    ['key' => 'layout_acf_lab_text', 'name' => 'text', 'label' => 'Text', 'sub_fields' => [
                        ['key' => 'field_acf_lab_body', 'name' => 'body', 'label' => 'Body', 'type' => 'text'],
                    ]],
                    ['key' => 'layout_acf_lab_stat', 'name' => 'stat', 'label' => 'Stat', 'sub_fields' => [
                        ['key' => 'field_acf_lab_number', 'name' => 'number', 'label' => 'Number', 'type' => 'text'],
                        ['key' => 'field_acf_lab_stat_items', 'name' => 'items', 'label' => 'Stat items', 'type' => 'repeater', 'sub_fields' => [
                            ['key' => 'field_acf_lab_stat_item', 'name' => 'item', 'label' => 'Item', 'type' => 'text'],
                        ]],
                    ]],
                ],
            ],
            ['key' => 'field_acf_lab_clone', 'name' => 'acf_lab_clone', 'label' => 'Clone group', 'type' => 'clone',
                'clone' => ['field_acf_lab_clone_source'], 'display' => 'group', 'prefix_name' => 1],
            ['key' => 'field_acf_lab_clone_inline', 'name' => 'acf_lab_clone_inline', 'label' => 'Clone seamless', 'type' => 'clone',
                'clone' => ['field_acf_lab_clone_source_inline'], 'display' => 'seamless', 'prefix_name' => 0],
        ],
        'location' => [[['param' => 'post_type', 'operator' => '==', 'value' => 'page']]],
    ]);
    acf_add_local_field_group([
        'key' => 'group_acf_lab_block', 'title' => 'ACF lab block',
        'fields' => [['key' => 'field_acf_lab_block_text', 'name' => 'acf_lab_block_text', 'label' => 'Block text', 'type' => 'text']],
        'location' => [[['param' => 'block', 'operator' => '==', 'value' => 'acf/lab-capability']]],
    ]);
    register_block_type(__DIR__ . '/acf-pro-block');
});

add_action('rest_api_init', static function (): void {
    register_rest_route('starter-lab/v1', '/acf-pro-capabilities', [
        'methods' => 'POST',
        'permission_callback' => static fn (): bool => current_user_can('manage_options') && str_starts_with(home_url(), 'http://127.0.0.1:9462'),
        'callback' => static function (): array {
            $stamp = 'LAB-' . wp_generate_password(8, false);
            $types = function_exists('acf_get_field_types') ? array_keys(acf_get_field_types()) : [];
            $post_id = wp_insert_post(['post_type' => 'page', 'post_status' => 'draft', 'post_title' => 'ACF capability probe ' . $stamp]);
            $attachments = [];
            $legacy_attachment = (int) get_option('acf_lab_probe_attachment');
            $probe_fields = ['field_acf_lab_note', 'field_acf_lab_child_note'];

            try {
                $main_written = update_field('field_acf_lab_note', $stamp, 'option');
                $child_written = update_field('field_acf_lab_child_note', $stamp . '-child', 'option');

                $repeater_values = [
                    ['label' => 'Material', 'value' => $stamp, 'details' => [['item' => 'Steel'], ['item' => 'Aluminum']]],
                    ['label' => 'Finish', 'value' => 'Anodized', 'details' => [['item' => 'Clear']]],
                ];
                $repeater_written = update_field('field_acf_lab_repeat', $repeater_values, $post_id);

                $upload = wp_upload_dir();
                for ($index = 1; $index <= 2; $index++) {
                    $path = trailingslashit($upload['path']) . 'acf-lab-probe-' . strtolower($stamp) . '-' . $index . '.png';
                    file_put_contents($path, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII='));
                    $attachment = wp_insert_attachment([
                        'post_mime_type' => 'image/png', 'post_title' => 'ACF lab probe ' . $index, 'post_status' => 'inherit',
                    ], $path);
                    if (!is_wp_error($attachment)) {
                        $attachments[] = (int) $attachment;
                        update_post_meta($attachment, '_wp_attachment_image_alt', 'ACF lab probe image ' . $index);
                    }
                }
                $ordered_gallery = array_reverse($attachments);
                $gallery_written = update_field('field_acf_lab_gallery', $ordered_gallery, $post_id);
                $gallery_ids_written = update_field('field_acf_lab_gallery_ids', $ordered_gallery, $post_id);

                $flex_values = [
                    ['acf_fc_layout' => 'text', 'body' => $stamp],
                    ['acf_fc_layout' => 'stat', 'number' => '42', 'items' => [['item' => 'Nested flex repeater']]],
                ];
                $flex_written = update_field('field_acf_lab_flexible', $flex_values, $post_id);
                $clone_written = update_field('field_acf_lab_clone', ['acf_lab_clone_source' => $stamp . '-group'], $post_id);
                update_field('field_acf_lab_clone_source_inline', $stamp . '-seamless', $post_id);

                $repeat = get_field('acf_lab_repeat', $post_id);
                $gallery = get_field('acf_lab_gallery', $post_id);
                $gallery_ids = get_field('acf_lab_gallery_ids', $post_id);
                $flex = get_field('acf_lab_flexible', $post_id);
                $clone = get_field('acf_lab_clone', $post_id);
                $clone_scalar = get_field('acf_lab_clone_acf_lab_clone_source', $post_id);
                $clone_inline = get_field('acf_lab_clone_source_inline', $post_id);
                $repeater_field = acf_get_local_field('field_acf_lab_repeat');
                $gallery_field = acf_get_local_field('field_acf_lab_gallery');
                $flexible_field = acf_get_local_field('field_acf_lab_flexible');
                $clone_group_field = acf_get_local_field('field_acf_lab_clone');
                $clone_inline_field = acf_get_local_field('field_acf_lab_clone_inline');
                $block = WP_Block_Type_Registry::get_instance()->get_registered('acf/lab-capability');

                $block_markup = serialize_block([
                    'blockName' => 'acf/lab-capability', 'attrs' => ['name' => 'acf/lab-capability', 'data' => [
                        'acf_lab_block_text' => $stamp, '_acf_lab_block_text' => 'field_acf_lab_block_text',
                    ]], 'innerBlocks' => [], 'innerHTML' => '', 'innerContent' => [],
                ]);
                wp_update_post(['ID' => $post_id, 'post_content' => $block_markup]);
                $stored_blocks = parse_blocks((string) get_post_field('post_content', $post_id));
                $block_html = isset($stored_blocks[0]) ? render_block($stored_blocks[0]) : '';

                $sub_field_groups = array_values(array_filter(acf_get_field_groups(), static function (array $group): bool {
                    foreach ($group['location'] ?? [] as $and) {
                        foreach ($and as $condition) {
                            if (($condition['param'] ?? '') === 'options_page' && ($condition['value'] ?? '') === 'acf-lab-options-child') return true;
                        }
                    }
                    return false;
                }));
                $registered_parent_page = function_exists('acf_get_options_page') ? acf_get_options_page('acf-lab-options') : false;
                $registered_child_page = function_exists('acf_get_options_page') ? acf_get_options_page('acf-lab-options-child') : false;
                $clone_group_pass = $clone_written && is_array($clone) && ($clone['acf_lab_clone_source'] ?? '') === $stamp . '-group' && $clone_scalar === $stamp . '-group';
                $report = [
                    'version' => function_exists('acf') ? acf()->version : null,
                    'wordpressVersion' => get_bloginfo('version'),
                    'phpVersion' => PHP_VERSION,
                    'licenseDisplayActive' => function_exists('acf_pro_is_license_active') ? acf_pro_is_license_active() : null,
                    'optionsPage' => [
                        'mainPageRegistered' => is_array($registered_parent_page) && ($registered_parent_page['menu_slug'] ?? '') === 'acf-lab-options',
                        'subPageRegistered' => is_array($registered_child_page) && ($registered_child_page['menu_slug'] ?? '') === 'acf-lab-options-child',
                        'mainSaveRead' => $main_written && get_field('acf_lab_note', 'option') === $stamp,
                        'subPageFieldSaveRead' => $child_written && get_field('acf_lab_child_note', 'option') === $stamp . '-child' && count($sub_field_groups) === 1,
                    ],
                    'repeater' => [
                        'typeRegistered' => in_array('repeater', $types, true),
                        'nestedRowsRead' => $repeater_written && is_array($repeat) && count($repeat) === 2 && ($repeat[0]['value'] ?? '') === $stamp && ($repeat[0]['details'][1]['item'] ?? '') === 'Aluminum',
                        'settingsRead' => ($repeater_field['layout'] ?? '') === 'table' && (int) ($repeater_field['min'] ?? 0) === 2 && (int) ($repeater_field['max'] ?? 0) === 4 && (int) ($repeater_field['pagination'] ?? 0) === 1 && (int) ($repeater_field['rows_per_page'] ?? 0) === 2 && ($repeater_field['collapsed'] ?? '') === 'field_acf_lab_repeat_label',
                    ],
                    'gallery' => [
                        'typeRegistered' => in_array('gallery', $types, true),
                        'multipleImagesOrderAndArrayFormat' => $gallery_written && is_array($gallery) && count($gallery) === 2 && array_map(static fn (array $image): int => (int) ($image['ID'] ?? 0), $gallery) === $ordered_gallery,
                        'imageIdReturnFormat' => $gallery_ids_written && $gallery_ids === $ordered_gallery,
                        'fieldSettingsRead' => ($gallery_field['return_format'] ?? '') === 'array' && (int) ($gallery_field['min'] ?? 0) === 2 && (int) ($gallery_field['max'] ?? 0) === 4 && ($gallery_field['preview_size'] ?? '') === 'thumbnail' && ($gallery_field['insert'] ?? '') === 'append' && ($gallery_field['library'] ?? '') === 'all',
                    ],
                    'flexibleContent' => [
                        'typeRegistered' => in_array('flexible_content', $types, true),
                        'multipleLayoutsAndOrderRead' => $flex_written && is_array($flex) && count($flex) === 2 && ($flex[0]['acf_fc_layout'] ?? '') === 'text' && ($flex[0]['body'] ?? '') === $stamp && ($flex[1]['acf_fc_layout'] ?? '') === 'stat' && ($flex[1]['number'] ?? '') === '42',
                        'nestedRepeaterRead' => ($flex[1]['items'][0]['item'] ?? '') === 'Nested flex repeater',
                        'layoutSettingsRead' => count($flexible_field['layouts'] ?? []) === 2 && (int) ($flexible_field['min'] ?? 0) === 2 && (int) ($flexible_field['max'] ?? 0) === 4 && ($flexible_field['button_label'] ?? '') === 'Add probe layout',
                    ],
                    'clone' => [
                        'typeRegistered' => in_array('clone', $types, true),
                        'groupDisplayAndNamePrefix' => $clone_group_pass && ($clone_group_field['display'] ?? '') === 'group' && (bool) ($clone_group_field['prefix_name'] ?? false),
                        'seamlessDisplay' => $clone_inline === $stamp . '-seamless' && ($clone_inline_field['display'] ?? '') === 'seamless' && !(bool) ($clone_inline_field['prefix_name'] ?? false),
                    ],
                    'blocks' => [
                        'blockRegisteredWithApiV3' => $block instanceof WP_Block_Type && (int) ($block->api_version ?? 0) === 3,
                        'fieldGroupAttached' => acf_get_field('field_acf_lab_block_text') !== false,
                        'persistedBlockMarkupRendersField' => str_contains($block_markup, 'acf/lab-capability') && str_contains($block_html, $stamp),
                    ],
                    'details' => [
                        'parentPage' => $registered_parent_page['menu_slug'] ?? null,
                        'childPage' => $registered_child_page['menu_slug'] ?? null,
                        'repeaterReadCount' => is_array($repeat) ? count($repeat) : null,
                        'galleryReadIds' => is_array($gallery) ? array_map(static fn (array $image): int => (int) ($image['ID'] ?? 0), $gallery) : null,
                        'galleryIdFormatRead' => $gallery_ids,
                        'flexLayoutsRead' => is_array($flex) ? array_column($flex, 'acf_fc_layout') : null,
                        'cloneGroupRead' => $clone,
                        'cloneScalarRead' => $clone_scalar,
                        'cloneSeamlessRead' => $clone_inline,
                        'blockApiVersion' => $block instanceof WP_Block_Type ? $block->api_version : null,
                        'blockMarkup' => $block_markup,
                        'blockRendered' => $block_html,
                        'attachmentIds' => $attachments,
                    ],
                ];
                return $report;
            } finally {
                if (is_array($probe_fields)) foreach ($probe_fields as $field) delete_field($field, 'option');
                if ($post_id && !is_wp_error($post_id)) wp_delete_post($post_id, true);
                foreach ($attachments as $attachment) wp_delete_attachment($attachment, true);
                if ($legacy_attachment) wp_delete_attachment($legacy_attachment, true);
                delete_option('acf_lab_probe_attachment');
            }
        },
    ]);
});
