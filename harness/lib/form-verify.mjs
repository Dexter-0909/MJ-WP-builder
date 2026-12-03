import {randomUUID} from 'node:crypto';
import {lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {evidenceFingerprint} from './evidence.mjs';
import {attributionFields, attributionTransport, compareAttributionResponse} from './inquiry-attribution.mjs';
/** WordPress preflight and exact saved-entry checks; browser execution belongs to the agent. */

export function defaultRfqFields(now = new Date()) {
  const stamp = `${now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomUUID().slice(0, 8)}`;
  return {
    full_name: `Harness Verify ${stamp}`,
    email: `harness+${stamp}@example.com`,
    company: 'Starter Verification Co.',
    country: 'Automated test',
    message: `Automated RFQ verification submitted at ${now.toISOString()}.`,
  };
}

export function inspectFormHtml(html, route = '/contact/', {formId=0}={}) {
  const shortcodePresent = /\[starter_rfq_form\]/.test(html);
  const forms = [...html.matchAll(/<form[^>]+id=["']fluentform_(\d+)(?:_\d+)?["'][^>]*>/g)]
    .map(match => ({id: Number(match[1]), tag: match[0]}));
  const shortcodeRendered = forms.length > 0;
  const selected=formId?forms.find(form=>form.id===Number(formId)):new Set(forms.map(form=>form.id)).size===1?forms[0]:null;
  return {
    route,
    shortcodePresent,
    formId: selected?.id ?? forms[0]?.id ?? 0,
    formTag: selected?.tag ?? '',
    formIds: [...new Set(forms.map(form=>form.id))],
    shortcodeRendered,
    pass: Boolean(selected),
  };
}

/** Check the Starter's saved Fluent Forms feed and FluentSMTP sender without exposing credentials. */
export function inspectStarterMailRoute({notifications, smtp, confirmationUrl = null} = {}) {
  const rows = Array.isArray(notifications) ? notifications : [];
  const validFeed = rows.map(value => {
    try { return JSON.parse(value); }
    catch { return null; }
  }).find(feed => {
    if (!feed || typeof feed !== 'object' || Array.isArray(feed)) return false;
    const recipient = String(feed.sendTo?.email ?? '').trim();
    const domain = recipient.split('@')[1]?.toLowerCase();
    return feed.enabled === true
      && feed.sendTo?.type === 'email'
      && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)
      && !/^(?:example\.(?:com|org|net)|.+\.(?:test|invalid))$/.test(domain ?? '')
      && String(feed.subject ?? '').trim() !== ''
      && String(feed.message ?? '').trim() !== '';
  });
  const notificationPass = Boolean(validFeed);
  const smtpPass = ['plugin', 'host', 'port', 'encryption', 'authentication', 'keyStore', 'username', 'password', 'from']
    .every(key => smtp?.[key] === true) && smtp?.simulated !== true;
  const smtpConflict = smtp?.legacyMuActive === true;
  return {
    pass: notificationPass && smtpPass && !smtpConflict,
    notificationPass,
    smtpPass,
    smtpConflict,
    feedCount: rows.length,
    notifyTo: notificationPass ? String(validFeed.sendTo.email).trim() : null,
    confirmationUrl,
  };
}

export function readStarterMailRoute(wp, formId) {
  const id = Number(formId);
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('A valid Fluent Forms ID is required');
  const php = `global $wpdb; $form_id = ${id}; $table = $wpdb->prefix . 'fluentform_form_meta'; $rows = $wpdb->get_col($wpdb->prepare("SELECT value FROM {$table} WHERE form_id = %d AND meta_key = 'notifications' ORDER BY id", $form_id)); $active = in_array('fluent-smtp/fluent-smtp.php', (array) get_option('active_plugins', []), true) || array_key_exists('fluent-smtp/fluent-smtp.php', (array) get_site_option('active_sitewide_plugins', [])); $settings = $active ? (array) get_option('fluentmail-settings', []) : []; $key = $settings['misc']['default_connection'] ?? ''; $connection = $settings['connections'][$key]['provider_settings'] ?? []; echo wp_json_encode(['notifications' => $rows, 'smtp' => ['plugin' => $active, 'host' => ($connection['provider'] ?? '') === 'smtp' && !empty($connection['host']), 'port' => (int) ($connection['port'] ?? 0) > 0, 'encryption' => in_array($connection['encryption'] ?? '', ['ssl', 'tls'], true), 'authentication' => ($connection['auth'] ?? '') === 'yes', 'keyStore' => ($connection['key_store'] ?? '') === 'wp_config', 'username' => defined('FLUENTMAIL_SMTP_USERNAME') && trim((string) FLUENTMAIL_SMTP_USERNAME) !== '', 'password' => defined('FLUENTMAIL_SMTP_PASSWORD') && (string) FLUENTMAIL_SMTP_PASSWORD !== '', 'from' => is_email($connection['sender_email'] ?? '') !== false, 'simulated' => ($settings['misc']['simulate_emails'] ?? 'no') === 'yes' || (defined('FLUENTMAIL_SIMULATE_EMAILS') && FLUENTMAIL_SIMULATE_EMAILS), 'legacyMuActive' => is_file(WPMU_PLUGIN_DIR . '/starter-smtp.php') || is_file(WPMU_PLUGIN_DIR . '/smtp.php')]]);`;
  const output = String(wp(['eval', php])).trim();
  return inspectStarterMailRoute(JSON.parse(output.split('\n').pop()));
}

/** Inspect saved semantics without changing a valid site to fit an automation probe. */
export function inspectFormConfirmation({confirmation, pageUrl, hasConditionalConfirmations} = {}) {
  if (!confirmation || typeof confirmation !== 'object') return {pass:false, mode:'unknown', reason:'Missing Fluent Forms confirmation settings; inspect the selected form before submitting'};
  const mode = confirmation.redirectTo;
  if (!['samePage', 'customPage', 'customUrl'].includes(mode)) return {pass:false, mode:'unknown', reason:'Unrecognized Fluent Forms confirmation settings; inspect the selected form before submitting'};
  if (!hasConditionalConfirmations && mode === 'customPage' && !pageUrl) return {pass:false, mode:'redirect', reason:'The saved confirmation Page is missing, unpublished or protected; inspect its native settings before submitting'};
  return {pass:true, mode:hasConditionalConfirmations ? 'conditional' : mode === 'samePage' ? 'inline' : 'redirect',
    destination:mode === 'customPage' ? pageUrl : mode === 'customUrl' ? confirmation.customUrl : null,
    queryForwarding:confirmation.enable_query_string === 'yes',
    browserAcceptance:'not-tested'};
}

export function readFormConfirmation(wp, formId, options) {
  const id = Number(formId);
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('A valid Fluent Forms ID is required');
  const php = `global $wpdb; $table = $wpdb->prefix . 'fluentform_form_meta';
    $settings = json_decode((string) $wpdb->get_var($wpdb->prepare("SELECT value FROM {$table} WHERE form_id=%d AND meta_key='formSettings'", ${id})), true);
    $confirmation = $settings['confirmation'] ?? null;
    $page_id = is_array($confirmation) ? (int) ($confirmation['customPage'] ?? 0) : 0;
    $page = $page_id > 0 && ($confirmation['redirectTo'] ?? '') === 'customPage' ? get_post($page_id) : null;
    $page_url = $page && $page->post_type === 'page' && $page->post_status === 'publish' && $page->post_password === '' ? get_permalink($page) : null;
    $conditional = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$table} WHERE form_id=%d AND meta_key='confirmations'", ${id}));
    echo wp_json_encode(['confirmation' => is_array($confirmation) ? array_intersect_key($confirmation, array_flip(['redirectTo', 'customUrl', 'enable_query_string'])) : null, 'pageUrl' => $page_url, 'hasConditionalConfirmations' => $conditional > 0]);`;
  return inspectFormConfirmation(JSON.parse(String(wp(['eval', php])).trim().split('\n').pop()), options);
}

function isJsonValue(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || ancestors.has(value)) return false;
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors).filter(key => !Array.isArray(value) || key !== 'length');
  if (keys.some(key => typeof key !== 'string' || !descriptors[key].enumerable || !Object.hasOwn(descriptors[key], 'value'))) return false;
  if (Array.isArray(value) && (Object.keys(value).length !== value.length || Object.keys(value).some((key, index) => key !== String(index)))) return false;
  ancestors.add(value);
  const pass = keys.every(key => isJsonValue(descriptors[key].value, ancestors));
  ancestors.delete(value);
  return pass;
}

function sameFieldValue(actual, expected) {
  if (typeof actual === 'string' && typeof expected === 'string') return actual.replace(/\r\n?/g, '\n') === expected.replace(/\r\n?/g, '\n');
  if (actual === null || expected === null || typeof actual !== 'object' || typeof expected !== 'object') return actual === expected;
  if (Array.isArray(actual) !== Array.isArray(expected)) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length && keys.every(key => Object.hasOwn(actual, key) && sameFieldValue(actual[key], expected[key]));
}

export function matchesSubmittedFields(response, expected) {
  if (!response || typeof response !== 'object' || Array.isArray(response) || !expected || typeof expected !== 'object' || Array.isArray(expected)) return false;
  // Fluent Forms adds its own top-level metadata; each selected field's structure is exact.
  return Object.entries(expected).every(([key, value]) => Object.hasOwn(response, key) && sameFieldValue(response[key], value));
}

function siteOrigin(base) {
  const url = new URL(base);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('A plain WordPress site origin is required');
  return url.origin;
}
function selectedRoute(base, route) {
  const url = new URL(route, base);
  if (!route.startsWith('/') || url.origin !== siteOrigin(base)) throw new Error('Form route must remain on the selected WordPress origin');
  return url.pathname + url.search + url.hash;
}
function privateDirectory(root) {
  let directory = realpathSync(root);
  for (const segment of ['.wordpress-builder', 'form-verification']) {
    directory = join(directory, segment);
    mkdirSync(directory, {recursive:true, mode:0o700});
    const stat = lstatSync(directory);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Form evidence must use project-owned directories');
  }
  return directory;
}
function operationPath(root, operationId) {
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(operationId ?? '')) throw new Error('A prepared form operation UUID is required');
  return join(privateDirectory(root), `${operationId}.json`);
}
function targetIdentity(root, project, base) {
  const ssh = project.ssh ?? {};
  return JSON.stringify({root:realpathSync(root), origin:siteOrigin(base), domain:project.domain, mode:project.mode,
    host:ssh.host, port:ssh.port, user:ssh.user, wpPath:ssh.wpPath, fingerprint:evidenceFingerprint(root, project)});
}
function wpJson(wp, php) {
  return JSON.parse(String(wp(['eval', php])).trim().split('\n').pop());
}
function countValue(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}
function readWatermark(wp, formId) {
  const value = wpJson(wp, `global $wpdb; echo wp_json_encode($wpdb->get_row($wpdb->prepare("SELECT COUNT(*) AS count, COALESCE(MAX(id), 0) AS watermark FROM {$wpdb->prefix}fluentform_submissions WHERE form_id=%d", ${formId}), ARRAY_A));`);
  const count = countValue(value?.count), watermark = countValue(value?.watermark);
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(watermark) || watermark < 0) throw new Error('Invalid submission count or watermark');
  return {count, watermark};
}
function checkExpectedAttribution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || attributionFields.some(key => typeof value[key] !== 'string') || Object.hasOwn(value, attributionTransport)) {
    throw new Error('Capture all eight actual attribution fields before submission into --attribution-file; exclude the internal transport field');
  }
  return Object.fromEntries(attributionFields.map(key => [key, value[key]]));
}

