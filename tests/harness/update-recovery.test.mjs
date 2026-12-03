import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, relative} from 'node:path';
import {createServer} from 'node:http';
import {updateCode, recoverCodeUpdate, updateRequest, assertNoPendingCodeUpdates, pendingCodeUpdates, flushUpdateObjectCache, recordCodeBaseline} from '../../harness/lib/update.mjs';
import {operationError} from '../../harness/lib/operation-errors.mjs';
import {readProjectEvidence} from '../../harness/lib/evidence.mjs';
import {commandContract, assertCommandMode} from '../../harness/lib/command-map.mjs';
import {verifyPages} from '../../harness/lib/verify.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'builder-recovery-'));
  const project = {mode: 'source', domain: 'owned.test', theme: 'client-theme', plugin: 'client-model',
    paths: {theme: 'theme', plugin: 'plugin'}, ssh: {wpPath: '/owned', host: 'test.invalid', user: 'owned'},
    livePages: ['/old/', '/current/'], routeRedirects: {'/old/': '/current/'}, contentMarkers: {'/current/': 'owned'}};
  const remote = join(root, 'remote');
  const calls = [];
  const kinds = scope => scope === 'code' ? ['theme', 'plugin'] : [scope];
  const directory = kind => `${kind === 'theme' ? 'themes' : 'plugins'}/${project[kind]}`;
  for (const kind of kinds('code')) {
    mkdirSync(join(root, kind));
    mkdirSync(join(remote, directory(kind)), {recursive: true});
    writeFileSync(join(root, kind, 'code.php'), `${kind}-candidate`);
    writeFileSync(join(remote, directory(kind), 'code.php'), `${kind}-baseline`);
  }
  mkdirSync(join(remote, 'uploads'));
  writeFileSync(join(remote, 'uploads/photo.png'), 'owned media');
  writeFileSync(join(remote, 'database.json'), JSON.stringify({inquiries: [{id: 7}, {id: 8}], menu: ['Home', 'Products']}));
  const fingerprint = (_root, _project, _ssh, scope) => Object.fromEntries(kinds(scope).map(kind => [kind,
    createHash('sha256').update(readFileSync(join(remote, directory(kind), 'code.php'))).digest('hex')]));
  const ssh = {wp: args => {calls.push(['wp', args]); return '';}};
  const deps = {
    lock: () => {calls.push(['lock']); return () => {calls.push(['release']);};},
    transport: (_project, transport) => ({...transport, guarded: true, assertIdle: () => {calls.push(['idle']);}}),
    check: async () => {calls.push(['check']); return {pass: true};}, inspect: () => ({theme: project.theme}), fingerprint,
    backup: async () => {
      calls.push(['backup']);
      const id = `snapshot-${randomUUID()}`;
      const backupDir = join(root, '.backups', id);
      const tree = join(backupDir, 'tree');
      mkdirSync(tree, {recursive: true});
      cpSync(remote, tree, {recursive: true});
      const archive = join(backupDir, 'wp-content.tar.gz');
      execFileSync('tar', ['-czf', relative(tree, archive), 'themes', 'plugins', 'uploads'], {cwd: tree, stdio: 'pipe'});
      const manifest = {version: 3, id, domain: project.domain, files: {size: statSync(archive).size,
        sha256: createHash('sha256').update(readFileSync(archive)).digest('hex')}};
      writeFileSync(join(backupDir, 'manifest.json'), JSON.stringify(manifest));
      return {manifest, backupDir};
    },
    sync: async (_root, _project, _ssh, _log, {scope}) => {
      calls.push(['sync']); for (const kind of kinds(scope)) cpSync(join(root, kind), join(remote, directory(kind)), {recursive: true});
    },
    restore: async (_root, _project, _ssh, backupDir, scope) => {
      calls.push(['restore']); for (const kind of kinds(scope)) cpSync(join(backupDir, 'tree', directory(kind)), join(remote, directory(kind)), {recursive: true});
    },
    objectCache: () => {calls.push(['object-cache']); return {status: 'cleared'};},
    cache: () => {calls.push(['host-cache']); return {pass: true, detail: 'cleared'};},
    verify: async (_url, routes, markers, options) => {
      calls.push(['verify']); assert.deepEqual(routes, project.livePages); assert.deepEqual(markers, project.contentMarkers);
      assert.deepEqual(options.redirects, project.routeRedirects); return {pass: true, results: []};
    },
  };
  const receipt = () => JSON.parse(readFileSync(join(root, '.wordpress-builder/update-state.json')));
  const original = id => join(root, '.wordpress-builder/updates', `${id}.json`);
  const code = kind => readFileSync(join(remote, directory(kind), 'code.php'), 'utf8');
  const protectedBytes = () => [readFileSync(join(remote, 'database.json')), readFileSync(join(remote, 'uploads/photo.png')), code('plugin')];
  return {root, project, ssh, deps, calls, remote, directory, receipt, original, code, protectedBytes,
    cleanup: () => rmSync(root, {recursive: true, force: true})};
}

function unknown() {
  const cause = new Error('Command failed: ssh --password=never-save-me https://private.test/?token=never-save-me');
  cause.status = 255; cause.stderr = 'Connection reset; private lead person@example.test';
  return Object.assign(new Error('Remote write outcome is unknown', {cause}), {outcomeUnknown: true});
}

