import {createHash, randomBytes} from 'node:crypto';
import {execFileSync, spawn} from 'node:child_process';
import {chmodSync, copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {shellQuote} from './ssh.mjs';
import {projectFile} from './config.mjs';
import {verifyAcfProProjectArchive} from './acf-pro.mjs';
import {wordpressCoreOptions, wordpressCoreConfigurationPhp} from './wordpress-core.mjs';
import {inspectPluginContract} from './plugin-contract.mjs';
import {gtranslateInitializationPhp} from './gtranslate.mjs';
import {litespeedSetupPhp} from './litespeed.mjs';
import {recoverDirectoryPluginDownload, resumeDirectoryPluginRecovery} from './directory-plugin-download.mjs';

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export function safeName(value) {
  return String(value).replace(/[^A-Za-z0-9._-]/g, '-');
}

async function sha256File(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function readRemoteFileTree(ssh, command, path, logger, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await ssh.readToFile(command, path);
      return;
    } catch (error) {
      lastError = error;
      // A fresh Hostinger install can keep writing plugin files after its website is listed.
      if (!/file changed as we read it/i.test(error.message) || attempt === attempts) break;
      logger(`  WARN  remote files changed during backup; retrying (${attempt + 1}/${attempts})`);
    }
  }
  throw lastError;
}

const CONTENT_DIRS = ['themes', 'plugins', 'uploads', 'mu-plugins'];
const LOCAL_STATE = ['.seed-state.json', '.deploy-state.json', 'content/media-map.json'];

function databaseCredentialsShell(wpPath) {
  const wp = `wp --path=${shellQuote(wpPath)} config get`;
  return [
    'set -e',
    `db_host=$(${wp} DB_HOST --type=constant)`,
    `db_name=$(${wp} DB_NAME --type=constant)`,
    `db_user=$(${wp} DB_USER --type=constant)`,
    `MYSQL_PWD=$(${wp} DB_PASSWORD --type=constant)`,
    'export MYSQL_PWD',
    'set -- --host="$db_host"',
    'case "$db_host" in *:/*) set -- --host="${db_host%%:*}" --socket="${db_host#*:}" ;; *:*) set -- --host="${db_host%:*}" --port="${db_host##*:}" ;; esac',
  ].join('\n');
}

function databaseExportCommand(wpPath, output = '') {
  const body = `${databaseCredentialsShell(wpPath)}\nmysqldump --single-transaction --quick --no-tablespaces --user="$db_user" "$@" "$db_name" | gzip -c${output ? ` > ${shellQuote(output)}` : ''}`;
  return `bash -o pipefail -c ${shellQuote(body)}`;
}

function databaseImportCommand(wpPath, input) {
  const body = `${databaseCredentialsShell(wpPath)}\ngzip -dc ${shellQuote(input)} | mysql --binary-mode --user="$db_user" "$@" "$db_name"`;
  return `bash -o pipefail -c ${shellQuote(body)}`;
}

function deploymentCodeIdentity(project) {
  return {domain:project.domain, host:project.ssh.host, user:project.ssh.user,
    port:String(project.ssh.port ?? 22), wpPath:project.ssh.wpPath, theme:project.theme, plugin:project.plugin};
}

/** Read only the activation and directory state owned by this deployment. */
function readDeploymentCodeState(project, targets, ssh, restoreTheme = null) {
  const input = Buffer.from(JSON.stringify({targets:Object.fromEntries(targets.map(t => [t.kind,t.relative])),
    plugin:project.plugin, restoreTheme})).toString('base64');
  const php = `
$input = json_decode(base64_decode('${input}'), true);
if (is_multisite()) throw new RuntimeException('Deployment activation recovery requires a single site');
$present = [];
foreach ($input['targets'] as $kind => $relative) {
  $path = ABSPATH . 'wp-content/' . $relative;
  if (is_link($path) || (file_exists($path) && !is_dir($path))) throw new RuntimeException('Owned code path is not a regular directory');
  $present[$kind] = is_dir($path);
}
$theme = (string)get_option('stylesheet');
$check = wp_get_theme($input['restoreTheme'] ?? $theme);
$plugins = array_values(array_filter((array)get_option('active_plugins', []), static fn($file) => str_starts_with($file, $input['plugin'] . '/')));
echo wp_json_encode(['home'=>home_url(), 'present'=>$present, 'theme'=>$theme, 'plugins'=>$plugins,
  'restoreThemeAvailable'=>$check->exists() && !$check->errors()]);`;
  const state = JSON.parse(String(ssh.wp(['eval',php,'--skip-plugins','--skip-themes'], {operation:'read'})).trim());
  if (new URL(state.home).hostname !== project.domain || typeof state.theme !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(state.theme)
    || typeof state.restoreThemeAvailable !== 'boolean'
    || targets.some(t => typeof state.present?.[t.kind] !== 'boolean')
    || !Array.isArray(state.plugins) || state.plugins.some(file => typeof file !== 'string'
      || !file.startsWith(project.plugin + '/') || file.split('/').includes('..') || !file.endsWith('.php'))) {
    throw new Error('Invalid deployment code state; inspect before continuing');
  }
  return state;
}

