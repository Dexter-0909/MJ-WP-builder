import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';

const archiveRelativePath = '.wordpress-builder/acf-pro.zip';
const bundledArchivePath = 'vendor/acf-pro.zip';
const retiredBundleSha256 = '6dc25d3fe1b12b546bb64dd1ee8587f8da6293157dc7551634701fdc222c2725';
export const acfProSetupHint = 'Stage the official ACF PRO ZIP with `acf pro use --zip <path>` for this project.';

export function inspectAcfProArchive(path) {
  const archive = resolve(path);
  if (!existsSync(archive)) throw new Error(`ACF PRO archive not found: ${archive}`);
  const sha256 = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (sha256 === retiredBundleSha256) throw new Error('This ACF PRO package intercepts official requests. ' + acfProSetupHint);
  const entries = execFileSync('unzip', ['-Z', '-1', archive], {encoding: 'utf8'}).trim().split('\n');
  if (entries.some(entry => !entry.startsWith('advanced-custom-fields-pro/') || entry.includes('\\') || entry.split('/').includes('..'))
      || !entries.includes('advanced-custom-fields-pro/acf.php')) {
    throw new Error('ACF PRO archive has an unsafe layout or no plugin main file');
  }
  const listing = execFileSync('unzip', ['-Z', '-l', archive], {encoding: 'utf8'});
  if (listing.split('\n').some(line => /^l[rwx-]{9}\s/.test(line))) throw new Error('ACF PRO archive contains a symbolic link');
  execFileSync('unzip', ['-tq', archive], {stdio: 'pipe'});
  const header = execFileSync('unzip', ['-p', archive, 'advanced-custom-fields-pro/acf.php'], {encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
  if (!/^\s*\* Plugin Name:\s+Advanced Custom Fields PRO\s*$/m.test(header)) throw new Error('Archive is not ACF PRO');
  const alteredLicense = /\bupdate_option\s*\(\s*['"]acf_pro_license(?:_status)?['"]/.test(header)
      || /\badd_filter\s*\(\s*['"]pre_http_request['"]/.test(header);
  if (alteredLicense) {
    throw new Error('ACF PRO archive modifies license state or intercepts HTTP requests in its plugin entry point');
  }
  const version = header.match(/^\s*\* Version:\s+([0-9]+\.[0-9]+\.[0-9]+)\s*$/m)?.[1];
  if (!version) throw new Error('ACF PRO version is missing');
  return {archive, version, sha256, entries: entries.length, modifiedLicenseBehavior: alteredLicense};
}

export function prepareAcfProProject(root, project, zipPath) {
  if (project.mode === 'external') throw new Error('ACF PRO package configuration requires a source project');
  const source = inspectAcfProArchive(zipPath);
  const target = join(root, archiveRelativePath);
  if (existsSync(dirname(target)) && lstatSync(dirname(target)).isSymbolicLink()) throw new Error('Private package directory must not be a symbolic link');
  if (existsSync(target) && lstatSync(target).isSymbolicLink()) throw new Error('Private ACF PRO package must not be a symbolic link');
  mkdirSync(dirname(target), {recursive: true, mode: 0o700});
  if (resolve(source.archive) !== resolve(target)) copyFileSync(source.archive, target);
  chmodSync(dirname(target), 0o700);
  chmodSync(target, 0o600);
  const configPath = join(root, 'project.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.acfPro = {archive: archiveRelativePath, version: source.version, sha256: source.sha256};
  config.requiredPlugins = [...new Set((config.requiredPlugins ?? []).filter(name => name !== 'advanced-custom-fields').concat('advanced-custom-fields-pro'))];
  config.disabledPlugins = [...new Set([...(config.disabledPlugins ?? []), 'advanced-custom-fields'])];
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return {version: source.version, sha256: source.sha256, storedAt: archiveRelativePath, sourceName: basename(source.archive)};
}

export function verifyAcfProProjectArchive(root, project) {
  const expected = project.acfPro;
  if (!expected) throw new Error(acfProSetupHint);
  if (expected.sha256 === retiredBundleSha256) throw new Error('This project points to the retired ACF PRO bundle. ' + acfProSetupHint);
  if (![archiveRelativePath, bundledArchivePath].includes(expected.archive)) throw new Error('ACF PRO archive path must be the bundled or private project package');
  if (!root) throw new Error('ACF PRO project root is required');
  const archive = join(root, expected.archive);
  if (!existsSync(archive)) throw new Error(`ACF PRO archive not found: ${archive}`);
  const sha256 = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (sha256 !== expected.sha256) throw new Error('ACF PRO archive checksum does not match project.json');
  const actual = inspectAcfProArchive(archive);
  if (actual.version !== expected.version || actual.sha256 !== expected.sha256) throw new Error('ACF PRO archive version or checksum does not match project.json');
  return actual;
}
