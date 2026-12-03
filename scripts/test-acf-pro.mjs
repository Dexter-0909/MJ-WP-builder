#!/usr/bin/env node
/** Run the six official ACF PRO feature families against the isolated local WordPress lab. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const zipPath = join(root, 'examples/classic-b2b-starter/vendor/acf-pro.zip');
const contract = JSON.parse(readFileSync(join(root, 'examples/classic-b2b-starter/project.example.json'), 'utf8')).acfPro;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const zipSha = sha256(readFileSync(zipPath));
if (zipSha !== contract.sha256) throw new Error('Bundled ACF PRO ZIP does not match the pinned project contract');
const entry = execFileSync('unzip', ['-p', zipPath, 'advanced-custom-fields-pro/acf.php'], {maxBuffer: 8 * 1024 * 1024});
const installed = readFileSync(join(root, '.lab/wordpress/wp-content/plugins/advanced-custom-fields-pro/acf.php'));
if (sha256(entry) !== sha256(installed)) throw new Error('Local WordPress ACF PRO entry point differs from the bundled ZIP');

const connection = JSON.parse(readFileSync(join(root, '.lab/artifacts/connection.json'), 'utf8'));
if (connection.site !== 'http://127.0.0.1:9462') throw new Error('This probe is restricted to the local WordPress lab');
const muRoot = join(root, '.lab/wordpress/wp-content/mu-plugins');
copyFileSync(join(root, 'scripts/fixtures/acf-pro-capabilities.php'), join(muRoot, 'acf-pro-capabilities.php'));
cpSync(join(root, 'scripts/fixtures/acf-pro-block'), join(muRoot, 'acf-pro-block'), {recursive: true, force: true});
const auth = 'Basic ' + Buffer.from(`${connection.username}:${connection.password}`).toString('base64');
const response = await fetch(`${connection.site}/wp-json/starter-lab/v1/acf-pro-capabilities`, {method: 'POST', headers: {Authorization: auth}});
const raw = await response.json();
if (!response.ok) throw new Error(`ACF PRO lab probe failed: HTTP ${response.status} ${raw.message ?? ''}`);
const names = ['optionsPage', 'repeater', 'gallery', 'flexibleContent', 'clone', 'blocks'];
const cases = Object.fromEntries(names.map(name => [name, raw[name] ?? {}]));
const checks = Object.fromEntries(names.map(name => [name,
  Object.keys(cases[name]).length > 0 && Object.values(cases[name]).every(value => value === true),
]));
const report = {
  recordedAt: new Date().toISOString(),
  environment: 'WordPress Playground loopback lab',
  wordpressVersion: raw.wordpressVersion,
  phpVersion: raw.phpVersion,
  archiveSha256: zipSha,
  pluginVersion: raw.version,
  licenseDisplayActive: raw.licenseDisplayActive,
  checks,
  cases,
  details: raw.details ?? {},
  pass: raw.version === contract.version && Object.values(checks).every(Boolean),
};
const evidenceDir = join(root, '.lab/evidence/acf-pro');
mkdirSync(evidenceDir, {recursive: true});
writeFileSync(join(evidenceDir, 'capabilities.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exitCode = 1;