function checkAttributionLimitation(reason, required, expected) {
  if (reason === null) return false;
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 1000) throw new Error('--attribution-unavailable requires a specific tool limitation (1–1000 characters)');
  if (!required || expected !== null) throw new Error('--attribution-unavailable requires declared attribution and cannot be combined with --attribution-file');
  return true;
}

function checkAttachments(value, fields) {
  if (value === null) return null;
  if (!isJsonValue(value) || value?.field !== 'inquiry_attachments' || !Array.isArray(value.files) || value.files.length < 1 || value.files.length > 2) throw new Error('--attachments-file requires the owned inquiry_attachments field and one or two pre-submit file fingerprints');
  const files = value.files.map(file => {
    if (!file || typeof file.token !== 'string' || !/^[a-f0-9]{64}$/.test(file.token)
        || typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)
        || typeof file.name !== 'string' || !file.name || file.name === '.' || file.name === '..' || /[/\\]/.test(file.name) || [...file.name].some(char => char.charCodeAt(0) < 32)
        || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mime)
        || !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > 5 * 1024 * 1024) throw new Error('Invalid inquiry attachment fingerprint; use its upload token, saved filename, MIME, bytes and SHA256');
    return {token:file.token, name:file.name, mime:file.mime, bytes:file.bytes, sha256:file.sha256};
  });
  if (new Set(files.map(file => file.token)).size !== files.length || fields[value.field] !== files.map(file => file.token).join(',')) throw new Error('Attachment fingerprints must match the exact submitted upload tokens');
  return {field:value.field, files};
}

