/** Explicit settings for new owned sites; omitted legacy settings retain their saved value. */
export const defaultPermalinkStructure = '/%postname%/';

export function wordpressCoreOptions(project) {
  const settings = {
    blogname: project.title,
    blogdescription: project.description || '',
    default_comment_status: 'closed',
    default_ping_status: 'closed',
  };
  if (project.timezone) settings.timezone_string = project.timezone;
  if (project.permalinkStructure !== undefined) settings.permalink_structure = project.permalinkStructure;
  return settings;
}

/** Shared by fresh local provisioning and full publish, never by routine code updates. */
export function wordpressCoreConfigurationPhp(settings) {
  const encoded = Buffer.from(JSON.stringify(settings)).toString('base64');
  // The rewrite object must change before flushing in this same request.
  return `global $wp_rewrite;
$settings = json_decode(base64_decode('${encoded}'), true);
foreach ($settings as $key => $value) {
  if ($key === 'permalink_structure') { $wp_rewrite->set_permalink_structure($value); }
  else { update_option($key, $value); }
}
flush_rewrite_rules(); wp_cache_flush();
$readback = array();
foreach ($settings as $key => $value) {
  $readback[$key] = get_option($key);
  if ($readback[$key] !== $value) throw new RuntimeException('WordPress option ' . $key . ' did not save the requested value');
}
echo wp_json_encode($readback);`;
}

export function localWordPressCoreStep(project, {installed = false} = {}) {
  if (installed) return null;
  if (project.mode === 'external') throw new Error('Local core initialization requires a source project');
  return {step: 'runPHP', code: `<?php
require_once '/wordpress/wp-load.php';
try {
${wordpressCoreConfigurationPhp(wordpressCoreOptions(project))}
file_put_contents('/artifacts/core-options.json', wp_json_encode($readback));
} catch (Throwable $error) { echo $error->getMessage(); exit(1); }
`};
}
