// Official LiteSpeed settings, applied once through its native save hook.
// Capture existing settings before activation creates vendor defaults.
export const litespeedDefaults = {
  cache: 0,
  'cache-priv': false,
  'cache-commenter': false,
  'cache-rest': false,
  'cache-page_login': false,
  'cache-browser': true,
  'cache-force_uri': [],
  'cache-force_pub_uri': [],
  guest: false,
  guest_optm: false,
  object: false,
  crawler: false,
  'optm-css_min': false,
  'optm-js_min': false,
  'optm-html_min': true,
  'optm-css_comb': false,
  'optm-css_comb_ext_inl': false,
  'optm-js_comb': false,
  'optm-js_comb_ext_inl': false,
  'optm-ucss': false,
  'optm-css_async': false,
  'optm-js_defer': 0,
  'optm-dns_prefetch_ctrl': true,
  'optm-ggfonts_async': false,
};

/** Private provisioning helper shared by Playground and SSH/WP-CLI. */
export function litespeedSetupPhp() {
  const encoded = Buffer.from(JSON.stringify(litespeedDefaults)).toString('base64');
  return `
function wordpress_builder_litespeed_has_settings(): bool {
    global $wpdb;
    $missing = new stdClass();
    if (is_multisite() || get_option('litespeed-cache-conf', $missing) !== $missing) return true;
    $existing = $wpdb->get_var($wpdb->prepare(
        "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s LIMIT 1",
        $wpdb->esc_like('litespeed.conf.') . '%'
    ));
    if ($wpdb->last_error !== '') throw new RuntimeException('LiteSpeed Cache settings inspection failed');
    return $existing !== null;
}

function wordpress_builder_litespeed_initialize(): void {
    if (!defined('LSCWP_V') || !has_action('litespeed_save_conf') || !has_filter('litespeed_conf')) {
        throw new RuntimeException('LiteSpeed Cache native configuration is unavailable');
    }
    $defaults = json_decode(base64_decode('${encoded}'), true, 512, JSON_THROW_ON_ERROR);
    do_action('litespeed_save_conf', $defaults);
    foreach ($defaults as $key => $expected) {
        $actual = apply_filters('litespeed_conf', $key);
        // Native disabled cache can be int 0 or bool false after a reload.
        if ($key === 'cache' && ($actual === false || $actual === 0)) $actual = 0;
        if ($actual !== $expected) {
            throw new RuntimeException('LiteSpeed Cache settings readback failed: ' . $key);
        }
    }
}
`;
}
