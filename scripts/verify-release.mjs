#!/usr/bin/env node
/** Checks the shipped user distribution; no deployment or email sending. */
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve, relative} from 'node:path';
import {pathToFileURL} from 'node:url';

export function releaseSource(root) {
  root = realpathSync.native(root);
  const distribution = JSON.parse(readFileSync(join(root, 'docs/DISTRIBUTION.json'), 'utf8'));
  const paths = [...new Set([...distribution.retainedSourceFiles, ...distribution.distributionOnlyFiles])]
    .filter(path => path !== '.agents/skills/MJ-WP-builder/scripts/wp.mjs' && path !== '.agents/skills/MJ-WP-builder/THIRD_PARTY_LICENSES.md').sort();
  const hash = createHash('sha256');
  for (const path of paths) hash.update(path).update(readFileSync(join(root, path)));
  // A ZIP may be extracted inside an unrelated repository. Never inherit its identity.
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {cwd: root, encoding: 'utf8'});
  const topPath = top.status === 0 ? resolve(realpathSync.native(top.stdout.trim())) : '';
  const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  const ownsGit = Boolean(topPath) && samePath(topPath, root);
  const git = args => {
    const result = spawnSync('git', args, {cwd: root, encoding: 'utf8'});
    if (result.status !== 0) throw new Error(result.stderr || 'Cannot read distribution Git identity');
    return result.stdout.trim();
  };
  return {
    sourceCommit: ownsGit ? git(['rev-parse', 'HEAD']) : null,
    sourceDirty: ownsGit ? Boolean(git(['status', '--porcelain'])) : null,
    sourceMainCommit: distribution.sourceMainCommit,
    distributionRevision: distribution.distributionRevision,
    sourceHash: hash.digest('hex'),
    testFileCount: paths.filter(path => /^tests\/.*\.test\.(?:mjs|ts)$/.test(path)).length,
  };
}

export function verifyRelease(root = resolve(process.cwd())) {
  const source = releaseSource(root);
  const output = join(root, '.lab', 'releases', new Date().toISOString().replace(/[:.]/g, '-'));
  mkdirSync(output, {recursive: true, mode: 0o700});
  const receiptPath = join(output, 'verification.json');
  const receipt = {kind: 'user-distribution-check', startedAt: new Date().toISOString(),
    builderVersion: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
    ...source, testScope: 'shipped-regressions', commands: [], pass: false,
    boundaries: ['not-the-complete-main-test-suite', 'tool-checks-only', 'site-visual-CMS-and-inbox-acceptance-separate']};
  const save = () => writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), {mode: 0o600});
  save();
  // Tests consume the generated Skill CLI. Always build this source first: a clean
  // checkout has no bundle, and an existing bundle may belong to an older source.
  for (const command of ['typecheck', 'lint', 'build', 'test', 'package:starter']) {
    const started = Date.now();
    const npmCli = process.env.npm_execpath;
    const result = npmCli
      ? spawnSync(process.execPath, [npmCli, 'run', command], {cwd: root, encoding: 'utf8', timeout: 300000,
        maxBuffer: 32 * 1024 * 1024, env: {...process.env, BUILDER_RELEASE_EVIDENCE: relative(root, receiptPath)}})
      : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {cwd: root, encoding: 'utf8', timeout: 300000,
        shell: process.platform === 'win32', maxBuffer: 32 * 1024 * 1024, env: {...process.env, BUILDER_RELEASE_EVIDENCE: relative(root, receiptPath)}});
    writeFileSync(join(output, `${command.replace(':', '-')}.log`), `${result.stdout ?? ''}\n${result.stderr ?? ''}`, {mode: 0o600});
    receipt.commands.push({command, exitCode: result.status, milliseconds: Date.now() - started, error: result.error?.message});
    save();
    console.log(`${result.status === 0 ? 'PASS' : 'FAIL'} ${command}`);
    if (result.status !== 0) {console.error(`Inspect private log: ${output}`); process.exitCode = 1; break;}
  }
  receipt.finishedAt = new Date().toISOString();
  receipt.pass = receipt.commands.length === 5 && receipt.commands.every(item => item.exitCode === 0) && releaseSource(root).sourceHash === receipt.sourceHash;
  if (!receipt.pass) process.exitCode = 1;
  save();
  console.log(`Receipt: ${receiptPath}`);

  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) verifyRelease();