function beforeProject(env, {routes = ['/legacy/'], markers = ['baseline'], redirects = {}, ...changes} = {}) {
  const path = join(env.root, `before-${randomUUID()}.json`);
  const project = {...env.project, title:'Owned recovery fixture',
    ssh:{...env.project.ssh, port:'22', keyPath:'/private/test-key'},
    livePages:routes, contentMarkers:markers, routeRedirects:redirects, ...changes};
  writeFileSync(path, JSON.stringify(project), {mode:0o600});
  return path;
}

test('recover parsing and runtime contract enforce source custody without scope overrides', () => {
  const id = randomUUID();
  assert.deepEqual(updateRequest(['recover', id]), {action: 'recover', id});
  assert.deepEqual(updateRequest(['recover', id, '--baseline-project', 'before.json']), {action:'recover', id, baselineProject:'before.json'});
  assert.deepEqual(updateRequest(['recover', id, '--baseline-project=before.json']), {action:'recover', id, baselineProject:'before.json'});
  for (const args of [['recover'], ['recover', '../unsafe'], ['recover', id, '--scope', 'code'], ['recover', id, '--baseline-project='],
    ['recover', id, '--baseline-project', '--force'], ['recover', id, '--baseline-project', 'before.json', '--force']]) assert.throws(() => updateRequest(args), /usage/);
  assert.equal(commandContract('update', ['recover', id]).command, 'update recover');
  assert.throws(() => assertCommandMode({mode: 'external'}, 'update', ['recover', id]), /blocked/);
});

test('historical recovery reads an explicit before-project without changing the failed candidate or protected data', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes();
  const path = beforeProject(env, {privateSecret:'never-store-this'});
  const original = await historicalPending(env, {guarded:true});
  const bytes = readFileSync(env.original(original.id));
  env.deps.verify = async (_url, routes, markers, options) => {
    assert.deepEqual(routes, ['/legacy/']); assert.deepEqual(markers, ['baseline']);
    assert.deepEqual(options.redirects, {}); return {pass:true, results:[]};
  };
  try {
    const result = await recoverCodeUpdate(env, original.id, env.deps, {baselineProject:path});
    assert.equal(result.status, 'baseline-verified'); assert.equal(result.verificationBasis, 'baseline');
    assert.equal(result.baselineVerification.source, 'owner-supplied-before-project');
    assert.deepEqual(result.requestedBaselineVerification, result.baselineVerification);
    assert.equal(result.baselineVerification.snapshot.sha256, createHash('sha256').update(readFileSync(path)).digest('hex'));
    assert.deepEqual(result.routes, original.routes);
    assert.deepEqual(readFileSync(env.original(original.id)), bytes);
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    assert.equal(env.calls.filter(item => ['sync', 'restore'].includes(item[0])).length, 0);
    assert.doesNotMatch(JSON.stringify(result), /never-store-this|test-key/);
    assert.deepEqual(JSON.parse(readFileSync(join(env.root, '.wordpress-builder/code-baseline.json'))).verification.contract.routes, ['/legacy/']);
    const calls = env.calls.length;
    assert.equal((await recoverCodeUpdate(env, original.id, env.deps, {baselineProject:'/missing'})).alreadyComplete, true);
    assert.equal(env.calls.length, calls);
  } finally {env.cleanup();}
});

test('before-project schema and target errors fail before restoration, rewrite or cache writes', async () => {
  for (const change of ['missing-routes', 'empty-routes', 'domain', 'theme', 'host', 'wpPath', 'invalid-json']) {
    const env = fixture(); const original = await historicalPending(env, {guarded:true});
    const path = beforeProject(env); const raw = JSON.parse(readFileSync(path));
    if (change === 'missing-routes') delete raw.livePages;
    if (change === 'empty-routes') raw.livePages = [];
    if (change === 'domain') raw.domain = 'other.test';
    if (change === 'theme') raw.theme = 'other-theme';
    if (change === 'host') raw.ssh.host = 'other.invalid';
    if (change === 'wpPath') raw.ssh.wpPath = '/other';
    writeFileSync(path, change === 'invalid-json' ? '{' : JSON.stringify(raw));
    const protectedBefore = env.protectedBytes();
    try {
      await assert.rejects(recoverCodeUpdate(env, original.id, env.deps, {baselineProject:path}));
      assert.equal(env.calls.some(item => ['restore', 'sync', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false, change);
      assert.deepEqual(env.protectedBytes(), protectedBefore);
      assert.equal(pendingCodeUpdates(env.root, env.project).length, 1);
    } finally {env.cleanup();}
  }
});

test('a before-project cannot replace a verified original baseline with a weaker contract', async () => {
  const env = fixture(); env.project.livePages = ['/legacy/', '/second/'];
  recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'theme'));
  env.project.livePages = ['/new/']; env.deps.verify = async () => ({pass:false, results:[]});
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps));
    const original = env.receipt(); const count = env.calls.length;
    const path = beforeProject(env, {routes:['/']});
    await assert.rejects(recoverCodeUpdate(env, original.id, env.deps, {baselineProject:path}), /cannot replace.*verified baseline/);
    assert.equal(env.calls.slice(count).some(item => ['restore', 'sync', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false);
    assert.deepEqual(env.receipt().recoveryAttempt.baselineVerification.contract.routes, ['/legacy/', '/second/']);
    assert.deepEqual(env.receipt().recoveryAttempt.requestedBaselineVerification.contract.routes, ['/']);
  } finally {env.cleanup();}
});

