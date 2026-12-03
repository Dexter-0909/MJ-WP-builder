#!/usr/bin/env node
/** Run the six official ACF PRO feature families against the isolated local WordPress lab. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {inspectAcfProArchive} from '../harness/lib/acf-pro.mjs';

const root = resolve(import.meta.dirname, '..');
const {values: {zip}} = parseArgs({options: {zip: {type: 'string'}}});
if (!zip) throw new Error('Usage: npm run test:acf-pro:lab -- --zip <official-acf-pro.zip>');
const zipPath = resolve(zip);
const contract = inspectAcfProArchive(zipPath);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const entry = execFileSync('unzip', ['-p', zipPath, 'advanced-custom-fields-pro/acf.php'], {maxBuffer: 8 * 1024 * 1024});
const installed = readFileSync(join(root, '.lab/wordpress/wp-content/plugins/advanced-custom-fields-pro/acf.php'));
if (sha256(entry) !== sha256(installed)) throw new Error('Local WordPress ACF PRO entry point differs from the supplied ZIP');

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
  archiveSha256: contract.sha256,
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