export async function backupProject(projectRoot, project, ssh, logger = () => {}, {captureCodeState = false} = {}) {
  const backupDir = join(projectRoot, '.backups', `${timestamp()}-${randomBytes(3).toString('hex')}`);
  mkdirSync(backupDir, {recursive: true, mode: 0o700});
  chmodSync(backupDir, 0o700);
  try {
    const targets = captureCodeState ? codeTargets(projectRoot,project) : null;
    const codeState = targets ? readDeploymentCodeState(project,targets,ssh) : null;
    if (codeState && !codeState.restoreThemeAvailable) throw new Error('Original theme is not available for deployment recovery');
    const contentPath = `${project.ssh.wpPath}/wp-content`;
    const entries = String(ssh.run(CONTENT_DIRS.map(name =>
      `if test -d ${shellQuote(`${contentPath}/${name}`)}; then printf '%s\\n' ${name}; fi`,
    ).join('; '), {operation: 'read'})).trim().split('\n').filter(Boolean);
    if (!entries.includes('themes') || !entries.includes('plugins') || entries.some(name => !CONTENT_DIRS.includes(name))) {
      throw new Error('Remote wp-content must contain themes and plugins directories');
    }
    const archive = join(backupDir, 'wp-content.tar.gz');
    await readRemoteFileTree(ssh, `tar -czf - -C ${shellQuote(contentPath)} -- ${entries.join(' ')}`, archive, logger);
    chmodSync(archive, 0o600);
    if (statSync(archive).size === 0) throw new Error('Remote wp-content backup is empty');
    try { execFileSync('tar', ['-tzf', basename(archive)], {cwd: dirname(archive), stdio: 'ignore', timeout: 300000}); }
    catch { throw new Error('Remote wp-content backup is not a valid tar archive'); }
    if (targets) {
      const present = await verifyCodeArchive(archive,targets);
      if (targets.some(t => present.has(t.relative) !== codeState.present[t.kind])
        || JSON.stringify(readDeploymentCodeState(project,targets,ssh)) !== JSON.stringify(codeState)) {
        throw new Error('Deployment code state changed during backup; inspect the target before continuing');
      }
    }
    const databasePath = join(backupDir, 'database.sql.gz');
    const dumpCommand = databaseExportCommand(project.ssh.wpPath);
    await ssh.readToFile(dumpCommand, databasePath);
    chmodSync(databasePath, 0o600);
    if (statSync(databasePath).size === 0) throw new Error('Remote database backup is empty');
    try { execFileSync('gzip', ['-t', databasePath], {stdio: 'ignore', timeout: 300000}); }
    catch { throw new Error('Remote database backup is not a valid gzip archive'); }
    const localState = {};
    for (const name of LOCAL_STATE) {
      const source = join(projectRoot, name);
      localState[name] = existsSync(source);
      if (localState[name]) {
        const destination = join(backupDir, 'local-state', name);
        mkdirSync(dirname(destination), {recursive: true, mode: 0o700});
        copyFileSync(source, destination);
        chmodSync(destination, 0o600);
      }
    }
    const manifest = {
      version: 3,
      id: basename(backupDir),
      createdAt: new Date().toISOString(),
      domain: project.domain,
      entries,
      files: {size: statSync(archive).size, sha256: await sha256File(archive)},
      database: {size: statSync(databasePath).size, sha256: await sha256File(databasePath)},
      localState,
      ...(codeState ? {deploymentCode:{identity:deploymentCodeIdentity(project), ...codeState}} : {}),
    };
    writeFileSync(join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2), {mode: 0o600});
    logger(`  ✅ Backup ${manifest.id} (files ${manifest.files.size} bytes, DB ${manifest.database.size} bytes)`);
    return {backupDir, manifest};
  } catch (error) {
    rmSync(backupDir, {recursive: true, force: true});
    throw error;
  }
}

export function permitsDatabaseRestore(project) {
  return project.environment === 'test' && project.recoveryPolicy === 'disposable-test';
}

export async function recoverDeployment(root, project, ssh, backupDir, logger = () => {}, {codeSyncStarted = true} = {}) {
  if (permitsDatabaseRestore(project)) return restoreFiles(project, ssh, backupDir, logger);
  if (codeSyncStarted === false) {
    logger('  WARN code upload has not started; owned code recovery skipped. Installed dependencies and settings require scoped review; backup retained');
    return;
  }
  const selection = await inspectCodeBackup(root,project,backupDir,'code',{allowInitialAbsence:true});
  const before = selection.manifest.deploymentCode;
  let current;
  if (before) {
    current = readDeploymentCodeState(project,codeTargets(root,project),ssh,before.theme);
    const restoresOriginalTheme = before.theme === project.theme && selection.targets.some(target => target.kind === 'theme');
    if ((!current.restoreThemeAvailable && !restoresOriginalTheme) || ![before.theme,project.theme].includes(current.theme)
      || before.plugins.some(file => !current.plugins.includes(file))
      || (before.plugins.length && current.plugins.some(file => !before.plugins.includes(file)))) {
      throw new Error('Deployment activation state changed or original theme is unavailable; inspect before recovery');
    }
  }
  await restoreCodeSelection(project,ssh,selection,'code',logger);
  if (before) {
    if (current.theme !== before.theme) ssh.wp(['theme','activate',before.theme,'--skip-plugins','--skip-themes']);
    if (current.plugins.some(file => !before.plugins.includes(file))) {
      ssh.wp(['plugin','deactivate',project.plugin,'--skip-plugins','--skip-themes']);
    }
    const after = readDeploymentCodeState(project,codeTargets(root,project),ssh,before.theme);
    if (!after.restoreThemeAvailable || after.theme !== before.theme || JSON.stringify([...after.plugins].sort()) !== JSON.stringify([...before.plugins].sort())) {
      throw new Error('Deployment activation recovery readback did not match; inspect before another deploy');
    }
    logger('  OK  original theme and owned plugin activation verified; newly introduced directories retained, not deleted');
  }
  logger('  WARN scoped code/activation recovery only; content, uploads, installed dependencies and other settings were not rolled back');
}