test('a supplied snapshot cannot accept newer files and its request proof survives rejection', async () => {
  const env=fixture(); const original=await historicalPending(env,{guarded:true});
  const path=beforeProject(env);
  writeFileSync(join(env.remote,env.directory('theme'),'code.php'),'newer-owner-edit');
  const protectedBefore=env.protectedBytes();
  try {
    await assert.rejects(recoverCodeUpdate(env,original.id,env.deps,{baselineProject:path}),/preserve those edits/);
    assert.equal(env.code('theme'),'newer-owner-edit');
    assert.deepEqual(env.protectedBytes(),protectedBefore);
    const attempt=env.receipt().recoveryAttempt;
    assert.equal(attempt.baselineVerification,undefined);
    assert.equal(attempt.requestedBaselineVerification.snapshot.path,path);
    assert.equal(attempt.verificationBasis,undefined);
    assert.equal(env.calls.some(item=>['restore','sync','wp','object-cache','host-cache'].includes(item[0])),false);
  } finally {env.cleanup();}
});

test('candidate route markers and aliases remain frozen when the current project is changed during sync', async () => {
  const env=fixture(); const sync=env.deps.sync;
  env.project.contentMarkers=['original-marker'];
  const aliases={...env.project.routeRedirects};
  env.deps.sync=async (...args)=>{
    await sync(...args);
    env.project.livePages.push('/later/');
    env.project.contentMarkers.push('later-marker');
    env.project.routeRedirects['/old/']='/later/';
  };
  env.deps.verify=async (_url,routes,markers,options)=>{
    assert.deepEqual(routes,['/old/','/current/']);
    assert.deepEqual(markers,['original-marker']);
    assert.deepEqual(options.redirects,aliases);
    return {pass:true,results:[]};
  };
  try {
    const result=await updateCode(env,'theme',env.deps);
    assert.equal(result.status,'verified');
    assert.deepEqual(result.routes,['/old/','/current/']);
    assert.deepEqual(result.contentMarkers,['original-marker']);
    assert.deepEqual(JSON.parse(readFileSync(join(env.root,'.wordpress-builder/code-baseline.json'))).verification.contract,
      {routes:['/old/','/current/'],contentMarkers:['original-marker'],routeRedirects:aliases});
  } finally {env.cleanup();}
});

test('an explicit owner snapshot can be corrected after failure and bad input retains the last selection', async () => {
  const env = fixture(); const original = await historicalPending(env, {guarded:true});
  const protectedBefore = env.protectedBytes(); const bytes = readFileSync(env.original(original.id));
  env.deps.verify = async (_url, routes) => ({pass:routes[0] === '/legacy/', results:[]});
  try {
    await assert.rejects(recoverCodeUpdate(env, original.id, env.deps, {baselineProject:beforeProject(env, {routes:['/wrong/']})}));
    const first = env.receipt().recoveryAttempt;
    await assert.rejects(recoverCodeUpdate(env, original.id, env.deps, {baselineProject:beforeProject(env, {routes:[]})}));
    assert.deepEqual(env.receipt().recoveryAttempt.baselineVerification, first.baselineVerification);
    const result = await recoverCodeUpdate(env, original.id, env.deps, {baselineProject:beforeProject(env)});
    assert.equal(result.status, 'baseline-verified'); assert.equal(result.verificationBasis, 'baseline');
    assert.notEqual(result.id, first.id);
    assert.ok(existsSync(join(env.root, '.wordpress-builder/update-recoveries', first.id+'.json')));
    assert.deepEqual(readFileSync(env.original(original.id)), bytes); assert.deepEqual(env.protectedBytes(), protectedBefore);
  } finally {env.cleanup();}
});

test('candidate verification cannot use a supplied baseline and keeps its original routes', async () => {
  const env = fixture(); env.deps.objectCache = () => {throw unknown();};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps));
    const failed = env.receipt(); const count = env.calls.length;
    env.deps.objectCache = () => ({status:'cleared'});
    await assert.rejects(recoverCodeUpdate(env, failed.id, env.deps, {baselineProject:beforeProject(env)}), /baseline recovery only/);
    assert.equal(env.calls.slice(count).some(item => ['restore', 'sync', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false);
    assert.equal(env.code('theme'), 'theme-candidate');
    const result = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(result.status, 'verified'); assert.equal(result.verificationBasis, 'candidate');
    assert.deepEqual(result.verificationContract.routes, failed.routes);
  } finally {env.cleanup();}
});

test('merged drift hashes do not bind a theme-only route contract to an unverified plugin scope', async () => {
  const env = fixture();
  recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'code'));
  env.project.livePages = ['/theme-only/']; env.project.routeRedirects = {};
  recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'theme'));
  const saved = JSON.parse(readFileSync(join(env.root, '.wordpress-builder/code-baseline.json')));
  assert.ok(saved.files.plugin); assert.equal(saved.verification.files.plugin, undefined);
  env.project.livePages = ['/plugin-target/'];
  env.deps.verify = async (_url, routes) => {
    assert.deepEqual(routes, ['/plugin-target/']);
    return {pass:env.code('plugin') === 'plugin-baseline', results:[]};
  };
  try {
    await assert.rejects(updateCode(env, 'plugin', env.deps), /recovery=files-restored/);
    const receipt = env.receipt(); assert.equal(receipt.baselineVerification, undefined);
    assert.equal(receipt.recoveryVerificationContract.source, 'legacy-shared-operation');
  } finally {env.cleanup();}
});

