import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, realpathSync, writeFileSync, rmSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';

// Run the real CLI entrypoints with an isolated SSH transport. Reading stdout
// through a pipe reproduces the lost buffered output seen by CLI callers.
async function capture(entrypoint, root, args, payload, fail = false, {hostinger = false, debug = false, cwd} = {}) {
  const path = join(root, 'payload.json');
  writeFileSync(path, payload);
  const preload = join(root, 'fake-ssh.mjs');
  writeFileSync(preload, `
    import childProcess from 'node:child_process';
    import {syncBuiltinESMExports} from 'node:module';
    import {readFileSync} from 'node:fs';
    const execFileSync = childProcess.execFileSync;
    childProcess.execFileSync = (file, args) => {
      const output = readFileSync(process.env.CLI_OUTPUT_FIXTURE, 'utf8');
      if (process.env.CLI_OUTPUT_HOSTINGER === '1') {
        if (file !== 'hostinger') throw new Error('Unexpected command: ' + file);
        const stage = args.slice(0, 3).join(' ');
        if (stage === 'hosting websites list') return JSON.stringify({data: [{domain: 'fixture.invalid', username: 'fixture', order_id: 42}], meta: {current_page: 1, per_page: 100, total: 1}});
        if (stage === 'wordpress installations list') return '[]';
        if (stage !== 'wordpress installations install') throw new Error('Unexpected Hostinger operation');
        if (process.env.CLI_OUTPUT_FAIL === '1') return execFileSync(process.execPath,
          ['-e', 'process.stderr.write(process.argv[1]); process.exit(17);', '--', output], {encoding: 'utf8', stdio: 'pipe'});
        return output;
      }
      if (file !== 'ssh') throw new Error('Unexpected command: ' + file);
      if (process.env.CLI_OUTPUT_FAIL === '1') throw new Error(output);
      return output;
    };
    syncBuiltinESMExports();
  `);
  const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, resolve(entrypoint), '--project', root, ...args], {
    cwd,
    env: {...process.env, CLI_OUTPUT_FIXTURE: path, CLI_OUTPUT_FAIL: fail ? '1' : '0', CLI_OUTPUT_HOSTINGER: hostinger ? '1' : '0',
      ...(hostinger ? {WP_ADMIN_PASSWORD: payload, HARNESS_DEBUG: debug ? '1' : ''} : {}),
      ...(cwd ? {WORDPRESS_PROJECTS_ROOT: undefined} : {})},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stdout = [], stderr = [];
  child.stdout.on('data', chunk => stdout.push(chunk));
  child.stderr.on('data', chunk => stderr.push(chunk));
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  return {code, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8')};
}

function project(extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'builder-cli-output-'));
  writeFileSync(join(root, 'project.json'), JSON.stringify({
    title: 'Output test', domain: 'fixture.invalid', theme: 'test-theme', plugin: 'test-model',
    ssh: {host: 'fixture.invalid', user: 'fixture', port: '22', keyPath: '/unused', wpPath: '/unused'},
    ...extra,
  }));
  return root;
}

for (const entrypoint of ['MJ-WP-builder.mjs', 'harness/cli.mjs', 'harness.mjs']) {
  test(`${entrypoint} preserves large structured WP output through a pipe`, async () => {
    const root = project();
    const value = {text: '完整字段 🛠 '.repeat(65536), tail: 'snapshot-complete'};
    const payload = JSON.stringify(value);
    try {
      const result = await capture(entrypoint, root, ['wp', 'post', 'list', '--format=json'], payload);
      assert.equal(result.code, 0);
      assert.equal(result.stderr, '');
      assert.equal(Buffer.byteLength(result.stdout), Buffer.byteLength(payload) + 1);
      assert.deepEqual(JSON.parse(result.stdout), value);
    } finally {rmSync(root, {recursive: true, force: true});}
  });

  test(`${entrypoint} preserves large error diagnostics and nonzero exit status`, async () => {
    const root = project();
    const message = 'fixture-failure '.repeat(65536) + 'error-complete';
    try {
      const result = await capture(entrypoint, root, ['wp', 'post', 'list'], message, true);
      assert.equal(result.code, 1);
      assert.equal(result.stdout, '');
      const expected = `FAIL ${message}\n`;
      assert.equal(Buffer.byteLength(result.stderr), Buffer.byteLength(expected));
      assert.equal(createHash('sha256').update(result.stderr).digest('hex'), createHash('sha256').update(expected).digest('hex'));
    } finally {rmSync(root, {recursive: true, force: true});}
  });
}

