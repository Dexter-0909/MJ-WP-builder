#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {checkAcfBinding, checkComponentDuplication, checkPageTemplates, checkStructure, checkUiComponentContracts} from '../harness/lib/quality.mjs';
import {auditEditorPatterns} from '../harness/lib/editor-audit.mjs';
import {checkInquiryAttachmentSource} from '../harness/lib/inquiry-attachments.mjs';
import {checkInquiryAttributionSource} from '../harness/lib/inquiry-attribution.mjs';

const repoRoot = resolve(process.cwd());
const sourceRoot = join(repoRoot, 'examples/classic-b2b-starter');
const distRoot = join(repoRoot, 'dist');
const referenceUi = checkUiComponentContracts(sourceRoot, {paths: {theme: 'theme'}});
if (!referenceUi.pass) throw new Error(`Starter reference UI contract failed: ${JSON.stringify(referenceUi.checks.filter(check => !check.pass))}`);
if (!existsSync(sourceRoot)) {
  throw new Error(`Starter source not found: ${sourceRoot}`);
}
if (!existsSync(join(sourceRoot, 'project.example.json'))) {
  throw new Error('project.example.json is required before packaging');
}
const seedData = readFileSync(join(sourceRoot, 'content/site-data.json'), 'utf8');
const mediaMap = JSON.parse(readFileSync(join(sourceRoot, 'content/media-map.json'), 'utf8'));
if (seedData.includes('image_key') || Object.keys(mediaMap).length) {
  throw new Error('Starter package must be industry-neutral and contain no referenced media');
}
const starterProject = JSON.parse(readFileSync(join(sourceRoot, 'project.example.json'), 'utf8'));
// Independent packaging must preserve the shipped example's contracts, even
// though customer check no longer imposes its labels, files or pattern layout.
for (const gate of [checkStructure, checkAcfBinding, checkComponentDuplication, checkPageTemplates, auditEditorPatterns]) {
  const report = gate(sourceRoot, starterProject);
  if (!report.pass) throw new Error(`Starter reference ${report.name} failed: ${JSON.stringify(report.checks.filter(check => !check.pass))}`);
}
if (starterProject.inquiryAttribution?.required !== true) throw new Error('Starter must declare required inquiry attribution');
const attachments = checkInquiryAttachmentSource(sourceRoot, starterProject);
if (starterProject.inquiryAttachments?.required !== true || !attachments.pass) throw new Error('Starter private inquiry attachment distribution is incomplete');
if (!existsSync(join(sourceRoot,'docs/INQUIRY-ATTACHMENTS.md'))) throw new Error('Starter attachment acceptance guide missing');
const attribution = checkInquiryAttributionSource(sourceRoot, starterProject);
if (!attribution.pass) throw new Error(`Starter attribution contract failed: ${JSON.stringify(attribution.checks.filter(check => !check.pass))}`);
if (!existsSync(join(sourceRoot, 'docs/INQUIRY-ATTRIBUTION.md'))) throw new Error('Starter attribution build/acceptance guide is required');
const pluginVersions = JSON.parse(readFileSync(join(repoRoot, 'config/wordpress-plugins.json'), 'utf8')).classicStarter.wordpressOrgVersions;
if (JSON.stringify(starterProject.pluginVersions) !== JSON.stringify(pluginVersions)) {
  throw new Error('Starter WordPress.org plugin pins differ from config/wordpress-plugins.json');
}
if (starterProject.seed?.enabled || starterProject.showroom || starterProject.routeCount) {
  throw new Error('Starter package must not enable a showroom seed or fixed route count');
}
if (!starterProject.requiredPlugins?.includes('advanced-custom-fields-pro') || starterProject.acfPro) {
  throw new Error('Starter must require ACF PRO and leave package selection to the project');
}

