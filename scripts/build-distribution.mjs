#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {existsSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';

const root = resolve(process.cwd());
const excluded = new Set(['node_modules', 'dist', '.lab', 'output', '.git', '.worktrees', '.sessions', 'coverage', '.migration-capture', '.wordpress-builder']);
const files = [];
const walk = directory => {
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    if (excluded.has(entry.name)) continue;
    const absolute = join(directory, entry.name);
    if (/^acf-pro\.zip$/i.test(entry.name)) throw new Error('ACF PRO ZIPs are project-private and cannot be distributed');
    if (entry.isSymbolicLink()) throw new Error(`Distribution cannot contain symlink: ${absolute}`);
    if (entry.isDirectory()) walk(absolute);
    else if (entry.isFile()) files.push(relative(root, absolute).replaceAll('\\', '/'));
  }
};
walk(root);
files.sort();
const distributionPath = 'docs/DISTRIBUTION.json';
const sourceFiles = files.filter(path => path !== distributionPath);
const sha256 = file => createHash('sha256').update(readFileSync(join(root, file))).digest('hex');
const entries = sourceFiles.map(path => ({path, bytes: statSync(join(root, path)).size, sha256: sha256(path)}));
const output = {
  formatVersion: 2,
  productName: 'MJ-WP-builder',
  productVersion: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
  upstreamProductVersion: '2.39.23',
  upstreamDistributionRevision: 17,
  forkRevision: 2,
  sourceMainCommit: '1f6b17d12446c1243daf6d0bb7eb584f757c5490',
  scope: 'MJ-WP-builder fork distribution. The ZIP does not contain Git history, client data, credentials, or author runtime state.',
  fileCount: entries.length + 1,
  totalBytes: entries.reduce((sum, entry) => sum + entry.bytes, 0),
  retainedSourceFiles: entries.map(entry => entry.path),
  distributionOnlyFiles: ['docs/DISTRIBUTION.json'],
  files: entries,
};
const outputPath = join(root, distributionPath);
// totalBytes includes the manifest's own size, which in turn depends on how
// many digits that number has. Iterate to a fixed point so the value written
// to disk is exactly the value a reader computes back from the files.
const sourceBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
let size = 0;
for (let attempt = 0; attempt < 10; attempt++) {
  output.totalBytes = sourceBytes + size;
  writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
  const next = statSync(outputPath).size;
  if (next === size) break;
  size = next;
}
console.log(`OK ${output.fileCount} files / ${output.totalBytes} bytes`);
