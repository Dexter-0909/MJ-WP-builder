import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {shellQuote} from './ssh.mjs';

const maxPackageBytes = 128 * 1024 * 1024;

function recoveryTarget(project) {
  return {domain: project?.domain ?? null, host: project?.ssh?.host ?? null, user: project?.ssh?.user ?? null,
    port: project?.ssh?.port ?? null, wpPath: project?.ssh?.wpPath ?? null};
}

function readInstalledPlugin(ssh, slug, version) {
  const rows = JSON.parse(ssh.wp(['plugin', 'list', '--format=json'], {operation: 'read'}));
  if (!Array.isArray(rows)) throw new Error('Invalid plugin inventory during download recovery');
  const installed = rows.find(plugin => plugin.name === slug);
  if (installed && installed.version !== version) throw new Error(`Recovery refuses to overwrite ${slug} ${installed.version}; project pin is ${version}`);
  return installed;
}

function verifyRecoveredPlugin(ssh, slug, version, activate, installed, receipt, save) {
  receipt.installed = installed;
  receipt.stage = 'official-checksums'; save();
  const checksums = String(ssh.wp(['plugin', 'verify-checksums', slug, `--version=${version}`], {operation: 'read'}));
  if (!/Success: Verified 1 of 1 plugins\./.test(checksums)) throw new Error(`Official checksums did not confirm ${slug}@${version}`);
  receipt.checksums = 'verified';
  if (activate && installed.status !== 'active') {
    receipt.stage = 'activate'; save();
    ssh.wp(['plugin', 'activate', slug]);
    receipt.installed = readInstalledPlugin(ssh, slug, version);
    if (receipt.installed?.status !== 'active') throw new Error(`Recovered ${slug}@${version} is not active after activation`);
  }
  return receipt.installed;
}

/** Persisted uncertainty also blocks a later CLI invocation, before another install. */
export function resumeDirectoryPluginRecovery({projectRoot, project, ssh, slug, version, activate, logger = () => {}}) {
  if (!projectRoot) return null;
  const directory = join(projectRoot, '.wordpress-builder', 'dependency-recovery');
  if (!existsSync(directory)) return null;
  let resumed = null;
  for (const file of readdirSync(directory).filter(file => file.startsWith(`${slug}-`) && file.endsWith('.json'))) {
    const path = join(directory, file), receipt = JSON.parse(readFileSync(path, 'utf8'));
    if (receipt.slug !== slug || JSON.stringify(receipt.target) !== JSON.stringify(recoveryTarget(project))) continue;
    const pending = receipt.status === 'outcome_unknown' || (['failed', 'recovering'].includes(receipt.status)
      && ['native-install', 'installed-version', 'official-checksums', 'activate'].includes(receipt.stage));
    if (!pending) continue;
    if (receipt.version !== version) throw new Error(`Pending ${slug}@${receipt.version} recovery must be reconciled before changing its pin: ${path}`);
    const save = () => writeFileSync(path, JSON.stringify(receipt, null, 2) + '\n', {mode: 0o600});
    const installed = readInstalledPlugin(ssh, slug, version);
    if (!installed) throw new Error(`Pending ${slug}@${version} recovery requires target inspection before another install: ${path}`);
    receipt.resumedAt = new Date().toISOString();
    receipt.previousStatus = receipt.status;
    try {
      resumed = verifyRecoveredPlugin(ssh, slug, version, activate, installed, receipt, save);
      receipt.status = 'recovered'; receipt.stage = 'complete'; receipt.resolvedByReadback = true;
      logger(`  OK  pending ${slug}@${version} recovery reconciled by installed-version/checksum readback`);
    } catch (error) {
      receipt.status = error.outcomeUnknown ? 'outcome_unknown' : 'failed'; receipt.recoveryError = error.message;
      throw error;
    } finally {save();}
    const expectedPath = `/tmp/wordpress-builder-plugin-${slug}-${receipt.id}.zip`;
    if (receipt.uploadOwned && /^[0-9TZ-]+-[a-f0-9]{12}$/.test(receipt.id ?? '') && receipt.remoteArchive === expectedPath) {
      try {ssh.run(`rm -f ${shellQuote(expectedPath)}`); delete receipt.cleanupPending;}
      catch (error) {receipt.cleanupError = error.message; logger(`  WARN package cleanup pending: ${expectedPath}`);}
      save();
    }
  }
  return resumed;
}

