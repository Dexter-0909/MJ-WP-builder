import {createHash, randomUUID} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {projectFile} from './config.mjs';

function files(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    if (entry.isSymbolicLink()) return [];
    const path = join(root, entry.name);
    return entry.isDirectory() ? files(path) : /\.(php|css|js|json|html)$/.test(entry.name) ? [path] : [];
  });
}
export function evidenceFingerprint(root, project) {
  const hash = createHash('sha256');
  hash.update(JSON.stringify({domain: project.domain, mode: project.mode, sourceProfile: project.sourceProfile,
    theme: project.theme, plugin: project.plugin, livePages: project.livePages, contentMarkers: project.contentMarkers,
    permalinkStructure: project.permalinkStructure,
    routeRedirects: Object.keys(project.routeRedirects ?? {}).length ? project.routeRedirects : undefined,
    contentCounts: project.contentCounts, inquiryAttribution:project.inquiryAttribution, requiredPlugins: project.requiredPlugins, pluginVersions: project.pluginVersions, seo: project.seo}));
  for (const name of ['theme', 'plugin', 'content']) {
    const directory = projectFile(root, project.paths?.[name] ?? name);
    for (const path of files(directory)) hash.update(relative(directory, path)).update(readFileSync(path));
  }
  return hash.digest('hex');
}

/** Private receipts contain check summaries, never form responses, credentials or HTML. */
export function saveVerificationEvidence(root, project, kind, result) {
  if (!['verify', 'verify-form'].includes(kind)) throw new Error('Unsupported evidence kind');
  const directory = join(root, '.wordpress-builder', 'evidence');
  mkdirSync(directory, {recursive: true, mode: 0o700});
  const receipt = {id: randomUUID(), kind, domain: project.domain, at: new Date().toISOString(),
    fingerprint: evidenceFingerprint(root, project), pass: result.pass,
    ...(result.scope ? {scope:result.scope} : {}),
    ...(result.scope === 'wordpress-entry-readback' && result.status ? {status:result.status} : {}),
    routes: kind === 'verify' ? result.pages.results.map(item => ({path: item.path, pass: item.pass, assets: item.assets?.pass ?? 'not-tested'})) : [result.route],
    checks: kind === 'verify' ? {pages: result.pages.pass, database: result.database.pass,
      // Keep the legacy aggregate boolean; only new coverage-bearing results
      // establish what actually ran. Never upgrade old receipts on read.
      ...(result.database.status ? {contentCounts: {
        status: result.database.status, scope: result.database.scope,
        configuredChecks: result.database.configuredChecks, executedChecks: result.database.executedChecks,
        wpQueries: result.database.wpQueries,
        results: result.database.results.map(item => ({label: item.label, postType: item.postType, kind: item.kind,
          count: item.count, expected: item.expected, comparison: item.comparison, pass: item.pass,
          ...(['invalid-count-output', 'invalid-media-output'].includes(item.reason) ? {reason: item.reason} : {})})),
      }} : {}), seo: result.seo.pass,
      visual: 'not-tested'}
      : result.scope === 'wordpress-entry-readback' ? {renderedAtPreparation:result.inspection?.pass ?? false,
        submitted:'not-tested', submissionAttempted:'not-tested', browserStatus:'not-tested',
        databaseStatus:result.databaseStatus, exactEntryMatched:result.exactEntryMatched,
        ...(typeof result.entryPass === 'boolean' ? {entryPass:result.entryPass} : {}),
        operationId:result.operationId, formId:result.formId, entryId:result.entry?.id ?? null,
        attribution:result.attribution,
        ...(result.attachments ? {attachments:result.attachments} : {}), emailDelivery:'not-tested'}
      : {rendered: result.inspection?.pass ?? false, submitted: result.success ?? false,
        submissionAttempted: result.submissionAttempted ?? result.submitted ?? false,
        browserStatus: result.browserStatus ?? (result.success ? 'confirmed' : 'not-tested'),
        databaseStatus: result.databaseStatus ?? (result.exactEntryMatched ? 'matched' : 'not-tested'),
        confirmationMode: result.confirmation?.mode ?? null,
        browserError: result.browserError ? {stage:result.browserError.stage,name:result.browserError.name} : null,
        operationId: result.operationId ?? null, exactEntryMatched: result.exactEntryMatched ?? false, formId: result.formId ?? null, entryId: result.entry?.id ?? null,
        emailDelivery: result.emailDelivery ?? 'not-tested'},
    manualAcceptance: {visual: 'not-recorded', editing: 'not-recorded', inbox: 'not-recorded'}};
  const text = JSON.stringify(receipt, null, 2);
  writeFileSync(join(directory, `${receipt.id}.json`), text, {mode: 0o600});
  writeFileSync(join(directory, `${kind}.json`), text, {mode: 0o600});
  return receipt;
}
function read(path) {try {return JSON.parse(readFileSync(path, 'utf8'));} catch {return null;}}
export function readProjectEvidence(root, project) {
  const result = {lastUpdate: null, verification: []};
  const update = read(join(root, '.wordpress-builder/update-state.json'));
  if (update?.domain === project.domain) result.lastUpdate = {id: update.id, scope: update.scope, status: update.status,
    startedAt: update.startedAt, finishedAt: update.finishedAt, backup: update.backup,
    failedStage: update.failedStage, fileState: update.recoveryAttempt?.fileState ?? update.fileState,
    originalStatus: update.originalStatus, recoveryId: update.recoveryId,
    recoveryStatus: update.recoveryAttempt?.status, recoveryFailedStage: update.recoveryAttempt?.failedStage ?? update.recoveryFailedStage,
    quality: update.recoveryAttempt?.quality ?? update.recoveryQuality ?? update.quality};
  const records = ['verify', 'verify-form', 'release'].map(kind => read(join(root, '.wordpress-builder/evidence', `${kind}.json`)))
    .filter(receipt => receipt?.domain === project.domain);
  if (records.length) {
    const current = evidenceFingerprint(root, project);
    result.verification = records.map(receipt => ({...receipt,
      ...(receipt.kind === 'verify-form' && !receipt.scope || typeof receipt.checks?.screenshots === 'boolean'
        ? {browserExecution:'historical-fixed-browser'} : {}),
      contractState: receipt.fingerprint === current ? 'matches-local-contract' : 'requires-reverification'}));
  }
  return result;
}