test('real HTTP verifies different baseline and candidate routes, aliases and assets across rollback and a later update', async () => {
  const env = fixture(); let challenge = true;
  const old = {routes:['/', '/legacy/', '/legacy-alias/'], contentMarkers:['baseline'], routeRedirects:{'/legacy-alias/':'/legacy/'}};
  const candidate = {routes:['/', '/new/', '/new-alias/'], contentMarkers:['candidate'], routeRedirects:{'/new-alias/':'/new/'}};
  const server = createServer((request, response) => {
    const baseline = env.code('theme') === 'theme-baseline';
    const contract = baseline ? old : candidate;
    const path = request.url;
    if (path === '/asset.css') {response.writeHead(200, {'content-type':'text/css'}); response.end('body{color:#123}'); return;}
    if (!baseline && challenge) {response.writeHead(403); response.end('<h1>Checking your browser</h1>'); return;}
    if (contract.routeRedirects[path]) {response.writeHead(301, {location:contract.routeRedirects[path]}); response.end(); return;}
    if (!contract.routes.includes(path)) {response.writeHead(404); response.end('Missing'); return;}
    response.writeHead(200, {'content-type':'text/html'});
    response.end('<!doctype html><h1>'+contract.contentMarkers[0]+'</h1><h2>Product details</h2><link rel="stylesheet" href="/asset.css">');
  });
  try {
    await new Promise((resolve, reject) => {server.once('error', reject);server.listen(0, '127.0.0.1', resolve);});
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:'+address.port;
    assert.equal((await verifyPages(base, old.routes, old.contentMarkers, {redirects:old.routeRedirects})).pass, true);
    env.project.livePages=old.routes; env.project.contentMarkers=old.contentMarkers; env.project.routeRedirects=old.routeRedirects;
    recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'theme'));
    env.project.livePages=candidate.routes; env.project.contentMarkers=candidate.contentMarkers; env.project.routeRedirects=candidate.routeRedirects;
    const protectedBefore = env.protectedBytes();
    env.deps.verify = (_url, routes, markers, options) => verifyPages(base, routes, markers, {...options, transportRetries:0});
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=files-restored/);
    assert.equal(env.receipt().verification.pass, false); assert.equal(env.receipt().verification.results[0].status, 403);
    assert.equal(env.receipt().recovery.pass, true); assert.equal(env.receipt().recoveryVerificationBasis, 'baseline');
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    challenge=false;
    const next=await updateCode(env, 'theme', env.deps);
    assert.equal(next.status,'verified'); assert.equal(next.verificationBasis,'candidate');
    assert.deepEqual(next.verificationContract.routes,candidate.routes);
    assert.ok(next.verification.results.some(item => item.redirect?.status===301));
    assert.ok(next.verification.results.every(item => item.assets.pass));
    assert.deepEqual(env.protectedBytes(), protectedBefore);
  } finally {await new Promise(resolve => {server.close(resolve);server.closeAllConnections();}); env.cleanup();}
});

test('rollback verifies the saved baseline routes instead of the changed candidate contract', async () => {
  const env = fixture();
  const protectedBefore = env.protectedBytes();
  env.project.livePages = ['/legacy/'];
  env.project.contentMarkers = ['baseline'];
  env.project.routeRedirects = {};
  recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'theme'));
  env.project.livePages = ['/new/', '/new-alias/'];
  env.project.contentMarkers = ['candidate'];
  env.project.routeRedirects = {'/new-alias/':'/new/'};
  const seen = [];
  env.deps.verify = async (_url, routes, markers, options) => {
    seen.push({routes, markers, redirects:options.redirects});
    const pass = env.code('theme') === 'theme-baseline'
      && JSON.stringify(routes) === JSON.stringify(['/legacy/'])
      && JSON.stringify(markers) === JSON.stringify(['baseline'])
      && Object.keys(options.redirects).length === 0;
    return {pass, results:[{path:routes[0], status:pass ? 200 : 403, pass}]};
  };
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=files-restored/);
    assert.deepEqual(seen.map(item => item.routes), [['/new/', '/new-alias/'], ['/legacy/']]);
    const failed = env.receipt();
    assert.deepEqual(failed.routes, ['/new/', '/new-alias/']);
    assert.equal(failed.status, 'files-restored');
    assert.equal(env.code('theme'), 'theme-baseline');
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    assert.doesNotThrow(() => assertNoPendingCodeUpdates(env.root, env.project));
  } finally {env.cleanup();}
});

test('cache failure preserves candidate; no-baseline pending blocks new writes; recover verifies and is repeatable', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes();
  env.deps.objectCache = () => {throw unknown();};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=recovery-pending/);
    const failed = env.receipt(); const bytes = readFileSync(env.original(failed.id));
    assert.equal(failed.failedStage, 'object-cache'); assert.equal(failed.diagnostic.exitStatus, 255);
    assert.equal(failed.diagnostic.outcomeUnknown, true); assert.equal(failed.stages['object-cache'].status, 'unknown');
    assert.doesNotMatch(bytes.toString(), /never-save-me|person@example|private\.test/);
    assert.equal(env.code('theme'), 'theme-candidate'); assert.equal(env.calls.filter(item => item[0] === 'restore').length, 0);
    const count = env.calls.length;
    await assert.rejects(updateCode(env, 'plugin', env.deps), /Unfinished code update/);
    assert.equal(env.calls.length, count); assert.equal(existsSync(join(env.root, '.wordpress-builder/code-baseline.json')), false);
    env.deps.objectCache = () => ({status: 'cleared'});
    const result = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(result.status, 'verified'); assert.equal(result.originalOperationId, failed.id);
    assert.deepEqual(readFileSync(env.original(failed.id)), bytes); assert.deepEqual(env.protectedBytes(), protectedBefore);
    assert.equal(readProjectEvidence(env.root, env.project).lastUpdate.originalStatus, 'recovery-pending');
    assert.equal(readProjectEvidence(env.root, env.project).lastUpdate.recoveryId, result.id);
    if (process.platform !== 'win32') assert.equal((statSync(env.original(failed.id)).mode & 0o777), 0o600);
    const next = await updateCode(env, 'theme', env.deps);
    const after = env.calls.length;
    assert.equal((await recoverCodeUpdate(env, failed.id, env.deps)).alreadyComplete, true);
    assert.equal(env.calls.length, after); assert.equal(env.receipt().id, next.id);
  } finally {env.cleanup();}
});

