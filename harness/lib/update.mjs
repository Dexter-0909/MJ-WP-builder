import {existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {shellQuote} from './ssh.mjs';
import {acquireOperationLock} from './operation-lock.mjs';
import {dirname, join, relative, resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {projectSchema} from './config.mjs';
import {backupProject, codeTargets, inspectCodeBackup, restoreCode, syncCode, clearHostingerCache} from './ops.mjs';
import {samePageUrl, verifyPages} from './verify.mjs';
import {inspectPluginContract} from './plugin-contract.mjs';
import {operationError} from './operation-errors.mjs';
import {createUpdateTransport} from './update-transport.mjs';

export function updateScope(args) {
  const scope = args.length === 2 && args[0] === '--scope' ? args[1]
    : args.length === 1 && args[0].startsWith('--scope=') ? args[0].slice(8) : undefined;
  if (!['theme', 'plugin', 'code'].includes(scope)) {
    throw new Error('usage: update --scope theme|plugin|code (content/configuration options belong to separate tasks)');
  }
  return scope;
}

const operationId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const completed = new Set(['verified', 'files-restored', 'baseline-verified', 'baseline-reconciled-quality-pending', 'failed-no-file-changes', 'failed-preflight']);

export function updateRequest(args) {
  if (args[0] !== 'recover') return {action: 'update', scope: updateScope(args)};
  const baselineProject = args.length === 4 && args[2] === '--baseline-project' ? args[3]
    : args.length === 3 && args[2].startsWith('--baseline-project=') ? args[2].slice(19) : undefined;
  if (!operationId.test(args[1] ?? '') || (args.length !== 2 && (!baselineProject || baselineProject.startsWith('--')))) {
    throw new Error('usage: update recover <operation-id> [--baseline-project <before-project.json>]');
  }
  return {action: 'recover', id: args[1], ...(baselineProject ? {baselineProject} : {})};
}

function routeContract(routes, contentMarkers = [], routeRedirects = {}) {
  if (!Array.isArray(routes) || !routes.length) throw new Error('Route contract requires explicit non-empty livePages');
  return {routes:[...projectSchema.shape.livePages.parse(routes)],
    contentMarkers:globalThis.structuredClone(contentMarkers),
    routeRedirects:{...projectSchema.shape.routeRedirects.parse(routeRedirects)}};
}

function projectContract(project) {return routeContract(project.livePages, project.contentMarkers, project.routeRedirects);}
function receiptContract(receipt) {return routeContract(receipt.routes, receipt.contentMarkers, receipt.routeRedirects);}
function verificationIdentity(project) {
  return {domain:project.domain, wpPath:project.ssh?.wpPath, theme:project.theme, plugin:project.plugin,
    host:project.ssh?.host, user:project.ssh?.user, port:project.ssh?.port ?? '22'};
}
function sameVerificationIdentity(identity, project) {
  return identity && Object.entries(verificationIdentity(project)).every(([key, value]) => identity[key] === value);
}
function savedBaselineVerification(baseline, project, files) {
  const verified = baseline.verification;
  if (!verified || !sameVerificationIdentity(verified.identity, project)
    || !Object.entries(files).every(([kind, hash]) => verified.files?.[kind] === hash)) return undefined;
  return {source:'last-verified-code', files:{...files},
    contract:routeContract(verified.contract?.routes, verified.contract?.contentMarkers, verified.contract?.routeRedirects)};
}

function suppliedBaselineProject(root, project, path, files) {
  const absolute = resolve(root, path);
  const bytes = readFileSync(absolute);
  const raw = JSON.parse(bytes.toString('utf8'));
  if (!raw || !Object.hasOwn(raw, 'livePages') || !Array.isArray(raw.livePages) || !raw.livePages.length) {
    throw new Error('Before-project snapshot must explicitly contain non-empty livePages');
  }
  const before = projectSchema.parse(raw);
  if (!sameVerificationIdentity(verificationIdentity(before), project)) throw new Error('Before-project snapshot target/code/SSH identity does not match the original project');
  return {source:'owner-supplied-before-project', files:{...files}, contract:projectContract(before),
    snapshot:{path:absolute, sha256:createHash('sha256').update(bytes).digest('hex')}};
}

function privateJson(path, value) {
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, JSON.stringify(value, null, 2), {mode: 0o600});
  renameSync(temporary, path);
}

function readJson(path) {return JSON.parse(readFileSync(path, 'utf8'));}
function sameFiles(left, right) {
  return left && right && Object.keys(left).length === Object.keys(right).length
    && Object.entries(left).every(([kind, hash]) => right[kind] === hash);
}
function sameTarget(receipt, project) {
  return receipt.domain === project.domain && (!receipt.wpPath || receipt.wpPath === project.ssh?.wpPath);
}

/** Scan history as well as latest state; a later preflight failure must not hide an unresolved operation. */
export function pendingCodeUpdates(root, project) {
  const directory = join(root, '.wordpress-builder/updates');
  const records = existsSync(directory) ? readdirSync(directory).filter(name => operationId.test(name.slice(0, -5)) && name.endsWith('.json'))
    .map(name => readJson(join(directory, name))) : [];
  const latest = join(root, '.wordpress-builder/update-state.json');
  if (existsSync(latest)) {
    const receipt = readJson(latest);
    if (!records.some(item => item.id === receipt.id)) records.push(receipt);
  }
  return records.filter(receipt => {
    if (!sameTarget(receipt, project) || completed.has(receipt.status)) return false;
    const resolution = join(directory, `${receipt.id}.recovery.json`);
    if (!existsSync(resolution)) return true;
    const result = readJson(resolution);
    return !sameTarget(result, project) || !completed.has(result.status);
  });
}

export function assertNoPendingCodeUpdates(root, project) {
  const pending = pendingCodeUpdates(root, project);
  if (pending.length) throw new Error(`Unfinished code update ${pending[0].id}; inspect status and run update recover ${pending[0].id} before another code update, deploy, media import or content seed`);
}

/** The default in-process cache needs no separate flush; a drop-in remains explicit. */
export function flushUpdateObjectCache(ssh) {
  const state = JSON.parse(ssh.wp(['eval', `echo wp_json_encode(['external'=>(bool)wp_using_ext_object_cache(),'dropIn'=>file_exists(WP_CONTENT_DIR.'/object-cache.php'),'multisite'=>is_multisite()]);`], {operation: 'read'}).trim());
  if (['external', 'dropIn', 'multisite'].some(key => typeof state[key] !== 'boolean')) throw new Error('Cannot inspect the WordPress object cache policy');
  if (!state.external && !state.dropIn) return {status: 'not-required', ...state};
  if (state.multisite) throw new Error('Persistent multisite object cache requires a separately scoped cache plan');
  ssh.wp(['cache', 'flush']);
  return {status: 'cleared', ...state};
}

export function inspectUpdateTarget(project, ssh) {
  const state = JSON.parse(ssh.wp(['eval', `echo wp_json_encode(['url'=>home_url(),'theme'=>get_stylesheet(),'plugins'=>get_option('active_plugins',[]),'multisite'=>is_multisite(),'cacheExternal'=>(bool)wp_using_ext_object_cache(),'cacheDropIn'=>file_exists(WP_CONTENT_DIR.'/object-cache.php')]);`], {operation: 'read'}).trim());
  if (new URL(state.url).hostname !== project.domain || state.theme !== project.theme) {
    throw new Error('Update target domain or active theme does not match this project');
  }
  if (state.multisite && (state.cacheExternal || state.cacheDropIn)) throw new Error('Persistent multisite object cache requires a separately scoped cache plan');
  const installed = JSON.parse(ssh.wp(['plugin', 'list', '--format=json'], {operation: 'read'}).trim());
  const contract = inspectPluginContract(project, installed, {requireActive: true, includeModel: true});
  return {url: state.url, theme: state.theme, plugins: contract.required, pluginVersions: contract.versions};
}

export function inspectCodeFingerprint(root, project, ssh, scope) {
  return Object.fromEntries(codeTargets(root, project, scope).map(target => {
    const path = `${project.ssh.wpPath}/wp-content/${target.relative}`;
    const command = `set -e; cd ${shellQuote(path)}; find . -type f -exec sha256sum {} + | LC_ALL=C sort`;
    const output = String(ssh.run(`bash -o pipefail -c ${shellQuote(command)}`, {operation: 'read'}));
    if (!output.trim() || output.trim().split('\n').some(line => !/^[a-f0-9]{64}\s/.test(line))) throw new Error(`Cannot fingerprint remote ${target.kind}`);
    return [target.kind, createHash('sha256').update(output).digest('hex')];
  }));
}

export function recordCodeBaseline(root, project, files, contract = projectContract(project)) {
  const directory = join(root, '.wordpress-builder');
  mkdirSync(directory, {recursive: true, mode: 0o700});
  const path = join(directory, 'code-baseline.json');
  const previous = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const sameTarget = previous.domain === project.domain && previous.wpPath === project.ssh.wpPath;
  privateJson(path, {domain: project.domain, wpPath: project.ssh.wpPath,
    files: {...(sameTarget ? previous.files : {}), ...files},
    verification:{identity:verificationIdentity(project), files:{...files},
      contract:routeContract(contract.routes, contract.contentMarkers, contract.routeRedirects)}});
}

function validateSite(site, scope) {
  if (site.project.mode !== 'source' || site.project.showroom || site.project._isExample) throw new Error('update requires an owned source project');
  if (!site.ssh || !site.project.ssh) throw new Error('SSH configuration is required before update');
  codeTargets(site.root, site.project, scope);
}

async function withUpdateLock(site, operation, dependencies, task) {
  const release = (dependencies.lock ?? acquireOperationLock)(site.project, site.ssh, {operation, root: site.root});
  let result;
  let failure;
  try {result = await task(release);} catch (error) {failure = error;}
  try {release();} catch (error) {
    if (failure) throw new AggregateError([failure, error], `${failure.message}; target lock release failed: ${operationError(error).message}`, {cause: error});
    throw new Error(`Code operation completed but target lock release failed: ${operationError(error).message}`, {cause: error});
  }
  if (failure) throw failure;
  return result;
}

function journal(root, receipt, original) {
  const directory = join(root, '.wordpress-builder');
  const save = () => {
    if (original) {
      privateJson(join(directory, 'update-recoveries', `${receipt.id}.json`), receipt);
      privateJson(join(directory, 'updates', `${original.id}.recovery.json`), receipt);
      privateJson(join(directory, 'update-state.json'), {...original, status: receipt.status, originalStatus: original.status,
        recoveryId: receipt.id, recoveryAttempt: receipt, finishedAt: receipt.finishedAt});
    } else {
      privateJson(join(directory, 'updates', `${receipt.id}.json`), receipt);
      privateJson(join(directory, 'update-state.json'), receipt);
    }
  };
  const stage = async (name, action) => {
    receipt.stage = name;
    receipt.stages ??= {};
    receipt.stages[name] = {status: 'running', startedAt: new Date().toISOString()};
    save();
    try {
      const result = await action();
      receipt.stages[name].status = 'complete';
      return result;
    } catch (error) {
      const diagnostic = operationError(error);
      receipt.stages[name] = {...receipt.stages[name], status: diagnostic.outcomeUnknown ? 'unknown' : 'failed', diagnostic};
      throw error;
    } finally {
      receipt.stages[name].finishedAt = new Date().toISOString();
      save();
    }
  };
  save();
  return {receipt, save, stage};
}

function recordFailure(receipt, error, recovery = false) {
  const diagnostic = operationError(error);
  receipt[recovery ? 'recoveryError' : 'error'] = diagnostic.message;
  receipt[recovery ? 'recoveryDiagnostic' : 'diagnostic'] = diagnostic;
  receipt[recovery ? 'recoveryFailedStage' : 'failedStage'] = receipt.stage;
}

// A restored baseline can retain heading defects. Require complete availability
// evidence before ending the file operation; never call this a healthy baseline.
function baselineHeadingIssues(verification, contract, base) {
  const {routes, routeRedirects} = contract;
  const results = verification.results;
  if (verification.pass !== false || verification.availabilityPass !== true || !Array.isArray(results)
    || results.length !== routes.length || !results.length) return null;
  if (!results.every((result, index) => result.path === routes[index] && result.availabilityPass === true
    && result.status === 200 && result.h1 === 1 && result.fatal === false
    && Array.isArray(result.missingMarkers) && result.missingMarkers.length === 0 && result.assets?.pass === true
    && typeof result.finalUrl === 'string'
    && samePageUrl(URL.parse(result.finalUrl), URL.parse(`${base}${routeRedirects[result.path] ?? result.path}`))
    && Array.isArray(result.assets.results) && result.assets.results.every(asset => {
      if (asset.pass === true) return true;
      const url = typeof asset.url === 'string' ? URL.parse(asset.url) : null;
      return url && ['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(base).origin
        && asset.status === 'not-tested' && asset.reason === 'external-origin';
    })
    && Number.isInteger(result.skips) && result.skips >= 0
    && ((result.pass === true && result.skips === 0) || (result.pass === false && result.skips > 0)))) return null;
  const issues = results.filter(result => !result.pass).map(({path, skips}) => ({path, skips}));
  return issues.length ? issues : null;
}

async function verifyCodeState(context, site, ssh, expected, dependencies, prefix = '', allowCacheWrites = true, basis = 'candidate', allowBaselineQuality = true) {
  const {receipt, stage} = context;
  const {project, root} = site;
  const baseline = basis === 'baseline' ? receipt.baselineVerification : undefined;
  if (baseline && !sameFiles(baseline.files, expected)) throw new Error('Baseline route contract does not match the selected original files');
  const contract = baseline ? routeContract(baseline.contract.routes, baseline.contract.contentMarkers, baseline.contract.routeRedirects) : receiptContract(receipt);
  receipt[prefix ? 'recoveryVerificationBasis' : 'verificationBasis'] = basis;
  receipt[prefix ? 'recoveryVerificationContract' : 'verificationContract'] = {...contract,
    source:baseline?.source ?? (basis === 'baseline' ? 'legacy-shared-operation' : 'original-candidate')};
  if (allowCacheWrites) {
    if (receipt.scope !== 'theme') await stage(`${prefix}rewrite`, () => ssh.wp(['rewrite', 'flush']));
    receipt[`${prefix}objectCache`] = await stage(`${prefix}object-cache`, () => (dependencies.objectCache ?? flushUpdateObjectCache)(ssh));
    const cleared = await stage(`${prefix}host-cache`, () => (dependencies.cache ?? clearHostingerCache)(project));
    receipt[`${prefix}cache`] = {pass: cleared.pass === true, detail: operationError(new Error(String(cleared.detail))).message};
    dependencies.logger?.(`  ${cleared.pass ? 'OK' : 'WARN'} Hostinger cache ${receipt[`${prefix}cache`].detail}`);
  } else {
    receipt[`${prefix}cache`] = {pass: false, detail: 'Legacy baseline reconciliation: cache and rewrite writes were not performed'};
  }
  const result = await stage(`${prefix}verify`, async () => {
    const verification = await (dependencies.verify ?? verifyPages)(`https://${project.domain}`, contract.routes, contract.contentMarkers,
      {redirects: contract.routeRedirects});
    receipt[prefix ? 'recovery' : 'verification'] = verification;
    const issues = basis === 'baseline' && allowBaselineQuality ? baselineHeadingIssues(verification, contract, `https://${project.domain}`) : null;
    if (issues) receipt[prefix ? 'recoveryQuality' : 'quality'] = {status:'pending', issues};
    if (!verification.pass && !issues) throw new Error(`Updated route verification failed: ${JSON.stringify(verification.results?.filter(item => !item.pass))}`);
    return verification;
  });
  const after = await stage(`${prefix}fingerprint-after`, () => {
    const files = (dependencies.fingerprint ?? inspectCodeFingerprint)(root, project, ssh, receipt.scope);
    if (!sameFiles(files, expected)) throw new Error('Remote code changed during verification; reconcile the observed files before accepting this update');
    return files;
  });
  return {files: after, verification: result, contract, qualityPending: !result.pass};
}

export async function updateCode(site, scope, dependencies = {}) {
  validateSite(site, scope);
  assertNoPendingCodeUpdates(site.root, site.project);
  return withUpdateLock(site, `update-${scope}`, dependencies, lease => updateLocked(site, scope, dependencies, lease));
}

/** Routine code update intentionally has no plugin-install/configuration/media/seed dependencies. */
async function updateLocked(site, scope, dependencies, lease) {
  const {root, project} = site;
  assertNoPendingCodeUpdates(root, project);
  const receipt = {version: 2, id: randomUUID(), scope, domain: project.domain, wpPath: project.ssh.wpPath,
    codeIdentity: {theme: project.theme, plugin: project.plugin, host: project.ssh.host, user: project.ssh.user},
    routes: [...(project.livePages ?? [])], contentMarkers: globalThis.structuredClone(project.contentMarkers), routeRedirects: globalThis.structuredClone(project.routeRedirects),
    startedAt: new Date().toISOString(), status: 'preparing', databaseRestore: false};
  const context = journal(root, receipt);
  const {stage, save} = context;
  let ssh;
  let snapshot;
  let syncStarted = false;
  const fingerprint = dependencies.fingerprint ?? inspectCodeFingerprint;
  try {
    await stage('local-check', async () => {
      if (!receipt.routes.length) throw new Error('Update requires livePages containing affected routes');
      if (!dependencies.check) throw new Error('Update requires local quality checks');
      if (!(await dependencies.check()).pass) throw new Error('local quality gates failed');
    });
    receipt.target = await stage('target', () => (dependencies.inspect ?? inspectUpdateTarget)(project, site.ssh));
    ssh = await stage('transport', () => (dependencies.transport ?? createUpdateTransport)(project, site.ssh, lease));
    receipt.remoteGuarded = ssh.guarded !== false;
    await stage('remote-idle', () => ssh.assertIdle());
    receipt.beforeFiles = await stage('fingerprint-before', () => fingerprint(root, project, ssh, scope));
    const baselinePath = join(root, '.wordpress-builder/code-baseline.json');
    const baseline = existsSync(baselinePath) ? readJson(baselinePath) : {};
    if (baseline.domain === project.domain && baseline.wpPath === project.ssh.wpPath) {
      for (const [kind, hash] of Object.entries(receipt.beforeFiles)) {
        if (baseline.files?.[kind] && baseline.files[kind] !== hash) throw new Error(`Remote ${kind} changed since the last verified update; reconcile remote edits before updating`);
      }
      receipt.baselineVerification = savedBaselineVerification(baseline, project, receipt.beforeFiles);
    }
    snapshot = await stage('backup', () => (dependencies.backup ?? backupProject)(root, project, ssh, dependencies.logger));
    receipt.backup = snapshot.manifest.id;
    await stage('fingerprint-backup', () => {
      if (!sameFiles(fingerprint(root, project, ssh, scope), receipt.beforeFiles)) throw new Error('Remote code changed during backup; no code update performed');
    });
    receipt.status = 'updating';
    receipt.recoveryAction = 'restore-baseline';
    save();
    syncStarted = true;
    await stage('sync', () => (dependencies.sync ?? syncCode)(root, project, ssh, dependencies.logger, {scope, activate: false}));
    receipt.syncedFiles = await stage('fingerprint-synced', () => fingerprint(root, project, ssh, scope));
    receipt.fileState = 'candidate';
    save();
    const result = await verifyCodeState(context, site, ssh, receipt.syncedFiles, dependencies);
    receipt.afterFiles = result.files;
    recordCodeBaseline(root, project, result.files, result.contract);
    receipt.status = 'verified';
    receipt.finishedAt = new Date().toISOString();
    save();
    dependencies.logger?.(`  OK ${scope} update complete; visual/editing acceptance remains task-specific`);
    return receipt;
  } catch (error) {
    recordFailure(receipt, error);
    receipt.status = syncStarted ? 'recovery-pending' : 'failed-preflight';
    save();
    if (syncStarted) {
      // Cache/rewrite failures need acceptance, not automatic replacement of correct code.
      const acceptanceOnly = ['rewrite', 'object-cache', 'host-cache'].includes(receipt.failedStage);
      if (acceptanceOnly) receipt.recoveryAction = 'verify-update';
      try {
        await stage('recovery-remote-idle', () => ssh.assertIdle());
        receipt.recoveryFiles = await stage('recovery-fingerprint', () => fingerprint(root, project, ssh, scope));
        if (acceptanceOnly) {
          if (!sameFiles(receipt.recoveryFiles, receipt.syncedFiles)) throw new Error('Remote code differs from the recorded synchronization result; preserve those edits and reconcile the selected scope with the backup', {cause: error});
          receipt.fileState = 'candidate';
        } else if (sameFiles(receipt.recoveryFiles, receipt.beforeFiles)) {
          receipt.fileState = 'baseline';
          receipt.status = 'failed-no-file-changes';
        } else {
          if (!receipt.syncedFiles) throw new Error('Synchronization result is unknown; preserve observed files and reconcile the selected scope with the backup before recovery', {cause: error});
          if (!sameFiles(receipt.recoveryFiles, receipt.syncedFiles)) throw new Error('Remote code differs from the recorded synchronization result; preserve those edits and reconcile the selected scope with the backup', {cause: error});
          await stage('recovery-restore', () => (dependencies.restore ?? restoreCode)(root, project, ssh, snapshot.backupDir, scope, dependencies.logger));
          receipt.restoredFiles = await stage('recovery-restored-fingerprint', () => {
            const files = fingerprint(root, project, ssh, scope);
            if (!sameFiles(files, receipt.beforeFiles)) throw new Error('Restored file fingerprint does not match the backup baseline; recovery remains pending', {cause: error});
            return files;
          });
          receipt.filesRestored = true;
          receipt.fileState = 'baseline';
          save();
          const restored = await verifyCodeState(context, site, ssh, receipt.beforeFiles, dependencies, 'recovery-', true, 'baseline');
          receipt.recoveryAfterFiles = restored.files;
          if (!restored.qualityPending) recordCodeBaseline(root, project, receipt.beforeFiles, restored.contract);
          receipt.status = restored.qualityPending ? 'baseline-reconciled-quality-pending' : 'files-restored';
        }
      } catch (restoreError) {
        recordFailure(receipt, restoreError, true);
        dependencies.logger?.(`  FAIL code recovery: ${receipt.recoveryError}; backup ${receipt.backup}`);
      }
    }
    receipt.finishedAt = new Date().toISOString();
    save();
    throw new Error(`${receipt.error}; recovery=${receipt.status}; operation=${receipt.id}; backup=${receipt.backup ?? 'not-created'}. Database migrations, if any, require separate review.`, {cause: error});
  }
}

function loadRecovery(root, project, id) {
  if (!operationId.test(id)) throw new Error('usage: update recover <operation-id>');
  const directory = join(root, '.wordpress-builder/updates');
  const path = join(directory, `${id}.json`);
  const receipt = readJson(path);
  if (receipt.id !== id || !sameTarget(receipt, project)) throw new Error('Update recovery target does not match this project');
  const identity = receipt.codeIdentity;
  if (identity && ['theme', 'plugin', 'host', 'user'].some(key => identity[key] !== (key === 'theme' || key === 'plugin' ? project[key] : project.ssh?.[key]))) {
    throw new Error('Update recovery code/SSH identity changed; reconcile the original project before writing');
  }
  if (receipt.target?.theme && receipt.target.theme !== project.theme) throw new Error('Update recovery theme does not match the original target');
  const resolution = join(directory, `${id}.recovery.json`);
  const latest = existsSync(resolution) ? readJson(resolution) : undefined;
  if (latest && (!sameTarget(latest, project) || latest.originalOperationId !== id)) throw new Error('Recovery record target/operation mismatch');
  return {receipt, latest};
}

/** Resume the original scope; no local checks, fresh sync, setup, content import or SQL restore. */
export async function recoverCodeUpdate(site, id, dependencies = {}, {baselineProject} = {}) {
  const {root, project} = site;
  const {receipt: original, latest} = loadRecovery(root, project, id);
  validateSite(site, original.scope);
  if (completed.has(original.status) || (latest && completed.has(latest.status))) return {...(latest ?? original), alreadyComplete: true};
  return withUpdateLock(site, `update-recover-${original.scope}`, dependencies, async lease => {
    // Re-read after locking. Never replace the original failed operation record.
    const current = loadRecovery(root, project, id);
    if (current.latest && completed.has(current.latest.status)) return {...current.latest, alreadyComplete: true};
    const receipt = {version: 2, id: randomUUID(), originalOperationId: id, domain: project.domain, wpPath: project.ssh.wpPath,
      scope: original.scope, backup: original.backup, routes: globalThis.structuredClone(original.routes),
      contentMarkers: globalThis.structuredClone(original.contentMarkers ?? []),
      routeRedirects: globalThis.structuredClone(original.routeRedirects ?? {}),
      baselineVerification:current.latest?.baselineVerification ?? original.baselineVerification,
      startedAt: new Date().toISOString(), status: 'recovery-pending', databaseRestore: false};
    const context = journal(root, receipt, original);
    const {stage, save} = context;
    let ssh;
    const fingerprint = dependencies.fingerprint ?? inspectCodeFingerprint;
    try {
      await stage('target', () => (dependencies.inspect ?? inspectUpdateTarget)(project, site.ssh));
      ssh = await stage('transport', () => (dependencies.transport ?? createUpdateTransport)(project, site.ssh, lease));
      await stage('remote-idle', () => ssh.assertIdle());
      if (original.version === 2 && original.stages && !Object.hasOwn(original.stages, 'sync')) {
        receipt.status = 'failed-preflight';
        receipt.fileState = 'not-written';
        receipt.finishedAt = new Date().toISOString();
        save();
        return receipt;
      }
      if (!original.beforeFiles || !Array.isArray(receipt.routes) || !receipt.routes.length) throw new Error('Original update is missing its baseline or route contract; retain it for scoped reconciliation');
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(original.backup ?? '') || original.backup === '..') throw new Error('Original backup ID is invalid');
      const backupRoot = realpathSync(join(root, '.backups'));
      const backupDir = realpathSync(join(backupRoot, original.backup));
      if (relative(backupRoot, backupDir).startsWith('..')) throw new Error('Original backup escapes the project backup directory');
      await stage('backup-inspection', async () => {
        const backup = await (dependencies.inspectBackup ?? inspectCodeBackup)(root, project, backupDir, receipt.scope);
        if (backup.manifest.id !== original.backup) throw new Error('Original backup identity does not match its operation record');
      });
      const supplied = baselineProject ? await stage('baseline-project', () => {
        const selected = suppliedBaselineProject(root, project, baselineProject, original.beforeFiles);
        receipt.requestedBaselineVerification = selected;
        const verified = original.baselineVerification;
        if (verified?.source === 'last-verified-code' && !isDeepStrictEqual(selected.contract, verified.contract)) {
          throw new Error('Before-project snapshot cannot replace the original verified baseline contract');
        }
        return verified?.source === 'last-verified-code' ? verified : selected;
      }) : undefined;
      receipt.observedFiles = await stage('fingerprint', () => fingerprint(root, project, ssh, receipt.scope));
      await stage('pending-operations', () => {
        const others = pendingCodeUpdates(root, project).filter(item => item.id !== id);
        // Historical failures may predate the pending gate. Reconcile their
        // already-restored baselines independently; never allow a write here.
        const legacyBaseline = !original.remoteGuarded && sameFiles(receipt.observedFiles, original.beforeFiles);
        if (others.length && !legacyBaseline) throw new Error(`Another unfinished update ${others[0].id} must be reconciled before recovery writes`);
      });
      let expected;
      let status;
      if (sameFiles(receipt.observedFiles, original.beforeFiles)) {
        expected = original.beforeFiles;
        receipt.fileState = 'baseline';
        status = original.filesRestored || current.latest?.filesRestored ? 'files-restored'
          : original.syncedFiles && !sameFiles(original.beforeFiles, original.syncedFiles) ? 'baseline-verified' : 'failed-no-file-changes';
      } else {
        if (!original.syncedFiles || !sameFiles(receipt.observedFiles, original.syncedFiles)) throw new Error('Remote code differs from the recorded synchronization result; preserve those edits and reconcile the selected scope with the backup');
        if (original.recoveryAction === 'verify-update') {
          if (supplied) throw new Error('Before-project snapshot is for baseline recovery only; the recorded candidate must use its original contract');
          expected = original.syncedFiles;
          receipt.fileState = 'candidate';
          status = 'verified';
        } else {
          // Legacy operations did not guard server command lifetime. Readback-only reconciliation is supported.
          if (!original.remoteGuarded) throw new Error('Legacy update lacks a remote command guard; reconcile files separately, then recover after readback matches beforeFiles');
          await stage('restore', () => (dependencies.restore ?? restoreCode)(root, project, ssh, backupDir, receipt.scope, dependencies.logger));
          receipt.restoredFiles = await stage('restored-fingerprint', () => {
            const files = fingerprint(root, project, ssh, receipt.scope);
            if (!sameFiles(files, original.beforeFiles)) throw new Error('Restored file fingerprint does not match the backup baseline; recovery remains pending');
            return files;
          });
          receipt.filesRestored = true;
          receipt.fileState = 'baseline';
          expected = original.beforeFiles;
          status = 'files-restored';
          save();
        }
      }
      if (receipt.fileState === 'baseline' && supplied) receipt.baselineVerification = supplied;
      const result = await verifyCodeState(context, site, ssh, expected, dependencies, '', original.remoteGuarded === true,
        receipt.fileState, original.recoveryAction !== 'verify-update');
      receipt.afterFiles = result.files;
      receipt.status = result.qualityPending ? 'baseline-reconciled-quality-pending' : status;
      if (!result.qualityPending) recordCodeBaseline(root, project, expected, result.contract);
      else dependencies.logger?.('  WARN baseline files reconciled; heading quality remains pending. Repair with a normal strictly verified update.');
      receipt.finishedAt = new Date().toISOString();
      save();
      return receipt;
    } catch (error) {
      recordFailure(receipt, error);
      receipt.finishedAt = new Date().toISOString();
      save();
      throw new Error(`${receipt.error}; recovery=recovery-pending; operation=${id}; recovery-attempt=${receipt.id}; backup=${receipt.backup}`, {cause: error});
    }
  });
}
