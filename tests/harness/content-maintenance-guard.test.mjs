import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {gzipSync} from 'node:zlib';
import {main} from '../../harness/cli.mjs';
import {acquireOperationLock} from '../../harness/lib/operation-lock.mjs';

const operationId = '11111111-1111-4111-8111-111111111111';
function fixture(t, {validMap = false, idle = 'idle', pendingOnAcquire = false, uploadUnknown = false, releaseFailure = false} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'builder content guard '));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  for (const path of ['remote', 'media', 'scripts', 'content', 'archive/themes', 'archive/plugins']) mkdirSync(join(root, path), {recursive: true});
  const project = {title: 'Guard fixture', domain: 'guard.test', theme: 'fixture-theme', plugin: 'fixture-plugin',
    ssh: {host: 'test.invalid', port: '22', user: 'test', keyPath: '/unused', wpPath: '/remote'},
    media: {sources: [{name: 'images', path: 'media'}]}, seed: {enabled: true}};
  writeFileSync(join(root, 'project.json'), JSON.stringify(project));
  writeFileSync(join(root, 'scripts/seed.php'), '<?php /* owned fixture */');
  writeFileSync(join(root, 'content/site-data.json'), '{"preserved":"fixture data"}');
  writeFileSync(join(root, 'media/hero.png'), 'owned source bytes');
  const hash = createHash('sha256').update(readFileSync(join(root, 'media/hero.png'))).digest('hex');
  const mapPath = join(root, 'content/media-map.json');
  writeFileSync(mapPath, JSON.stringify({hero: validMap ? 7 : 3}));
  const archive = execFileSync('tar', ['-czf', '-', 'themes', 'plugins'], {cwd: join(root, 'archive')});
  const attachments = new Map([[3, {id: 3, state: 'not-attachment', sha256: null}], [7, {id: 7, state: 'valid', sha256: hash}]]);
  const calls = []; const output = []; const errors = [];
  const pending = () => {
    const dir = join(root, '.wordpress-builder/updates'); mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, `${operationId}.json`), JSON.stringify({id: operationId, domain: project.domain, wpPath: project.ssh.wpPath, status: 'recovery-pending'}));
    // A later completed latest receipt must not hide this old pending operation.
    writeFileSync(join(root, '.wordpress-builder/update-state.json'), JSON.stringify({id: 'later', domain: project.domain, status: 'verified'}));
  };
  const ssh = {
    run(command, options = {}) {
      command = command.replaceAll('/remote', join(root, 'remote').replaceAll('\\', '/'));
      calls.push({kind: 'run', command, options});
      if (command.includes('.wordpress-builder-operation-lock') && command.includes('if mkdir')) {
        const localLock = join(root, 'remote', '.wordpress-builder-operation-lock');
        if (existsSync(localLock)) return 'locked';
        mkdirSync(localLock, {recursive: true});
        const token = command.match(/printf '%s' ([^ ]+) >/)[1];
        writeFileSync(join(localLock, 'owner'), token);
        writeFileSync(join(localLock, 'info.json'), '{}');
        if (pendingOnAcquire) pending();
        return 'acquired';
      }
      if (command.includes('.wordpress-builder-operation-lock') && command.includes('if ! test -e')) {
        if (releaseFailure) throw new Error('Fixture release response unavailable');
        const localLock = join(root, 'remote', '.wordpress-builder-operation-lock');
        if (!existsSync(localLock)) return '';
        const token = command.match(/"\$\(cat [^)]+\)" = ([^ ;]+)/)?.[1];
        if (token && readFileSync(join(localLock, 'owner'), 'utf8') !== token) throw new Error('Fixture lock token mismatch');
        rmSync(localLock, {recursive: true, force: true});
        return '';
      }
      if (command.includes('if mkdir') && command.includes('.wordpress-builder-operation-lock')) {
        if (pendingOnAcquire) pending();
        return 'acquired';
      }
      if (command.startsWith('if ! test -e') && command.includes('.wordpress-builder-operation-lock')) {
        if (releaseFailure) throw new Error('Fixture release response unavailable');
        return '';
      }
      if (command.includes('command -v flock')) return idle;
      if (options.operation === 'read' && command.includes('if test -d')) return 'themes\nplugins\n';
      if (command.includes('hash_file')) {
        const ids = JSON.parse(command.match(/json_decode[^[]*(\[[\d,]*\])/)[1]);
        return JSON.stringify(ids.map(id => attachments.get(id) ?? {id, state: 'missing-post', sha256: null}));
      }
      if (command.includes('media') && command.includes('import')) {
        if (uploadUnknown) throw new Error('SSH write outcome is unknown; reconcile before retry');
        attachments.set(11, {id: 11, state: 'valid', sha256: hash}); return '11\n';
      }
      if (command.includes('eval-file')) return 'seeded\n';
      if (/rm -rf|tar -xf|\bmv |cache|rewrite/.test(command)) return '';
      throw new Error(`Unexpected fixture SSH command: ${command}`);
    },
    wp(args, options) {return ssh.run(`wp ${args.join(' ')}`, options);},
    rsync(source, remote, options = {}) {calls.push({kind: 'rsync', source, remote, options});},
    readToFile(command, path) {
      calls.push({kind: 'download', command});
      writeFileSync(path, command.startsWith('tar') ? archive : gzipSync('fixture database backup'));
    },
  };
  const run = (command, args = []) => main(['--project', root, command, ...args], line => output.push(line), line => errors.push(line), {createSSH: () => ssh});
  const writes = () => calls.filter(call => call.kind === 'rsync' || call.kind === 'run'
    && call.options.operation !== 'read' && !call.command.includes('.wordpress-builder-operation-lock') || call.kind === 'run' && call.command.startsWith('umask 077; flock'));
  const lockPath = join(root, 'remote', '.wordpress-builder-operation-lock');
  return {root, project, ssh, calls, output, errors, pending, run, writes, mapPath, lockPath};
}