test('files proven restored remain pending when post-restore cache fails; recover never restores them twice', async () => {
  const env = fixture(); let verifications = 0; let caches = 0;
  env.deps.verify = async () => ({pass: ++verifications > 1, results: [{pass: verifications > 1}]});
  env.deps.objectCache = () => {if (++caches === 2) throw unknown(); return {status: 'cleared'};};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=recovery-pending/);
    const failed = env.receipt(); assert.equal(failed.filesRestored, true); assert.equal(failed.fileState, 'baseline');
    assert.equal(failed.recoveryFailedStage, 'recovery-object-cache');
    const result = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(result.status, 'files-restored'); assert.equal(env.calls.filter(item => item[0] === 'restore').length, 1);
    assert.equal(env.code('theme'), 'theme-baseline');
  } finally {env.cleanup();}
});

test('interrupted restoration of known candidate resumes from its original backup and preserves protected data', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes(); const restore = env.deps.restore;
  let verifications = 0;
  env.deps.verify = async () => ({pass: ++verifications > 1, results: [{pass: verifications > 1}]});
  env.deps.restore = async () => {throw unknown();};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=recovery-pending/);
    const failed = env.receipt(); env.deps.restore = restore;
    const recovered = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(recovered.status, 'files-restored'); assert.equal(env.code('theme'), 'theme-baseline');
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    assert.equal(recovered.databaseRestore, false);
  } finally {env.cleanup();}
});

test('restore response lost after applying files is reconciled by readback, without claiming a known write outcome', async () => {
  const env = fixture(); const restore = env.deps.restore; let verifications = 0;
  env.deps.verify = async () => ({pass: ++verifications > 1, results: [{pass: verifications > 1}]});
  env.deps.restore = async (...args) => {await restore(...args); throw unknown();};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=recovery-pending/);
    const failed = env.receipt();
    const result = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(result.status, 'baseline-verified'); assert.notEqual(result.filesRestored, true);
    assert.equal(env.calls.filter(item => item[0] === 'restore').length, 1);
  } finally {env.cleanup();}
});

test('newer edits and mixed-scope restores are retained rather than overwritten during recovery', async () => {
  for (const mixed of [false, true]) {
    const env = fixture();
    env.deps.verify = async () => ({pass: false, results: []});
    if (mixed) env.deps.restore = async (_root, _project, _ssh, backupDir) => {
      cpSync(join(backupDir, 'tree', env.directory('theme')), join(env.remote, env.directory('theme')), {recursive: true}); throw unknown();
    };
    else env.deps.objectCache = () => {throw unknown();};
    try {
      await assert.rejects(updateCode(env, mixed ? 'code' : 'theme', env.deps));
      if (!mixed) writeFileSync(join(env.remote, env.directory('theme'), 'code.php'), 'later-owner-change');
      const failed = env.receipt(); const before = [env.code('theme'), env.code('plugin')];
      const count = env.calls.filter(item => item[0] === 'restore').length;
      await assert.rejects(recoverCodeUpdate(env, failed.id, env.deps), /preserve those edits/);
      assert.deepEqual([env.code('theme'), env.code('plugin')], before);
      assert.equal(env.calls.filter(item => item[0] === 'restore').length, count);
      assert.throws(() => assertNoPendingCodeUpdates(env.root, env.project), /Unfinished/);
    } finally {env.cleanup();}
  }
});

test('recover rejects target identity, backup corruption and an active remote command before restoration', async () => {
  for (const change of ['identity', 'backup', 'active']) {
    const env = fixture(); env.deps.objectCache = () => {throw unknown();};
    try {
      await assert.rejects(updateCode(env, 'theme', env.deps)); const failed = env.receipt();
      if (change === 'identity') env.project.ssh.wpPath = '/different';
      if (change === 'backup') writeFileSync(join(env.root, '.backups', failed.backup, 'wp-content.tar.gz'), 'corrupt');
      if (change === 'active') env.deps.transport = (_project, ssh) => ({...ssh, assertIdle: () => {throw new Error('previous remote command still active');}});
      await assert.rejects(recoverCodeUpdate(env, failed.id, env.deps), /target|checksum|still active/);
      assert.equal(env.calls.filter(item => item[0] === 'restore').length, 0);
      assert.equal(env.code('theme'), 'theme-candidate');
    } finally {env.cleanup();}
  }
});

