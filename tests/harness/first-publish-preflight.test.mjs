import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {main} from '../../harness/cli.mjs';

function fixture(t, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'first-publish-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  mkdirSync(join(root, 'theme')); mkdirSync(join(root, 'plugin'));
  writeFileSync(join(root, 'theme/style.css'), '/* Theme Name: Preflight fixture */');
  writeFileSync(join(root, 'theme/index.php'), '<h1>Preflight fixture</h1><?php echo ""; ?><h3>Equipment</h3>');
  writeFileSync(join(root, 'plugin/fixture.php'), '<?php /* Plugin Name: Preflight fixture */');
  const project = {title: 'Preflight fixture', domain: '', theme: 'fixture', plugin: 'fixture',
    contentMarkers: ['Preflight fixture'], requiredPlugins: [],
    paths: {theme: 'theme', plugin: 'plugin', content: 'content'},
    ssh: {host: 'fixture.invalid', user: 'fixture', port: '22', keyPath: '/unused', wpPath: '/unused'}, ...extra};
  writeFileSync(join(root, 'project.json'), JSON.stringify(project));
  const calls = [];
  const dependencies = {
    createSSH: () => ({run: () => {calls.push('ssh'); throw new Error('Unexpected SSH call');},
      wp: () => {calls.push('wp'); throw new Error('Unexpected WP call');}}),
    provisionHostinger: async () => {calls.push('provision'); throw new Error('PROVIDER_BOUNDARY');},
  };
  async function run(args) {
    const output = [], errors = [];
    const code = await main(['--project', root, ...args], line => output.push(line), line => errors.push(line), dependencies);
    return {code, output: output.join('\n'), errors: errors.join('\n')};
  }
  return {root, project, calls, dependencies, run};
}