for (const command of ['media', 'content']) {
  test(`${command} rejects unresolved history before any target command`, async t => {
    const f = fixture(t); f.pending();
    assert.equal(await f.run(command), 1);
    assert.match(f.errors.join('\n'), /Unfinished code update/);
    assert.equal(f.calls.length, 0);
    assert.equal(existsSync(join(f.root, '.backups')), false);
  });

  test(`${command} cannot enter a target leased by another checkout`, async t => {
    const f = fixture(t); const release = acquireOperationLock(f.project, f.ssh, {root: '/another-checkout'});
    const owner = readFileSync(join(f.lockPath, 'owner'), 'utf8'); f.calls.length = 0;
    assert.equal(await f.run(command), 1);
    assert.match(f.errors.join('\n'), /target is locked/);
    assert.equal(f.calls.length, 1);
    assert.equal(readFileSync(join(f.lockPath, 'owner'), 'utf8'), owner);
    assert.equal(existsSync(join(f.root, '.backups')), false); release();
  });

  test(`${command} rechecks pending history after acquiring its lease`, async t => {
    const f = fixture(t, {pendingOnAcquire: true});
    assert.equal(await f.run(command), 1);
    assert.match(f.errors.join('\n'), /Unfinished code update/);
    assert.equal(f.calls.length, 2, 'only acquisition and token-bound release');
    assert.equal(existsSync(f.lockPath), false);
    assert.equal(existsSync(join(f.root, '.backups')), false);
  });

  test(`${command} stops for unknown remote activity before backup or data writes`, async t => {
    const f = fixture(t, {idle: 'busy-or-capability-unavailable'});
    assert.equal(await f.run(command), 1);
    assert.match(f.errors.join('\n'), /Cannot confirm/);
    assert.equal(f.writes().length, 0);
    assert.equal(existsSync(f.lockPath), false);
    assert.equal(existsSync(join(f.root, '.backups')), false);
  });
}

test('media repairs only a bad mapping under guarded writes and repeats without another upload', async t => {
  const f = fixture(t);
  assert.equal(await f.run('media'), 0, f.errors.join('\n'));
  assert.deepEqual(JSON.parse(readFileSync(f.mapPath)), {hero: 11});
  assert.equal(existsSync(f.lockPath), false);
  const writes = f.writes(); assert.equal(writes.length, 3, 'staging, rsync and media import');
  for (const call of writes) {
    const guard = call.kind === 'rsync' ? call.options.rsyncPath : call.command;
    assert.match(guard, /flock -n.*owner/s); assert.equal(call.options.attempts, 1);
  }
  f.calls.length = 0;
  assert.equal(await f.run('media'), 0, f.errors.join('\n'));
  assert.equal(f.writes().length, 0);
  assert.deepEqual(JSON.parse(readFileSync(f.mapPath)), {hero: 11});
});

test('content preserves reviewed flags, streamed seed bytes and confirmed seed state under the guard', async t => {
  const f = fixture(t, {validMap: true});
  assert.equal(await f.run('content', ['--with-nav', '--replace-content']), 0, f.errors.join('\n'));
  assert.ok(f.calls.some(call => call.kind === 'run' && call.command.includes('eval-file') && call.command.includes('true')));
  const transfer = f.writes().find(call => call.command?.includes('tar -xf'));
  assert.ok(Buffer.isBuffer(transfer.options.input)); assert.equal(transfer.options.encoding, 'buffer');
  for (const call of f.writes()) {assert.match(call.command, /flock -n.*owner/s); assert.equal(call.options.attempts, 1);}
  assert.ok(existsSync(join(f.root, '.seed-state.json'))); assert.equal(existsSync(f.lockPath), false);
  assert.equal(readFileSync(join(f.root, 'content/site-data.json'), 'utf8'), '{"preserved":"fixture data"}');
});

test('invalid seed mapping still fails before staging and never invokes database restoration', async t => {
  const f = fixture(t);
  assert.equal(await f.run('content'), 1);
  assert.match(f.errors.join('\n'), /not-attachment/);
  assert.equal(f.writes().length, 0); assert.equal(existsSync(f.lockPath), false);
  assert.equal(existsSync(join(f.root, '.seed-state.json')), false);
  assert.deepEqual(JSON.parse(readFileSync(f.mapPath)), {hero: 3});
});

test('an unknown upload is attempted once and preserves the map without replay or SQL restore', async t => {
  const f = fixture(t, {uploadUnknown: true});
  assert.equal(await f.run('media'), 1);
  assert.match(f.errors.join('\n'), /outcome is unknown/);
  const imports = f.calls.filter(call => call.kind === 'run' && call.command.includes('media') && call.command.includes('import'));
  assert.equal(imports.length, 1); assert.equal(imports[0].options.attempts, 1);
  assert.deepEqual(JSON.parse(readFileSync(f.mapPath)), {hero: 3});
  assert.equal(existsSync(f.lockPath), false);
});

test('completed media work with failed lease cleanup exits nonzero and retains confirmed IDs', async t => {
  const f = fixture(t, {releaseFailure: true});
  assert.equal(await f.run('media'), 1);
  assert.match(f.errors.join('\n'), /completed but target lock release failed/);
  assert.deepEqual(JSON.parse(readFileSync(f.mapPath)), {hero: 11});
  assert.ok(existsSync(f.lockPath));
});