test('legacy pending history cannot be hidden by latest state and supports baseline readback reconciliation', async () => {
  const env = fixture(); env.deps.objectCache = () => {throw unknown();};
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps)); const failed = env.receipt();
    delete failed.version; delete failed.remoteGuarded; delete failed.codeIdentity; delete failed.wpPath; delete failed.recoveryAction;
    writeFileSync(env.original(failed.id), JSON.stringify(failed));
    writeFileSync(join(env.root, '.wordpress-builder/update-state.json'), JSON.stringify({id: randomUUID(), domain: env.project.domain, status: 'failed-preflight'}));
    assert.throws(() => assertNoPendingCodeUpdates(env.root, env.project), /Unfinished/);
    await assert.rejects(recoverCodeUpdate(env, failed.id, env.deps), /Legacy update/);
    cpSync(join(env.root, '.backups', failed.backup, 'tree', env.directory('theme')), join(env.remote, env.directory('theme')), {recursive: true});
    env.deps.objectCache = () => ({status: 'cleared'});
    const writesBefore = env.calls.filter(item => ['wp', 'object-cache', 'host-cache', 'restore', 'sync'].includes(item[0])).length;
    assert.equal((await recoverCodeUpdate(env, failed.id, env.deps)).status, 'baseline-verified');
    assert.equal(env.calls.filter(item => ['wp', 'object-cache', 'host-cache', 'restore', 'sync'].includes(item[0])).length, writesBefore);
    assert.equal(env.calls.filter(item => item[0] === 'restore').length, 0);
    assert.doesNotThrow(() => assertNoPendingCodeUpdates(env.root, env.project));
  } finally {env.cleanup();}
});

async function historicalPending(env, {guarded = false} = {}) {
  const beforeFiles = env.deps.fingerprint(env.root, env.project, env.ssh, 'theme');
  const {manifest} = await env.deps.backup();
  const record = {id: randomUUID(), domain: env.project.domain, wpPath: env.project.ssh.wpPath,
    scope: 'theme', status: 'recovery-pending', backup: manifest.id, beforeFiles,
    syncedFiles: {theme: createHash('sha256').update('theme-candidate').digest('hex')},
    routes: env.project.livePages, routeRedirects: env.project.routeRedirects, contentMarkers: env.project.contentMarkers};
  if (guarded) record.remoteGuarded = true;
  mkdirSync(join(env.root, '.wordpress-builder/updates'), {recursive: true});
  writeFileSync(env.original(record.id), JSON.stringify(record));
  return record;
}

function headingVerification(env, {defect, healthy = () => false, afterVerification} = {}) {
  const response = (url, body, options) => {
    const result = new globalThis.Response(body, options);
    Object.defineProperty(result, 'url', {value:url});
    return result;
  };
  return async (base, routes, markers, options) => {
    const result = await verifyPages(base, routes, markers, {...options, fetchImpl:async url => {
      env.calls.push(['http', url]);
      if (url.endsWith('/style.css')) return response(url, defect === 'asset' ? '<h1>Denied</h1>' : 'body{color:black}',
        {status:defect === 'asset' ? 403 : 200, headers:{'Content-Type':defect === 'asset' ? 'text/html' : 'text/css'}});
      if (url.endsWith('/old/')) return response(url, null, {status:301,
        headers:{Location:`https://owned.test/${defect === 'redirect' ? 'wrong' : 'current'}/`}});
      const html = `${defect === 'h1' ? '' : '<h1>Owned</h1>'}${healthy() ? '<h2>Fixed</h2>' : '<h3>Heading gap</h3>'}
        <link rel="stylesheet" href="/style.css">${defect === 'fatal' ? 'There has been a critical error on this website' : ''}`;
      return response(url, html, {status:defect === 'http' ? 403 : 200});
    }});
    afterVerification?.();
    return result;
  };
}

test('automatic baseline recovery ends the file operation with quality pending and a strict repair can follow', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes();
  env.deps.verify = headingVerification(env, {healthy:() => env.code('theme') === 'theme-fixed'});
  try {
    await assert.rejects(updateCode(env, 'theme', env.deps), /recovery=baseline-reconciled-quality-pending/);
    const failed = env.receipt();
    assert.equal(failed.filesRestored, true);
    assert.equal(failed.fileState, 'baseline');
    assert.equal(failed.verification.pass, false, 'candidate heading gaps still fail');
    assert.equal(failed.recovery.pass, false);
    assert.equal(failed.recovery.availabilityPass, true);
    assert.equal(failed.recoveryQuality.status, 'pending');
    assert.deepEqual(failed.recoveryQuality.issues.map(item => item.path), env.project.livePages);
    assert.equal(existsSync(join(env.root, '.wordpress-builder/code-baseline.json')), false);
    assert.equal(readProjectEvidence(env.root, env.project).lastUpdate.quality.status, 'pending');
    assert.deepEqual(pendingCodeUpdates(env.root, env.project), []);
    const calls = env.calls.length;
    assert.equal((await recoverCodeUpdate(env, failed.id, env.deps)).alreadyComplete, true);
    assert.equal(env.calls.length, calls);
    writeFileSync(join(env.root, 'theme/code.php'), 'theme-fixed');
    assert.equal((await updateCode(env, 'theme', env.deps)).status, 'verified');
    assert.ok(JSON.parse(readFileSync(join(env.root, '.wordpress-builder/code-baseline.json'))).verification);
    assert.deepEqual(env.protectedBytes(), protectedBefore);
  } finally {env.cleanup();}
});

test('explicit baseline reconciliation preserves historical errors and a prior healthy baseline without claiming a restore', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes();
  recordCodeBaseline(env.root, env.project, env.deps.fingerprint(env.root, env.project, env.ssh, 'theme'));
  const baseline = readFileSync(join(env.root, '.wordpress-builder/code-baseline.json'));
  const original = await historicalPending(env, {guarded:true});
  const originalBytes = readFileSync(env.original(original.id));
  env.deps.verify = headingVerification(env);
  try {
    const result = await recoverCodeUpdate(env, original.id, env.deps);
    assert.equal(result.status, 'baseline-reconciled-quality-pending');
    assert.equal(result.fileState, 'baseline');
    assert.notEqual(result.filesRestored, true);
    assert.equal(result.verification.pass, false);
    assert.equal(result.quality.status, 'pending');
    assert.deepEqual(readFileSync(join(env.root, '.wordpress-builder/code-baseline.json')), baseline);
    assert.deepEqual(readFileSync(env.original(original.id)), originalBytes);
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    assert.doesNotThrow(() => assertNoPendingCodeUpdates(env.root, env.project));
  } finally {env.cleanup();}
});

