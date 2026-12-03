import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {seedContent} from '../../harness/lib/ops.mjs';
import {createSSH} from '../../harness/lib/ssh.mjs';

function fixture(scenario) {
  const root = mkdtempSync(join(tmpdir(), 'seed diagnostics '));
  mkdirSync(join(root, 'custom inputs'));
  mkdirSync(join(root, 'content'));
  writeFileSync(join(root, 'custom inputs/import.php'), '<?php // custom silent importer\n');
  writeFileSync(join(root, 'custom inputs/site data.json'), '{"private":"input"}\n');
  writeFileSync(join(root, 'content/media-map.json'), '{}\n');
  const script = join(root, 'remote-process.cjs');
  // Keep error text out of the command line: classification must use actual stderr.
  writeFileSync(script, `const [scenario, command] = process.argv.slice(2);
    if (command.includes('eval-file')) {
      if (scenario === 'signal') process.kill(process.pid, 'SIGTERM');
      const failure = {nonzero: [13, 'IMPORT_REJECTED'], auth: [255, 'Permission denied (publickey).'], connection: [255, 'Connection closed by remote host']}[scenario];
      if (failure) { process.stdout.write('BEFORE\\n'); process.stderr.write(failure[1]); process.exit(failure[0]); }
    }
    if ((scenario === 'cache' && command.endsWith('cache flush')) || (scenario === 'rewrite' && command.endsWith('rewrite flush'))) {
      process.stderr.write('FOLLOWUP_FAILED'); process.exit(9);
    }
  `);
  const calls = [], logs = [];
  let sentArchive, transportError;
  const project = {slug: 'diagnostic-demo', domain: 'test.invalid', seed: {enabled: true, script: 'custom inputs/import.php', data: 'custom inputs/site data.json'},
    ssh: {host: 'test.invalid', user: 'fixture', port: 22, keyPath: '/unused', wpPath: '/public_html'}};
  const ssh = createSSH(project, {execFile: (_file, args, options) => {
    const command = args.at(-1);
    calls.push(command);
    if (options.input) sentArchive = options.input;
    try {return execFileSync(process.execPath, [script, scenario, command], options);}
    catch (error) {transportError = error; throw error;}
  }});
  const receipt = () => {
    const directory = join(root, '.wordpress-builder/private/seed-runs');
    const run = join(directory, readdirSync(directory)[0]);
    return {run, value: JSON.parse(readFileSync(join(run, 'execution.json'), 'utf8'))};
  };
  return {root, project, ssh, calls, logs, receipt, archive: () => sentArchive, error: () => transportError,
    close: () => rmSync(root, {recursive: true, force: true})};
}

test('silent custom seed keeps its contract and a private exact transmitted input archive', async () => {
  const f = fixture('silent');
  try {
    await seedContent(f.root, f.project, f.ssh, line => f.logs.push(line));
    const {run, value} = f.receipt();
    const archive = readFileSync(join(run, 'inputs.tar'));
    assert.deepEqual(archive, f.archive());
    assert.equal(value.inputSha256, createHash('sha256').update(archive).digest('hex'));
    assert.equal(execFileSync('tar', ['-xOf', 'inputs.tar', 'custom inputs/site data.json'], {cwd: run, encoding: 'utf8'}), '{"private":"input"}\n');
    assert.equal(value.status, 'commands-completed');
    assert.equal(value.seed.exitCode, 0);
    assert.equal(value.seed.stdout, '');
    assert.equal(value.seed.stderr, null);
    assert.equal(value.seed.stderrCaptured, false);
    assert.equal(value.businessAcceptance, 'not-tested');
    if (process.platform !== 'win32') {
      assert.equal(statSync(run).mode & 0o777, 0o700);
      for (const file of ['inputs.tar', 'execution.json']) assert.equal(statSync(join(run, file)).mode & 0o777, 0o600);
    }
    assert.ok(existsSync(join(f.root, '.seed-state.json')));
    assert.ok(f.logs.some(line => line.includes('Content seed complete')));
    assert.ok(!f.logs.join('\n').includes('"private":"input"'));
    execFileSync('git', ['init', '-q', f.root]);
    writeFileSync(join(f.root, '.gitignore'), readFileSync(new URL('../../examples/classic-b2b-starter/.gitignore', import.meta.url)));
    // `-z` requires `--stdin` on current git; feeding a NUL-terminated path keeps
    // NUL-delimited output (no C-style quoting) so Windows paths compare exactly.
    assert.equal(execFileSync('git', ['-C', f.root, 'check-ignore', '-z', '--stdin'],
      {input: Buffer.from(`${join(run, 'inputs.tar')}\0`)}).toString().replace(/\0$/, ''), join(run, 'inputs.tar'));
  } finally {f.close();}
});