const forbidden = /cleanroom|Cleanroom|harness-cleanroom|novalux|NOVALUX|field_nova/;
const rootFiles = new Set(['.gitignore', 'AGENTS.md', 'CUSTOMIZE.md', 'DEPLOY.md', 'DESIGN.md', 'README.md', 'REBUILD.md', 'project.example.json', 'site-plan.example.json']);
const allowed = {
  config: new Set(['.json']),
  content: new Set(['.json', '.html']),
  docs: new Set(['.md']),
  plugin: new Set(['.php', '.js', '.css']),
  scripts: new Set(['.php']),
  theme: new Set(['.php', '.css', '.js', '.svg', '.woff2', '.md', '.png', '.jpg', '.jpeg', '.webp', '.avif']),
  vendor: new Set(['.md']),
};
const files = [];
const walk = relative => {
  for (const entry of readdirSync(join(sourceRoot, relative), {withFileTypes: true})) {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.name.startsWith('.') && path !== '.gitignore') throw new Error(`Hidden file or directory is not allowed in Starter package: ${path}`);
    if (/(?:secret|credential|password|private[-_]?key|token)/i.test(entry.name)) throw new Error(`Private filename is not allowed in Starter package: ${path}`);
    if (entry.isSymbolicLink()) throw new Error(`Symbolic link is not allowed in Starter package: ${path}`);
    if (entry.isDirectory()) {
      if (!Object.hasOwn(allowed, path.split('/')[0])) throw new Error(`Unknown Starter package directory: ${path}`);
      walk(path);
    } else if (entry.isFile()) {
      const parts = path.split('/');
      const extension = path.slice(path.lastIndexOf('.'));
      if (parts[0] === 'vendor' && path !== 'vendor/README.md') {
        throw new Error(`Unexpected bundled vendor file: ${path}`);
      }
      const authorPortrait = path === 'plugin/assets/images/example-author.webp';
      if (authorPortrait && readFileSync(join(sourceRoot, path)).length > 100_000) throw new Error('Example author portrait must remain under 100 KB');
      if (!(authorPortrait || (parts.length === 1 ? rootFiles.has(path) : allowed[parts[0]]?.has(extension)))) {
        throw new Error(`Unknown Starter package file: ${path}`);
      }
      files.push(path);
    } else {
      throw new Error(`Unsupported Starter package entry: ${path}`);
    }
  }
};
walk('');

for (const file of files) {
  if (!/\.(php|css|js|json|md|html|svg|woff2)$/.test(file)) continue;
  if (forbidden.test(file) || forbidden.test(readFileSync(join(sourceRoot, file), 'utf8'))) {
    throw new Error(`Forbidden project-specific naming found in ${file}`);
  }
}

const plugin = readFileSync(join(sourceRoot, 'plugin/starter-model.php'), 'utf8');
const version = plugin.match(/^ \* Version:\s*(.+)$/m)?.[1]?.trim();
if (!version) throw new Error('Unable to read starter plugin version');
const slug = `b2b-wordpress-starter-${version}`;
const archive = join(distRoot, `${slug}.tar.gz`);
mkdirSync(distRoot, {recursive: true});
execFileSync('tar', ['-czf', relative(sourceRoot, archive).replaceAll('\\', '/'), '.'], {
  cwd: sourceRoot,
  stdio: 'pipe',
  env: {...process.env, COPYFILE_DISABLE: '1'},
});
const archiveFiles = execFileSync('tar', ['-tf', relative(sourceRoot, archive).replaceAll('\\', '/')], {cwd: sourceRoot, encoding: 'utf8'})
  .split('\n').filter(path => path && path !== './' && !path.endsWith('/'))
  .map(path => path.replace(/^\.\//, ''));
if (archiveFiles.length !== files.length || archiveFiles.some(path => !files.includes(path))) {
  throw new Error('Starter archive file list does not match the source manifest');
}

const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex');
// A downloaded user ZIP has no Git metadata. Do not attribute it to a parent
// repository, invent a release SHA, or make packaging depend on cloning.
let sourceCommit = null;
let sourceDirty = null;
try {
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  if (resolve(realpathSync.native(top)) === realpathSync.native(repoRoot)) {
    sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repoRoot, encoding: 'utf8'}).trim();
    sourceDirty = Boolean(execFileSync('git', ['status', '--porcelain'], {cwd: repoRoot, encoding: 'utf8'}).trim());
  }
} catch { /* ZIP installation: per-file hashes remain authoritative. */ }
const distributionPath = join(repoRoot, 'docs/DISTRIBUTION.json');
const sourceMainCommit = existsSync(distributionPath) ? JSON.parse(readFileSync(distributionPath, 'utf8')).sourceMainCommit : null;
const manifest = {
  name: 'B2B WordPress Starter',
  version,
  builderVersion: JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version,
  sourceCommit,
  sourceDirty,
  sourceMainCommit,
  projectContractHash: sha256(join(repoRoot, 'harness/lib/config.mjs')),
  modelContractHash: sha256(join(sourceRoot, 'plugin/starter-model.php')),
  suiteContractHash: sha256(join(repoRoot, '.agents/skills/MJ-WP-builder/suite-manifest.json')),
  acceptanceEvidence: process.env.BUILDER_RELEASE_EVIDENCE ?? null,
  archive: relative(repoRoot, archive),
  archiveSha256: sha256(archive),
  files: files.sort().map(file => ({path: file, sha256: sha256(join(sourceRoot, file))})),
  createdAt: new Date().toISOString(),
};
const manifestPath = join(distRoot, `${slug}.manifest.json`);
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`OK ${relative(repoRoot, archive)}`);
console.log(`OK ${relative(repoRoot, manifestPath)}`);
console.log(`SHA256 ${manifest.archiveSha256}`);