test('baseline heading exceptions require complete availability and unchanged files', async () => {
  for (const defect of ['asset', 'http', 'fatal', 'h1', 'redirect', 'marker', 'missing-evidence', 'empty-results',
    'unchecked-assets', 'missing-asset-results', 'missing-final-url', 'wrong-final-url', 'contradictory-skips', 'invalid-external-asset', 'drift']) {
    const env = fixture();
    if (defect === 'marker') {env.project.livePages = ['/']; env.project.contentMarkers = ['Missing']; env.project.routeRedirects = {};}
    const original = await historicalPending(env, {guarded:true}); const protectedBefore = env.protectedBytes();
    env.deps.verify = headingVerification(env, {defect, afterVerification:defect === 'drift'
      ? () => writeFileSync(join(env.remote, env.directory('theme'), 'code.php'), 'later-owner-edit') : undefined});
    const verify = env.deps.verify;
    if (['missing-evidence', 'empty-results', 'unchecked-assets', 'missing-asset-results', 'missing-final-url',
      'wrong-final-url', 'contradictory-skips', 'invalid-external-asset'].includes(defect)) env.deps.verify = async (...args) => {
      const report = await verify(...args);
      if (defect === 'missing-evidence') delete report.results[0].availabilityPass;
      if (defect === 'empty-results') report.results = [];
      if (defect === 'unchecked-assets') delete report.results[0].assets;
      if (defect === 'missing-asset-results') delete report.results[0].assets.results;
      if (defect === 'missing-final-url') delete report.results[0].finalUrl;
      if (defect === 'wrong-final-url') report.results[0].finalUrl = 'https://wrong.test/current/';
      if (defect === 'contradictory-skips') report.results[0].pass = true;
      if (defect === 'invalid-external-asset') report.results[0].assets.results = [{status:'not-tested', reason:'external-origin'}];
      return report;
    };
    try {
      await assert.rejects(recoverCodeUpdate(env, original.id, env.deps), /recovery=recovery-pending/);
      assert.equal(pendingCodeUpdates(env.root, env.project).length, 1, defect);
      assert.equal(existsSync(join(env.root, '.wordpress-builder/code-baseline.json')), false, defect);
      assert.deepEqual(env.protectedBytes(), protectedBefore, defect);
      if (defect === 'asset') assert.ok(env.calls.some(call => call[0] === 'http' && call[1].endsWith('/style.css')));
      if (defect === 'drift') assert.equal(env.code('theme'), 'later-owner-edit');
    } finally {env.cleanup();}
  }
});

test('verify-update candidate recovery cannot use the baseline heading exception', async () => {
  const env = fixture();
  const original = await historicalPending(env, {guarded:true});
  original.recoveryAction = 'verify-update';
  writeFileSync(env.original(original.id), JSON.stringify(original));
  writeFileSync(join(env.remote, env.directory('theme'), 'code.php'), 'theme-candidate');
  env.deps.verify = headingVerification(env);
  try {
    await assert.rejects(recoverCodeUpdate(env, original.id, env.deps), /recovery=recovery-pending/);
    assert.equal(env.receipt().recoveryAttempt.fileState, 'candidate');
    assert.equal(env.receipt().recoveryAttempt.quality, undefined);
    assert.equal(env.code('theme'), 'theme-candidate');
    assert.equal(existsSync(join(env.root, '.wordpress-builder/code-baseline.json')), false);
  } finally {env.cleanup();}
});

test('verify-update remains strict when candidate and baseline bytes are identical', async () => {
  const env = fixture(); const original = await historicalPending(env, {guarded:true});
  original.syncedFiles = original.beforeFiles;
  original.recoveryAction = 'verify-update';
  writeFileSync(env.original(original.id), JSON.stringify(original));
  env.deps.verify = headingVerification(env);
  try {
    await assert.rejects(recoverCodeUpdate(env, original.id, env.deps), /recovery=recovery-pending/);
    assert.equal(env.receipt().recoveryAttempt.quality, undefined);
    assert.equal(existsSync(join(env.root, '.wordpress-builder/code-baseline.json')), false);
  } finally {env.cleanup();}
});

test('multiple legacy pending operations close independently by baseline readback while new updates stay blocked', async () => {
  const env = fixture(); const protectedBefore = env.protectedBytes();
  try {
    const first = await historicalPending(env); const second = await historicalPending(env);
    const originals = [first, second].map(record => readFileSync(env.original(record.id)));
    const writesBefore = env.calls.filter(item => ['sync', 'restore', 'wp', 'object-cache', 'host-cache'].includes(item[0])).length;
    await assert.rejects(updateCode(env, 'theme', env.deps), /Unfinished code update/);
    assert.equal((await recoverCodeUpdate(env, first.id, env.deps)).status, 'baseline-verified');
    assert.deepEqual(pendingCodeUpdates(env.root, env.project).map(record => record.id), [second.id]);
    await assert.rejects(updateCode(env, 'theme', env.deps), /Unfinished code update/);
    const count = env.calls.length;
    assert.equal((await recoverCodeUpdate(env, first.id, env.deps)).alreadyComplete, true);
    assert.equal(env.calls.length, count);
    assert.equal((await recoverCodeUpdate(env, second.id, env.deps)).status, 'baseline-verified');
    assert.deepEqual(pendingCodeUpdates(env.root, env.project), []);
    assert.equal(env.calls.filter(item => ['sync', 'restore', 'wp', 'object-cache', 'host-cache'].includes(item[0])).length, writesBefore);
    assert.deepEqual(env.protectedBytes(), protectedBefore);
    [first, second].forEach((record, index) => assert.deepEqual(readFileSync(env.original(record.id)), originals[index]));
    assert.equal((await updateCode(env, 'theme', env.deps)).status, 'verified');
    assert.equal(env.calls.filter(item => item[0] === 'sync').length, 1);
    assert.deepEqual(env.protectedBytes(), protectedBefore);
  } finally {env.cleanup();}
});

