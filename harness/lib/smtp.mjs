import {acquireOperationLock} from './operation-lock.mjs';
import {chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createHash, randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {argValue} from './maintenance.mjs';
import {backupProject} from './ops.mjs';
import {shellQuote} from './ssh.mjs';
import {promptSecret} from './secret-prompt.mjs';

const smtpPlugin = fileURLToPath(new URL('../templates/mu-plugins/starter-smtp.php', import.meta.url));
const legacySmtpPlugin = fileURLToPath(new URL('../templates/mu-plugins/smtp.php', import.meta.url));
const fluentSmtpConfigurator = fileURLToPath(new URL('../templates/fluent-smtp-configure.php', import.meta.url));
const defaultFluentSmtpVersion = '2.4.1';
const previousStarterSmtpSha256 = 'e030361c602de64fe34218ba4b6aa4f4c1c0a010671a44279b2221d450633f0c';

function writeOperationSnapshot(root, data) {
  const dir = join(root, '.backups', 'external-writes');
  mkdirSync(dir, {recursive: true, mode: 0o700});
  chmodSync(dir, 0o700);
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(4).toString('hex')}-smtp-configure`;
  const path = join(dir, `${id}.json`);
  const manifest = {id, createdAt: new Date().toISOString(), ...data};
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`, {mode: 0o600});
  return {id, path};
}

async function uploadTemporaryFile(site, remotePath, content, mode = '600') {
  const localDir = mkdtempSync(join(tmpdir(), 'wordpress-builder-smtp-'));
  const localPath = join(localDir, 'payload');
  try {
    writeFileSync(localPath, content, {mode: 0o600});
    await site.ssh.writeFromFile(`umask 077 && cat > ${shellQuote(remotePath)} && chmod ${mode} ${shellQuote(remotePath)}`, localPath);
  } finally {
    rmSync(localDir, {recursive: true, force: true});
  }
}