/** Read only the existing owned adapter's selected files; never accept a caller-supplied server path. */
function readAttachments(wp, formId, manifest, entryId=0) {
  if (!Number.isSafeInteger(entryId) || entryId < 0) throw new Error('A valid exact inquiry entry ID is required');
  const tokens = manifest.files.map(file => `'${file.token}'`).join(',');
  // Module::storage() creates directories and chmods them; readback resolves its existing path without those writes.
  const php = `global $wpdb;
    $module = '\\WordPressBuilder\\Attachments\\Module'; $form_id = ${formId}; $entry_id = ${entryId};
    if (!class_exists($module) || $module::NAME !== 'inquiry_attachments' || !$module::has_field($form_id)) { echo wp_json_encode(['supported'=>false,'files'=>[]]); return; }
    $configured = defined('WORDPRESS_BUILDER_INQUIRY_STORAGE') ? WORDPRESS_BUILDER_INQUIRY_STORAGE : dirname(rtrim(ABSPATH, '/\\\\')) . '/wordpress-builder-private/' . get_current_blog_id();
    $root = is_string($configured) && str_starts_with($configured, '/') && !str_contains($configured, "\\0") ? realpath($configured) : false;
    if (!$root) throw new \\RuntimeException('Private inquiry storage unavailable');
    foreach ([ABSPATH, $_SERVER['DOCUMENT_ROOT'] ?? ABSPATH] as $public) {
      $public = realpath($public);
      if ($public && ($root === $public || str_starts_with($root . '/', rtrim($public, '/') . '/'))) throw new \\RuntimeException('Inquiry storage is public');
    }
    $table = $module::table();
    $rows = $wpdb->get_results($wpdb->prepare("SELECT token,form_id,entry_id,filename,mime,bytes FROM {$table} WHERE form_id=%d AND entry_id=%d" . ($entry_id === 0 ? " AND claim_id='' AND token IN (${tokens})" : '') . ' LIMIT 3', $form_id, $entry_id), ARRAY_A);
    if (!is_array($rows) || count($rows) > 2) throw new \\RuntimeException('Unexpected attachment count');
    $files = [];
    foreach ($rows as $row) {
      $token = $row['token']; $name = $row['filename'];
      if (!preg_match('/^[a-f0-9]{64}$/D', $token) || !is_string($name) || $name === '' || $name === '.' || $name === '..' || preg_match('~[/\\\\\\\\\\x00-\\x1f]~', $name)) throw new \\RuntimeException('Invalid stored attachment');
      $candidate = $root . '/' . $token . '/' . $name; $path = realpath($candidate);
      if (!$path || $path !== $candidate || !is_file($path) || !is_readable($path)) throw new \\RuntimeException('Attachment file unavailable');
      $bytes = filesize($path); if (!$bytes || $bytes > 5 * 1024 * 1024) throw new \\RuntimeException('Unexpected attachment size');
      $files[] = ['token'=>$token,'name'=>$name,'mime'=>$row['mime'],'bytes'=>(int)$row['bytes'], 'formId'=>(int)$row['form_id'],'entryId'=>(int)$row['entry_id'], 'actualBytes'=>$bytes,'sha256'=>hash_file('sha256',$path),'url'=>$module::url($token)];
    }
    echo wp_json_encode(['supported'=>true,'files'=>$files]);`;
  return wpJson(wp, php);
}

