// Official GTranslate settings, initialized before its first activation only.
// Keep customer settings (including deliberately disabled widgets) authoritative.
export const gtranslateDefaults = {
  default_language: 'en',
  incl_langs: ['zh-CN', 'en', 'de', 'fr', 'ja', 'it', 'es'],
  fincl_langs: ['zh-CN', 'en', 'de', 'fr', 'ja', 'it', 'es'],
  widget_look: 'dropdown',
  floating_language_selector: 'no',
  native_language_names: 1,
  wrapper_selector: '.site-language-slot',
  show_in_menu: '',
  detect_browser_language: '',
  pro_version: '',
  enterprise_version: '',
  url_translation: '',
  custom_domains: '',
  email_translation: '',
};

/** Shared by local WordPress and SSH/WP-CLI; no theme-load database writes. */
export function gtranslateInitializationPhp() {
  const encoded = Buffer.from(JSON.stringify(gtranslateDefaults)).toString('base64');
  return `
if (get_option('GTranslate', null) === null) {
    $defaults = json_decode(base64_decode('${encoded}'), true, 512, JSON_THROW_ON_ERROR);
    if (!add_option('GTranslate', $defaults)) {
        throw new RuntimeException('GTranslate initialization failed; inspect saved settings before retrying');
    }
    $saved = get_option('GTranslate');
    foreach ($defaults as $key => $value) {
        if (!is_array($saved) || !array_key_exists($key, $saved) || $saved[$key] !== $value) {
            throw new RuntimeException('GTranslate settings readback failed: ' . $key);
        }
    }
}
`;
}
