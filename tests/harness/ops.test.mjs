import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync, gzipSync} from 'node:zlib';
import {backupProject, restoreCode, recoverDeployment, configureWordPress, importMedia, installBuilderCore, preflightRemotePlugins, preflightRemoteWordPress, restoreFiles, seedContent, syncCode, syncRemotePlugins} from '../../harness/lib/ops.mjs';
import {createSSH} from '../../harness/lib/ssh.mjs';
import {prepareLocalContent} from '../../harness/lib/local-content.mjs';

const fromShellPath = path => path?.startsWith('/tmp/') ? join(tmpdir(), path.slice(5)) : path;

test('Tidio remote setup uses the project pin and leaves an active account binding alone', async () => {
  const version = JSON.parse(readFileSync('config/wordpress-plugins.json', 'utf8')).classicStarter.wordpressOrgVersions['tidio-live-chat'];
  assert.equal(version, '8.0.1');
  const project = {requiredPlugins: ['tidio-live-chat'], pluginVersions: {'tidio-live-chat': version}, disabledPlugins: []};
  let installed = [];
  const calls = [];
  const ssh = {wp: args => {
    calls.push(args);
    if (args[1] === 'list') return JSON.stringify(installed);
    if (args[1] === 'get') return version;
    assert.ok(['install', 'activate'].includes(args[1]), 'Account options must not be written');
    return '';
  }};
  await syncRemotePlugins(project, ssh);
  assert.deepEqual(calls, [['plugin', 'list', '--format=json'], ['plugin', 'install', 'tidio-live-chat', '--version=8.0.1', '--activate'], ['plugin', 'get', 'tidio-live-chat', '--field=version']]);
  installed = [{name: 'tidio-live-chat', version, status: 'inactive'}];
  calls.length = 0;
  await syncRemotePlugins(project, ssh);
  assert.deepEqual(calls, [['plugin', 'list', '--format=json'], ['plugin', 'activate', 'tidio-live-chat']]);
  installed[0].status = 'active';
  calls.length = 0;
  await syncRemotePlugins(project, ssh);
  assert.deepEqual(calls, [['plugin', 'list', '--format=json']]);
});