function compareAttachments(actual, manifest, formId, entryId, response=null) {
  const rows = Array.isArray(actual?.files) ? actual.files : [];
  const mismatchedFiles = manifest.files.flatMap((expected, index) => {
    const matches = rows.filter(row => row.token === expected.token);
    const row = matches[0];
    const matched = matches.length === 1 && row.formId === formId && row.entryId === entryId
      && row.name === expected.name && row.mime === expected.mime && row.bytes === expected.bytes
      && row.actualBytes === expected.bytes && row.sha256 === expected.sha256;
    return matched ? [] : [index + 1];
  });
  const savedUrls = manifest.files.map(file => rows.find(row => row.token === file.token)?.url);
  const linksPass = response === null || savedUrls.every(url => typeof url === 'string') && sameFieldValue(response[manifest.field], savedUrls);
  const pass = actual?.supported === true && rows.length === manifest.files.length && !mismatchedFiles.length && linksPass;
  return {pass, status:pass ? 'matched' : 'mismatch', scope:'owned-entry-files', expectedFiles:manifest.files.length,
    matchedFiles:manifest.files.length - mismatchedFiles.length, mismatchedFiles, linksPass, emailMime:'not-tested'};
}

/** Persist a private, immutable expectation before the agent submits once using its own browser tools. */
export async function prepareRfqVerification({root, project, base, route='/contact/', formId=0,
  fields=defaultRfqFields(), expectedAttribution=null, requireAttribution=project?.inquiryAttribution?.required === true,
  attributionUnavailableReason=null, attachments=null,
  requireStarterMailRoute=project?.sourceProfile === 'starter', markerField, markerEmailField, wp, fetchImpl=fetch} = {}) {
  if (typeof wp !== 'function') throw new Error('A WP-CLI runner is required for form preparation');
  route = selectedRoute(base, route);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !Object.keys(fields).length
      || !isJsonValue(fields) || Object.hasOwn(fields, attributionTransport)) throw new Error('Provide actual form field names and JSON values, without the internal attribution transport');
  if (attributionFields.some(key => Object.hasOwn(fields, key))) throw new Error('Provide attribution separately in --attribution-file');
  const limitedAttribution = checkAttributionLimitation(attributionUnavailableReason, requireAttribution, expectedAttribution);
  attachments = checkAttachments(attachments, fields);
  if (markerField !== undefined && markerEmailField !== undefined) throw new Error('Choose only one of --marker-field or --marker-email-field');
  const markerName = markerField ?? markerEmailField ?? (typeof fields.message === 'string' ? 'message' : 'email');
  if (typeof markerName !== 'string' || !markerName || !Object.hasOwn(fields, markerName) || typeof fields[markerName] !== 'string') {
    throw new Error('Choose an existing string field with --marker-field (text) or --marker-email-field (email) for the unique submission marker');
  }
  if (markerName === attachments?.field) throw new Error('Choose a visible text or email marker field, not the attachment token field');
  const emailMarker = markerEmailField !== undefined || markerField === undefined && markerName === 'email';
  if (emailMarker && (!/^[^@\s]+@[^@\s]+$/.test(fields[markerName]) || fields[markerName].split('@')[0].length > 50)) {
    throw new Error('Provide a valid short email marker field, or choose an existing text field with --marker-field');
  }
  const requested = Number(formId);
  if (!Number.isSafeInteger(requested) || requested < 0) throw new Error('A valid Fluent Forms ID is required');
  const {fetchPage, samePageUrl} = await import('./verify.mjs');
  const fetched = await fetchPage(base, route, {fetchImpl});
  const inspection = inspectFormHtml(fetched.html, route, {formId:requested});
  if (fetched.response.status !== 200 || !inspection.pass
      || fetched.response.url && !samePageUrl(new URL(fetched.response.url), new URL(route, base))) return {pass:false, stage:'preflight', route, inspection, reason:'Select the actual rendered Fluent Forms form and route; use --form-id when more than one is present', emailDelivery:'not-tested'};
  const resolvedFormId = inspection.formId;
  const mailRoute = requireStarterMailRoute ? readStarterMailRoute(wp, resolvedFormId) : null;
  if (mailRoute && !mailRoute.pass) return {pass:false, stage:'preflight', route, inspection, mailRoute, reason:'Inspect the selected form notification and SMTP sender before submitting', emailDelivery:'not-tested'};
  const confirmation = readFormConfirmation(wp, resolvedFormId);
  if (!confirmation.pass) return {pass:false, stage:'preflight', route, inspection, mailRoute, confirmation, reason:confirmation.reason, emailDelivery:'not-tested'};
  if (!limitedAttribution && (requireAttribution || expectedAttribution !== null)) expectedAttribution = checkExpectedAttribution(expectedAttribution);
  if (attachments && !compareAttachments(readAttachments(wp, resolvedFormId, attachments), attachments, resolvedFormId, 0).pass) throw new Error('Pre-submit attachment fingerprints do not match the selected form uploads; inspect them before submitting');
  const operationId = randomUUID();
  fields = JSON.parse(JSON.stringify(fields));
  let operationMarker = operationId;
  if (emailMarker) {
    const [local, domain] = fields[markerName].split('@');
    operationMarker = operationId.slice(0, 12);
    fields[markerName] = `${local}+${operationMarker}@${domain}`;
  } else fields[markerName] += `\nHarness verification: ${operationId}`;
  const before = readWatermark(wp, resolvedFormId);
  const prepared = {version:1, pass:true, stage:'prepared', operationId, operationMarker, route, formId:resolvedFormId,
    fields, expectedAttribution, requireAttribution:requireAttribution || expectedAttribution !== null,
    ...(limitedAttribution ? {attributionUnavailableReason:attributionUnavailableReason.trim()} : {}),
    ...(attachments ? {attachments} : {}),
    before:before.count, watermark:before.watermark, inspection, mailRoute, confirmation,
    target:targetIdentity(root, project, base), preparedAt:new Date().toISOString(),
    browserStatus:'not-tested', emailDelivery:'not-tested'};
  const path = operationPath(root, operationId);
  writeFileSync(path, JSON.stringify(prepared, null, 2), {mode:0o600, flag:'wx'});
  return {...prepared, preparationFile:path,
    next:`Intent saved only. Use the prepared fields in exactly one authorized browser submission. Read back this operation even if browser confirmation is unknown; never automatically resubmit.${limitedAttribution ? ' Attribution remains required and not verified; matched entry readback will be partial (exit 2).' : ''}`};
}

