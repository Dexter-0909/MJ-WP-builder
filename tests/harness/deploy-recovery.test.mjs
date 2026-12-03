import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {main} from '../../harness/cli.mjs';
import {recoverDeployment} from '../../harness/lib/ops.mjs';

// Exercise the real deploy command, backup archive and target lease. Only
// WordPress's remote responses and the chosen upload failure are simulated.
function fixture({existingCode, failure, busyRecovery = false, backupMutation, recoveryTheme, unavailableTheme = false, originalTheme = 'host-default', damageOwnedTheme = false}) {
  const root = mkdtempSync(join(tmpdir(), 'builder-first-deploy-'));
  const live = join(root, 'live');
  const content = join(live, 'wp-content');
  const protectedFiles = {
    'themes/host-default/style.css': 'existing host theme',
    'plugins/host-dependency/plugin.php': 'existing host plugin',
    'uploads/protected.jpg': 'existing media',
  };
  if (existingCode) Object.assign(protectedFiles, {
    'themes/fixture-theme/index.php': 'original owned theme',
    'themes/fixture-theme/style.css': '/* Theme Name: Original fixture */',
    ...(existingCode === true ? {'plugins/fixture-model/fixture-model.php': 'original owned plugin'} : {}),
  });
  for (const [path, value] of Object.entries(protectedFiles)) {
    mkdirSync(join(content, path, '..'), {recursive: true});
    writeFileSync(join(content, path), value);
  }
  const database = join(root, 'database.sql');
  writeFileSync(database, 'existing inquiry and settings');
  mkdirSync(join(root, 'theme'));
  mkdirSync(join(root, 'plugin'));
  writeFileSync(join(root, 'theme/style.css'), '/* Theme Name: Failure fixture */');
  writeFileSync(join(root, 'theme/index.php'), '<?php /* Template fixture */');
  writeFileSync(join(root, 'plugin/fixture-model.php'), '<?php /* Plugin Name: Failure fixture */');
  const project = {title: 'Failure fixture', domain: 'fixture.invalid', theme: 'fixture-theme', plugin: 'fixture-model',
    requiredPlugins: failure === 'dependencies' ? ['classic-editor', 'seo-by-rank-math'] : [],
    ssh: {host: 'fixture.invalid', user: 'fixture', keyPath: '/unused', wpPath: '/remote'}};
  writeFileSync(join(root, 'project.json'), JSON.stringify(project));
  const logs = [], errors = [], stages = new Set();
  let codeUploads = 0, archiveUploads = 0, pluginInstalls = 0, idleChecks = 0;
  let activeTheme = originalTheme, activeOwned = [];
  const ssh = {
    run(command) {
      command = command.replaceAll('/remote', live.replaceAll('\\', '/'));
      for (const stage of command.matchAll(/\/tmp\/wordpress-builder-(?:code-restore|restore)-[a-zA-Z0-9-]+/g)) stages.add(stage[0]);
      return execFileSync('sh', ['-c', command], {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']});
    },
    async readToFile(command, path) {
      command = command.replaceAll('/remote', live.replaceAll('\\', '/'));
      writeFileSync(path, command.startsWith('tar -czf -')
        ? execFileSync('sh', ['-c', command]) : gzipSync(readFileSync(database)));
    },
    async writeFromFile(command, path) {
      archiveUploads++;
      execFileSync('sh', ['-c', command], {input: readFileSync(path)});
    },
    wp(args) {
      if (args[0] === 'eval' && args[1].includes('restoreThemeAvailable')) {
        return JSON.stringify({home:'https://fixture.invalid/', present:{theme:existsSync(join(content,'themes/fixture-theme')), plugin:existsSync(join(content,'plugins/fixture-model'))},
          theme:codeUploads && recoveryTheme ? recoveryTheme : activeTheme, plugins:activeOwned,
          restoreThemeAvailable:!(codeUploads && unavailableTheme) && (!damageOwnedTheme || existsSync(join(content,'themes/fixture-theme/style.css')))});
      }
      if (args[0] === 'theme' && args[1] === 'activate') {activeTheme=args[2];return '';}
      if (args[0] === 'plugin' && args[1] === 'activate') {activeOwned=['fixture-model/fixture-model.php'];return '';}
      if (args[0] === 'plugin' && args[1] === 'deactivate') {assert.equal(args[2],'fixture-model');activeOwned=[];return '';}
      if (args[0] === 'rewrite') throw new Error('Failure after activation (fixture)');
      if (args[0] === 'core' && args[1] === 'version') return '6.9.10';
      if (args[0] === 'eval' && args[1].includes('home_url')) return 'https://fixture.invalid/';
      if (args[0] === 'plugin' && args[1] === 'list') return JSON.stringify([{name: 'host-dependency', status: 'active', version: '1.0'}]);
      if (args[0] === 'plugin' && args[1] === 'install') {
        pluginInstalls++;
        if (args[2] === 'seo-by-rank-math') throw new Error('Package too small (failure fixture)');
        assert.equal(args[2], 'classic-editor');
        mkdirSync(join(content, 'plugins/classic-editor'));
        writeFileSync(join(content, 'plugins/classic-editor/plugin.php'), 'installed dependency remains');
        return '';
      }
      throw new Error(`Unexpected WordPress action: ${args[0]} ${args[1]}`);
    },
    rsync(_source, remote) {
      remote = remote.replaceAll('/remote', live);
      codeUploads++;
      writeFileSync(join(remote, 'index.php'), 'partial upload');
      writeFileSync(join(remote, 'partial.php'), 'partial upload');
      if (damageOwnedTheme) rmSync(join(remote, 'style.css'), {force:true});
      if (backupMutation) {
        const manifest=join(root,'.backups',readdirSync(join(root,'.backups'))[0],'manifest.json');
        const data=JSON.parse(readFileSync(manifest,'utf8'));backupMutation(data);writeFileSync(manifest,JSON.stringify(data));
      }
      if (failure !== 'afterActivation') throw new Error('Code upload response lost (failure fixture)');
    },
  };
  return {root, live, content, protectedFiles, logs, errors,
    counts: () => ({codeUploads, archiveUploads, pluginInstalls}),
    run: () => main(['--project', root, 'deploy'], line => logs.push(line), line => errors.push(line), {createSSH: () => ssh, transport:(_project,transport,lease)=>{
      assert.ok(lease.token && lease.path);
      return {...transport, assertIdle(){if (++idleChecks>1 && busyRecovery) throw new Error('Remote command still active');}};
    }}),
    activation:()=>({theme:activeTheme, plugins:activeOwned}),
    preserved() {
      for (const [path, value] of Object.entries(protectedFiles)) assert.equal(readFileSync(join(content, path), 'utf8'), value, path);
      assert.equal(readFileSync(database, 'utf8'), 'existing inquiry and settings');
      assert.equal(existsSync(join(live, '.wordpress-builder-operation-lock')), false);
      assert.equal(existsSync(join(root, '.deploy-state.json')), false);
      const backups = readdirSync(join(root, '.backups'));
      assert.equal(backups.length, 1, 'retain the original backup without replaying deployment');
      const backup = join(root, '.backups', backups[0]);
      assert.equal(JSON.parse(readFileSync(join(backup, 'manifest.json'), 'utf8')).domain, project.domain);
      for (const path of ['wp-content.tar.gz', 'database.sql.gz']) assert.ok(existsSync(join(backup, path)), path);
    },
    dispose() {rmSync(root, {recursive: true, force: true}); for (const stage of stages) rmSync(stage, {recursive: true, force: true});},
  };
}

for (const existingCode of [false, true]) {
  test(`dependency failure before code upload skips files-only recovery (existing code: ${existingCode})`, async () => {
    const site = fixture({existingCode, failure: 'dependencies'});
    try {
      assert.equal(await site.run(), 1);
      assert.match(site.errors.join('\n'), /Package too small/);
      assert.match(site.logs.join('\n'), /code upload has not started; owned code recovery skipped/);
      assert.doesNotMatch(site.logs.join('\n'), /rollback failed|code files restored/);
      assert.deepEqual(site.counts(), {codeUploads: 0, archiveUploads: 0, pluginInstalls: 2});
      site.preserved();
      assert.equal(readFileSync(join(site.content, 'plugins/classic-editor/plugin.php'), 'utf8'), 'installed dependency remains');
      if (!existingCode) assert.equal(existsSync(join(site.content, 'themes/fixture-theme')), false);
    } finally {site.dispose();}
  });
}

test('an uncertain code upload still restores existing owned files and preserves business data', {skip: process.platform === 'win32' ? 'requires rsync in the test shell' : false}, async () => {
  const site = fixture({existingCode: true, failure: 'code'});
  try {
    assert.equal(await site.run(), 1);
    assert.match(site.errors.join('\n'), /Code upload response lost/);
    assert.match(site.logs.join('\n'), /code code files restored/);
    assert.doesNotMatch(site.logs.join('\n'), /recovery skipped|rollback failed/);
    assert.deepEqual(site.counts(), {codeUploads: 1, archiveUploads: 1, pluginInstalls: 0});
    site.preserved();
    assert.equal(existsSync(join(site.content, 'themes/fixture-theme/partial.php')), false);
  } finally {site.dispose();}
});

test('a first publish retains new code without failing recovery when absence was captured in its backup', async () => {
  const site = fixture({existingCode: false, failure: 'code'});
  try {
    assert.equal(await site.run(), 1);
    assert.match(site.errors.join('\n'), /Code upload response lost/);
    assert.doesNotMatch(site.logs.join('\n'), /rollback failed/);
    assert.match(site.logs.join('\n'), /backup confirms no prior owned code/);
    assert.deepEqual(site.activation(),{theme:'host-default',plugins:[]});
    assert.doesNotMatch(site.logs.join('\n'), /recovery skipped/);
    assert.deepEqual(site.counts(), {codeUploads: 1, archiveUploads: 0, pluginInstalls: 0});
    site.preserved();
    assert.equal(readFileSync(join(site.content, 'themes/fixture-theme/partial.php'), 'utf8'), 'partial upload');
  } finally {site.dispose();}
});

test('a damaged active owned theme is repaired before requiring its restored metadata to be valid', {skip: process.platform === 'win32' ? 'requires rsync in the test shell' : false}, async () => {
  const site = fixture({existingCode:true, failure:'code', originalTheme:'fixture-theme', damageOwnedTheme:true});
  try {
    assert.equal(await site.run(),1);
    assert.match(site.errors.join('\n'),/Code upload response lost/);
    assert.doesNotMatch(site.logs.join('\n'),/rollback failed/);
    assert.match(site.logs.join('\n'),/original theme and owned plugin activation verified/);
    assert.deepEqual(site.activation(),{theme:'fixture-theme',plugins:[]});
    assert.deepEqual(site.counts(),{codeUploads:1,archiveUploads:1,pluginInstalls:0});
    site.preserved();
  } finally {site.dispose();}
});

test('pre-code failure preserves the explicit disposable-test full-restore policy', async () => {
  let touches = 0;
  const ssh = {run() {touches++;}};
  await assert.rejects(recoverDeployment('/missing', {environment: 'test', recoveryPolicy: 'disposable-test'}, ssh,
    '/missing', () => {}, {codeSyncStarted: false}), /Backup manifest not found/);
  assert.equal(touches, 0);
});


test('first publish failure after activation restores only the original theme and owned plugin activation', async () => {
  const site=fixture({existingCode:false,failure:'afterActivation'});
  try {
    assert.equal(await site.run(),1);
    assert.match(site.errors.join('\n'),/Failure after activation/);
    assert.doesNotMatch(site.logs.join('\n'),/rollback failed/);
    assert.deepEqual(site.activation(),{theme:'host-default',plugins:[]});
    assert.ok(existsSync(join(site.content,'themes/fixture-theme/partial.php')));
    assert.ok(existsSync(join(site.content,'plugins/fixture-model/partial.php')));
    site.preserved();
  } finally {site.dispose();}
});

test('an active upload prevents deployment recovery from racing the remote writer', async () => {
  const site=fixture({existingCode:false,failure:'code',busyRecovery:true});
  try {
    assert.equal(await site.run(),1);
    assert.match(site.logs.join('\n'),/rollback failed: Remote command still active/);
    assert.deepEqual(site.counts(),{codeUploads:1,archiveUploads:0,pluginInstalls:0});
    site.preserved();
  } finally {site.dispose();}
});


test('mixed first publication restores the existing theme and keeps the newly added plugin inactive', {skip: process.platform === 'win32' ? 'requires rsync in the test shell' : false}, async () => {
  const site=fixture({existingCode:'theme',failure:'afterActivation'});
  try {
    assert.equal(await site.run(),1);
    assert.doesNotMatch(site.logs.join('\n'),/rollback failed/);
    assert.deepEqual(site.activation(),{theme:'host-default',plugins:[]});
    assert.ok(existsSync(join(site.content,'plugins/fixture-model/partial.php')));
    assert.equal(existsSync(join(site.content,'themes/fixture-theme/partial.php')),false);
    site.preserved();
  } finally {site.dispose();}
});

for (const [name, options, message] of [
  ['legacy backup', {backupMutation:data=>{delete data.deploymentCode;}}, /Code backup is missing/],
  ['wrong target', {backupMutation:data=>{data.deploymentCode.identity.wpPath='/another';}}, /identity or code presence/],
  ['contradictory presence', {backupMutation:data=>{data.deploymentCode.present.theme=true;}}, /identity or code presence/],
  ['missing theme snapshot', {backupMutation:data=>{delete data.deploymentCode.theme;}}, /identity or code presence/],
  ['unrelated active theme', {recoveryTheme:'third-theme'}, /activation state changed/],
  ['missing original theme', {unavailableTheme:true}, /original theme is unavailable/],
]) test('first-publish recovery rejects '+name+' before restoration', async () => {
  const site=fixture({existingCode:false,failure:'code',...options});
  try {
    assert.equal(await site.run(),1);
    assert.match(site.logs.join('\n'),message);
    assert.deepEqual(site.counts(),{codeUploads:1,archiveUploads:0,pluginInstalls:0});
    site.preserved();
  } finally {site.dispose();}
});