test('other pending operations still prevent guarded recovery and unguarded candidate writes', async () => {
  for (const mode of ['legacy-candidate', 'guarded-baseline', 'guarded-candidate']) {
    const env = fixture();
    try {
      const first = await historicalPending(env, {guarded: mode.startsWith('guarded')});
      const second = await historicalPending(env);
      if (mode.endsWith('candidate')) cpSync(join(env.root, 'theme'), join(env.remote, env.directory('theme')), {recursive: true});
      const filesBefore = env.code('theme'); const protectedBefore = env.protectedBytes();
      const originals = [first, second].map(record => readFileSync(env.original(record.id)));
      await assert.rejects(recoverCodeUpdate(env, first.id, env.deps), /Another unfinished update/);
      assert.equal(env.code('theme'), filesBefore); assert.deepEqual(env.protectedBytes(), protectedBefore);
      assert.equal(env.calls.some(item => ['sync', 'restore', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false);
      assert.equal(env.receipt().recoveryAttempt.failedStage, 'pending-operations');
      assert.equal(pendingCodeUpdates(env.root, env.project).length, 2);
      [first, second].forEach((record, index) => assert.deepEqual(readFileSync(env.original(record.id)), originals[index]));
    } finally {env.cleanup();}
  }
});

test('an interrupted preflight closes independently without hiding another pending update', async () => {
  const env = fixture();
  try {
    const older = await historicalPending(env);
    const interrupted = {id: randomUUID(), version: 2, domain: env.project.domain, wpPath: env.project.ssh.wpPath,
      scope: 'theme', status: 'preparing', stages: {check: {status: 'running'}}};
    writeFileSync(env.original(interrupted.id), JSON.stringify(interrupted));
    const result = await recoverCodeUpdate(env, interrupted.id, env.deps);
    assert.equal(result.status, 'failed-preflight'); assert.equal(result.fileState, 'not-written');
    assert.deepEqual(pendingCodeUpdates(env.root, env.project).map(record => record.id), [older.id]);
    assert.equal(env.calls.some(item => ['sync', 'restore', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false);
    await assert.rejects(updateCode(env, 'theme', env.deps), /Unfinished code update/);
  } finally {env.cleanup();}
});

test('interrupted recorded preflight can be closed without a backup or code/cache write', async () => {
  const env = fixture();
  try {
    env.deps.check = async () => {throw new Error('failed before code sync');};
    await assert.rejects(updateCode(env, 'theme', env.deps));
    const failed = env.receipt(); failed.status = 'preparing';
    writeFileSync(env.original(failed.id), JSON.stringify(failed));
    writeFileSync(join(env.root, '.wordpress-builder/update-state.json'), JSON.stringify(failed));
    const result = await recoverCodeUpdate(env, failed.id, env.deps);
    assert.equal(result.status, 'failed-preflight');
    assert.equal(result.fileState, 'not-written');
    assert.equal(env.calls.some(item => ['backup', 'sync', 'restore', 'wp', 'object-cache', 'host-cache'].includes(item[0])), false);
    assert.doesNotThrow(() => assertNoPendingCodeUpdates(env.root, env.project));
  } finally {env.cleanup();}
});

test('object cache policy distinguishes default memory, persistent drop-ins and multisite scope', () => {
  for (const state of [{external: false, dropIn: false, multisite: false}, {external: true, dropIn: true, multisite: false},
    {external: false, dropIn: true, multisite: false}, {external: true, dropIn: true, multisite: true}]) {
    const calls = [];
    const ssh = {wp: args => {calls.push(args); return JSON.stringify(state);}};
    if (state.multisite) assert.throws(() => flushUpdateObjectCache(ssh), /scoped cache plan/);
    else assert.equal(flushUpdateObjectCache(ssh).status, state.external || state.dropIn ? 'cleared' : 'not-required');
    assert.equal(calls.some(args => args[0] === 'cache'), !state.multisite && (state.external || state.dropIn));
  }
  assert.throws(() => flushUpdateObjectCache({wp: () => '{}'}), /Cannot inspect/);
});

test('process diagnostics retain exit/signal/timeout while omitting stdout, stderr, command and credentials', () => {
  const cause = Object.assign(new Error('Command failed: password=private'), {code: 'ETIMEDOUT', status: null, signal: 'SIGTERM', stdout: 'private', stderr: 'private'});
  const result = operationError(new Error('Unknown write', {cause}));
  assert.equal(result.code, 'ETIMEDOUT'); assert.equal(result.signal, 'SIGTERM'); assert.equal(result.timedOut, true);
  assert.doesNotMatch(JSON.stringify(result), /private|password/);
});
