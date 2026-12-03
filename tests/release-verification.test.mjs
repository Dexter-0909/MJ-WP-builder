import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {releaseSource} from '../scripts/verify-release.mjs';

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'user-release-'));
  t.after(() => rmSync(parent, {recursive: true, force: true}));
  const root = join(parent, 'extracted');
  mkdirSync(join(root, 'docs'), {recursive: true});
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/check.mjs'), 'export const value = 1;\n');
  writeFileSync(join(root, 'docs/DISTRIBUTION.json'), JSON.stringify({
    sourceMainCommit: '4ddf84d603a40738eba8c8e3a1e4534473f0d3cf', distributionRevision: 2,
    retainedSourceFiles: ['src/check.mjs'], distributionOnlyFiles: ['docs/DISTRIBUTION.json'],
  }));
  return {parent, root};
}

test('a ZIP has its own source hash without requiring .git', t => {
  const {root} = fixture(t);
  const before = releaseSource(root);
  assert.equal(before.sourceCommit, null);
  assert.equal(before.sourceDirty, null);
  assert.equal(before.distributionRevision, 2);
  assert.match(before.sourceHash, /^[a-f0-9]{64}$/);
  writeFileSync(join(root, 'src/check.mjs'), 'export const value = 2;\n');
  assert.notEqual(releaseSource(root).sourceHash, before.sourceHash);
});

test('a ZIP nested inside another Git repository does not claim the parent commit', t => {
  const {parent, root} = fixture(t);
  execFileSync('git', ['init', '--quiet', parent]);
  execFileSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '--allow-empty', '-m', 'Parent fixture'], {cwd: parent});
  assert.equal(releaseSource(root).sourceCommit, null);
  assert.equal(releaseSource(root).sourceDirty, null);
});

test('a checkout records only its own commit and rejects a missing shipped file', t => {
  const {root} = fixture(t);
  execFileSync('git', ['init', '--quiet', root]);
  execFileSync('git', ['-c', 'user.name=Release Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '--allow-empty', '-m', 'Release fixture'], {cwd: root});
  const state = releaseSource(root);
  assert.equal(state.sourceCommit, execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim());
  assert.equal(state.sourceDirty, true);
  rmSync(join(root, 'src/check.mjs'));
  assert.throws(() => releaseSource(root), /ENOENT/);
});
