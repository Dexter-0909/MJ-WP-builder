import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {initFromStarter, initProject} from '../../harness/init.mjs';
import {writeProjectAgents} from '../../harness/lib/project-agents.mjs';
import {initializeProjectWorkspace} from '../../harness/lib/project-workspace.mjs';
import {buildLocalSitesStatus} from '../../harness/lib/site-status.mjs';

function sandbox(run) {
  const root = mkdtempSync(join(tmpdir(), 'builder-workspace-'));
  try { return run(root); }
  finally { rmSync(root, {recursive: true, force: true}); }
}

function snapshot(root) {
  const values = {};
  function visit(path, name = '') {
    for (const item of readdirSync(path, {withFileTypes: true})) {
      if (item.name === '.git') continue;
      const relative = join(name, item.name), file = join(path, item.name);
      values[relative] = item.isDirectory() ? 'directory' : item.isSymbolicLink() ? 'link' : createHash('sha256').update(readFileSync(file)).digest('hex');
      if (item.isDirectory()) visit(file, relative);
    }
  }
  visit(root);
  return values;
}

for (const [profile, initialize, summaryTarget] of [['starter', initFromStarter, '<docs/STATUS.md>'], ['custom', initProject, '<docs/STATUS.md>'], ['starter', initFromStarter, 'docs/STATUS.md'], ['custom', initProject, 'docs/STATUS.md']]) {
  test(`${profile} initializes the exact prepared workspace and keeps its documents and Git identity (${summaryTarget})`, () => sandbox(parent => {
    const root = join(parent, '客户 工作区');
    mkdirSync(join(root, 'docs', 'design'), {recursive: true});
    const agents = `# Customer rules\n<!-- MJ-WP-builder:workspace -->\n- Current summary: [State](${summaryTarget})\nKeep approved design and owner.\n`;
    const summary = '# State\nChosen design: docs/design/approved.txt.\nNext: initialize source, then implement.\n';
    const protectedFiles = {'AGENTS.md': agents, 'README.md': 'My customer readme\n', 'DESIGN.md': 'My selected design\n', 'docs/brief.md': 'Real customer facts\n', 'docs/design/approved.txt': 'Selected mockup evidence\n', 'docs/STATUS.md': summary, '.codex/config.toml': '# Keep my workspace configuration\n'};
    for (const [file, value] of Object.entries(protectedFiles)) {
      mkdirSync(join(root, file, '..'), {recursive: true});
      writeFileSync(join(root, file), value);
    }
    const ignore = 'my-private-notes/\nmy-escaped-trailing-space\\ ';
    writeFileSync(join(root, '.gitignore'), ignore);
    execFileSync('git', ['init', '-b', 'customer-planning'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['add', 'README.md', 'docs/brief.md'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Planning'], {cwd: root, stdio: 'pipe'});
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'});
    assert.equal(initialize({name: `prepared-${profile}`, into: root}), root);
    for (const [file, value] of Object.entries(protectedFiles)) {
      const actual = readFileSync(join(root, file), 'utf8');
      if (file === 'AGENTS.md') assert.ok(actual.startsWith(value));
      else assert.equal(actual, value, file);
    }
    const entry = readFileSync(join(root, 'AGENTS.md'), 'utf8');
    assert.ok(entry.includes(`--project '${root}'`));
    assert.ok(entry.includes(resolve('MJ-WP-builder.mjs')));
    assert.doesNotMatch(entry, /--project [^\n]*wordpress-builder-init-/);
    assert.equal(existsSync(join(root, 'docs/CURRENT.md')), false, 'Do not create a second current summary');
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}), head);
    assert.equal(execFileSync('git', ['branch', '--show-current'], {cwd: root, encoding: 'utf8'}).trim(), 'customer-planning');
    assert.ok(readFileSync(join(root, '.gitignore'), 'utf8').startsWith(`${ignore}\n`), 'Preserve existing ignore patterns byte-for-byte, including escaped trailing spaces');
    assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /\.wordpress-builder\//);
    assert.equal(existsSync(join(root, 'node_modules')), false);
    assert.equal(existsSync(join(root, 'harness')), false);
    writeProjectAgents(root, JSON.parse(readFileSync(join(root, 'project.json'), 'utf8')));
    assert.equal(readFileSync(join(root, 'docs/STATUS.md'), 'utf8'), summary);
    assert.equal(buildLocalSitesStatus(root).projects[0].entry.currentDocument, join(root, 'docs/STATUS.md'));
    const after = snapshot(root);
    assert.throws(() => initialize({name: `prepared-${profile}`, into: root}), /resume the original project/);
    assert.deepEqual(snapshot(root), after);
  }));
}

