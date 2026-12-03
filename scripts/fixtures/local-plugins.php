<?php
/** Private local provisioning: execute after wp-load, never deploy as a public endpoint. */
if (!defined('ABSPATH') || !in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) {
    throw new RuntimeException('Local plugin setup requires loopback WordPress');
}
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
$contract = json_decode(file_get_contents('/artifacts/plugin-contract.json'), true, 512, JSON_THROW_ON_ERROR);
$receipt = '/artifacts/plugins-ready.json';
if (file_exists($receipt)) unlink($receipt);
$find_plugin = static function ($slug) {
    foreach (get_plugins() as $file => $data) {
        if (dirname($file) === $slug) return ['file' => $file, 'version' => $data['Version']];
    }
    return null;
};
if (in_array('fluent-smtp', array_column($contract['plugins'], 'slug'), true)) {
    foreach (['wp-mail-smtp', 'post-smtp', 'easy-wp-smtp', 'smtp-mailer'] as $slug) {
        $current = $find_plugin($slug);
        if ($current && is_plugin_active($current['file'])) throw new RuntimeException('Conflicting SMTP plugin: ' . $slug);
    }
    foreach (['starter-smtp.php', 'smtp.php'] as $file) {
        if (file_exists(WPMU_PLUGIN_DIR . '/' . $file)) throw new RuntimeException('Review legacy SMTP MU plugin: ' . $file);
    }
}
// Check all existing versions before mutating any plugin.
foreach ($contract['plugins'] as $wanted) {
    $current = $find_plugin($wanted['slug']);
    if ($current && $current['version'] !== $wanted['version']) throw new RuntimeException('Plugin version mismatch: ' . $wanted['slug']);
}
$initialize_litespeed = false;
if (in_array('litespeed-cache', array_column($contract['plugins'], 'slug'), true)) {
    require_once '/artifacts/litespeed-setup.php';
    $initialize_litespeed = !wordpress_builder_litespeed_has_settings();
}
foreach ($contract['disabled'] as $slug) {
    $current = $find_plugin($slug);
    if ($current) deactivate_plugins($current['file']);
}
$results = [];
foreach ($contract['plugins'] as $wanted) {
    $current = $find_plugin($wanted['slug']);
    if (!$current) {
        $upgrader = new Plugin_Upgrader(new Automatic_Upgrader_Skin());
        $result = $upgrader->install($wanted['archive']);
        if (is_wp_error($result) || !$result) throw new RuntimeException('Plugin installation failed: ' . $wanted['slug']);
        wp_clean_plugins_cache();
        $current = $find_plugin($wanted['slug']);
    }
    if (!$current || $current['version'] !== $wanted['version']) throw new RuntimeException('Plugin readback failed: ' . $wanted['slug']);
    if (!is_plugin_active($current['file'])) {
        if ($wanted['slug'] === 'gtranslate') require '/artifacts/gtranslate-setup.php';
        // Tidio 8.0.1 exits after activation to redirect the admin. Its async loader
        // already defaults to true; silent activation preserves settings and this batch.
        // Recheck its activation hook when upgrading the pinned Tidio version.
        $result = $wanted['slug'] === 'tidio-live-chat'
            ? activate_plugin($current['file'], '', false, true)
            : activate_plugin($current['file']);
        if (is_wp_error($result)) throw new RuntimeException('Plugin activation failed: ' . $wanted['slug'] . ' (' . $result->get_error_code() . ')');
    }
    if (!is_plugin_active($current['file'])) throw new RuntimeException('Plugin inactive: ' . $wanted['slug']);
    $results[] = ['slug' => $wanted['slug'], 'version' => $current['version'], 'active' => true];
}
$business = $find_plugin($contract['business']);
if (!$business) throw new RuntimeException('Project business plugin is missing');
$result = activate_plugin($business['file']);
if (is_wp_error($result)) throw new RuntimeException('Project business plugin activation failed: ' . $contract['business'] . ' (' . $result->get_error_code() . ')');
if (!is_plugin_active($business['file'])) throw new RuntimeException('Project business plugin activation failed: ' . $contract['business'] . ' (inactive after activation)');
if ($initialize_litespeed) wordpress_builder_litespeed_initialize();
$results[] = ['slug' => $contract['business'], 'version' => $business['version'], 'active' => true];
file_put_contents($receipt, wp_json_encode(['pass' => true, 'url' => home_url(), 'checkedAt' => gmdate('c'), 'plugins' => $results, 'emailDelivery' => 'not-tested']));
echo wp_json_encode($results);