test('deploy target preflight retries only reads and still rejects a different domain', () => {
  const project = {domain: 'expected.test', ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  const counts = new Map();let home = 'https://expected.test/';
  const transport = createSSH(project, {execFile: (_file, args) => {
    const command = args.at(-1);counts.set(command, (counts.get(command) ?? 0) + 1);
    if (counts.get(command) === 1) {const error = new Error('Connection closed'); error.status = 255; throw error;}
    if (command === 'echo ok') return 'ok';
    if (command.endsWith('core version')) return '6.9.9\n';
    assert.match(command, /echo home_url/);return home;
  }});
  const ssh = {wp: (args, options) => transport.wp(args, {...options, delayMs: 0}),
    run: (command, options) => transport.run(command, {...options, delayMs: 0})};
  assert.deepEqual(preflightRemoteWordPress(project, ssh), {version: '6.9.9', home});
  assert.deepEqual([...counts.values()], [2, 2, 2]);
  home = 'https://another.test/';
  assert.throws(() => preflightRemoteWordPress(project, ssh), /target domain does not match/);
  assert.equal(counts.size, 3, 'preflight did not invoke a remote mutation');
});

test('mail transport preflight retries transient reads without repeating a mutation', () => {
  const project = {requiredPlugins: ['fluent-smtp'], pluginVersions: {'fluent-smtp': '2.4.1'},
    ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  const counts = new Map();
  const transport = createSSH(project, {execFile: (_file, args) => {
    const command = args.at(-1);
    counts.set(command, (counts.get(command) ?? 0) + 1);
    if (counts.get(command) === 1) {const error = new Error('Connection closed'); error.status = 255; throw error;}
    if (command.includes('plugin list')) return '[{"name":"fluent-smtp","version":"2.4.1","status":"active"}]';
    assert.match(command, /^for name in starter-smtp.php smtp.php;/);
    return '';
  }});
  const ssh = {wp: (args, options) => transport.wp(args, {...options, delayMs: 0}),
    run: (command, options) => transport.run(command, {...options, delayMs: 0})};
  const result = preflightRemotePlugins(project, ssh);
  assert.equal(result.installed.length, 1);
  assert.deepEqual([...counts.values()], [2, 2]);
});

test('exhausted mail preflight reports a read failure and stops before install', () => {
  const project = {requiredPlugins: ['fluent-smtp'], ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  let probes = 0;
  const transport = createSSH(project, {execFile: (_file, args) => {
    if (args.at(-1).includes('plugin list')) return '[]';
    probes++;const error = new Error('Connection timed out');error.status = 255;throw error;
  }});
  const ssh = {wp: (args, options) => transport.wp(args, {...options, delayMs: 0}),
    run: (command, options) => transport.run(command, {...options, delayMs: 0})};
  assert.throws(() => preflightRemotePlugins(project, ssh), error =>
    /Connection timed out/.test(error.message) && !/write outcome/.test(error.message));
  assert.equal(probes, 3);
});

test('seed contract passes staged media map and site data as explicit arguments', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-seed-'));
  mkdirSync(join(root, 'scripts'), {recursive: true});
  mkdirSync(join(root, 'content'), {recursive: true});
  writeFileSync(join(root, 'scripts/seed.php'), '<?php if (!defined("ABSPATH")) exit("CLI only");');
  writeFileSync(join(root, 'content/site-data.json'), '{}');
  writeFileSync(join(root, 'content/media-map.json'), '{}');
  const wpCalls = [];
  const runCommands = [];
  const ssh = {
    run: (command, options = {}) => {
      runCommands.push({command, hasInput: Boolean(options.input)});
      return Buffer.alloc(0);
    },
    wp: args => {
      wpCalls.push(args);
      return args[0] === 'eval-file' ? '{"result":"ok"}\n' : '';
    },
  };
  const project = {
    slug: 'demo',
    seed: {enabled: true, script: 'scripts/seed.php', data: 'content/site-data.json'},
  };
  try {
    await seedContent(root, project, ssh);
    const invocation = wpCalls.find(args => args[0] === 'eval-file');
    assert.match(invocation[1], /\/tmp\/demo-seed\/seed\.php$/);
    assert.match(invocation[2], /\/tmp\/demo-seed\/media-map\.json$/);
    assert.match(invocation[3], /\/tmp\/demo-seed\/site-data\.json$/);
    assert.ok(runCommands.some(item => item.hasInput));
    await assert.rejects(seedContent(root, project, ssh), /--replace-content/);
    await seedContent(root, project, ssh, () => {}, {replaceContent: true});
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

function archiveFixture(root) {
  const source = join(root, 'remote-wp-content');
  mkdirSync(join(source, 'themes'), {recursive: true});
  mkdirSync(join(source, 'plugins'), {recursive: true});
  mkdirSync(join(source, 'uploads'), {recursive: true});
  writeFileSync(join(source, 'uploads', 'product.jpg'), 'image');
  return execFileSync('tar', ['-czf', '-', 'themes', 'plugins', 'uploads'], {cwd: source});
}

test('backup inventory retries transient reads and stops on permanent errors before downloading', async () => {
  for (const failure of ['Connection closed', 'Permission denied']) {
    const root = mkdtempSync(join(tmpdir(), 'harness-backup-inventory-'));
    const project = {domain: 'demo.test', ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
    let probes = 0, downloads = 0;
    const transport = createSSH(project, {execFile: () => {
      if (++probes === 1) {const error = new Error(failure); error.status = 255; throw error;}
      return 'themes\nplugins\nuploads\n';
    }});
    const ssh = {run: (command, options) => transport.run(command, {...options, delayMs: 0}),
      readToFile: async (command, path) => {
        downloads++;
        writeFileSync(path, command.includes('tar -czf -') ? archiveFixture(root) : gzipSync('CREATE TABLE wp_posts (ID bigint);'));
      }};
    try {
      if (failure === 'Permission denied') {
        await assert.rejects(backupProject(root, project, ssh), /Permission denied/);
        assert.equal(probes, 1); assert.equal(downloads, 0);
      } else {
        const result = await backupProject(root, project, ssh);
        assert.equal(result.manifest.domain, project.domain);
        assert.equal(probes, 2); assert.equal(downloads, 2);
      }
    } finally {rmSync(root, {recursive: true, force: true});}
  }
});

test('restore verification retries reads without reapplying the database or recovery writes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-restore-read-'));
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test',
    ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  const snapshot = await backupProject(root, project, {run: () => 'themes\nplugins\nuploads\n',
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archiveFixture(root) : gzipSync('CREATE TABLE wp_posts (ID bigint);'))});
  const counts = new Map(); let uploads = 0;
  const transport = createSSH(project, {execFile: (_file, args) => {
    const command = args.at(-1); counts.set(command, (counts.get(command) ?? 0) + 1);
    if (command.startsWith('sha256sum ') || command.endsWith('core version')) {
      if (counts.get(command) === 1) {const error = new Error('Connection closed'); error.status = 255; throw error;}
      return command.startsWith('sha256sum ')
        ? `${snapshot.manifest.files.sha256} archive\n${snapshot.manifest.database.sha256} database\n` : '6.9.9';
    }
    return '';
  }});
  const ssh = {run: (command, options) => transport.run(command, {...options, delayMs: 0}),
    wp: (args, options) => transport.wp(args, {...options, delayMs: 0}), writeFromFile: async () => {uploads++;}};
  try {
    await restoreFiles(project, ssh, snapshot.backupDir);
    assert.equal(uploads, 2);
    assert.equal([...counts].filter(([command]) => command.includes('mysql --binary-mode')).length, 1);
    assert.equal([...counts].filter(([command]) => command.includes('rm -rf')).length, 1, 'only final staging cleanup, no fallback restore');
    for (const [command, count] of counts) assert.equal(count, command.startsWith('sha256sum ') || command.endsWith('core version') ? 2 : 1, command);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('Builder Core inventories retry without repeating install, activation or sync', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-core-read-'));
  const project = {domain: 'demo.test', ssh: {host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  const counts = new Map(); let syncs = 0;
  const transport = createSSH(project, {execFile: (_file, args) => {
    const command = args.at(-1); counts.set(command, (counts.get(command) ?? 0) + 1);
    if (command.endsWith('list --format=json')) {
      if (counts.get(command) === 1) {const error = new Error('Connection closed'); error.status = 255; throw error;}
      return command.includes('post-type list') ? '[{"name":"builder_project"}]' : '[]';
    }
    return '';
  }});
  const ssh = {wp: (args, options) => transport.wp(args, {...options, delayMs: 0}), rsync: () => {syncs++;}};
  try {
    writeFileSync(join(root, 'wordpress-builder-core.php'), '<?php /* Plugin */');
    const result = await installBuilderCore(root, project, ssh, {sourceDir: root, backup: false});
    assert.equal(result.pass, true); assert.equal(syncs, 1);
    for (const [command, count] of counts) assert.equal(count, command.endsWith('list --format=json') ? 2 : 1, command);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('backup retries changed files and includes uploads with a valid database snapshot', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-backup-'));
  const buffer = archiveFixture(root);
  const runCommands = [];
  const ssh = {
    run: command => {
      runCommands.push(command);
      return 'themes\nplugins\nuploads\n';
    },
    readToFile: async (command, path) => {
      runCommands.push(command);
      if (command.includes('tar -czf -')) {
        if (runCommands.filter(item => item.includes('tar -czf -')).length === 1) {
          throw new Error('Command failed: tar: plugins: file changed as we read it');
        }
        writeFileSync(path, buffer);
      } else {
        writeFileSync(path, gzipSync('CREATE TABLE wp_posts (ID bigint);'));
      }
    },
  };
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: '/tmp/wp'}};
  try {
    const result = await backupProject(root, project, ssh);
    assert.equal(result.manifest.files.size, buffer.length);
    assert.equal(runCommands.filter(item => item.includes('tar -czf -')).length, 2);
    assert.ok(runCommands.some(item => item.includes('bash -o pipefail -c') && item.includes('mysqldump --single-transaction')));
    assert.deepEqual(result.manifest.entries, ['themes', 'plugins', 'uploads']);
    if (process.platform !== 'win32') {
      assert.equal(statSync(result.backupDir).mode & 0o777, 0o700);
      assert.equal(statSync(join(result.backupDir, 'database.sql.gz')).mode & 0o777, 0o600);
    }
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('backup rejects corrupt database data and rollback checks both checksums before writing remotely', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-backup-integrity-'));
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: '/tmp/wp'}};
  const archive = archiveFixture(root);
  let remoteWrites = 0;
  const ssh = {
    run: () => 'themes\nplugins\nuploads\n',
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archive : gzipSync('CREATE TABLE wp_posts (ID bigint);')),
    writeFromFile: async () => { remoteWrites += 1; },
    wp: () => '',
  };
  try {
    const result = await backupProject(root, project, ssh);
    writeFileSync(join(result.backupDir, 'wp-content.tar.gz'), 'tampered');
    await assert.rejects(restoreFiles(project, ssh, result.backupDir), /checksum/);
    await assert.rejects(backupProject(root, project, {
      run: ssh.run,
      readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archive : Buffer.from('broken gzip')),
    }), /valid gzip/);
    assert.equal(remoteWrites, 0);
    assert.equal(readFileSync(join(result.backupDir, 'database.sql.gz')).length > 0, true);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('rollback imports the database, replaces uploads and resets local seed/media state', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-rollback-'));
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: '/tmp/wp'}};
  const archive = archiveFixture(root);
  const calls = [];
  const ssh = {
    run: command => {
      calls.push(command);
      if (command.includes('sha256sum')) {
        const manifest = JSON.parse(readFileSync(join(root, '.backups', backupId, 'manifest.json'), 'utf8'));
        return `${manifest.files.sha256}  archive\n${manifest.database.sha256}  database\n`;
      }
      return 'themes\nplugins\nuploads\n';
    },
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archive : gzipSync('CREATE TABLE wp_posts (ID bigint);')),
    writeFromFile: async (command, path) => { calls.push(`upload ${command} ${path}`); },
    wp: args => { calls.push(`wp ${args.join(' ')}`); return '6.8'; },
  };
  let backupId;
  try {
    const backup = await backupProject(root, project, ssh);
    backupId = backup.manifest.id;
    mkdirSync(join(root, 'content'), {recursive: true});
    writeFileSync(join(root, 'content/media-map.json'), '{"new":99}');
    writeFileSync(join(root, '.seed-state.json'), '{"seeded":true}');
    await restoreFiles(project, ssh, backup.backupDir);
    assert.equal(existsSync(join(root, 'content/media-map.json')), false);
    assert.equal(existsSync(join(root, '.seed-state.json')), false);
    assert.ok(calls.some(item => item.includes('mysql --binary-mode')));
    assert.ok(calls.some(item => item.includes('/uploads')));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('failed database import triggers recovery of prior files and database', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-rollback-failure-'));
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: '/tmp/wp'}};
  const archive = archiveFixture(root);
  const calls = [];
  let backupId;
  const ssh = {
    run: command => {
      calls.push(command);
      if (command.includes('sha256sum')) {
        const manifest = JSON.parse(readFileSync(join(root, '.backups', backupId, 'manifest.json'), 'utf8'));
        return `${manifest.files.sha256}  archive\n${manifest.database.sha256}  database\n`;
      }
      if (command.includes('database.sql.gz') && command.includes('mysql --binary-mode')) throw new Error('database import failed');
      return 'themes\nplugins\nuploads\n';
    },
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archive : gzipSync('CREATE TABLE wp_posts (ID bigint);')),
    writeFromFile: async () => {},
    wp: () => '6.8',
  };
  try {
    const backup = await backupProject(root, project, ssh);
    backupId = backup.manifest.id;
    await assert.rejects(restoreFiles(project, ssh, backup.backupDir), /database import failed/);
    assert.ok(calls.some(command => command.includes('was-existing/uploads')));
    assert.ok(calls.some(command => command.includes('original/uploads') && command.includes('rm -rf')));
    assert.ok(calls.some(command => command.includes('current.sql.gz') && command.includes('mysql --binary-mode')));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('rollback still accepts the prior uncompressed complete snapshot', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-rollback-v2-'));
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: '/tmp/wp'}};
  const archive = archiveFixture(root);
  const calls = [];
  let backupId;
  const ssh = {
    run: command => {
      calls.push(command);
      if (command.includes('sha256sum')) {
        const manifest = JSON.parse(readFileSync(join(root, '.backups', backupId, 'manifest.json'), 'utf8'));
        return `${manifest.files.sha256}  archive\n${manifest.database.sha256}  database\n`;
      }
      return 'themes\nplugins\nuploads\n';
    },
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archive : gzipSync('CREATE TABLE wp_posts (ID bigint);')),
    writeFromFile: async () => {},
    wp: () => '6.8',
  };
  try {
    const backup = await backupProject(root, project, ssh);
    backupId = backup.manifest.id;
    const oldArchive = gunzipSync(readFileSync(join(backup.backupDir, 'wp-content.tar.gz')));
    writeFileSync(join(backup.backupDir, 'wp-content.tar'), oldArchive);
    const manifest = {...backup.manifest, version: 2, files: {size: oldArchive.length, sha256: createHash('sha256').update(oldArchive).digest('hex')}};
    writeFileSync(join(backup.backupDir, 'manifest.json'), JSON.stringify(manifest));
    await restoreFiles(project, ssh, backup.backupDir);
    assert.ok(calls.some(command => command.includes('tar -xpf') && command.includes('wp-content.tar')));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

for (const version of [2, 3]) test(`complete snapshot v${version} preserves archived modes under a private staging umask`, async () => {
  const root = mkdtempSync(join(tmpdir(), 'builder-full-restore-modes-'));
  const original = join(root, 'original');
  const live = join(root, 'live/wp-content');
  const backup = join(root, '.backups', 'fixture');
  const project = {domain: 'demo.test', environment: 'test', recoveryPolicy: 'disposable-test', ssh: {wpPath: join(root, 'live')}};
  const modes = {'themes': 0o755, 'themes/demo': 0o755, 'themes/demo/style.css': 0o644,
    'themes/demo/run.sh': 0o750, 'themes/demo/private.txt': 0o600};
  let stage;
  try {
    mkdirSync(join(original, 'themes/demo'), {recursive: true});
    mkdirSync(live, {recursive: true});
    mkdirSync(backup, {recursive: true});
    for (const path of ['style.css', 'run.sh', 'private.txt']) writeFileSync(join(original, 'themes/demo', path), path);
    for (const [path, mode] of Object.entries(modes)) chmodSync(join(original, path), mode);
    const archive = execFileSync('tar', [version === 3 ? '-czf' : '-cf', '-', 'themes'], {cwd: original});
    const database = gzipSync('fixture database');
    const manifest = {id: 'fixture', version, domain: project.domain, entries: ['themes'],
      files: {size: archive.length, sha256: createHash('sha256').update(archive).digest('hex')},
      database: {size: database.length, sha256: createHash('sha256').update(database).digest('hex')},
      localState: {'.seed-state.json': false, '.deploy-state.json': false, 'content/media-map.json': false}};
    writeFileSync(join(backup, version === 3 ? 'wp-content.tar.gz' : 'wp-content.tar'), archive);
    writeFileSync(join(backup, 'database.sql.gz'), database);
    writeFileSync(join(backup, 'manifest.json'), JSON.stringify(manifest));
    const ssh = {
      run: command => {
        if (command.includes('mkdir -p')) stage = command.match(/mkdir -p ([^ ]+)\/restored/)[1];
        // Only database commands are simulated; tar/move/permissions use real files.
        if (command.includes('mysqldump') || command.includes('mysql --binary-mode')) return '';
        return execFileSync('sh', ['-c', `umask 077; ${command}`], {encoding: 'utf8'});
      },
      writeFromFile: async (command, path) => {
        if (process.platform !== 'win32') assert.equal(statSync(stage).mode & 0o777, 0o700);
        execFileSync('sh', ['-c', `umask 077; ${command}`], {input: readFileSync(path)});
        if (process.platform !== 'win32') assert.equal(statSync(command.slice(6)).mode & 0o777, 0o600);
      },
      wp: () => 'fixture',
    };
    await restoreFiles(project, ssh, backup);
    if (process.platform !== 'win32') for (const [path, mode] of Object.entries(modes)) assert.equal(statSync(join(live, path)).mode & 0o777, mode, path);
    assert.equal(readFileSync(join(live, 'themes/demo/style.css'), 'utf8'), 'style.css');
  } finally {
    rmSync(root, {recursive: true, force: true});
    if (stage) rmSync(fromShellPath(stage), {recursive: true, force: true});
  }
});

test('core options respect project timezone and skip the setting when absent', () => {
  const calls = [];
  const ssh = {wp: args => {
    calls.push(args);
    const encoded = args[1].match(/base64_decode\('([A-Za-z0-9+/=]+)'\)/)?.[1];
    return JSON.stringify(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')));
  }};
  const sshProject = timezone => ({title: 'T', description: '', timezone, ssh: {wpPath: '/tmp/wp'}});
  configureWordPress(sshProject('Europe/Berlin'), ssh);
  configureWordPress(sshProject(''), ssh);
  assert.equal(calls.length, 2, 'WordPress configuration should use one remote connection per site');
  assert.ok(calls.every(args => args[0] === 'eval'));
  const settings = calls.map(args => {
    const encoded = args[1].match(/base64_decode\('([A-Za-z0-9+/=]+)'\)/)?.[1];
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  });
  assert.equal(settings[0].timezone_string, 'Europe/Berlin');
  assert.equal(Object.hasOwn(settings[1], 'timezone_string'), false);
  assert.equal(settings[0].default_ping_status, 'closed');
});

test('core configuration flushes the current permalink state rather than a stale request object', async () => {
  let configuration;
  const ssh = {wp: args => {
    configuration = args[1];
    const encoded = configuration.match(/base64_decode\('([A-Za-z0-9+/=]+)'\)/)?.[1];
    return Buffer.from(encoded, 'base64').toString('utf8');
  }};
  configureWordPress({title: 'Rewrite test', permalinkStructure: '/%postname%/', ssh: {wpPath: '/tmp/wp'}}, ssh);
  const {loadNodeRuntime} = await import('@php-wasm/node');
  const {PHP} = await import('@php-wasm/universal');
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    const result = await php.run({code: [
      '<?php',
      'function update_option($key,$value){$GLOBALS["options"][$key]=$value;}',
      'function get_option($key){return $GLOBALS["options"][$key]??false;}',
      // WordPress caches the rewrite structure on the request object independently of options.
      'class RewriteRequest {public string $permalink_structure;function __construct($structure){$this->permalink_structure=$structure;}function set_permalink_structure($structure){update_option("permalink_structure",$structure);$this->permalink_structure=$structure;}}',
      'function flush_rewrite_rules(){$GLOBALS["flushed"][]=$GLOBALS["wp_rewrite"]->permalink_structure;}',
      'function wp_cache_flush(){}function wp_json_encode($value){return json_encode($value);}',
      '$results=[];foreach(["/%year%/%monthnum%/%day%/%postname%/","","/%postname%/"] as $original){',
      '$options=["permalink_structure"=>$original];$wp_rewrite=new RewriteRequest($original);$flushed=[];',
      'for($repeat=0;$repeat<2;$repeat++){ob_start();',
      configuration,
      '$saved=json_decode(ob_get_clean(),true);}',
      '$results[]=["saved"=>$saved["permalink_structure"],"flushed"=>$flushed];}',
      'echo json_encode($results);',
    ].join('\n')});
    assert.equal(result.exitCode, 0, result.errors);
    for (const state of JSON.parse(result.text)) {
      assert.equal(state.saved, '/%postname%/');
      assert.deepEqual(state.flushed, ['/%postname%/', '/%postname%/']);
    }
  } finally {php.exit();}
});

test('theme sync leaves SMTP transport installation to the plugin contract', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-sync-code-'));
  mkdirSync(join(root, 'theme'));
  mkdirSync(join(root, 'plugin'));
  const runCommands = [];
  const ssh = {
    run: command => { runCommands.push(command); },
    rsync: () => {},
    wp: () => '',
  };
  const project = {ssh: {wpPath: '/home/test/site'}, theme: 'test-theme', plugin: 'test-model', paths: {theme: 'theme', plugin: 'plugin'}};
  try {
    await syncCode(root, project, ssh);
    assert.equal(runCommands.some(command => command.includes('starter-smtp.php')), false);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

function mediaReadback(args, attachments, options) {
  assert.equal(args[0], 'eval');
  assert.equal(options.operation, 'read');
  const ids = JSON.parse(args[1].match(/\$ids = json_decode\('([^']+)'/)[1]);
  return JSON.stringify(ids.map(id => ({id, ...(attachments.get(id) ?? {state: 'missing-post', sha256: null})})));
}

function attachment(hash) {
  return {state: 'valid', sha256: createHash('sha256').update(hash).digest('hex')};
}

test('local and remote imports agree on MP4 and preserve real filenames and confirmed mappings', async () => {
  const root = mkdtempSync(join(tmpdir(), 'media-parity-'));
  const project = {slug:'parity', mode:'source', seed:{enabled:true, data:'content/data.json', script:'content/seed.php'},
    media:{sources:[{name:'assets', path:'media'}]}};
  try {
    for (const dir of ['media','content','artifacts']) mkdirSync(join(root,dir));
    const files = ['image.webp','catalogue.pdf','工厂 tour.MP4'];
    for (const name of files) writeFileSync(join(root,'media',name),name);
    writeFileSync(join(root,'media','notes.txt'),'not media');
    mkdirSync(join(root,'media','directory.mp4'));
    writeFileSync(join(root,'content/data.json'),'{}');
    writeFileSync(join(root,'content/seed.php'),'<?php');
    prepareLocalContent(root,project,join(root,'artifacts'));
    const local = JSON.parse(readFileSync(join(root,'artifacts/local-content-input.json'),'utf8')).media;
    const attachments = new Map(), imported = [];
    const ssh = {run:()=>'', rsync:()=>{}, wp:(args,options)=>{
      if (args[0] === 'eval') return mediaReadback(args,attachments,options);
      const name = args[2].slice('/tmp/parity-media/assets/'.length);
      assert.ok(files.includes(name), 'WP-CLI must receive the actual transferred filename');
      const id = 100 + imported.length;
      attachments.set(id,attachment(name));imported.push(name);return String(id);
    }};
    const map = await importMedia(root,project,ssh);
    assert.deepEqual(Object.keys(map).sort(),local.map(row=>row.key).sort());
    assert.deepEqual(imported.sort(),files.sort());
    assert.deepEqual(await importMedia(root,project,ssh),map);
    assert.equal(imported.length,3,'verified video must not be imported again');
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('forced media import retains only destination-verified mappings', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-'));
  mkdirSync(join(root, 'docs/media/products'), {recursive: true});
  mkdirSync(join(root, 'content'), {recursive: true});
  writeFileSync(join(root, 'docs/media/products/a.png'), 'a');
  writeFileSync(join(root, 'docs/media/products/b.png'), 'b');
  writeFileSync(join(root, 'content/media-map.json'), JSON.stringify({a: 5}));
  const imports = [];
  const attachments = new Map([[5, attachment('a')]]);
  const ssh = {
    run: () => '',
    rsync: () => {},
    wp: (args, options) => {
      if (args[0] === 'eval') return mediaReadback(args, attachments, options);
      imports.push(args[2]);
      attachments.set(201, attachment('b'));
      return '201';
    },
  };
  const project = {slug: 'demo', media: {sources: [{name: 'products', path: 'docs/media/products'}]}};
  try {
    const map = await importMedia(root, project, ssh, {force: true});
    assert.deepEqual(imports, ['/tmp/demo-media/products/b.png']);
    assert.deepEqual(map, {a: 5, b: 201});
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('ordinary media import fills an existing empty map and is idempotent', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-empty-'));
  mkdirSync(join(root, 'docs/media/products'), {recursive: true});
  mkdirSync(join(root, 'content'), {recursive: true});
  writeFileSync(join(root, 'docs/media/products/model.webp'), 'image');
  writeFileSync(join(root, 'content/media-map.json'), '{}');
  const imports = [];
  const attachments = new Map();
  const ssh = {run: () => '', rsync: () => {}, wp: (args, options) => {
    if (args[0] === 'eval') return mediaReadback(args, attachments, options);
    imports.push(args); attachments.set(71, attachment('image'));return '71';
  }};
  const project = {slug: 'demo', media: {sources: [{name: 'products', path: 'docs/media/products'}]}};
  try {
    assert.deepEqual(await importMedia(root, project, ssh), {model: 71});
    assert.deepEqual(await importMedia(root, project, ssh), {model: 71});
    assert.equal(imports.length, 1);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('copied media IDs, changed bytes and missing files are repaired without changing other records', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-destination-'));
  mkdirSync(join(root, 'media'));
  mkdirSync(join(root, 'content'));
  const initial = {page: 9, changed: 10, gone: 11, retained: 12};
  for (const key of Object.keys(initial)) writeFileSync(join(root, `media/${key}.png`), key);
  writeFileSync(join(root, 'content/media-map.json'), JSON.stringify(initial));
  const attachments = new Map([[9, {state: 'not-attachment', sha256: null}], [10, attachment('old')],
    [11, {state: 'missing-file', sha256: null}], [12, attachment('retained')]]);
  const before = [...attachments].map(([id, value]) => [id, {...value}]);
  const imports = [], logs = [];
  const ssh = {run: () => '', rsync: () => {}, wp: (args, options) => {
    if (args[0] === 'eval') return mediaReadback(args, attachments, options);
    assert.equal(args[0], 'media');assert.equal(args[1], 'import');
    const key = args[3].slice('--title='.length), id = 100 + imports.length;
    imports.push(key);attachments.set(id, attachment(key));return String(id);
  }};
  const project = {slug: 'destination', media: {sources: [{name: 'products', path: 'media'}]}};
  try {
    const map = await importMedia(root, project, ssh, {logger: message => logs.push(message)});
    assert.deepEqual(map, {page: 102, changed: 100, gone: 101, retained: 12});
    assert.deepEqual(imports, ['changed', 'gone', 'page']);
    assert.deepEqual(before, [...attachments].filter(([id]) => id < 100));
    assert.ok(logs.includes('  ✅ Imported 3 media items; 4 destination mappings verified'));
    assert.deepEqual(await importMedia(root, project, ssh), map);
    assert.equal(imports.length, 3, 'same-target rerun did not duplicate the confirmed attachments');
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('unknown media readback stops before upload and leaves the existing map intact', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-read-failure-'));
  mkdirSync(join(root, 'media'));
  mkdirSync(join(root, 'content'));
  writeFileSync(join(root, 'media/model.png'), 'image');
  const mapPath = join(root, 'content/media-map.json');
  writeFileSync(mapPath, '{"model":9}');
  const project = {slug: 'demo', media: {sources: [{name: 'products', path: 'media'}]}};
  let writes = 0;
  try {
    for (const response of [null, '[]', '[{"id":9,"state":"valid","sha256":"unverified"}]']) {
      const ssh = {run: () => writes++, rsync: () => writes++, wp: (args, options) => {
        assert.equal(args[0], 'eval');assert.equal(options.operation, 'read');
        if (response === null) throw new Error('SSH read unavailable');
        return response;
      }};
      await assert.rejects(importMedia(root, project, ssh), /read unavailable|media readback/);
      assert.equal(readFileSync(mapPath, 'utf8'), '{"model":9}');
    }
    assert.equal(writes, 0);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('confirmed uploads survive a later unknown write without automatic replay', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-partial-'));
  mkdirSync(join(root, 'media'));
  mkdirSync(join(root, 'content'));
  writeFileSync(join(root, 'media/a.png'), 'a');writeFileSync(join(root, 'media/b.png'), 'b');
  const attachments = new Map();
  const imports = [];
  const ssh = {run: () => '', rsync: () => {}, wp: (args, options) => {
    if (args[0] === 'eval') return mediaReadback(args, attachments, options);
    const key = args[3].slice('--title='.length);imports.push(key);
    if (key === 'b') throw new Error('Remote write outcome is unknown');
    attachments.set(71, attachment('a'));return '71';
  }};
  try {
    await assert.rejects(importMedia(root, {slug: 'demo', media: {sources: [{name: 'products', path: 'media'}]}}, ssh), /outcome is unknown/);
    assert.deepEqual(imports, ['a', 'b']);
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'content/media-map.json'), 'utf8')), {a: 71});
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('seed blocks invalid destination media before any staging or content write', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-seed-media-'));
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'content'));
  writeFileSync(join(root, 'scripts/seed.php'), '<?php');
  writeFileSync(join(root, 'content/site-data.json'), '{}');
  writeFileSync(join(root, 'content/media-map.json'), '{"image":9}');
  let writes = 0;
  const attachments = new Map([[9, {state: 'not-attachment', sha256: null}]]);
  const ssh = {run: () => writes++, wp: (args, options) => mediaReadback(args, attachments, options)};
  const project = {slug: 'demo', seed: {enabled: true, script: 'scripts/seed.php', data: 'content/site-data.json'}};
  try {
    await assert.rejects(seedContent(root, project, ssh), /invalid on the destination: not-attachment/);
    assert.equal(writes, 0);assert.equal(existsSync(join(root, '.seed-state.json')), false);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('an invalid mapping without its source file requires reconciliation before any import', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-orphan-map-'));
  mkdirSync(join(root, 'content'));
  writeFileSync(join(root, 'content/media-map.json'), '{"orphan":9}');
  const ssh = {run: () => assert.fail('unexpected write'), wp: (args, options) => mediaReadback(args, new Map(), options)};
  try {
    await assert.rejects(importMedia(root, {slug: 'demo'}, ssh), /Restore its source file or review and remove this mapping/);
    assert.equal(readFileSync(join(root, 'content/media-map.json'), 'utf8'), '{"orphan":9}');
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('newly imported IDs must pass readback before entering the map', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-new-readback-'));
  mkdirSync(join(root, 'media'));
  writeFileSync(join(root, 'media/model.png'), 'image');
  const ssh = {run: () => '', rsync: () => {}, wp: (args, options) => args[0] === 'eval'
    ? mediaReadback(args, new Map([[71, attachment('wrong bytes')]]), options) : '71'};
  try {
    await assert.rejects(importMedia(root, {slug: 'demo', media: {sources: [{name: 'products', path: 'media'}]}}, ssh), /Imported attachment 71.*failed readback/);
    assert.equal(existsSync(join(root, 'content/media-map.json')), false);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('a read failure after import retains the known attachment ID in the error and never replays', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-media-after-import-'));
  mkdirSync(join(root, 'media'));
  writeFileSync(join(root, 'media/model.png'), 'image');
  let imports = 0;
  const ssh = {run: () => '', rsync: () => {}, wp: args => {
    if (args[0] === 'eval') throw new Error('SSH read unavailable');
    imports++;return '71';
  }};
  try {
    await assert.rejects(importMedia(root, {slug: 'demo', media: {sources: [{name: 'products', path: 'media'}]}}, ssh), error =>
      /returned attachment 71, but readback failed.*Inspect this attachment/.test(error.message)
      && error.cause.message === 'SSH read unavailable');
    assert.equal(imports, 1);
    assert.equal(existsSync(join(root, 'content/media-map.json')), false);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('builder core installer backs up, syncs plugin and verifies CPT', async () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-builder-core-'));
  const sourceDir = join(root, 'source/wordpress-builder-core');
  mkdirSync(sourceDir, {recursive: true});
  writeFileSync(join(sourceDir, 'wordpress-builder-core.php'), '<?php /* plugin */');
  const pluginCalls = [];
  const runCommands = [];
  const rsyncCommands = [];
  const ssh = {
    run: command => {
      runCommands.push(command);
      return 'themes\nplugins\n';
    },
    readToFile: async (command, path) => writeFileSync(path, command.includes('tar -czf -') ? archiveFixture(root) : gzipSync('CREATE TABLE wp_posts (ID bigint);')),
    rsync: (local, remote, options = {}) => {
      rsyncCommands.push({local, remote, delete: Boolean(options.delete)});
    },
    wp: args => {
      pluginCalls.push(args);
      const text = args.join(' ');
      if (text.includes('plugin list')) {
        return JSON.stringify([{name: 'jetpack', status: 'active'}]);
      }
      if (text.includes('post-type list')) {
        return JSON.stringify([{name: 'builder_project'}, {name: 'builder_service'}]);
      }
      return '';
    },
  };
  const project = {
    domain: 'demo.test',
    mode: 'external',
    ssh: {wpPath: '/home/u_test/site'},
  };
  try {
    const result = await installBuilderCore(root, project, ssh, {
      sourceDir,
      backup: true,
      withAcf: true,
      logger: () => {},
    });
    assert.equal(result.pass, true);
    assert.equal(result.acfInstalled, true);
    assert.ok(result.backup?.id);
    assert.equal(rsyncCommands[0].remote, '/home/u_test/site/wp-content/plugins/wordpress-builder-core');
    assert.equal(rsyncCommands[0].delete, true);
    assert.ok(pluginCalls.some(args => args.join(' ').includes('plugin install advanced-custom-fields --activate')));
    assert.ok(pluginCalls.some(args => args.join(' ').includes('plugin activate wordpress-builder-core')));
    assert.ok(!pluginCalls.some(args => args.length > 2 && args[2] === 'builder_project'));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});


test('scoped code recovery restores real theme files including deletion without changing plugin/uploads/database', async () => {
  const root = mkdtempSync(join(tmpdir(), 'builder-code-recovery-'));
  const original = join(root, 'original');
  const live = join(root, 'live/wp-content');
  const project = {domain: 'demo.test', theme: 'demo-theme', plugin: 'demo-model',
    paths: {theme: 'source/theme', plugin: 'source/plugin'}, ssh: {wpPath: join(root, 'live')}};
  const calls = [];
  let stage;
  try {
    for (const directory of ['themes/demo-theme','plugins/demo-model','uploads']) mkdirSync(join(original,directory),{recursive:true});
    mkdirSync(join(root,'source/theme'),{recursive:true});
    mkdirSync(join(root,'source/plugin'),{recursive:true});
    writeFileSync(join(original,'themes/demo-theme/style.css'),'original theme');
    mkdirSync(join(original,'themes/demo-theme/assets'));
    writeFileSync(join(original,'themes/demo-theme/assets/public.css'),'public asset');
    writeFileSync(join(original,'themes/demo-theme/private.txt'),'private fixture');
    writeFileSync(join(original,'themes/demo-theme/run.sh'),'#!/bin/sh\n');
    const modes = {'themes/demo-theme': 0o755, 'themes/demo-theme/assets': 0o755,
      'themes/demo-theme/style.css': 0o644, 'themes/demo-theme/assets/public.css': 0o644,
      'themes/demo-theme/private.txt': 0o600, 'themes/demo-theme/run.sh': 0o750};
    for (const [path, mode] of Object.entries(modes)) chmodSync(join(original,path),mode);
    writeFileSync(join(original,'plugins/demo-model/model.php'),'original plugin');
    writeFileSync(join(original,'uploads/image.jpg'),'original media');
    // A dependency-heavy wp-content archive can have >1MiB of member names even
    // when the code directories to recover are tiny. Repeated synthetic members
    // exercise real tar output without creating thousands of filesystem files.
    const unrelated = 'plugins/unselected-' + 'x'.repeat(180) + '.txt';
    writeFileSync(join(original,unrelated),'unselected dependency');
    mkdirSync(live,{recursive:true});
    execFileSync('cp',['-R',original+'/.',live]);
    writeFileSync(join(live,'themes/demo-theme/style.css'),'bad theme');
    writeFileSync(join(live,'themes/demo-theme/new.php'),'delete this on recovery');
    writeFileSync(join(live,'plugins/demo-model/model.php'),'new plugin remains');
    writeFileSync(join(root,'database.sql'),'current database remains');
    const members = join(root,'members.txt');
    writeFileSync(members,['themes','plugins','uploads',...Array(7000).fill(unrelated)].join('\n')+'\n');
    const archive = execFileSync('tar',['-czf','-','--files-from',members],{cwd:original});
    writeFileSync(join(root,'wp-content.tar.gz'),archive);
    const listing = execFileSync('tar',['-tzf','wp-content.tar.gz'],{cwd:root,maxBuffer:4*1024*1024});
    assert.ok(listing.length > 1024*1024, 'fixture must exceed the old tar-list buffer');
    writeFileSync(join(root,'manifest.json'),JSON.stringify({version:3,domain:project.domain,files:{size:archive.length,sha256:createHash('sha256').update(archive).digest('hex')}}));
    const counts = new Map();
    const transport = createSSH({...project, ssh: {...project.ssh, host: 'test.invalid', user: 'test', port: 22, keyPath: '/unused'}}, {execFile: (_file, args) => {
      const command = args.at(-1); counts.set(command, (counts.get(command) ?? 0) + 1);
      calls.push(command);
      if(command.includes('mkdir -p')) stage=command.match(/mkdir -p ([^ ]+)\/restored/)[1];
      if(command.startsWith('sha256sum ')) {
        if (counts.get(command) === 1) {const error = new Error('Connection closed'); error.status = 255; throw error;}
        return createHash('sha256').update(readFileSync(fromShellPath(command.slice(10)))).digest('hex')+'  archive';
      }
      // Windows hosts have no rsync. Emulate `rsync -a --delete -- SRC/ DST/`
      // with the local filesystem so the restore (including removal of stray
      // live files) stays fully exercised. Production commands are unchanged:
      // real deployment targets are Linux hosts with rsync installed.
      if(command.startsWith('rsync ')) {
        const operands = command.match(/^rsync\s+-a\s+--delete\s+--\s+(.+)$/)[1];
        const parts = operands.match(/^('(?:[^']|'\\'')*'|\S+)\s+('(?:[^']|'\\'')*'|\S+)\s*$/);
        assert.ok(parts, `unexpected rsync command: ${command}`);
        const unquote = value => value.startsWith("'") ? value.slice(1, -1).replaceAll("'\\''", "'") : value;
        const source = fromShellPath(unquote(parts[1]).replace(/\/+$/, ''));
        const destination = unquote(parts[2]).replace(/\/+$/, '');
        rmSync(destination, {recursive: true, force: true});
        cpSync(source, destination, {recursive: true});
        return '';
      }
      // Remote maintenance commands inherit the guard's restrictive umask.
      return execFileSync('sh',['-c',`umask 077; ${command}`],{encoding:'utf8'});
    }});
    const ssh = {run: (command, options) => transport.run(command, {...options, delayMs: 0}),
      writeFromFile:async(command,path)=>{
        if (process.platform !== 'win32') assert.equal(statSync(stage).mode & 0o777,0o700,'staging stays private');
        execFileSync('sh',['-c',`umask 077; ${command}`],{input:readFileSync(path)});
        if (process.platform !== 'win32') assert.equal(statSync(command.slice(6)).mode & 0o777,0o600,'uploaded archive stays private');
      }};
    await restoreCode(root,project,ssh,root,'theme');
    assert.equal(readFileSync(join(live,'themes/demo-theme/style.css'),'utf8'),'original theme');
    if (process.platform !== 'win32') for (const [path, mode] of Object.entries(modes)) assert.equal(statSync(join(live,path)).mode & 0o777,mode,`archived mode: ${path}`);
    assert.equal(existsSync(join(live,'themes/demo-theme/new.php')),false);
    assert.equal(readFileSync(join(live,'plugins/demo-model/model.php'),'utf8'),'new plugin remains');
    assert.equal(readFileSync(join(root,'database.sql'),'utf8'),'current database remains');
    assert.equal(readFileSync(join(live,'uploads/image.jpg'),'utf8'),'original media');
    assert.equal(readFileSync(join(live,unrelated),'utf8'),'unselected dependency');
    assert.ok(!calls.some(command=>command.includes('mysql')||command.includes('wp db')));
    for (const [command, count] of counts) assert.equal(count, command.startsWith('sha256sum ') ? 2 : 1, command);
    await recoverDeployment(root,project,ssh,root);
    assert.equal(readFileSync(join(live,'plugins/demo-model/model.php'),'utf8'),'original plugin');
    assert.equal(readFileSync(join(root,'database.sql'),'utf8'),'current database remains');
    assert.equal(readFileSync(join(live,'uploads/image.jpg'),'utf8'),'original media');
    assert.ok(!calls.some(command=>command.includes('mysql')||command.includes('wp db')));
    writeFileSync(join(root,'wp-content.tar.gz'),'corrupted');
    const before=calls.length;
    await assert.rejects(restoreCode(root,project,ssh,root,'theme'),/checksum mismatch/);
    assert.equal(calls.length,before);
  } finally {rmSync(root,{recursive:true,force:true});if(stage)rmSync(stage,{recursive:true,force:true});}
});

test('code archive inspection rejects missing targets, bad archives and unsafe members before remote writes', async () => {
  for (const scenario of ['missing target', 'bad archive', 'unsafe member']) {
    const root = mkdtempSync(join(tmpdir(),'code-archive-guard-'));
    try {
      const project = {domain:'demo.test',theme:'demo-theme',paths:{theme:'source/theme'},ssh:{wpPath:'/unused'}};
      mkdirSync(join(root,'source/theme'),{recursive:true});
      let archive = archiveFixture(root);
      if (scenario === 'bad archive') archive = Buffer.from('not a tar archive');
      if (scenario === 'unsafe member') {
        const tar = gunzipSync(archive);
        tar.fill(0,0,100);tar.write('../escape',0);
        tar.fill(32,148,156);
        const checksum = [...tar.subarray(0,512)].reduce((sum,byte)=>sum+byte,0);
        tar.write(checksum.toString(8).padStart(6,'0')+'\0 ',148);
        archive = gzipSync(tar);
      }
      writeFileSync(join(root,'wp-content.tar.gz'),archive);
      writeFileSync(join(root,'manifest.json'),JSON.stringify({version:3,domain:project.domain,files:{size:archive.length,sha256:createHash('sha256').update(archive).digest('hex')}}));
      let writes = 0;
      const ssh = {run:()=>{writes++;},writeFromFile:async()=>{writes++;}};
      const expected = scenario === 'missing target' ? /Code backup is missing/ : scenario === 'bad archive' ? /tar inspection failed/ : /Unsafe code backup member/;
      await assert.rejects(restoreCode(root,project,ssh,root,'theme'),expected);
      assert.equal(writes,0,scenario);
    } finally {rmSync(root,{recursive:true,force:true});}
  }
});

 test('production database rollback is blocked before reading backups or touching SSH', async () => {
  let touched = false;
  await assert.rejects(restoreFiles({domain: 'demo.test'}, {run: () => {touched = true;}}, '/missing'), /production inquiries/);
  assert.equal(touched, false);
});


test('seed staging honors configured script/data paths including spaces and canonical root filenames', async () => {
  for (const paths of [['imports/client loader.php','catalog/client content.json'], ['seed.php','site-data.json']]) {
    const root = mkdtempSync(join(tmpdir(),'seed-custom-paths-'));
    try {
      for (const dir of ['imports','catalog','content']) mkdirSync(join(root,dir));
      writeFileSync(join(root,paths[0]),'<?php');
      writeFileSync(join(root,paths[1]),'{}');
      writeFileSync(join(root,'content/media-map.json'),'{}');
      const calls=[];let archive=[];
      const ssh={run:(command,options)=>{
        calls.push(command);
        if (command.startsWith('tar -xf')) archive=execFileSync('tar',['-tf','-'],{input:options.input,encoding:'utf8'}).trim().split('\n');
        return '';
      },wp:args=>args[0]==='eval-file'?'{}':''};
      await seedContent(root,{slug:'custom-seed-test',seed:{enabled:true,script:paths[0],data:paths[1]}},ssh);
      assert.deepEqual(archive,[...paths,'content/media-map.json']);
      const moves=calls.filter(command=>command.startsWith('mv ')).join(' ');
      assert.ok(!moves.includes('/scripts/seed.php'));
      if(paths[0].includes('/')) assert.ok(moves.includes(paths[0])&&moves.includes(paths[1]));
      else assert.ok(!moves.includes("/seed.php"),'already canonical names must not move onto themselves');
      assert.equal(existsSync(join(root,'.seed-state.json')),true);
    } finally {rmSync(root,{recursive:true,force:true});}
  }
});