test('empty workspace and supplied site plan are retained without nesting a second folder', () => sandbox(parent => {
  const root = join(parent, 'website');mkdirSync(root);
  const plan = '{"customer":"prepared business facts"}\n';writeFileSync(join(root, 'site-plan.json'), plan);
  initFromStarter({name: 'my-site', into: root, git: false});
  assert.equal(readFileSync(join(root, 'site-plan.json'), 'utf8'), plan);
  assert.equal(existsSync(join(root, 'my-site')), false);
  assert.equal(existsSync(join(root, 'docs/CURRENT.md')), true);
}));

for (const [profile, initialize] of [['starter', initFromStarter], ['custom', initProject]]) {
  test(`${profile} accepts prepared content and scripts documents with their existing Git and summary`, () => sandbox(root => {
    const documents = {
      'AGENTS.md': '# Customer planning\n<!-- MJ-WP-builder:workspace -->\n- Current summary: [State](<content/STATUS.md>)\n',
      'content/STATUS.md': '# Current\nSelected design is recorded; initialize source next.\n',
      'content/research/requirements.md': '# Verified customer requirements\n',
      'content/products.csv': 'name,description\nExample,Planning data\n',
      'scripts/video-notes.md': '# Tutorial narration\n',
    };
    for (const [name, bytes] of Object.entries(documents)) {
      mkdirSync(join(root, name, '..'), {recursive: true});writeFileSync(join(root, name), bytes);
    }
    execFileSync('git', ['init', '-b', 'customer-planning'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['add', 'AGENTS.md', 'content', 'scripts'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Save customer planning'], {cwd: root, stdio: 'pipe'});
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'});
    assert.equal(initialize({name: `prepared-${profile}`, into: root}), root);
    for (const [name, bytes] of Object.entries(documents)) {
      const actual = readFileSync(join(root, name), 'utf8');
      if (name === 'AGENTS.md') assert.ok(actual.startsWith(bytes));
      else assert.equal(actual, bytes, name);
    }
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}), head);
    assert.equal(execFileSync('git', ['branch', '--show-current'], {cwd: root, encoding: 'utf8'}).trim(), 'customer-planning');
    assert.equal(existsSync(join(root, 'docs/CURRENT.md')), false);
    assert.equal(buildLocalSitesStatus(root).projects[0].entry.currentDocument, join(root, 'content/STATUS.md'));
    assert.equal(existsSync(join(root, 'content/site-data.json')), true);
  }));
}

test('actual executable source in content or scripts still refuses initialization without replacing files', () => sandbox(parent => {
  for (const file of ['content/legacy/index.php', 'scripts/legacy/preview.mjs']) {
    const root = join(parent, file.split('/')[0]);mkdirSync(join(root, file, '..'), {recursive: true});
    writeFileSync(join(root, file), 'Existing executable source\n');
    const before = snapshot(root);
    assert.throws(() => initFromStarter({name: 'new-site', into: root, git: false}), /source or website state/);
    assert.deepEqual(snapshot(root), before);
  }
}));

test('generated content source collisions reject before publication for Starter and custom projects', () => sandbox(parent => {
  for (const [profile, initialize, files] of [['starter', initFromStarter, ['content/site-data.json', 'content/media-map.json']], ['custom', initProject, ['content/site-data.json']]]) {
    for (const [index, name] of files.entries()) {
      const root = join(parent, `${profile}-${index}`);mkdirSync(join(root, name, '..'), {recursive: true});
      writeFileSync(join(root, name), '{"existing":"retain the original source data"}\n');
      writeFileSync(join(root, 'AGENTS.md'), '# Original customer instructions\n');
      const before = snapshot(root);
      assert.throws(() => initialize({name: 'new-site', into: root, git: false}), /initialization source/);
      assert.deepEqual(snapshot(root), before);
    }
  }
}));

test('deleted tracked data or executable source remains old-project evidence in shared planning directories', () => sandbox(parent => {
  for (const name of ['content/site-data.json', 'scripts/legacy/preview.mjs']) {
    const root = join(parent, name.split('/')[0]);mkdirSync(join(root, name, '..'), {recursive: true});
    writeFileSync(join(root, name), 'Existing project source\n');
    execFileSync('git', ['init', '-b', 'main'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['add', name], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Existing project source'], {cwd: root, stdio: 'pipe'});
    execFileSync('git', ['rm', name], {cwd: root, stdio: 'pipe'});
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'});
    const before = snapshot(root);
    assert.throws(() => initFromStarter({name: 'new-site', into: root}), /initialization source|Git history\/index contains source/);
    assert.deepEqual(snapshot(root), before);
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}), head);
  }
}));