export async function restoreFiles(project, ssh, backupDir, logger = () => {}) {
  if (!permitsDatabaseRestore(project)) throw new Error('Database rollback requires environment=test and recoveryPolicy=disposable-test; production inquiries must be preserved with scoped recovery');
  const manifestPath = join(backupDir, 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error(`Backup manifest not found: ${manifestPath}`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const compressed = manifest.version === 3;
  const archiveName = compressed ? 'wp-content.tar.gz' : 'wp-content.tar';
  const archive = join(backupDir, archiveName);
  const database = join(backupDir, 'database.sql.gz');
  if (!existsSync(archive) || !existsSync(database)) throw new Error(`Complete backup files not found: ${backupDir}`);
  if (![2, 3].includes(manifest.version) || manifest.domain !== project.domain ||
      !Array.isArray(manifest.entries) || manifest.entries.some(name => !CONTENT_DIRS.includes(name)) ||
      manifest.files?.size !== statSync(archive).size || manifest.files?.sha256 !== await sha256File(archive) ||
      manifest.database?.size !== statSync(database).size || manifest.database?.sha256 !== await sha256File(database)) {
    throw new Error('Backup version, domain or checksum does not match manifest; no remote changes made');
  }
  const projectRoot = dirname(dirname(backupDir));
  for (const name of LOCAL_STATE) {
    if (typeof manifest.localState?.[name] !== 'boolean' ||
        (manifest.localState[name] && !existsSync(join(backupDir, 'local-state', name)))) {
      throw new Error(`Backup local state is incomplete: ${name}; no remote changes made`);
    }
  }
  try { execFileSync('tar', [compressed ? '-tzf' : '-tf', basename(archive)], {cwd: dirname(archive), stdio: 'ignore', timeout: 300000}); }
  catch { throw new Error('Backup tar archive is invalid; no remote changes made'); }
  try { execFileSync('gzip', ['-t', basename(database)], {cwd: dirname(database), stdio: 'ignore', timeout: 300000}); }
  catch { throw new Error('Backup database archive is invalid; no remote changes made'); }
  const stage = `/tmp/wordpress-builder-restore-${manifest.id}-${randomBytes(3).toString('hex')}`;
  const content = `${project.ssh.wpPath}/wp-content`;
  const qStage = shellQuote(stage);
  const qContent = shellQuote(content);
  ssh.run(`umask 077; mkdir -p ${qStage}/restored ${qStage}/original ${qStage}/was-existing`);
  await ssh.writeFromFile(`cat > ${qStage}/${archiveName}`, archive);
  await ssh.writeFromFile(`cat > ${qStage}/database.sql.gz`, database);
  const remoteHashes = String(ssh.run(`sha256sum ${qStage}/${archiveName} ${qStage}/database.sql.gz`, {operation: 'read'})).trim().split('\n').map(line => line.split(/\s+/)[0]);
  if (remoteHashes[0] !== manifest.files.sha256 || remoteHashes[1] !== manifest.database.sha256) {
    throw new Error(`Remote backup upload checksum mismatch; staged files retained at ${stage}`);
  }
  // Restore the archived modes, even under the maintenance guard's umask 077.
  // The surrounding staging directory and uploaded archives remain private.
  ssh.run(`tar ${compressed ? '-xzpf' : '-xpf'} ${qStage}/${archiveName} -C ${qStage}/restored`);
  ssh.run(databaseExportCommand(project.ssh.wpPath, `${stage}/current.sql.gz`), {timeout: 1800000});
  const importDb = file => databaseImportCommand(project.ssh.wpPath, file);
  let changed = false;
  try {
    ssh.run(CONTENT_DIRS.map(name =>
      `if test -e ${qContent}/${name}; then touch ${qStage}/was-existing/${name}; fi`,
    ).join('; '));
    changed = true;
    ssh.run('set -e; ' + CONTENT_DIRS.map(name =>
      `if test -e ${qContent}/${name}; then mv ${qContent}/${name} ${qStage}/original/${name}; fi; ` +
      `if test -e ${qStage}/restored/${name}; then mv ${qStage}/restored/${name} ${qContent}/${name}; fi`,
    ).join('; '));
    ssh.run(importDb(`${qStage}/database.sql.gz`), {timeout: 1800000});
    ssh.wp(['core', 'version'], {operation: 'read'});
  } catch (error) {
    if (changed) {
      try {
        ssh.run('set -e; ' + CONTENT_DIRS.map(name =>
          `if test -e ${qStage}/original/${name}; then rm -rf ${qContent}/${name}; mv ${qStage}/original/${name} ${qContent}/${name}; ` +
          `elif ! test -e ${qStage}/was-existing/${name}; then rm -rf ${qContent}/${name}; fi`,
        ).join('; '));
        ssh.run(importDb(`${qStage}/current.sql.gz`), {timeout: 1800000});
      } catch (recoveryError) {
        throw new Error(`Rollback failed: ${error.message}; recovery also failed: ${recoveryError.message}; staged files retained at ${stage}`, {cause: recoveryError});
      }
    }
    throw error;
  }
  for (const name of LOCAL_STATE) {
    const destination = join(projectRoot, name);
    if (manifest.localState[name]) {
      mkdirSync(dirname(destination), {recursive: true});
      copyFileSync(join(backupDir, 'local-state', name), destination);
    } else rmSync(destination, {force: true});
  }
  try { ssh.run(`rm -rf ${qStage}`); }
  catch (error) { logger(`  WARN staged restore files could not be removed: ${error.message}`); }
  try { ssh.wp(['cache', 'flush']); ssh.wp(['rewrite', 'flush']); }
  catch (error) { logger(`  WARN cache/rewrite flush failed after restore: ${error.message}`); }
  logger('  ✅ Files, uploads, database and local deployment state restored');
}

export function codeTargets(projectRoot, project, scope = 'code') {
  if (!['theme', 'plugin', 'code'].includes(scope)) throw new Error('update requires --scope theme|plugin|code');
  const names = scope === 'code' ? ['theme', 'plugin'] : [scope];
  return names.map(kind => {
    const name = project[kind];
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error(`Invalid ${kind} directory name`);
    const source = projectFile(projectRoot, project.paths[kind]);
    if (!existsSync(source) || !statSync(source).isDirectory()) throw new Error(`${kind}/ directory is required`);
    return {kind, source, relative: `${kind === 'theme' ? 'themes' : 'plugins'}/${name}`};
  });
}

export async function syncCode(projectRoot, project, ssh, logger = () => {}, {scope = 'code', activate = true} = {}) {
  const targets = codeTargets(projectRoot, project, scope);
  for (const target of targets) {
    const remote = `${project.ssh.wpPath}/wp-content/${target.relative}`;
    ssh.run(`mkdir -p ${shellQuote(remote)}`);
    ssh.rsync(target.source, remote, {delete: true});
  }
  if (activate) {
    for (const target of targets) ssh.wp([target.kind, 'activate', project[target.kind]]);
    ssh.wp(['rewrite', 'flush']);
  }
  logger(`  OK  ${targets.map(target => target.kind).join('/')} synced${activate ? ' and activated' : ''}`);
}

/** Inspect every member without buffering a dependency-heavy archive's full listing. */
async function verifyCodeArchive(archive, targets) {
  const child = spawn('tar', ['-tzf', basename(archive)], {cwd: dirname(archive), stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000});
  const lines = createInterface({input: child.stdout, crlfDelay: Infinity});
  const present = new Set();
  let diagnostic = '';
  child.stderr.on('data', chunk => {diagnostic = (diagnostic + chunk.toString()).slice(-4096);});
  const completed = new Promise((accept, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => code === 0 ? accept() : reject(new Error(`Code backup tar inspection failed (${signal ?? code}): ${diagnostic.trim()}`)));
  });
  try {
    await Promise.all([completed, (async () => {
      for await (const member of lines) {
        if (member.startsWith('/') || member.split('/').includes('..')) throw new Error('Unsafe code backup member');
        for (const target of targets) {
          if (member === `${target.relative}/` || member.startsWith(`${target.relative}/`)) present.add(target.relative);
        }
      }
    })()]);
  } catch (error) {
    child.kill('SIGTERM');
    await completed.catch(() => {});
    throw error;
  } finally {lines.close();}
  return present;
}

/** Restore only the owned code directories from a full backup. Never imports a database. */
export async function inspectCodeBackup(projectRoot, project, backupDir, scope, {allowInitialAbsence = false} = {}) {
  const targets = codeTargets(projectRoot, project, scope);
  const manifest = JSON.parse(readFileSync(join(backupDir, 'manifest.json'), 'utf8'));
  const archive = join(backupDir, 'wp-content.tar.gz');
  if (manifest.version !== 3 || manifest.domain !== project.domain ||
      !existsSync(archive) || manifest.files?.size !== statSync(archive).size ||
      manifest.files?.sha256 !== await sha256File(archive)) {
    throw new Error('Code backup domain/version/checksum mismatch; no remote changes made');
  }
  const present = await verifyCodeArchive(archive, targets);
  const state = allowInitialAbsence ? manifest.deploymentCode : null;
  if (state && (!state.identity || Object.entries(deploymentCodeIdentity(project)).some(([key,value]) => state.identity[key] !== value)
    || typeof state.theme !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(state.theme) || state.restoreThemeAvailable !== true
    || !Array.isArray(state.plugins) || state.plugins.some(file => typeof file !== 'string'
      || !file.startsWith(project.plugin + '/') || file.split('/').includes('..') || !file.endsWith('.php'))
    || (state.theme === project.theme && !state.present?.theme) || (state.plugins.length && !state.present?.plugin)
    || targets.some(t => typeof state.present?.[t.kind] !== 'boolean' || state.present[t.kind] !== present.has(t.relative)))) {
    throw new Error('Deployment backup identity or code presence is inconsistent; no remote changes made');
  }
  for (const target of targets) {
    if (!present.has(target.relative) && (!state || state.present[target.kind] !== false)) throw new Error(`Code backup is missing ${target.relative}`);
  }
  return {targets:targets.filter(t => present.has(t.relative)), manifest, archive};
}

export async function restoreCode(projectRoot, project, ssh, backupDir, scope, logger = () => {}) {
  return restoreCodeSelection(project,ssh,await inspectCodeBackup(projectRoot, project, backupDir, scope),scope,logger);
}

async function restoreCodeSelection(project, ssh, {targets, manifest, archive}, scope, logger) {
  if (!targets.length) {logger('  OK  backup confirms no prior owned code; introduced files retained for inspection'); return;}
  const stage = `/tmp/wordpress-builder-code-restore-${randomBytes(8).toString('hex')}`;
  const qStage = shellQuote(stage);
  ssh.run(`umask 077; mkdir -p ${qStage}/restored`);
  await ssh.writeFromFile(`cat > ${qStage}/code.tar.gz`, archive);
  const hash = String(ssh.run(`sha256sum ${qStage}/code.tar.gz`, {operation: 'read'})).trim().split(/\s+/)[0];
  if (hash !== manifest.files.sha256) throw new Error(`Code backup upload checksum mismatch; retained at ${stage}`);
  // Public assets and deliberately private files both retain their backup modes.
  ssh.run(`tar -xzpf ${qStage}/code.tar.gz -C ${qStage}/restored -- ${targets.map(target => shellQuote(target.relative)).join(' ')}`);
  for (const target of targets) {
    ssh.run(`rsync -a --delete -- ${qStage}/restored/${shellQuote(target.relative)}/ ${shellQuote(`${project.ssh.wpPath}/wp-content/${target.relative}/`)}`);
  }
  try {ssh.run(`rm -rf ${qStage}`);} catch (error) {logger(`  WARN restore staging retained: ${error.message}`);}
  logger(`  OK  ${scope} code files restored; database was not restored`);
}

export function configureWordPress(project, ssh, logger = () => {}) {
  if (!project.ssh) throw new Error('SSH configuration is required to configure WordPress');
  const options = wordpressCoreOptions(project);
  const php = wordpressCoreConfigurationPhp(options);
  const output = String(ssh.wp(['eval', php])).trim();
  const readback = JSON.parse(output.slice(output.lastIndexOf('\n') + 1));
  for (const [key, value] of Object.entries(options)) {
    if (readback[key] !== value) throw new Error(`WordPress option ${key} did not save the requested value`);
  }
  logger('  OK  WordPress core options configured and read back');
  return {pass: true, options: Object.keys(options)};
}

/** Confirm connectivity and target identity without changing WordPress. */
export function preflightRemoteWordPress(project, ssh) {
  ssh.run('echo ok', {operation: 'read'});
  const version = ssh.wp(['core', 'version'], {operation: 'read'}).trim();
  const home = ssh.wp(['eval', 'echo home_url();'], {operation: 'read'}).trim();
  if (new URL(home).hostname !== project.domain) throw new Error('Deploy target domain does not match this project');
  return {version, home};
}

export function preflightRemotePlugins(project, ssh, projectRoot) {
  const proArchive = project.requiredPlugins.includes('advanced-custom-fields-pro')
    ? verifyAcfProProjectArchive(projectRoot, project)
    : null;
  const installed = JSON.parse(ssh.wp(['plugin', 'list', '--format=json'], {operation: 'read'}));
  const find = name => installed.find(plugin => plugin.name === name);
  if (project.requiredPlugins.includes('fluent-smtp')) {
    const conflicting = ['wp-mail-smtp', 'post-smtp', 'easy-wp-smtp', 'smtp-mailer']
      .filter(name => find(name)?.status === 'active');
    if (conflicting.length) {
      throw new Error(`Another mail transport is active (${conflicting.join(', ')}); review it before enabling FluentSMTP`);
    }
    if (project.ssh?.wpPath) {
      const muDir = `${project.ssh.wpPath}/wp-content/mu-plugins`;
      const existingMu = String(ssh.run(`for name in starter-smtp.php smtp.php; do if test -f ${shellQuote(muDir)}/$name; then printf '%s\\n' "$name"; fi; done`, {operation: 'read'})).trim();
      if (existingMu) {
        throw new Error(`Legacy SMTP mu-plugin is active (${existingMu.replaceAll('\n', ', ')}); run email-setup to migrate before deploying FluentSMTP`);
      }
    }
  }
  const remoteAcfPro = find('advanced-custom-fields-pro');
  if (proArchive && project.acfPro.archive !== 'vendor/acf-pro.zip' && remoteAcfPro
      && compareVersions(remoteAcfPro.version, proArchive.version) > 0) {
    throw new Error(`Remote ACF PRO ${remoteAcfPro.version} is newer than the selected package ${proArchive.version}; refusing to downgrade it`);
  }
  inspectPluginContract(project, installed);
  return {proArchive, installed};
}

function compareVersions(left, right) {
  const parse = value => String(value).split('.').map(part => {
    if (!/^\d+$/.test(part)) throw new Error(`Cannot safely compare ACF PRO version: ${value}`);
    return Number(part);
  });
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

export async function syncRemotePlugins(project, ssh, logger = () => {}, {projectRoot} = {}) {
  const {proArchive, installed} = preflightRemotePlugins(project, ssh, projectRoot);
  const initializeLitespeed = project.requiredPlugins.includes('litespeed-cache')
    && JSON.parse(String(ssh.wp(['eval', litespeedSetupPhp() + '\necho wp_json_encode(wordpress_builder_litespeed_has_settings());'], {operation: 'read'})).trim()) === false;
  const find = name => installed.find(plugin => plugin.name === name);
  for (const name of project.requiredPlugins) {
    let plugin = find(name);
    if (name === 'advanced-custom-fields-pro') {
      const bundled = project.acfPro.archive === 'vendor/acf-pro.zip';
      if (!bundled && plugin && compareVersions(plugin.version, proArchive.version) > 0) {
        throw new Error(`Remote ACF PRO ${plugin.version} is newer than the selected package ${proArchive.version}; refusing to downgrade it`);
      }
      let installedSha = '';
      if (!bundled && plugin) {
        try { installedSha = String(ssh.wp(['option', 'get', 'wordpress_builder_acf_package_sha256'], {operation: 'read'})).trim(); } catch { /* No previous package marker. */ }
      }
      if (!plugin || (!bundled && (plugin.version !== proArchive.version || installedSha !== proArchive.sha256))) {
        const remoteArchive = `/tmp/${project.slug}-acf-pro.zip`;
        ssh.run(`umask 077; cat > ${shellQuote(remoteArchive)}`, {input: readFileSync(proArchive.archive), encoding: 'buffer', timeout: 300000, maxBuffer: 64 * 1024 * 1024});
        try {
          ssh.wp(['plugin', 'install', remoteArchive, '--activate', ...(plugin ? ['--force'] : [])]);
        } finally {
          ssh.run(`rm -f ${shellQuote(remoteArchive)}`);
        }
        const actualVersion = String(ssh.wp(['plugin', 'get', name, '--field=version'], {operation: 'read'})).trim();
        if (actualVersion !== proArchive.version) throw new Error(`Installed ACF PRO version ${actualVersion} differs from ${proArchive.version}`);
        ssh.wp(['option', 'update', 'wordpress_builder_acf_package_sha256', proArchive.sha256]);
      } else if (plugin.status !== 'active') ssh.wp(['plugin', 'activate', name]);
      continue;
    }
    plugin = resumeDirectoryPluginRecovery({projectRoot, project, ssh, slug: name, version: project.pluginVersions?.[name],
      activate: name !== 'gtranslate', logger}) ?? plugin;
    if (!plugin) {
      const pinned = project.pluginVersions?.[name];
      try {
        ssh.wp(['plugin', 'install', name, ...(pinned ? [`--version=${pinned}`] : []), ...(name === 'gtranslate' ? [] : ['--activate'])]);
      } catch (error) {
        await recoverDirectoryPluginDownload({projectRoot, project, ssh, slug: name, version: pinned,
          activate: name !== 'gtranslate', error, logger});
      }
      if (pinned) {
        const actual = String(ssh.wp(['plugin', 'get', name, '--field=version'], {operation: 'read'})).trim();
        if (actual !== pinned) throw new Error(`Installed ${name} version ${actual} differs from project pin ${pinned}`);
      }
    }
    if (name === 'gtranslate' && plugin?.status !== 'active') {
      ssh.wp(['eval', gtranslateInitializationPhp()]);
      ssh.wp(['plugin', 'activate', name]);
    } else if (plugin && plugin.status !== 'active') ssh.wp(['plugin', 'activate', name]);
  }
  if (initializeLitespeed) ssh.wp(['eval', litespeedSetupPhp() + '\nwordpress_builder_litespeed_initialize();']);
  for (const name of project.disabledPlugins) {
    const plugin = find(name);
    if (plugin?.status === 'active') ssh.wp(['plugin', 'deactivate', name]);
  }
  logger(`  ✅ Plugins ready (${project.requiredPlugins.join(', ')})`);
}

export async function installBuilderCore(projectRoot, project, ssh, {
  sourceDir,
  backup = true,
  withAcf = true,
  logger = () => {},
} = {}) {
  if (!sourceDir) throw new Error('MJ-WP-builder Core sourceDir is required');
  if (!existsSync(join(sourceDir, 'wordpress-builder-core.php'))) {
    throw new Error(`MJ-WP-builder Core source not found: ${sourceDir}`);
  }

  let backupResult;
  if (backup) {
    backupResult = await backupProject(projectRoot, project, ssh, logger);
  }

  const installed = JSON.parse(ssh.wp(['plugin', 'list', '--format=json'], {operation: 'read'}));
  const acf = installed.find(plugin => plugin.name === 'advanced-custom-fields');
  if (!acf) {
    if (withAcf) ssh.wp(['plugin', 'install', 'advanced-custom-fields', '--activate']);
  } else if (acf.status !== 'active') {
    ssh.wp(['plugin', 'activate', 'advanced-custom-fields']);
  }

  const remotePath = `${project.ssh.wpPath}/wp-content/plugins/wordpress-builder-core`;
  ssh.rsync(sourceDir, remotePath, {delete: true});
  ssh.wp(['plugin', 'activate', 'wordpress-builder-core']);
  ssh.wp(['rewrite', 'flush']);

  const registered = JSON.parse(ssh.wp(['post-type', 'list', '--format=json'], {operation: 'read'}));
  if (!Array.isArray(registered) || !registered.some(item => item.name === 'builder_project')) {
    throw new Error('MJ-WP-builder Core verification failed: builder_project is not registered');
  }

  logger('  ✅ MJ-WP-builder Core installed and activated');
  return {
    pass: true,
    plugin: 'wordpress-builder-core',
    acfInstalled: withAcf,
    backup: backupResult?.manifest,
  };
}

function readMediaMap(path) {
  const map = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  if (!map || typeof map !== 'object' || Array.isArray(map)
    || Object.values(map).some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error('Media map must be an object of positive attachment IDs');
  }
  return map;
}

async function sourceMedia(projectRoot, project) {
  const files = [];
  const names = new Set();
  for (const source of project.media?.sources ?? []) {
    const local = projectFile(projectRoot, source.path);
    if (!existsSync(local)) throw new Error(`Media source not found: ${local}`);
    for (const file of readdirSync(local, {withFileTypes:true}).filter(entry => entry.isFile()
      && /\.(jpe?g|png|webp|gif|pdf|mp4)$/i.test(entry.name)).map(entry => entry.name).sort()) {
      const key = basename(file, extname(file));
      if (names.has(key)) throw new Error(`Duplicate media key across sources: ${key}`);
      names.add(key);
      files.push({source, file, key, hash: await sha256File(join(local, file))});
    }
  }
  return files;
}

async function destinationAttachments(ssh, ids) {
  const unique = [...new Set(ids)];
  const found = new Map();
  for (let offset = 0; offset < unique.length; offset += 1000) {
    const batch = unique.slice(offset, offset + 1000);
    const php = [
      `$ids = json_decode('${JSON.stringify(batch)}', true); $rows = [];`,
      'foreach ($ids as $id) {',
      '  $post = get_post($id); $state = "missing-post"; $hash = null;',
      '  if ($post) {',
      '    $state = "not-attachment";',
      '    if ($post->post_type === "attachment") {',
      '      $state = "trash";',
      '      if ($post->post_status !== "trash") {',
      '        $path = get_attached_file($id, true);',
      '        $original = wp_get_original_image_path($id, true);',
      '        if (!$original) $original = $path;',
      '        $state = "missing-file";',
      '        if ($path && $original && is_file($path) && is_file($original)) {',
      '          $state = "unreadable-file";',
      '          if (is_readable($path) && is_readable($original)) {',
      '            $hash = hash_file("sha256", $original);',
      '            $state = $hash ? "valid" : "hash-failed";',
      '          }',
      '        }',
      '      }',
      '    }',
      '  }',
      '  $rows[] = ["id" => $id, "state" => $state, "sha256" => $hash];',
      '}',
      'echo wp_json_encode($rows);',
    ].join('\n');
    const rows = JSON.parse(await ssh.wp(['eval', php, '--skip-plugins', '--skip-themes'], {operation: 'read'}));
    const states = ['valid', 'missing-post', 'not-attachment', 'trash', 'missing-file', 'unreadable-file', 'hash-failed'];
    const remaining = new Set(batch);
    if (!Array.isArray(rows) || rows.length !== batch.length) throw new Error('Incomplete destination media readback');
    for (const row of rows) {
      if (!row || !remaining.delete(row.id) || !states.includes(row.state)
        || (row.state === 'valid' && !/^[a-f0-9]{64}$/.test(row.sha256))) {
        throw new Error('Invalid destination media readback');
      }
      found.set(row.id, row);
    }
  }
  return found;
}

function mediaMismatch(attachment, file) {
  if (!attachment) return 'missing mapping';
  if (attachment.state !== 'valid') return attachment.state;
  return file && attachment.sha256 !== file.hash ? 'file hash differs from source' : null;
}

export async function importMedia(projectRoot, project, ssh, {force = false, logger = () => {}} = {}) {
  const mapPath = join(projectRoot, 'content', 'media-map.json');
  const map = readMediaMap(mapPath);
  const sources = await sourceMedia(projectRoot, project);
  const byKey = new Map(sources.map(file => [file.key, file]));
  const attachments = await destinationAttachments(ssh, Object.values(map));
  for (const [key, id] of Object.entries(map)) {
    const reason = mediaMismatch(attachments.get(id), byKey.get(key));
    if (reason && !byKey.has(key)) {
      throw new Error(`Media map key "${key}" (${id}) is invalid on the destination: ${reason}. Restore its source file or review and remove this mapping before importing.`);
    }
  }
  const files = sources.filter(file => mediaMismatch(attachments.get(map[file.key]), file));
  if (!files.length && !force) {
    logger(`  ✅ Media map verified on destination (${Object.keys(map).length} attachments)`);
    return map;
  }
  const staging = `/tmp/${project.slug}-media`;
  ssh.run(`rm -rf ${shellQuote(staging)} && mkdir -p ${shellQuote(staging)}`);
  for (const source of project.media.sources) {
    if (files.some(item => item.source === source)) ssh.rsync(projectFile(projectRoot, source.path), staging + '/' + source.name);
  }
  mkdirSync(join(projectRoot, 'content'), {recursive: true});
  for (const {source, file, key, hash} of files) {
      const output = (await ssh.wp(['media', 'import', `${staging}/${source.name}/${file}`, '--title=' + key, '--porcelain'])).trim();
      const id = Number(output.split('\n').pop());
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`Media import failed for ${file}: ${output}`);
      let imported;
      try { imported = await destinationAttachments(ssh, [id]); }
      catch (error) {
        throw new Error(`Media import for "${key}" returned attachment ${id}, but readback failed. Inspect this attachment before another import.`, {cause: error});
      }
      const reason = mediaMismatch(imported.get(id), {hash});
      if (reason) throw new Error(`Imported attachment ${id} for "${key}" failed readback: ${reason}. Inspect this attachment before another import.`);
      map[key] = id;
      // Keep each confirmed upload when a later command fails; never replay an unknown write.
      writeFileSync(mapPath, JSON.stringify(map, null, 2) + '\n');
      logger(`    ${key}: ${id}`);
  }
  writeFileSync(mapPath, JSON.stringify(map, null, 2) + '\n');
  logger(`  ✅ Imported ${files.length} media items; ${Object.keys(map).length} destination mappings verified`);
  return map;
}

function seedProcessError(error, depth = 0) {
  return {name: error?.name ?? 'Error', message: String(error?.message ?? error),
    status: error?.status ?? null, signal: error?.signal ?? null, code: error?.code ?? null,
    stdout: error?.stdout?.toString() ?? null, stderr: error?.stderr?.toString() ?? null,
    outcomeUnknown: error?.outcomeUnknown === true,
    ...(error?.cause && depth < 1 ? {cause: seedProcessError(error.cause, depth + 1)} : {})};
}

export async function seedContent(projectRoot, project, ssh, logger = () => {}, {rebuildNav = true, replaceContent = false} = {}) {
  if (!project.seed.enabled) throw new Error('Seed is disabled in project.json');
  if (existsSync(join(projectRoot, '.seed-state.json')) && !replaceContent) {
    throw new Error('Content was already seeded. Re-import overwrites WordPress edits; pass --replace-content explicitly.');
  }
  const script = projectFile(projectRoot, project.seed.script);
  const data = projectFile(projectRoot, project.seed.data);
  const mediaMap = join(projectRoot, 'content', 'media-map.json');
  for (const file of [script, data, mediaMap]) if (!existsSync(file)) throw new Error(`Content seed input missing: ${file}`);
  const map = readMediaMap(mediaMap);
  const sources = new Map((await sourceMedia(projectRoot, project)).map(file => [file.key, file]));
  const attachments = await destinationAttachments(ssh, Object.values(map));
  for (const [key, id] of Object.entries(map)) {
    const reason = mediaMismatch(attachments.get(id), sources.get(key));
    if (reason) throw new Error(`Media map key "${key}" (${id}) is invalid on the destination: ${reason}. Run media import before seeding content.`);
  }
  const staging = `/tmp/${project.slug}-seed`;
  // Transfer each file through an atomic tar stream without exposing project paths.
  const files = [
    {path: script, name: 'seed.php'},
    {path: data, name: 'site-data.json'},
    {path: mediaMap, name: 'media-map.json'},
  ];
  // Use a temporary manifest created by tar itself; filenames are quoted individually.
  const tarFile = join(projectRoot, '.deploy-staging', 'seed-files.txt');
  mkdirSync(join(projectRoot, '.deploy-staging'), {recursive: true});
  writeFileSync(tarFile, files.map(file => `${relativeSafe(projectRoot, file.path).replaceAll('\\', '/')}\n`).join(''));
  const {execFileSync} = await import('node:child_process');
  const tar = execFileSync('tar', ['-cf', '-', '--files-from', tarFile], {cwd: projectRoot, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024});
  // Preserve the actual transfer, not files that may change before a failed import is investigated.
  const privateRoot = join(projectRoot, '.wordpress-builder', 'private', 'seed-runs');
  mkdirSync(privateRoot, {recursive: true, mode: 0o700});
  const directory = mkdtempSync(join(privateRoot, `${timestamp()}-`));
  chmodSync(directory, 0o700);
  writeFileSync(join(directory, 'inputs.tar'), tar, {mode: 0o600, flag: 'wx'});
  const receipt = {startedAt: new Date().toISOString(), target: {domain: project.domain ?? null,
    host: project.ssh?.host ?? null, user: project.ssh?.user ?? null, wpPath: project.ssh?.wpPath ?? null},
  inputSha256: sha256(tar), files: files.map(file => ({source: relativeSafe(projectRoot, file.path), staged: file.name})),
  rebuildNav, replaceContent, phase: 'staging', status: 'running', seed: null, businessAcceptance: 'not-tested'};
  const receiptPath = join(directory, 'execution.json');
  const save = () => writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n', {mode: 0o600});
  // Before remote writes a local failure stops safely; afterwards never mask the original result.
  save();
  logger(`  Private seed diagnostics: ${receiptPath}`);
  const saveAfterWrite = () => {
    try {save();} catch {logger('  WARN  Could not update private seed diagnostics; inspect the target before repeating the import.');}
  };
  const phase = value => {receipt.phase = value; saveAfterWrite();};
  try {
    ssh.run(`rm -rf ${shellQuote(staging)} && mkdir -p ${shellQuote(staging)}`);
    phase('transfer');
    ssh.run(`tar -xf - -C ${shellQuote(staging)}`, {input: tar, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024});
    const moves = files.map(file => ({from: staging + '/' + relativeSafe(projectRoot, file.path).replaceAll('\\', '/'), to: staging + '/' + file.name}))
      .filter(file => file.from !== file.to)
      .map(file => `mv ${shellQuote(file.from)} ${shellQuote(file.to)}`);
    phase('staged-paths');
    if (moves.length) ssh.run(moves.join(' && '));
    phase('seed');
    const navPolicy = rebuildNav ? 'true' : 'false';
    const output = ssh.wp(['eval-file', `${staging}/seed.php`, `${staging}/media-map.json`, `${staging}/site-data.json`, navPolicy]);
    // A successful SSH call does not expose stderr. Empty stdout is valid for custom importers.
    receipt.seed = {exitCode: 0, stdout: output, stderr: null, stderrCaptured: false};
    logger(output.trim());
    phase('cache');
    ssh.wp(['cache', 'flush']);
    phase('rewrite');
    ssh.wp(['rewrite', 'flush']);
    phase('local-state');
    writeFileSync(join(projectRoot, '.seed-state.json'), JSON.stringify({seededAt: new Date().toISOString()}, null, 2));
    receipt.status = 'commands-completed';
    receipt.finishedAt = new Date().toISOString();
    phase('complete');
  } catch (error) {
    receipt.status = error?.outcomeUnknown ? 'outcome-unknown' : 'failed';
    receipt.error = seedProcessError(error);
    receipt.finishedAt = new Date().toISOString();
    saveAfterWrite();
    throw error;
  }
  logger('  ✅ Content seed complete');
}

function relativeSafe(root, path) {
  return resolve(path).startsWith(resolve(root)) ? resolve(path).slice(resolve(root).length + 1) : basename(path);
}

export function clearHostingerCache(project, {execFile = execFileSync} = {}) {
  if (!project.hostinger?.user) return {pass: false, detail: 'Hostinger user not configured'};
  try {
    execFile('hostinger', ['hosting', 'cache', 'clear-website', project.hostinger.user, project.domain, '--format', 'json'], {
      encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
    });
    return {pass: true, detail: 'cleared'};
  } catch (error) {
    return {pass: false, detail: error.message};
  }
}

export function cleanupTemp(root) {
  rmSync(root, {recursive: true, force: true});
}