async function preview(t) {
  const state = {html: '<h1>Preflight fixture</h1><h2>Equipment</h2>', status: 200, requests: []};
  const server = createServer((req, res) => {
    state.requests.push(req.url);
    if (req.url === '/old/') {res.writeHead(301, {Location: '/catalog/'}); res.end(); return;}
    if (req.url === '/missing.css') {res.writeHead(404); res.end(); return;}
    res.writeHead(state.status, {'Content-Type': 'text/html'}); res.end(state.html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => {server.closeAllConnections(); server.close(resolve);}));
  return {state, url: `http://127.0.0.1:${server.address().port}`};
}

test('check combines actual preview routes with source checks, retaining the source-only boundary', async t => {
  const site = fixture(t); const {state, url} = await preview(t);
  const source = await site.run(['check', '--json']);
  assert.equal(source.code, 0, source.errors);
  assert.deepEqual(JSON.parse(source.output).runtimeRequirements, ['heading-hierarchy']);
  assert.equal(JSON.parse(source.output).scope, 'source-checks');
  state.html = '<h1>Preflight fixture</h1><h3>Equipment</h3>';
  const bad = await site.run(['check', '--preview-url', url, '--json']);
  assert.equal(bad.code, 1, bad.errors);
  assert.equal(JSON.parse(bad.output).preview.results[0].skips, 1);
  state.html = '<h1>Preflight fixture</h1><h2>Equipment</h2>';
  const good = await site.run(['check', `--preview-url=${url}/`, '--json']);
  const report = JSON.parse(good.output);
  assert.equal(good.code, 0, good.errors);
  assert.equal(report.scope, 'source-and-preview-checks');
  assert.equal(report.preview.url, url);
  assert.equal(report.preview.pass, true);
  assert.deepEqual(site.calls, []);
});

test('source failures stop default provision before any provider or SSH operation', async t => {
  const site = fixture(t);
  writeFileSync(join(site.root, 'theme/index.php'), '<h1>Preflight fixture</h1><h3>Equipment</h3>');
  const result = await site.run(['provision']);
  assert.equal(result.code, 1);
  assert.match(result.output, /FAIL.*heading-hierarchy/);
  assert.match(result.errors, /before Hostinger provisioning/);
  assert.deepEqual(site.calls, []);
});

test('rendered heading, HTTP, fatal, asset and content failures stop first publish before remote writes', async t => {
  const site = fixture(t); const {state, url} = await preview(t);
  for (const [command, html, status, expected] of [
    ['provision', '<h1>Preflight fixture</h1><h3>Equipment</h3>', 200, /skips 1/],
    ['deploy', '<h1>Preflight fixture</h1><h3>Equipment</h3>', 200, /skips 1/],
    ['provision', '<h1>Preflight fixture</h1>', 404, /404/],
    ['provision', '<h1>Preflight fixture</h1>There has been a critical error on this website', 200, /FAIL.*\//],
    ['provision', '<h1>Preflight fixture</h1><link rel="stylesheet" href="/missing.css">', 200, /unreadable/],
    ['provision', '<h1>Unrelated website</h1>', 200, /missing markers Preflight fixture/],
  ]) {
    state.html = html; state.status = status;
    const result = await site.run([command, '--preview-url', url]);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, expected);
    assert.deepEqual(site.calls, []);
  }
});

test('declared preview redirects pass; undeclared redirects and unreachable preview fail', async t => {
  const {url} = await preview(t);
  const alias = fixture(t, {livePages: ['/old/', '/catalog/'], routeRedirects: {'/old/': '/catalog/'}});
  const canonical = await alias.run(['check', '--preview-url', url]);
  assert.equal(canonical.code, 0, canonical.errors + canonical.output);
  const wrong = fixture(t, {livePages: ['/old/']});
  const redirected = await wrong.run(['provision', '--preview-url', url]);
  assert.equal(redirected.code, 1); assert.match(redirected.output, /Unexpected redirect/);
  const unreachable = await wrong.run(['provision', '--preview-url', 'http://127.0.0.1:1']);
  assert.equal(unreachable.code, 1); assert.match(unreachable.output, /FAIL.*\/old\//);
  assert.deepEqual(wrong.calls, []);
});

test('local readiness rejects seed, pending-update and reimport failures before opening a site', async t => {
  const blank = fixture(t, {sourceProfile: 'starter'});
  assert.match((await blank.run(['provision'])).errors, /no client content/);
  assert.deepEqual(blank.calls, []);
  const pending = fixture(t);
  mkdirSync(join(pending.root, '.wordpress-builder'));
  writeFileSync(join(pending.root, '.wordpress-builder/update-state.json'), JSON.stringify({id: 'fixture', domain: '', status: 'running'}));
  assert.match((await pending.run(['provision'])).errors, /Unfinished code update/);
  assert.deepEqual(pending.calls, []);
  const seeded = fixture(t, {seed: {enabled: true}});
  writeFileSync(join(seeded.root, '.seed-state.json'), '{}');
  assert.match((await seeded.run(['provision'])).errors, /Content was already seeded/);
  assert.deepEqual(seeded.calls, []);
});

test('source-only provision remains compatible and no-deploy does not demand finished content', async t => {
  for (const [extra, args] of [[{}, ['provision']], [{sourceProfile: 'starter'}, ['provision', '--no-deploy']]]) {
    const site = fixture(t, extra);
    const result = await site.run(args);
    assert.match(result.errors, /PROVIDER_BOUNDARY/);
    assert.deepEqual(site.calls, ['provision']);
  }
});

test('provision forwards preview to deploy and rechecks it before any SSH operation', async t => {
  const site = fixture(t); const {state, url} = await preview(t);
  site.dependencies.provisionHostinger = async () => {
    site.calls.push('provision');
    state.html = '<h1>Preflight fixture</h1><h3>Changed after provisioning</h3>';
    return {};
  };
  site.dependencies.setupProjectSsh = async () => {site.calls.push('ssh-setup'); return {pass: true};};
  const result = await site.run(['provision', '--preview-url', url]);
  assert.equal(result.code, 1);
  assert.match(result.output, /Continuing with first deployment/);
  assert.match(result.output, /skips 1/);
  assert.equal(state.requests.filter(path => path === '/').length, 2);
  assert.deepEqual(site.calls, ['provision', 'ssh-setup']);
});

test('invalid or inapplicable preview arguments reject before any remote operation', async t => {
  const site = fixture(t);
  for (const args of [
    ['provision', '--preview-url'], ['provision', '--preview-url', '--order', '123'],
    ...['https://example.com', 'file:///tmp/site', 'http://localhost/a/', 'http://localhost/?x=1',
      'http://localhost/#part', 'http://user:secret@localhost', ' http://localhost'].map(url => ['provision', `--preview-url=${url}`]),
    ['provision', '--preview-url=http://localhost', '--preview-url=http://127.0.0.1'],
    ['provision', '--no-deploy', '--preview-url=http://localhost'],
    ['update', '--scope', 'theme', '--preview-url=http://localhost'],
  ]) {
    const result = await site.run(args);
    assert.equal(result.code, 1); assert.match(result.errors, /preview-url/);
  }
  assert.deepEqual(site.calls, []);
  const external = fixture(t, {mode: 'external'});
  assert.match((await external.run(['check', '--preview-url=http://localhost'])).errors, /supported only by source/);
  assert.deepEqual(external.calls, []);
});