/** Inspect without extracting or executing package code. SHA identifies this transfer, not a vendor signature. */
export function inspectDirectoryPluginArchive(archive, slug, version) {
  const options = {encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024};
  const entries = execFileSync('unzip', ['-Z', '-1', archive], options).trim().split('\n');
  if (entries.some(entry => !entry.startsWith(`${slug}/`) || entry.includes('\\')
      || entry.split('/').some(part => part === '..' || part === '.'))) {
    throw new Error(`Unsafe directory-plugin ZIP layout: ${slug}@${version}`);
  }
  const listing = execFileSync('unzip', ['-Z', '-l', archive], options);
  if (listing.split('\n').some(line => /^l[rwx-]{9}\s/.test(line))) {
    throw new Error(`Directory-plugin ZIP contains a symbolic link: ${slug}@${version}`);
  }
  execFileSync('unzip', ['-tq', archive], options);
  const headers = entries.filter(entry => /^[^/]+\/[^/]+\.php$/.test(entry)).map(entry => {
    const text = execFileSync('unzip', ['-p', archive, entry], options).slice(0, 8192);
    return {entry, name: text.match(/^[\t /*#@]*Plugin Name:[\t ]*(.+)$/mi)?.[1]?.trim(),
      version: text.match(/^[\t /*#@]*Version:[\t ]*(.+)$/mi)?.[1]?.trim()};
  }).filter(header => header.name);
  if (headers.length !== 1 || headers[0].version !== version) {
    throw new Error(`Directory-plugin ZIP main-file version does not match ${slug}@${version}`);
  }
  const bytes = readFileSync(archive);
  return {bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), mainFile: headers[0].entry};
}

async function downloadOfficialPackage(url, archive, receipt) {
  let response;
  try {
    response = await fetch(url, {signal: globalThis.AbortSignal.timeout(120000)});
    receipt.http = {status: response.status, declaredBytes: response.headers.get('content-length'),
      contentType: response.headers.get('content-type'), receivedBytes: 0};
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (Number(receipt.http.declaredBytes) > maxPackageBytes) throw new Error('Package exceeds 128 MiB');
    const chunks = [];
    for await (const chunk of response.body) {
      receipt.http.receivedBytes += chunk.length;
      if (receipt.http.receivedBytes > maxPackageBytes) throw new Error('Package exceeds 128 MiB');
      chunks.push(chunk);
    }
    if (!response.headers.get('content-encoding') && /^\d+$/.test(receipt.http.declaredBytes ?? '')
        && Number(receipt.http.declaredBytes) !== receipt.http.receivedBytes) {
      throw new Error('Received package length differs from Content-Length');
    }
    writeFileSync(archive, Buffer.concat(chunks), {mode: 0o600});
  } catch (error) {
    const code = error?.cause?.code ?? error?.code;
    throw new Error(`Official plugin package download failed (${url}${response ? `; HTTP ${response.status}` : ''}): ${error.message}${code ? ` [${code}]` : ''}`, {cause: error});
  }
}

/** One changed acquisition path for a definitive download failure; never replay an uncertain install. */
export async function recoverDirectoryPluginDownload({projectRoot, project, ssh, slug, version, activate, error, logger = () => {}}) {
  if (!projectRoot || !/^[a-z0-9-]+$/.test(slug) || !/^\d+(\.\d+)+$/.test(version ?? '')
      || error.outcomeUnknown || !/response too small to be a package|Package too small/i.test(error.message)) throw error;

  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(6).toString('hex')}`;
  const directory = join(projectRoot, '.wordpress-builder', 'dependency-recovery');
  mkdirSync(directory, {recursive: true, mode: 0o700});
  chmodSync(directory, 0o700);
  const receiptPath = join(directory, `${slug}-${id}.json`);
  const receipt = {id, slug, version, target: recoveryTarget(project), startedAt: new Date().toISOString(), originalError: error.message,
    sourceUrl: `https://downloads.wordpress.org/plugin/${slug}.${version}.zip`, status: 'recovering', stage: 'inventory'};
  const save = () => writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n', {mode: 0o600});
  let localDirectory, remoteArchive;
  save();
  logger(`  WARN ${slug}@${version}: remote package too small; checking target before one official ZIP recovery (${receiptPath})`);
  try {
    let installed = readInstalledPlugin(ssh, slug, version);
    if (!installed) {
      localDirectory = mkdtempSync(join(tmpdir(), 'wordpress-plugin-'));
      const archive = join(localDirectory, `${slug}.zip`);
      receipt.stage = 'download'; save();
      await downloadOfficialPackage(receipt.sourceUrl, archive, receipt);
      receipt.stage = 'validate-zip'; save();
      receipt.package = inspectDirectoryPluginArchive(archive, slug, version);
      remoteArchive = `/tmp/wordpress-builder-plugin-${slug}-${id}.zip`;
      receipt.remoteArchive = remoteArchive;
      receipt.stage = 'upload'; save();
      ssh.run(`umask 077; set -C; cat > ${shellQuote(remoteArchive)}`, {input: readFileSync(archive), encoding: 'buffer', timeout: 300000, maxBuffer: maxPackageBytes});
      receipt.uploadOwned = true;
      receipt.stage = 'remote-sha256'; save();
      const actualSha = String(ssh.run(`sha256sum ${shellQuote(remoteArchive)}`, {operation: 'read'})).trim().split(/\s+/)[0];
      if (actualSha !== receipt.package.sha256) throw new Error(`Uploaded ${slug} package SHA256 differs from validated official ZIP`);
      receipt.stage = 'native-install'; save();
      ssh.wp(['plugin', 'install', remoteArchive]);
      receipt.stage = 'installed-version'; save();
      installed = readInstalledPlugin(ssh, slug, version);
      if (!installed) throw new Error(`Native ZIP install did not produce ${slug}@${version}`);
    } else receipt.alreadyInstalled = true;
    verifyRecoveredPlugin(ssh, slug, version, activate, installed, receipt, save);
    receipt.status = 'recovered'; receipt.stage = 'complete';
    logger(`  OK  ${slug}@${version}: official ZIP recovery and checksums verified`);
  } catch (recoveryError) {
    receipt.status = recoveryError.outcomeUnknown ? 'outcome_unknown' : 'failed';
    receipt.recoveryError = recoveryError.message;
    const failed = new Error(`${slug}@${version} download recovery failed at ${receipt.stage}; receipt ${receiptPath}: ${recoveryError.message}`, {cause: recoveryError});
    if (recoveryError.outcomeUnknown) failed.outcomeUnknown = true;
    throw failed;
  } finally {
    receipt.completedAt = new Date().toISOString(); save();
    if (localDirectory) rmSync(localDirectory, {recursive: true, force: true});
    if (remoteArchive && receipt.uploadOwned && receipt.status !== 'outcome_unknown') {
      try { ssh.run(`rm -f ${shellQuote(remoteArchive)}`); }
      catch (cleanupError) { receipt.cleanupError = cleanupError.message; save(); logger(`  WARN package cleanup pending: ${remoteArchive}`); }
    } else if (remoteArchive) { receipt.cleanupPending = 'Preserved package: upload ownership or remote write outcome is uncertain'; save(); }
  }
}