/** Read only: reconcile this operation after browser success, failure, timeout or a later chat. */
export async function readbackRfqVerification({root, project, base, operationId, wp, countTimeoutMs=20000} = {}) {
  if (typeof wp !== 'function') throw new Error('A WP-CLI runner is required for form readback');
  if (!Number.isFinite(countTimeoutMs) || countTimeoutMs < 0 || countTimeoutMs > 60000) throw new Error('Readback timeout must be between 0 and 60000ms');
  const path = operationPath(root, operationId);
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Prepared form evidence must be a project-owned file');
  const prepared = JSON.parse(readFileSync(path, 'utf8'));
  if (prepared.version !== 1 || prepared.operationId !== operationId || prepared.target !== targetIdentity(root, project, base)) throw new Error('Prepared form target or local contract changed; reconcile the original target, do not resubmit');
  if (!Number.isSafeInteger(prepared.formId) || prepared.formId < 1 || !Number.isSafeInteger(prepared.watermark) || prepared.watermark < 0
      || !Number.isSafeInteger(prepared.before) || prepared.before < 0 || !/^[a-f\d-]+$/i.test(prepared.operationMarker ?? '')) throw new Error('Invalid prepared form evidence');
  const limitedAttribution = checkAttributionLimitation(prepared.attributionUnavailableReason ?? null, prepared.requireAttribution, prepared.expectedAttribution);
  const attachments = checkAttachments(prepared.attachments ?? null, prepared.fields);
  const expectedFields = {...prepared.fields};
  if (attachments) delete expectedFields[attachments.field]; // The owned adapter replaces upload tokens with protected URLs when saving.
  const deadline = Date.now() + countTimeoutMs;
  let after = null, entry = null, databaseStatus = 'not-found', attributionComparison, attachmentComparison;
  let attributionDefects = [];
  let matchingEntries = 0;
  try {
    do {
      after = readWatermark(wp, prepared.formId).count;
      const rows = wpJson(wp, `global $wpdb; echo wp_json_encode($wpdb->get_results($wpdb->prepare("SELECT id, form_id, status, created_at, source_url, response FROM {$wpdb->prefix}fluentform_submissions WHERE form_id=%d AND id>%d AND response LIKE %s ORDER BY id", ${prepared.formId}, ${prepared.watermark}, '%' . $wpdb->esc_like('${prepared.operationMarker}') . '%'), ARRAY_A));`);
      if (!Array.isArray(rows)) throw new Error('Invalid submission query result');
      const eligible = rows.filter(row => Number(row.form_id) === prepared.formId && Number(row.id) > prepared.watermark
        && typeof row.response === 'string' && row.response.includes(prepared.operationMarker));
      matchingEntries = eligible.length;
      if (eligible.length > 1) {databaseStatus = 'ambiguous'; break;}
      const matches = eligible.flatMap(row => {
        let response;
        try { response = JSON.parse(row.response); } catch { return []; }
        return matchesSubmittedFields(response, expectedFields) ? [{row, response}] : [];
      });
      if (matches.length === 1) {
        const {row, response} = matches[0];
        entry = {id:row.id, form_id:row.form_id, status:row.status, created_at:row.created_at, source_url:row.source_url};
        databaseStatus = 'matched';
        if (limitedAttribution) {
          // Unavailable pre-submit expectations cannot excuse defects already observable in the saved entry.
          attributionDefects = attributionFields.filter(key => !Object.hasOwn(response, key) || typeof response[key] !== 'string');
          if (Object.hasOwn(response, attributionTransport)) attributionDefects.push(attributionTransport);
          if (typeof response.wb_attribution_status === 'string'
              && response.wb_attribution_status.split('|').some(flag => ['invalid_payload', 'invalid_url'].includes(flag))) attributionDefects.push('wb_attribution_status');
        }
        if (prepared.requireAttribution && !limitedAttribution) attributionComparison = compareAttributionResponse(response, prepared.expectedAttribution);
        if (attachments) attachmentComparison = compareAttachments(readAttachments(wp, prepared.formId, attachments, Number(row.id)), attachments, prepared.formId, Number(row.id), response);
        break;
      }
      if (Date.now() >= deadline) break;
      await new Promise(resolve => setTimeout(resolve, Math.min(500, deadline - Date.now())));
    } while (Date.now() <= deadline);
  } catch { databaseStatus = 'error'; }
  const entryPass = databaseStatus === 'matched' && after > prepared.before && (!attachments || attachmentComparison?.pass === true);
  const pass = entryPass && (!prepared.requireAttribution || attributionComparison?.pass === true);
  const status = pass ? 'passed' : entryPass && limitedAttribution && !attributionDefects.length ? 'partial' : 'failed';
  return {pass, status, entryPass, scope:'wordpress-entry-readback', stage:'readback', operationId, route:prepared.route, formId:prepared.formId,
    inspection:prepared.inspection, confirmation:prepared.confirmation, before:prepared.before, after,
    increment:after === null ? null : after-prepared.before, entry, exactEntryMatched:databaseStatus === 'matched', databaseStatus, matchingEntries,
    attribution:limitedAttribution ? attributionDefects.length
      ? {required:true, status:'failed', pass:false, reason:'invalid-saved-attribution', mismatchedFields:attributionDefects}
      : {required:true, status:'not-verified', pass:false, reason:'tool-unavailable'} : prepared.requireAttribution ? {required:true, pass:attributionComparison?.pass === true,
      mismatchedFields:attributionComparison?.mismatchedFields ?? attributionFields} : {required:false, status:'not-tested'},
    attachments:attachments ? attachmentComparison ?? {pass:false, status:'not-verified', scope:'owned-entry-files', expectedFiles:attachments.files.length, emailMime:'not-tested'} : {status:'not-tested'},
    browserStatus:'not-tested', emailDelivery:'not-tested',
    manualAcceptance:{confirmation:'not-tested', admin:'not-tested', inbox:'not-tested'},
    ...(!pass ? {reason:attributionDefects.length ? `Saved attribution has missing/invalid fields or an explicit failure status; inspect the same operation ${operationId}. This is not a browser-tool limitation. Do not automatically resubmit.`
      : status === 'partial' ? `Exact entry matched; attribution remains required and not verified because of the recorded tool limitation. Inspect the same operation ${operationId}; do not claim full acceptance or automatically resubmit.` : `Exact entry ${databaseStatus}; reconcile operation ${operationId} and its inbox notification before any new submission. Do not automatically resubmit.`} : {})};
}