test('compatibility module exports main without running a command on import', async () => {
  const url = pathToFileURL(resolve('harness.mjs')).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `import {main} from ${JSON.stringify(url)}; console.log(typeof main);`], {stdio: ['ignore', 'pipe', 'pipe']});
  const stdout = [], stderr = [];
  child.stdout.on('data', chunk => stdout.push(chunk));
  child.stderr.on('data', chunk => stderr.push(chunk));
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  assert.equal(code, 0);
  assert.equal(Buffer.concat(stdout).toString('utf8'), 'function\n');
  assert.equal(Buffer.concat(stderr).toString('utf8'), '');
});

test('WP-CLI action help keeps its remote argument passthrough', async () => {
  const root = project();
  try {
    const result = await capture('MJ-WP-builder.mjs', root, ['wp', 'post', 'list', '--help'], 'WordPress command help fixture');
    assert.equal(result.code, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, 'WordPress command help fixture\n');
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('Hostinger process and JSON failures omit credentials in normal, debug and JSON CLI output', async () => {
  for (const fail of [true, false]) {
    for (const format of ['normal', 'debug', 'json']) {
      const root = project({hostinger: {user: 'fixture', order: 42}, seo: {initialIndexing: 'noindex'}});
      const secret = 'SYNTHETIC_CLI_PASSWORD';
      try {
        const args = ['provision', '--no-deploy', ...(format === 'json' ? ['--json'] : [])];
        const result = await capture('MJ-WP-builder.mjs', root, args, secret, fail, {hostinger: true, debug: format === 'debug'});
        assert.equal(result.code, 1);
        assert.match(result.stderr, /FAIL Hostinger wordpress installations install failed/);
        assert.doesNotMatch(result.stdout + result.stderr, /SYNTHETIC|--credentials/);
        if (fail) assert.match(result.stderr, /process, exit 17/);
        else assert.match(result.stderr, /operation/);
      } finally {rmSync(root, {recursive: true, force: true});}
    }
  }
});

test('audit-fields emits complete JSON and explicit text truncation without saved values', async () => {
  const root = project();
  const fields = Array.from({length: 25}, (_, i) => ({name: `old_${i}`, type: 'text'}));
  const values = Object.fromEntries(fields.map(field => [field.name, 'PRIVATE_VALUE']));
  const payload = JSON.stringify({groups: [{key: 'inactive', active: false, fields}], posts: {page: [{slug: 'home', groups: [], values}]}});
  try {
    const json = await capture('MJ-WP-builder.mjs', root, ['audit-fields', '--json'], payload);
    assert.equal(json.code, 0, json.stderr);
    const report = JSON.parse(json.stdout);
    assert.equal(report.checked, 25);
    assert.equal(report.warnings.length, 25);
    assert.doesNotMatch(json.stdout, /PRIVATE_VALUE/);
    const text = await capture('MJ-WP-builder.mjs', root, ['audit-fields'], payload);
    assert.equal(text.code, 0);
    assert.match(text.stdout, /20\/25 warnings.*--json/);
    const failed = await capture('MJ-WP-builder.mjs', root, ['--json', 'audit-fields'], JSON.stringify({posts: {page: [{slug: 'home', values: {unknown: 'PRIVATE_VALUE'}}]}}));
    assert.equal(failed.code, 1);
    assert.equal(JSON.parse(failed.stdout).problems.length, 1);
    assert.doesNotMatch(failed.stdout, /PRIVATE_VALUE/);
  } finally {rmSync(root, {recursive: true, force: true});}
});

test('sites status local works through the CLI without an account or external command', async () => {
  const root = project({domain: ''});
  try {
    for (const args of [
      ['sites', 'status', '--local', '--root', root, '--json'],
      ['sites', 'status', '--local', '--projects-root', root, '--json'],
      ['sites', 'status', '--local', '--json'],
    ]) {
      // The transport throws on every external invocation; no SSH/account work is allowed.
      const result = await capture('MJ-WP-builder.mjs', root, args, 'external call forbidden', true, {cwd: root});
      assert.equal(result.code, 0, result.stderr);
      const report = JSON.parse(result.stdout);
      assert.equal(report.remoteInventory, 'not-requested');
      assert.equal(report.projects.length, 1);
      assert.equal(realpathSync(report.projects[0].projectRoot), realpathSync(root));
      assert.equal(report.projects[0].domain, '');
      assert.equal(report.websites, undefined);
      assert.equal(report.localOnlyProjects, undefined);
    }
    const bad = await capture('MJ-WP-builder.mjs', root, ['sites', 'status', '--local', '--root', '--json'], '', true);
    assert.equal(bad.code, 1);
    assert.match(bad.stderr, /requires a directory/);
    const wrong = await capture('MJ-WP-builder.mjs', root, ['sites', 'list', '--local'], '', true);
    assert.equal(wrong.code, 1);
    assert.match(wrong.stderr, /only by sites status/);
  } finally {rmSync(root, {recursive: true, force: true});}
});
