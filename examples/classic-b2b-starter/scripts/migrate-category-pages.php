<?php
/** Explicit WP-CLI migration: wp eval-file scripts/migrate-category-pages.php 6 7 8
 * Back up the named terms first. Creates missing pages; never overwrites existing page content.
 */
if (!defined('WP_CLI') || !WP_CLI || !current_user_can('manage_options')) throw new RuntimeException('Run through authenticated WP-CLI --user=<administrator>.');
$ids = array_values(array_filter(array_map('intval', $args ?? [])));
if (!$ids) throw new RuntimeException('Supply the exact product_collection term IDs to migrate.');
$result = [];
foreach ($ids as $id) $result[$id] = \Starter\Model\migrate_category_page($id);
flush_rewrite_rules();
echo wp_json_encode($result);
