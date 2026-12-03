import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const repo = resolve(import.meta.dirname, '../..');
const script = join(repo, 'scripts/package-starter.mjs');

test('Starter package contains exactly the manifest files and rejects private or linked additions', () => {
  const root = mkdtempSync(join(tmpdir(), 'starter-package-'));
  const source = join(root, 'examples/classic-b2b-starter');
  try {
    mkdirSync(join(root, 'examples'), {recursive: true});
    cpSync(join(repo, 'examples/classic-b2b-starter'), source, {recursive: true});
    mkdirSync(join(root, 'config'), {recursive: true});
    cpSync(join(repo, 'config/wordpress-plugins.json'), join(root, 'config/wordpress-plugins.json'));
    for (const path of ['package.json', 'harness/lib/config.mjs', '.agents/skills/MJ-WP-builder/suite-manifest.json']) {
      mkdirSync(resolve(root, path, '..'), {recursive: true});
      cpSync(join(repo, path), join(root, path));
    }
    execFileSync('git', ['init', '--quiet', root]);
    execFileSync('git', ['-c', 'user.name=Package Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '--allow-empty', '-m', 'Fixture baseline'], {cwd: root});
    execFileSync(process.execPath, [script], {cwd: root, stdio: 'pipe'});
    const version = readFileSync(join(source, 'plugin/starter-model.php'), 'utf8').match(/^ \* Version:\s*(.+)$/m)?.[1]?.trim();
    assert.ok(version);
    const manifest = JSON.parse(readFileSync(join(root, `dist/b2b-wordpress-starter-${version}.manifest.json`), 'utf8'));
    assert.equal(manifest.builderVersion, JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
    assert.equal(manifest.sourceCommit, execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim());
    assert.equal(manifest.sourceDirty, true);
    for (const key of ['projectContractHash', 'modelContractHash', 'suiteContractHash']) assert.match(manifest[key], /^[a-f0-9]{64}$/);
    const archived = execFileSync('tar', ['-tf', manifest.archive], {cwd: root, encoding: 'utf8'})
      .split('\n').filter(path => path && path !== './' && !path.endsWith('/'))
      .map(path => path.replace(/^\.\//, ''));
    assert.deepEqual(archived.sort(), manifest.files.map(file => file.path).sort());

    // Packaging alone must reject missing shipped examples and field bindings.
    const landing=join(source,'theme/page-templates/landing.php');
    const originalLanding=readFileSync(landing,'utf8');
    rmSync(landing);
    assert.throws(()=>execFileSync(process.execPath,[script],{cwd:root,stdio:'pipe'}),error=>{
      assert.match(error.stderr.toString(),/page-template-contract/);
      return true;
    });
    writeFileSync(landing,originalLanding);
    const patterns=join(source,'config/editor-block-patterns.json');
    const originalPatterns=readFileSync(patterns,'utf8');
    writeFileSync(patterns,'{"patterns":{}}');
    assert.throws(()=>execFileSync(process.execPath,[script],{cwd:root,stdio:'pipe'}),error=>{
      assert.match(error.stderr.toString(),/editor-patterns/);
      return true;
    });
    writeFileSync(patterns,originalPatterns);
    const brokenBinding=join(source,'theme/client-binding.php');
    writeFileSync(brokenBinding,"<?php field_text('not_registered_fixture');");
    assert.throws(()=>execFileSync(process.execPath,[script],{cwd:root,stdio:'pipe'}),error=>{
      assert.match(error.stderr.toString(),/acf-binding/);
      return true;
    });
    rmSync(brokenBinding);

    writeFileSync(join(source, '.env'), 'PRIVATE_EXAMPLE=1\n');
    assert.throws(() => execFileSync(process.execPath, [script], {cwd: root, stdio: 'pipe'}), error => {
      assert.match(error.stderr.toString(), /Hidden file or directory is not allowed/);
      return true;
    });
    rmSync(join(source, '.env'));
    writeFileSync(join(source, 'content/credentials.json'), '{}\n');
    assert.throws(() => execFileSync(process.execPath, [script], {cwd: root, stdio: 'pipe'}), error => {
      assert.match(error.stderr.toString(), /Private filename is not allowed/);
      return true;
    });
    rmSync(join(source, 'content/credentials.json'));
    symlinkSync(join(source, 'plugin/starter-model.php'), join(source, 'plugin/linked.php'));
    assert.throws(() => execFileSync(process.execPath, [script], {cwd: root, stdio: 'pipe'}), error => {
      assert.match(error.stderr.toString(), /Symbolic link is not allowed/);
      return true;
    });
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
