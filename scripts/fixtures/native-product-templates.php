<?php
/** Run inside an isolated WordPress installation with the Classic Starter theme active. */
defined('ABSPATH') || exit;
function starter_test_native_product_templates(): array {
    $checks = [];
    $ids = [];
    $original_query = $GLOBALS['wp_query'];
    try {
        foreach (['standard', 'technical', 'project', 'compact', 'unknown', 'simple'] as $layout) {
            $id = wp_insert_post(['post_type' => 'starter_product', 'post_status' => 'publish', 'post_title' => 'Synthetic template regression'], true);
            if (is_wp_error($id)) throw new RuntimeException($id->get_error_message());
            $ids[] = $id;
            update_post_meta($id, 'product_template', $layout);
            \Starter\Theme\migrate_product_template_choices();
            $target = $layout === 'simple' ? 'page-templates/product-simple.php' : 'default';
            if (get_post_meta($id, '_wp_page_template', true) !== $target) throw new RuntimeException('Migration failed: ' . $layout);
            if (metadata_exists('post', $id, 'product_template')) throw new RuntimeException('Duplicate metadata remains');
            if (get_post_meta($id, '_starter_legacy_product_template', true) !== $layout) throw new RuntimeException('Legacy value not archived');
            $GLOBALS['wp_query'] = new WP_Query(['p' => $id, 'post_type' => 'starter_product']);
            $expected = $target === 'default' ? 'single-starter_product.php' : $target;
            if (get_single_template() !== locate_template($expected)) throw new RuntimeException('Core route mismatch: ' . $layout);
            update_post_meta($id, '_wp_page_template', 'default');
            \Starter\Theme\migrate_product_template_choices();
            if (get_post_meta($id, '_wp_page_template', true) !== 'default') throw new RuntimeException('Migration overrides later user choice');
            $checks[] = $layout . ': migrated, core template resolved, later default preserved';
        }
        $id = $ids[0];
        update_post_meta($id, '_wp_page_template', 'page-templates/product-simple.php');
        update_post_meta($id, 'product_template', 'technical');
        \Starter\Theme\migrate_product_template_choices();
        if (get_post_meta($id, '_wp_page_template', true) !== 'page-templates/product-simple.php') throw new RuntimeException('Explicit native choice overwritten');
        $checks[] = 'Explicit native choice wins over legacy ACF';
        foreach (['standard', 'technical', 'project', 'compact'] as $retired) {
            $old_path = 'page-templates/product-' . $retired . '.php';
            update_post_meta($id, '_wp_page_template', $old_path);
            \Starter\Theme\migrate_product_template_choices();
            if (get_post_meta($id, '_wp_page_template', true) !== 'default') throw new RuntimeException('Retired native choice not normalized: ' . $retired);
            if (get_post_meta($id, '_starter_legacy_native_product_template', true) !== $old_path) throw new RuntimeException('Retired native choice not archived');
            $checks[] = $retired . ': retired native choice archived and routed to Standard';
        }
        update_post_meta($id, '_wp_page_template', 'page-templates/customer-special.php');
        \Starter\Theme\migrate_product_template_choices();
        if (get_post_meta($id, '_wp_page_template', true) !== 'page-templates/customer-special.php') throw new RuntimeException('Unrelated custom assignment overwritten');
        $checks[] = 'Unrelated custom assignment preserved';
        update_post_meta($id, '_wp_page_template', 'default');
        update_post_meta($id, 'product_template', 'simple');
        \Starter\Theme\migrate_product_template_choices();
        if (get_post_meta($id, '_wp_page_template', true) !== 'default') throw new RuntimeException('Saved default revived legacy choice');
        $checks[] = 'Saved Standard choice does not revive legacy Simple';

        // Location matching is per complete template, including unrelated customer field schemas.
        $third_key = 'group_starter_test_independent_product';
        acf_add_local_field_group([
            'key' => $third_key, 'title' => 'Independent product editor',
            'fields' => [['key' => 'field_starter_test_independent_value', 'name' => 'independent_value', 'label' => 'Independent value', 'type' => 'text']],
            'location' => [[
                ['param' => 'post_type', 'operator' => '==', 'value' => 'starter_product'],
                ['param' => 'post_template', 'operator' => '==', 'value' => 'page-templates/customer-special.php'],
            ]],
        ]);
        try {
            foreach ([
                'default' => ['group_starter_product', ['Gallery', 'Overview', 'Services', 'Attributes', 'Certificates & documents', 'Factory information', 'Description', 'FAQ', 'Related products']],
                'page-templates/product-simple.php' => ['group_starter_product_simple', ['Gallery', 'Overview', 'Description']],
                'page-templates/customer-special.php' => [$third_key, []],
            ] as $template => [$group_key, $expected_tabs]) {
                update_post_meta($id, '_wp_page_template', $template);
                $groups = array_values(array_filter(acf_get_field_groups(['post_id' => $id]), static fn (array $group): bool => in_array($group['key'], ['group_starter_product', 'group_starter_product_simple', $third_key], true)));
                if (count($groups) !== 1 || $groups[0]['key'] !== $group_key) throw new RuntimeException('Complete field group isolation failed: ' . $template);
                $fields = acf_get_fields($groups[0]);
                $tabs = array_values(array_map(static fn (array $field): string => $field['label'], array_filter($fields, static fn (array $field): bool => $field['type'] === 'tab')));
                if ($tabs !== $expected_tabs) throw new RuntimeException('Complete editor tab order failed: ' . $template);
                if ($template === 'page-templates/product-simple.php') {
                    $gallery = array_values(array_filter($fields, static fn (array $field): bool => $field['name'] === 'product_gallery'))[0];
                    if (acf_prepare_field($gallery)['key'] !== 'field_p_gallery' || !empty($gallery['prefix_name'])) throw new RuntimeException('Clone changed canonical gallery binding');
                }
                $checks[] = $template . ': one complete field group and correct tabs';
            }
        } finally {
            acf_remove_local_field_group($third_key);
        }
        return $checks;
    } finally {
        $GLOBALS['wp_query'] = $original_query;
        foreach ($ids as $id) wp_delete_post($id, true);
    }
}
