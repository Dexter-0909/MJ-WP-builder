<?php
/** Run only as an explicit local Blueprint step, using the project-owned seed. */
if (!defined('ABSPATH')) throw new RuntimeException('WordPress must be loaded');
if (!in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) throw new RuntimeException('Local content requires loopback WordPress');
$local_input = json_decode((string) file_get_contents('/artifacts/local-content-input.json'), true, 512, JSON_THROW_ON_ERROR);
$local_state_path = '/artifacts/local-content-state.json';
if (file_exists($local_state_path) && empty($local_input['replaceContent'])) throw new RuntimeException('Local content was already attempted; explicit replacement required');
$local_user = get_user_by('login', 'admin');
if (!$local_user || !user_can($local_user->ID, 'manage_options')) throw new RuntimeException('Missing local administrator');
wp_set_current_user($local_user->ID);
$local_previous = file_exists($local_state_path) ? json_decode((string) file_get_contents($local_state_path), true, 512, JSON_THROW_ON_ERROR) : [];
$local_state = ['status' => 'in-progress', 'startedAt' => gmdate('c'), 'site' => home_url()];
if (isset($local_previous['lastSuccessfulAt'])) $local_state['lastSuccessfulAt'] = $local_previous['lastSuccessfulAt'];
file_put_contents($local_state_path, wp_json_encode($local_state));
try {
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    $local_map_path = '/artifacts/local-media-map.json';
    $local_map = file_exists($local_map_path) ? json_decode((string) file_get_contents($local_map_path), true, 512, JSON_THROW_ON_ERROR) : [];
    if (!is_array($local_map)) throw new RuntimeException('Invalid local media map');
    foreach ($local_input['media'] as $local_file) {
        $local_key = $local_file['key'];
        if (isset($local_map[$local_key])) {
            $local_id = (int) $local_map[$local_key];
            if (get_post_type($local_id) !== 'attachment' || !is_file(get_attached_file($local_id))) throw new RuntimeException('Local media mapping is stale for ' . $local_key . '; inspect the saved local database before retry');
            continue;
        }
        $local_tmp = wp_tempnam(basename($local_file['path']));
        if (!$local_tmp || !copy($local_file['path'], $local_tmp)) throw new RuntimeException('Cannot stage local media: ' . $local_key);
        $local_id = media_handle_sideload(['name' => basename($local_file['path']), 'tmp_name' => $local_tmp], 0, null, ['post_title' => $local_key]);
        if (is_wp_error($local_id)) {
            if (is_file($local_tmp)) unlink($local_tmp);
            throw new RuntimeException('Local media import failed: ' . $local_id->get_error_message());
        }
        $local_map[$local_key] = (int) $local_id;
        if (file_put_contents($local_map_path, wp_json_encode($local_map)) === false) throw new RuntimeException('Cannot preserve local media map');
    }
    if (!file_exists($local_map_path) && file_put_contents($local_map_path, '{}') === false) throw new RuntimeException('Cannot initialize local media map');
    $args = [$local_map_path, '/artifacts/local-site-data.json', !empty($local_input['rebuildNav']) ? 'true' : 'false'];
    // WP-CLI eval-file gives seed variables a function scope. Match that scope:
    // top-level $acf in a seed must never replace WordPress's global ACF object.
    (static function (array $args): void { require '/artifacts/local-seed.php'; })($args);
    $local_state['status'] = 'complete';
    $local_state['mediaCount'] = count($local_map);
    $local_state['finishedAt'] = gmdate('c');
    $local_state['lastSuccessfulAt'] = $local_state['finishedAt'];
    if (file_put_contents($local_state_path, wp_json_encode($local_state)) === false) throw new RuntimeException('Cannot preserve local import receipt');
} catch (Throwable $local_error) {
    $local_state['status'] = 'failed';
    $local_state['finishedAt'] = gmdate('c');
    $local_state['error'] = $local_error->getMessage();
    file_put_contents($local_state_path, wp_json_encode($local_state));
    throw $local_error;
}