for (const scenario of ['nonzero', 'auth', 'connection', 'signal', 'cache', 'rewrite']) {
  test(`seed diagnostics preserve ${scenario} failure, one attempt and the actual failed phase`, async () => {
    const f = fixture(scenario);
    try {
      let caught;
      await assert.rejects(seedContent(f.root, f.project, f.ssh, line => f.logs.push(line)), error => {caught = error; return true;});
      const {value} = f.receipt();
      assert.equal(f.calls.filter(command => command.includes('eval-file')).length, 1);
      assert.equal(caught.outcomeUnknown === true, scenario === 'connection');
      assert.equal(scenario === 'connection' ? caught.cause : caught, f.error());
      assert.equal(value.error.outcomeUnknown, scenario === 'connection');
      assert.equal(value.phase, ['cache', 'rewrite'].includes(scenario) ? scenario : 'seed');
      const processError = value.error.cause ?? value.error;
      assert.equal(processError.status, f.error().status);
      assert.equal(processError.signal, f.error().signal);
      assert.equal(processError.stderr, f.error().stderr?.toString() ?? null);
      if (['cache', 'rewrite'].includes(scenario)) assert.equal(value.seed.exitCode, 0);
      assert.ok(!existsSync(join(f.root, '.seed-state.json')));
      assert.ok(!f.logs.some(line => line.includes('Content seed complete')));
    } finally {f.close();}
  });
}

test('a failed diagnostic write cannot replace the original import error', async () => {
  const f = fixture('nonzero');
  try {
    const original = f.ssh.wp;
    f.ssh.wp = (args, options) => {
      if (args[0] === 'eval-file') {
        const {run} = f.receipt();
        rmSync(join(run, 'execution.json'));
        mkdirSync(join(run, 'execution.json'));
      }
      return original(args, options);
    };
    await assert.rejects(seedContent(f.root, f.project, f.ssh, line => f.logs.push(line)), error => error === f.error());
    assert.ok(f.logs.some(line => line.includes('Could not update private seed diagnostics')));
    assert.equal(f.calls.filter(command => command.includes('eval-file')).length, 1);
    assert.ok(!existsSync(join(f.root, '.seed-state.json')));
  } finally {f.close();}
});

test('a diagnostic update failure cannot turn completed writes into a failed import', async () => {
  const f = fixture('silent');
  try {
    const original = f.ssh.wp;
    f.ssh.wp = (args, options) => {
      if (args[0] === 'cache') {
        const {run} = f.receipt();
        rmSync(join(run, 'execution.json'));
        mkdirSync(join(run, 'execution.json'));
      }
      return original(args, options);
    };
    await seedContent(f.root, f.project, f.ssh, line => f.logs.push(line));
    assert.ok(existsSync(join(f.root, '.seed-state.json')));
    assert.ok(f.logs.some(line => line.includes('Could not update private seed diagnostics')));
    assert.ok(f.logs.some(line => line.includes('Content seed complete')));
    assert.equal(f.calls.filter(command => command.includes('eval-file')).length, 1);
  } finally {f.close();}
});

test('initial local diagnostic storage failure stops before remote writes', async () => {
  const f = fixture('silent');
  try {
    writeFileSync(join(f.root, '.wordpress-builder'), 'not a directory');
    await assert.rejects(seedContent(f.root, f.project, f.ssh), error => ['ENOTDIR', 'ENOENT'].includes(error.code));
    assert.equal(f.calls.length, 0);
    assert.ok(!existsSync(join(f.root, '.seed-state.json')));
  } finally {f.close();}
});
