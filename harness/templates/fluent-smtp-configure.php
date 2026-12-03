<?php
if (!defined('ABSPATH')) exit('CLI only');
$payload = json_decode(file_get_contents($args[0]), true);
if (!is_array($payload) || !class_exists('FluentMail\\App\\Models\\Settings')) {
    fwrite(STDERR, 'fluent-smtp-unavailable');
    exit(1);
}
$email = sanitize_email($payload['fromEmail'] ?? '');
$host = (string) ($payload['host'] ?? '');
$port = (int) ($payload['port'] ?? 0);
$secure = (string) ($payload['secure'] ?? '');
if (!is_email($email) || !$host || $port < 1 || $port > 65535 || !in_array($secure, ['ssl', 'tls'], true)
    || !defined('FLUENTMAIL_SMTP_USERNAME') || !FLUENTMAIL_SMTP_USERNAME
    || !defined('FLUENTMAIL_SMTP_PASSWORD') || !FLUENTMAIL_SMTP_PASSWORD
    || (defined('FLUENTMAIL_SIMULATE_EMAILS') && FLUENTMAIL_SIMULATE_EMAILS)) {
    fwrite(STDERR, 'invalid-fluent-smtp-connection');
    exit(1);
}
$settings = new FluentMail\App\Models\Settings();
$key = md5($email);
$existing = $settings->getConnections();
if (isset($existing[$key]) && ($existing[$key]['provider_settings']['provider'] ?? '') !== 'smtp') {
    fwrite(STDERR, 'sender-already-owned-by-another-provider');
    exit(1);
}
$connection = [
    'provider' => 'smtp',
    'sender_email' => $email,
    'sender_name' => sanitize_text_field($payload['fromName'] ?? ''),
    'force_from_email' => 'yes',
    'force_from_name' => 'yes',
    'host' => $host,
    'port' => (string) $port,
    'encryption' => $secure,
    'auth' => 'yes',
    'key_store' => 'wp_config',
    'username' => '',
    'password' => '',
    'auto_tls' => 'no',
];
$settings->store(['connection_key' => isset($existing[$key]) ? $key : '0', 'connection' => $connection, 'valid_senders' => []]);
$misc = $settings->getMisc();
$misc['default_connection'] = $key;
$misc['log_emails'] = 'yes';
$misc['log_saved_interval_days'] = '14';
$misc['simulate_emails'] = 'no';
$settings->updateMiscSettings($misc);
$saved = $settings->getConnections();
$selected = $saved[$key]['provider_settings'] ?? [];
if (($selected['provider'] ?? '') !== 'smtp' || ($selected['host'] ?? '') !== $host
    || ($selected['sender_email'] ?? '') !== $email || ($selected['key_store'] ?? '') !== 'wp_config') {
    fwrite(STDERR, 'fluent-smtp-readback-failed');
    exit(1);
}
echo wp_json_encode(['configured' => true, 'provider' => 'smtp', 'sender' => $email, 'host' => $host]);