test('shared planning directory symlinks still reject without writing to their outside target', () => sandbox(parent => {
  const outside = join(parent, 'outside');mkdirSync(outside);writeFileSync(join(outside, 'planning.md'), '# Keep shared materials\n');
  for (const name of ['content', 'scripts']) {
    const root = join(parent, `site-${name}`);mkdirSync(root);
    symlinkSync(outside, join(root, name), process.platform === 'win32' ? 'junction' : 'dir');
    const before = snapshot(outside);
    assert.throws(() => initFromStarter({name: 'new-site', into: root, git: false}), /must not traverse a symbolic link/);
    assert.deepEqual(snapshot(outside), before);
    assert.equal(existsSync(join(root, 'project.json')), false);
    assert.equal(lstatSync(join(root, name)).isSymbolicLink(), true);
  }
}));

test('new standalone siblings share the CLI and preserve the first website', () => sandbox(parent => {
  const first = initFromStarter({name: 'site-a', projectsRoot: parent, git: false});
  const before = snapshot(first);
  const second = initFromStarter({name: 'site-b', into: join(parent, 'site-b'), git: false});
  assert.deepEqual(snapshot(first), before);
  assert.deepEqual(buildLocalSitesStatus(parent).projects.map(item => item.projectRoot).sort(), [first, second].sort());
  for (const root of [first, second]) assert.ok(readFileSync(join(root, 'AGENTS.md'), 'utf8').includes(resolve('MJ-WP-builder.mjs')));
}));

