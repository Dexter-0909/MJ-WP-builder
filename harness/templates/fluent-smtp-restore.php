<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
if (!is_array($p) || !is_string($p['previousConfig'] ?? null) || !is_array($p['previousSettings'] ?? null)) throw new RuntimeException('invalid-smtp-recovery-payload');
$path = $p['configPath'];
$mode = fileperms($path);
$temp = $path . '.smtp-restore-' . bin2hex(random_bytes(6));
if ($mode === false || file_put_contents($temp, $p['previousConfig'], LOCK_EX) === false || !chmod($temp, 0600) || !rename($temp, $path) || !chmod($path, $mode & 0777)) {
    @unlink($temp);
    throw new RuntimeException('smtp-config-restoration-failed');
}
global $wpdb;
$row = $p['previousSettings'];
if (array_key_exists('option_value', $row)) {
    $result = $wpdb->replace($wpdb->options, ['option_name' => 'fluentmail-settings', 'option_value' => $row['option_value'], 'autoload' => $row['autoload']]);
} else {
    $result = $wpdb->delete($wpdb->options, ['option_name' => 'fluentmail-settings']);
}
if ($result === false) throw new RuntimeException('smtp-settings-restoration-failed');
wp_cache_delete('fluentmail-settings', 'options');
wp_cache_delete('alloptions', 'options');
wp_cache_delete('notoptions', 'options');
$saved = $wpdb->get_row($wpdb->prepare("SELECT option_value, autoload FROM {$wpdb->options} WHERE option_name=%s", 'fluentmail-settings'), ARRAY_A) ?: [];
if ($saved !== $row || file_get_contents($path) !== $p['previousConfig']) throw new RuntimeException('smtp-restoration-readback-failed');
echo 'smtp-restored';