export const smtpSecretConstantPhp = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
$path = (string) ($p['configPath'] ?? '');
$secret = (string) ($p['secret'] ?? '');
if ($path === '' || $secret === '') { fwrite(STDERR, 'invalid-secret-payload'); exit(1); }
$contents = file_get_contents($path);
if ($contents === false) { fwrite(STDERR, 'wp-config-read-failed'); exit(1); }
$replacement = "define( 'FLUENTMAIL_SMTP_PASSWORD', " . var_export($secret, true) . " );";
$lines = explode("\\n", $contents);
$matches = [];
$foundName = false;
foreach ($lines as $index => $line) {
    if (strpos($line, 'FLUENTMAIL_SMTP_PASSWORD') === false) continue;
    $foundName = true;
    if (preg_match('/^\\s*define\\s*\\(/', $line)) $matches[] = $index;
}
if (count($matches) > 1) { fwrite(STDERR, 'multiple-smtp-password-definitions'); exit(1); }
if (count($matches) === 1) {
    $lines[$matches[0]] = $replacement;
    $updated = implode("\\n", $lines);
} else {
    if ($foundName) { fwrite(STDERR, 'unrecognized-smtp-password-definition'); exit(1); }
    $opening = strpos($contents, '<?php');
    if ($opening === false) { fwrite(STDERR, 'wp-config-open-tag-not-found'); exit(1); }
    $offset = $opening + 5;
    $updated = substr($contents, 0, $offset) . "\\n" . $replacement . substr($contents, $offset);
}
$temporary = $path . '.smtp-' . bin2hex(random_bytes(6));
$mode = fileperms($path);
if ($mode === false || file_put_contents($temporary, $updated, LOCK_EX) === false || !chmod($temporary, 0600) || !rename($temporary, $path)) {
    @unlink($temporary);
    fwrite(STDERR, 'wp-config-secret-write-failed');
    exit(1);
}
if (!chmod($path, $mode & 0777)) { fwrite(STDERR, 'wp-config-permissions-restore-failed'); exit(1); }
echo 'smtp-password-updated';
`;

async function setSmtpPassword(site, password, logger) {
  const dir = `/tmp/wordpress-builder-smtp-secret-${process.pid}-${randomBytes(4).toString('hex')}`;
  const payloadPath = `${dir}/payload.json`;
  const phpPath = `${dir}/set-secret.php`;
  const localDir = mkdtempSync(join(tmpdir(), 'wordpress-builder-smtp-secret-'));
  const localPayload = join(localDir, 'payload.json');
  try {
    site.ssh.run(`umask 077 && mkdir -p ${shellQuote(dir)}`);
    writeFileSync(localPayload, JSON.stringify({
        configPath: `${site.project.ssh.wpPath}/wp-config.php`,
        secret: password,
      }), {mode: 0o600});
    await site.ssh.writeFromFile(`umask 077 && cat > ${shellQuote(payloadPath)} && chmod 600 ${shellQuote(payloadPath)}`, localPayload);
    await uploadTemporaryFile(site, phpPath, Buffer.from(smtpSecretConstantPhp, 'utf8'));
    const result = site.ssh.wp(['eval-file', phpPath, payloadPath]);
    if (!result.includes('smtp-password-updated')) throw new Error('SMTP password write could not be verified');
    const savedPassword = site.ssh.wp(['config', 'get', 'FLUENTMAIL_SMTP_PASSWORD']).trim();
    if (savedPassword !== password) throw new Error('SMTP password readback did not match');
  } finally {
    rmSync(localDir, {recursive: true, force: true});
    try { site.ssh.run(`rm -rf ${shellQuote(dir)}`); }
    catch { logger(`  WARN SMTP secret staging retained at ${dir}; inspect and remove after confirming the write outcome`); }
  }
}


/** The customer onboarding route uses Hostinger Mail only. */
export function emailSetupSmtpArgs(args, mailbox, fromName) {
  const flags = ['--smtp-host', '--smtp-port', '--smtp-secure'];
  const supplied = flags.filter(flag => args.includes(flag));
  if (supplied.length > 0 && supplied.length !== flags.length) {
    throw new Error('Hostinger SMTP overrides require --smtp-host, --smtp-port and --smtp-secure together');
  }
  const host = supplied.length ? argValue(args, '--smtp-host') : 'smtp.hostinger.com';
  const port = supplied.length ? Number(argValue(args, '--smtp-port')) : 465;
  const secure = supplied.length ? argValue(args, '--smtp-secure') : 'ssl';
  if (host?.toLowerCase() !== 'smtp.hostinger.com') {
    throw new Error('email-setup supports Hostinger Mail only (smtp.hostinger.com)');
  }
  if (!(port === 465 && secure === 'ssl' || port === 587 && secure === 'tls')) {
    throw new Error('Invalid Hostinger SMTP settings: use port 465 with ssl or 587 with tls');
  }
  return [
    '--host', 'smtp.hostinger.com',
    '--port', String(port),
    '--secure', secure,
    '--user', mailbox,
    '--from-email', mailbox,
    '--from-name', fromName,
  ];
}

/**
 * Business-mailbox SMTP contract: FluentSMTP owns wp_mail; its credentials
 * stay in remote wp-config.php and its connection has a bounded mail log.
 */
export async function configureSmtp(site, args, logger = console.log, requestSecret = promptSecret) {
  const host = argValue(args, '--host', 'smtp.hostinger.com');
  const port = Number(argValue(args, '--port', '465'));
  const user = argValue(args, '--user');
  const fromEmail = argValue(args, '--from-email');
  const fromName = argValue(args, '--from-name', site.project.title);
  const secure = argValue(args, '--secure', Number(port) === 587 ? 'tls' : 'ssl');
  if (!user || !fromEmail) {
    throw new Error('usage: harness smtp configure --user <mailbox> --from-email <mailbox> [--from-name <brand>] [--host <smtp-host>] [--port <port>] [--secure ssl|tls]');
  }
  if (args.includes('--pass')) throw new Error('Do not pass SMTP passwords as command-line arguments. Rerun without --pass to enter the password through the hidden terminal prompt.');
  if (!/^[a-z0-9.-]+$/i.test(host) || !Number.isInteger(port) || port < 1 || port > 65535
      || !['ssl', 'tls'].includes(secure) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    throw new Error('Invalid FluentSMTP sender or server settings');
  }
  const wpPath = site.project.ssh.wpPath;
  const muPlugin = `${wpPath}/wp-content/mu-plugins/starter-smtp.php`;
  const legacyPlugin = `${wpPath}/wp-content/mu-plugins/smtp.php`;
  const previousPlugin = site.ssh.run(`if [ -f ${shellQuote(muPlugin)} ]; then cat ${shellQuote(muPlugin)}; fi`);
  const previousLegacyPlugin = site.ssh.run(`if [ -f ${shellQuote(legacyPlugin)} ]; then cat ${shellQuote(legacyPlugin)}; fi`);
  const knownSmtp = contents => [readFileSync(smtpPlugin, 'utf8'), readFileSync(legacySmtpPlugin, 'utf8')].includes(contents)
    || createHash('sha256').update(contents).digest('hex') === previousStarterSmtpSha256;
  if ((previousPlugin && !knownSmtp(previousPlugin)) || (previousLegacyPlugin && !knownSmtp(previousLegacyPlugin))) {
    throw new Error('An unrecognized SMTP mu-plugin exists. Preserve or migrate it explicitly before enabling FluentSMTP.');
  }
  const plugins = JSON.parse(site.ssh.wp(['plugin', 'list', '--format=json']));
  const conflicting = ['wp-mail-smtp', 'post-smtp', 'easy-wp-smtp', 'smtp-mailer']
    .filter(name => plugins.some(plugin => plugin.name === name && plugin.status === 'active'));
  if (conflicting.length) {
    throw new Error(`Another mail transport is active (${conflicting.join(', ')}); review it before configuring FluentSMTP`);
  }
  const installed = plugins.find(plugin => plugin.name === 'fluent-smtp');
  const version = site.project.pluginVersions?.['fluent-smtp'] ?? defaultFluentSmtpVersion;
  if (installed && installed.version !== version) throw new Error(`FluentSMTP ${installed.version} differs from tested project pin ${version}`);
  const pass = await requestSecret('SMTP mailbox password or app password (input hidden): ');
  if (!pass) throw new Error('The mailbox password cannot be empty.');

  const release = acquireOperationLock(site.project, site.ssh, {operation: 'smtp-configure', root: site.root});
  try {
  const previousConfig = site.ssh.run(`cat ${shellQuote(`${wpPath}/wp-config.php`)}`);
  const previousSettings = JSON.parse(site.ssh.wp(['eval', `global $wpdb; echo wp_json_encode($wpdb->get_row($wpdb->prepare("SELECT option_value, autoload FROM {$wpdb->options} WHERE option_name=%s", 'fluentmail-settings'), ARRAY_A) ?: new stdClass());`], {operation: 'read'}).trim());
  const snapshot = writeOperationSnapshot(site.root, {
    kind: 'fluent-smtp-configure',
    previousConfig,
    previousSettings,
    previousPluginStatus: installed?.status ?? null,
    previousStarterSmtp: previousPlugin || null,
    previousLegacySmtp: previousLegacyPlugin || null,
  });
  const dir = `/tmp/wordpress-builder-fluent-smtp-${process.pid}-${randomBytes(4).toString('hex')}`;
  try {
    if (!installed) site.ssh.wp(['plugin', 'install', 'fluent-smtp', `--version=${version}`]);
    if (previousPlugin) site.ssh.run(`rm -f ${shellQuote(muPlugin)}`);
    if (previousLegacyPlugin) site.ssh.run(`rm -f ${shellQuote(legacyPlugin)}`);
    site.ssh.wp(['plugin', 'activate', 'fluent-smtp']);
    site.ssh.wp(['config', 'set', 'FLUENTMAIL_SMTP_USERNAME', user, '--type=constant']);
    site.ssh.wp(['config', 'set', 'SMTP_FROM', fromEmail, '--type=constant']);
    site.ssh.wp(['config', 'set', 'SMTP_FROM_NAME', fromName, '--type=constant']);
    await setSmtpPassword(site, pass, logger);
    site.ssh.run(`umask 077 && mkdir -p ${shellQuote(dir)}`);
    await uploadTemporaryFile(site, `${dir}/configure.php`, readFileSync(fluentSmtpConfigurator));
    await uploadTemporaryFile(site, `${dir}/payload.json`, Buffer.from(JSON.stringify({host, port, secure, fromEmail, fromName}), 'utf8'));
    const output = site.ssh.wp(['eval-file', `${dir}/configure.php`, `${dir}/payload.json`]);
    const result = JSON.parse(output.slice(output.indexOf('{')));
    if (result.configured !== true || result.sender !== fromEmail || result.host !== host) throw new Error('FluentSMTP connection readback failed');
    site.ssh.wp(['cache', 'flush']);
    logger(`  OK  FluentSMTP configured via ${host}:${port} (sender ${fromEmail})`);
    return {host, port, secure, fromEmail, plugin: 'fluent-smtp', snapshot};
  } catch (error) {
    try {
      site.ssh.run(`umask 077 && mkdir -p ${shellQuote(dir)}`);
      await uploadTemporaryFile(site, `${dir}/restore.php`, readFileSync(fileURLToPath(new URL('../templates/fluent-smtp-restore.php', import.meta.url))));
      await uploadTemporaryFile(site, `${dir}/restore.json`, Buffer.from(JSON.stringify({previousConfig, previousSettings, configPath: `${wpPath}/wp-config.php`})));
      const restored = site.ssh.wp(['eval-file', `${dir}/restore.php`, `${dir}/restore.json`]);
      if (!restored.includes('smtp-restored')) throw new Error('SMTP recovery readback failed', {cause: error});
      if (previousPlugin || previousLegacyPlugin || installed?.status !== 'active') site.ssh.wp(['plugin', 'deactivate', 'fluent-smtp']);
      if (previousPlugin) await uploadTemporaryFile(site, muPlugin, Buffer.from(previousPlugin), '644');
      if (previousLegacyPlugin) await uploadTemporaryFile(site, legacyPlugin, Buffer.from(previousLegacyPlugin), '644');
    } catch (restoreError) {
      throw new Error(`${error.message}; SMTP restoration failed: ${restoreError.message}; private snapshot=${snapshot.path}`, {cause: restoreError});
    }
    throw error;
  } finally {
    try { site.ssh.run(`rm -rf ${shellQuote(dir)}`); }
    catch { logger('  WARN  Could not remove temporary FluentSMTP configuration files'); }
  }
  } finally { release(); }
}

export const inquiryRecipientPhp = `<?php
if (!defined('ABSPATH')) exit('CLI only');
$p = json_decode(file_get_contents($args[0]), true);
$to = sanitize_email($p['notifyTo'] ?? '');
if (!$to || !is_email($to)) { fwrite(STDERR, 'invalid-notify-to'); exit(1); }
$formId = absint($p['formId'] ?? 0);
if (!$formId && !empty($p['starter'])) {
    $formId = absint(get_option('starter_rfq_form_id'));
    if (!$formId && function_exists('Starter\\Model\\ensure_rfq_form')) $formId = absint(\\Starter\\Model\\ensure_rfq_form());
}
if (!$formId) { fwrite(STDERR, 'form-id-required-or-starter-form-not-created'); exit(1); }
global $wpdb;
$forms = $wpdb->prefix . 'fluentform_forms';
$meta = $wpdb->prefix . 'fluentform_form_meta';
$form = $wpdb->get_row($wpdb->prepare("SELECT ID, title, status FROM {$forms} WHERE ID=%d", $formId), ARRAY_A);
if (!$form || $form['status'] !== 'published') { fwrite(STDERR, 'published-form-not-found'); exit(1); }
$rows = $wpdb->get_results($wpdb->prepare("SELECT id, value FROM {$meta} WHERE form_id=%d AND meta_key='notifications' ORDER BY id", $formId), ARRAY_A);
if (!$rows) { fwrite(STDERR, 'form-notifications-not-found'); exit(1); }
$adminEmail = strtolower((string) get_option('admin_email'));
$updates = [];
$updated = 0;
foreach ($rows as $row) {
    $decoded = json_decode((string) $row['value'], true);
    if (!is_array($decoded)) continue;
    $isList = $decoded === [] || array_keys($decoded) === range(0, count($decoded) - 1);
    if ($isList && count($decoded) !== 1) { fwrite(STDERR, 'unsupported-notification-list'); exit(1); }
    $items = $isList ? $decoded : [$decoded];
    $rowUpdated = 0;
    foreach ($items as &$notification) {
        if (!is_array($notification)) continue;
        $sendTo = $notification['sendTo'] ?? null;
        if (!is_array($sendTo) || strtolower((string) ($sendTo['type'] ?? '')) !== 'email') continue;
        $name = strtolower((string) ($notification['name'] ?? ''));
        $current = strtolower((string) ($sendTo['email'] ?? ''));
        $isInquiryAdmin = preg_match('/admin|technical buyer|sales|owner/', $name) === 1
            || ($adminEmail !== '' && $current === $adminEmail);
        if (!$isInquiryAdmin) continue;
        $notification['sendTo']['email'] = $to;
        $notification['enabled'] = true;
        if (!isset($notification['message']) && isset($notification['body'])) {
            $notification['message'] = $notification['body'];
            unset($notification['body']);
        }
        foreach (['fromName', 'fromEmail', 'replyTo', 'bcc', 'cc', 'email_template'] as $key) {
            if (!isset($notification[$key])) $notification[$key] = '';
        }
        if (!empty($p['starter']) && $notification['replyTo'] === '') $notification['replyTo'] = '{inputs.email}';
        if (!isset($notification['conditionals'])) {
            $notification['conditionals'] = ['status' => false, 'type' => 'all', 'conditions' => []];
        }
        if (empty($notification['subject']) || empty($notification['message'])) { fwrite(STDERR, 'invalid-notification-content'); exit(1); }
        unset($notification['isEnabled']);
        $rowUpdated++;
    }
    unset($notification);
    if ($rowUpdated) {
        $updates[] = ['id' => (int) $row['id'], 'value' => wp_json_encode($items[0])];
        $updated += $rowUpdated;
    }
}
if (!$updates) { fwrite(STDERR, 'no-static-admin-notification-found'); exit(1); }
foreach ($updates as $update) {
    $writeResult = $wpdb->update($meta, ['value' => $update['value']], ['id' => $update['id']]);
    if ($writeResult === false) { fwrite(STDERR, 'recipient-write-failed'); exit(1); }
    $savedRows[] = $wpdb->get_var($wpdb->prepare("SELECT value FROM {$meta} WHERE id=%d", $update['id']));
}
$verified = false;
foreach ($savedRows as $savedValue) {
    $decoded = json_decode((string) $savedValue, true);
    if (!is_array($decoded)) continue;
    if ($decoded === [] || array_keys($decoded) === range(0, count($decoded) - 1)) continue;
    if (($decoded['enabled'] ?? false) === true && !empty($decoded['message'])
        && strtolower((string) ($decoded['sendTo']['email'] ?? '')) === strtolower($to)) $verified = true;
}
if (!$verified) { fwrite(STDERR, 'recipient-readback-failed'); exit(1); }
echo wp_json_encode(['formId' => $formId, 'title' => $form['title'], 'notifyTo' => $to, 'updatedNotifications' => $updated, 'verified' => true]);
`;

/** Set only the explicit RFQ form, with an immediate DB backup before changing notification routing. */
export async function configureInquiryRecipient(site, args, logger = console.log, backup = backupProject) {
  const notifyTo = argValue(args, '--notify-to');
  const formId = argValue(args, '--form-id');
  const starter = site.project.sourceProfile === 'starter';
  if (!notifyTo) throw new Error('usage: node MJ-WP-builder.mjs --project <site-dir> email-setup --mailbox <sender> --notify-to <inquiry-inbox> [--form-id <fluent-form-id>] (the mailbox password is entered at a hidden terminal prompt)');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notifyTo)) throw new Error('--notify-to must be a valid email address');
  if (!formId && !starter) throw new Error('email-setup requires --form-id on custom or existing sites so it only changes the intended RFQ form');
  if (!site.ssh) throw new Error('SSH configuration is required to set the inquiry recipient');

  const backupResult = await backup(site.root, site.project, site.ssh, logger);
  const dir = `/tmp/wordpress-builder-inquiry-recipient-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}`;
  try {
    site.ssh.run(`mkdir -p ${shellQuote(dir)}`);
    await uploadTemporaryFile(site, `${dir}/recipient.php`, Buffer.from(inquiryRecipientPhp, 'utf8'));
    await uploadTemporaryFile(site, `${dir}/payload.json`, Buffer.from(JSON.stringify({notifyTo, formId, starter}), 'utf8'));
    const output = site.ssh.wp(['eval-file', `${dir}/recipient.php`, `${dir}/payload.json`]);
    const jsonStart = output.indexOf('{');
    const result = JSON.parse(jsonStart >= 0 ? output.slice(jsonStart) : output);
    if (result.verified !== true || result.notifyTo !== notifyTo) throw new Error('Fluent Forms recipient readback failed');
    logger(`  OK  Inquiry notification enabled: ${result.title} (#${result.formId}) -> ${result.notifyTo}`);
    return {...result, backup: backupResult?.manifest};
  } finally {
    try { site.ssh.run(`rm -rf ${shellQuote(dir)}`); }
    catch { logger('  WARN  Could not remove the temporary inquiry-recipient files from the server'); }
  }
}