test('initialization rejects a website nested through a real directory or alias before writes', () => sandbox(parent => {
  const first = initFromStarter({name: 'site-a', projectsRoot: parent, git: false});
  const alias = join(parent, 'alias');symlinkSync(first, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const before = snapshot(first);
  for (const base of [first, alias]) {
    assert.throws(() => initFromStarter({name: 'site-b', projectsRoot: base, git: false}), /inside another website workspace/);
    assert.equal(existsSync(join(base, 'site-b')), false);
  }
  assert.deepEqual(snapshot(first), before);
}));

test('planning workspaces and the Harness source also protect their directory boundary', () => sandbox(parent => {
  writeFileSync(join(parent, 'AGENTS.md'), '# New website\n<!-- MJ-WP-builder:workspace -->\n');
  assert.throws(() => initProject({name: 'site-b', projectsRoot: parent, git: false}), /inside another website workspace/);
  assert.equal(existsSync(join(parent, 'site-b')), false);
  assert.throws(() => initFromStarter({name: 'must-not-exist', projectsRoot: resolve('.'), git: false}), /separate from the Harness/);
  assert.equal(existsSync(resolve('must-not-exist')), false);
}));

test('initialization cannot wrap an existing website in a new parent project', () => sandbox(parent => {
  initFromStarter({name: 'site-a', projectsRoot: join(parent, 'customers'), git: false});
  const before = snapshot(parent);
  assert.throws(() => initFromStarter({name: 'site-b', into: parent, git: false}), /contains another website/);
  assert.deepEqual(snapshot(parent), before);
}));

test('tool/template directory conflicts explain both physical paths and retain all planning materials', () => sandbox(parent => {
  const source = join(parent, 'tools'); mkdirSync(source);
  writeFileSync(join(source, 'README.md'), 'Existing installation');
  const alias = join(parent, 'alias'); symlinkSync(source, alias, process.platform === 'win32' ? 'junction' : 'dir');
  writeFileSync(join(parent, 'brief.md'), 'Customer planning');
  const before = snapshot(parent);
  for (const target of [source, join(source, 'site'), parent, join(alias, 'site')]) {
    assert.throws(() => initializeProjectWorkspace({name: 'site', into: target, sources: [source], git: false}, () => {
      assert.fail('scaffolding must not start');
    }), error => {
      assert.match(error.message, /neither directory may contain the other/);
      assert.ok(error.message.includes(source));
      assert.match(error.message, /Website: .*\nHarness\/template: /);
      assert.match(error.message, /Preserve existing files/);
      return true;
    });
    assert.deepEqual(snapshot(parent), before);
  }
}));

test('existing source or website receipts never become a fresh workspace when configuration is absent', () => sandbox(parent => {
  for (const marker of ['theme', '.wordpress-builder', 'wp-config.php', 'package.json']) {
    const root = join(parent, marker.replaceAll('.', '-'));mkdirSync(root);
    writeFileSync(join(root, 'README.md'), 'Preserve me');
    if (['theme', '.wordpress-builder'].includes(marker)) mkdirSync(join(root, marker));
    else writeFileSync(join(root, marker), 'existing code or config');
    const before = snapshot(root);
    assert.throws(() => initFromStarter({name: 'new-site', into: root, git: false}), /resume the original project/);
    assert.deepEqual(snapshot(root), before);
  }
}));

test('Git retains deleted tracked source as evidence of an existing project', () => sandbox(root => {
  execFileSync('git', ['init', '-b', 'main'], {cwd: root, stdio: 'pipe'});
  writeFileSync(join(root, 'index.php'), '<?php echo "old website";');
  execFileSync('git', ['add', 'index.php'], {cwd: root, stdio: 'pipe'});
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Existing code'], {cwd: root, stdio: 'pipe'});
  execFileSync('git', ['rm', 'index.php'], {cwd: root, stdio: 'pipe'});
  assert.throws(() => initFromStarter({name: 'new-site', into: root}), /Git history\/index contains source/);
  assert.equal(existsSync(join(root, 'project.json')), false);
}));

test('invalid or conflicting planning documents reject before creating customer files', () => sandbox(parent => {
  for (const [name, agents] of [
    ['outside', '- Current summary: [State](<../outside.md>)\n'],
    ['outside-bare', '- Current summary: [State](../outside.md)\n'],
    ['absolute-bare', '- Current summary: [State](/outside.md)\n'],
    ['self-bare', '- Current summary: [State](AGENTS.md)\n'],
    ['empty', '- Current summary: [State]()\n'],
    ['whitespace', '- Current summary: [State]( )\n'],
    ['ambiguous', '- Current summary: [One](<docs/ONE.md>)\n- Current summary: [Two](<docs/TWO.md>)\n'],
    ['ambiguous-mixed', '- Current summary: [One](docs/ONE.md)\n- Current summary: [Two](<docs/TWO.md>)\n'],
    ['ambiguous-malformed', '- Current summary: [One](docs/ONE.md)\n- Current summary: [Two]()\n'],
    ['managed', '## Managed WordPress project\n<!-- MJ-WP-builder:project:start -->\n<!-- MJ-WP-builder:project:end -->'],
    ['managed-without-heading', '<!-- MJ-WP-builder:project:start -->\n<!-- MJ-WP-builder:project:end -->'],
  ]) {
    const root = join(parent, name);mkdirSync(root);writeFileSync(join(root, 'AGENTS.md'), agents);
    const before = snapshot(root);
    assert.throws(() => initFromStarter({name: 'new-site', into: root, git: false}), /Current summary|Ambiguous|managed website entry/);
    assert.deepEqual(snapshot(root), before);
  }
  const linked = join(parent, 'linked');mkdirSync(linked);
  const outside = join(parent, 'outside-docs');mkdirSync(outside);writeFileSync(join(outside, 'CURRENT.md'), 'Keep outside data');
  symlinkSync(outside, join(linked, 'docs'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => initFromStarter({name: 'new-site', into: linked, git: false}), /must not traverse a symbolic link/);
  assert.equal(readFileSync(join(outside, 'CURRENT.md'), 'utf8'), 'Keep outside data');
  assert.equal(lstatSync(join(linked, 'docs')).isSymbolicLink(), true);
  assert.equal(existsSync(join(linked, 'theme')), false);
}));

test('CLI --into selects the exact workspace and validates exclusive/missing directory flags', () => sandbox(parent => {
  const workspace = join(parent, '客户 workspace');mkdirSync(workspace);
  const run = args => spawnSync(process.execPath, [resolve('MJ-WP-builder.mjs'), ...args], {cwd: parent, encoding: 'utf8'});
  for (const args of [['init', 'site-one', '--into'], ['init', 'site-one', '--root'], ['init', 'site-one', '--root', parent, '--into', workspace]]) {
    const failed = run(args);assert.equal(failed.status, 1);assert.equal(existsSync(join(workspace, 'project.json')), false);
  }
  const created = run(['init', 'site-one', '--into', workspace, '--from-starter', '--no-git', '--json']);
  assert.equal(created.status, 0, created.stderr);
  assert.equal(JSON.parse(created.stdout).projectRoot, workspace);
  assert.equal(existsSync(join(workspace, 'theme/style.css')), true);
}));

test('initialization preserves a document created or edited while source is being prepared', () => sandbox(parent => {
  for (const name of ['AGENTS.md', '.gitignore']) {
    for (const existed of [false, true]) {
      const root = join(parent, `${name.replaceAll('.', '-')}-${existed}`);mkdirSync(root);
      if (existed) writeFileSync(join(root, name), 'Original planning text\n');
      const changed = 'Another writer saved this planning text\n';
      assert.throws(() => initializeProjectWorkspace({name: 'new-site', into: root, git: false}, stage => {
        writeFileSync(join(stage, 'project.json'), JSON.stringify({title: 'Fixture'}));
        writeFileSync(join(stage, 'AGENTS.md'), '# New source\n');
        writeFileSync(join(stage, '.gitignore'), '.wordpress-builder/\n');
        writeFileSync(join(stage, 'index.php'), '<?php echo "candidate";');
        writeFileSync(join(root, name), changed);
      }), /document changed during initialization/);
      assert.equal(readFileSync(join(root, name), 'utf8'), changed);
      assert.equal(existsSync(join(root, 'project.json')), false);
      assert.equal(existsSync(join(root, 'index.php')), false);
    }
  }
}));