export async function testSmtp(site, args, logger = console.log) {
  const to = argValue(args, '--to');
  const subject = argValue(args, '--subject', 'SMTP channel test');
  const body = argValue(args, '--body', 'SMTP channel is live. If you got this, deliverability is confirmed.');
  if (!to) throw new Error('usage: harness smtp test --to <mailbox>');
  const dir = `/tmp/smtp-test-${Date.now()}`;
  try {
    site.ssh.run(`rm -rf ${shellQuote(dir)} && mkdir -p ${shellQuote(dir)}`);
    await uploadTemporaryFile(site, `${dir}/test.php`, Buffer.from("<?php if (!defined('ABSPATH')) exit('CLI only'); $p = json_decode(file_get_contents($args[0]), true); $r = wp_mail($p['to'], $p['subject'], $p['body']); global $phpmailer; echo wp_json_encode(['ok' => $r, 'error' => ($phpmailer && $phpmailer->ErrorInfo) ? $phpmailer->ErrorInfo : '']);", 'utf8'));
    await uploadTemporaryFile(site, `${dir}/payload.json`, Buffer.from(JSON.stringify({to, subject, body}), 'utf8'));
    const result = site.ssh.wp(['eval-file', `${dir}/test.php`, `${dir}/payload.json`]);
    const parsed = JSON.parse(result.slice(result.indexOf('{')));
    if (!parsed.ok) throw new Error(`send failed: ${parsed.error}`);
    logger(`  OK  WordPress handed the test email to SMTP for ${to} — ask the owner to confirm it arrived`);
    return parsed;
  } finally {
    try { site.ssh.run(`rm -rf ${shellQuote(dir)}`); }
    catch { logger('  WARN  Could not remove the temporary SMTP test files from the server'); }
  }
}
