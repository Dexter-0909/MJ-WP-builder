import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm, chmod, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, delimiter} from 'node:path';
import {auditProject, checkContent, checkRoutes, checkWordPressClasses, checkPhpSyntax, checkSourceStructure, checkTemplateAssignments, checkTemplateHeadings, headingReport} from '../../harness/lib/quality.mjs';
import {main} from '../../harness/cli.mjs';
import {inspectPage} from '../../harness/lib/verify.mjs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

test('route gate accepts native permalink styles and rejects unsafe paths or duplicates', () => {
  for (const route of ['/', '/guide/', '/guide', '/guide.html', '/?p=123', '/guide?part=1&part=2#details', '#details']) {
    assert.equal(checkRoutes('.', {livePages:[route]}).pass, true, route);
  }
  for (const route of ['https://other.test/', '//other.test/', '/\\other.test/', ' /guide', '/guide\n', 'javascript:alert(1)']) {
    assert.equal(checkRoutes('.', {livePages:[route]}).pass, false, route);
  }
  assert.equal(checkRoutes('.', {livePages:['/guide','/guide']}).pass, false);
});

test('Docker PHP syntax gate checks a theme and plugin in one container', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-php-batch-'));
  try {
    const files = [join(root, 'theme', 'index.php'), join(root, 'plugin', 'model.php')];
    const calls = [];
    const report = await checkPhpSyntax(files, {
      phpBin: 'docker:wordpress:cli-php8.3',
      execFile: (command, args, options) => {
        calls.push({command, args, options});
        const names = options.input.toString().split('\0').filter(Boolean);
        return names.map(name => `No syntax errors detected in ${name}`).join('\n');
      },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, 'docker');
    assert.deepEqual(calls[0].options.input.toString().split('\0').filter(Boolean), ['theme/index.php', 'plugin/model.php']);
    assert.equal(report.pass, true);
    assert.equal(report.checks.length, 2);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});

test('heading report finds one skipped heading', () => {
  const report = headingReport('<h1>Title</h1><h3>Too deep</h3><h2>Back</h2>', 'test');
  assert.equal(report.h1, 1);
  assert.equal(report.skips, 1);
  assert.equal(report.violations[0].level, 3);
});

test('heading inspection ignores inert markup but keeps real heading failures', () => {
  const inert = [
    '<!-- <h1>Old title</h1><h5>Comment</h5> -->',
    '<template><h1>Unused</h1><template><h6>Nested</h6></template></template>',
    '<script>const markup = "<h1>Later</h1><h5>Later</h5>";</script>',
    '<style>body::before { content: "<h1>Text</h1>" }</style>',
    '<textarea><h1>Editable text</h1></textarea>',
    '<div data-example="<h1>Attribute</h1>">&lt;h1&gt;Escaped&lt;/h1&gt;</div>',
  ];
  for (const extra of inert) {
    const html = `<h1>Products</h1>${extra}<h2>Specifications</h2>`;
    assert.deepEqual(headingReport(html), {headings: 2, h1: 1, skips: 0, violations: []}, extra);
    assert.equal(inspectPage({status: 200}, html, '/products/').pass, true, extra);
  }
  assert.equal(inspectPage({status: 200}, '<h1>A</h1><h1>B</h1>', '/').pass, false);
  assert.equal(headingReport('<H1 class="title">A</H1><h3>B</h3>').skips, 1);
});

test('template source scan excludes inactive HTML and retains PHP uncertainty', async () => {
  const root = await mkdtemp(join(tmpdir(), 'inert-source-headings-'));
  try {
    const html = '📦<h1>Home</h1><!-- <h5>Old</h5> --><template><h6>Later</h6></template><script>"<h4>Text</h4>"</script><h2>Products</h2>';
    await writeFile(join(root, 'landing.html'), html);
    assert.equal(checkTemplateHeadings(root).pass, true);
    assert.equal(checkTemplateHeadings(root).checks[0].headings, 2);
    await writeFile(join(root, 'index.php'), html + '<?php echo $section; ?><h4>Dynamic predecessor</h4>');
    const report = checkTemplateHeadings(root);
    assert.equal(report.pass, null);
    const php = report.checks.find(check => check.file.endsWith('index.php'));
    assert.equal(php.uncertain.length, 1);
    assert.equal(php.violations.length, 0);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('source headings do not invent output for PHP components or grant runtime acceptance', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dynamic-heading-helper-'));
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    const template = '<h1>Home</h1><?php render_section(); ?><h3>Range</h3>';
    await writeFile(join(root, 'index.php'), template);
    const report = checkTemplateHeadings(root);
    assert.equal(report.pass, null);
    assert.equal(report.status, 'requires-rendered-verification');
    assert.equal(report.checks[0].headings, 2);
    assert.equal(report.checks[0].uncertain.length, 1);
    assert.equal(report.checks[0].skips, 0);
    for (const [body, expected] of [['<h2>Equipment</h2>', true], ['', false]]) {
      const rendered = await php.run({code: `<?php function render_section() { echo '${body}'; } ?>${template}`});
      assert.equal(rendered.exitCode, 0, rendered.errors);
      assert.equal(inspectPage({status: 200}, rendered.text, '/').pass, expected);
    }
  } finally {php.exit(); await rm(root, {recursive: true, force: true});}
});

test('literal source heading violations still fail in HTML and PHP templates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'literal-heading-'));
  try {
    await writeFile(join(root, 'index.php'), '<?php get_header(); ?><h1>Home</h1><h3>Invalid</h3>');
    await writeFile(join(root, 'landing.html'), '<h1>Home</h1><h2>Valid</h2><h4>Invalid</h4>');
    const report = checkTemplateHeadings(root);
    assert.equal(report.pass, false);
    assert.equal(report.checks.every(check => check.pass === false && check.skips === 1), true);
    await writeFile(join(root, 'index.php'), '<?php get_header(); ?><h1>Home</h1><?php echo $middle; ?><h3>Maybe</h3><h5>Invalid</h5>');
    assert.equal(checkTemplateHeadings(root).pass, false);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('classic project audit detects missing plugin main and content JSON errors', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-audit-'));
  try {
    await mkdir(join(root, 'theme'), {recursive: true});
    await mkdir(join(root, 'plugin'), {recursive: true});
    await mkdir(join(root, 'content'), {recursive: true});
    await writeFile(join(root, 'theme/style.css'), '/*\nTheme Name: Demo\nVersion: 1.0\n*/\n');
    await writeFile(join(root, 'theme/functions.php'), '<?php\n');
    await writeFile(join(root, 'theme/index.php'), '<?php get_header(); ?><h1>Home</h1><?php get_footer();\n');
    await writeFile(join(root, 'plugin/wrong.php'), "<?php\ndefined('ABSPATH') || exit;\n");
    await writeFile(join(root, 'content/site-data.json'), '{bad');
    const project = {
      slug: 'demo', sourceProfile: 'starter', theme: 'demo-theme', plugin: 'demo-model', pluginMain: 'demo-model.php',
      requiredPlugins: [], disabledPlugins: [], contentMarkers: [], contentCounts: [],
      media: {sources: []}, seed: {enabled: true, script: 'scripts/seed.php', data: 'content/site-data.json'},
      paths: {theme: 'theme', plugin: 'plugin', content: 'content'},
    };
    const report = await auditProject(root, project, {phpBin: undefined});
    assert.equal(report.pass, false);
    const structure = report.gates.find(gate => gate.name === 'source-structure');
    assert.equal(structure.checks.find(check => check.name === 'plugin/main').pass, false);
    const content = report.gates.find(gate => gate.name === 'content-data');
    assert.equal(content.pass, false);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});

test('content gate flags raw angle brackets that WordPress text helpers would swallow', async () => {
  const {mkdtemp, writeFile, rm} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const root = await mkdtemp(join(tmpdir(), 'quality-content-'));
  try {
    await mkdirSafe(join(root, 'theme'));
    await mkdirSafe(join(root, 'plugin'));
    await mkdirSafe(join(root, 'content'));
    await writeFile(join(root, 'theme/style.css'), '/*\nTheme Name: Demo\nVersion: 1.0.0\n*/\n');
    await writeFile(join(root, 'theme/functions.php'), '<?php\n');
    await writeFile(join(root, 'theme/index.php'), '<?php get_header(); ?><h1>Home</h1><?php get_footer();');
    await writeFile(join(root, 'plugin/demo-model.php'), "<?php\ndefined('ABSPATH') || exit;\n");
    await writeFile(join(root, 'content/site-data.json'), JSON.stringify({
      terms: [], pages: {home: {content: '<p>ok</p>'}},
      products: [{excerpt: 'UGR<19 panel for offices'}],
    }));
    const project = {
      slug: 'demo', theme: 'demo-theme', plugin: 'demo-model', pluginMain: 'demo-model.php',
      requiredPlugins: [], disabledPlugins: [], contentMarkers: [], contentCounts: [],
      media: {sources: []}, seed: {enabled: true, script: 'scripts/seed.php', data: 'content/site-data.json'},
      paths: {theme: 'theme', plugin: 'plugin', content: 'content'},
    };
    const content = checkContent(root, project, {starterReference: true});
    assert.equal(content.pass, false);
    assert.match(JSON.stringify(content.checks), /UGR<19/);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});

test('custom source projects skip Starter route and template contracts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-custom-'));
  try {
    await mkdir(join(root, 'theme'), {recursive: true});
    await mkdir(join(root, 'plugin'), {recursive: true});
    await mkdir(join(root, 'content'), {recursive: true});
    await writeFile(join(root, 'theme/style.css'), '/*\nTheme Name: Custom\nVersion: 1.0\n*/\n');
    await writeFile(join(root, 'theme/functions.php'), '<?php\n');
    await writeFile(join(root, 'theme/index.php'), '<?php get_header(); ?><h1>Home</h1><?php get_footer();');
    await writeFile(join(root, 'plugin/custom-model.php'), "<?php\n/* Plugin Name: Custom Model */\ndefined('ABSPATH') || exit;\n");
    await writeFile(join(root, 'content/site-data.json'), JSON.stringify({terms: [], pages: []}));
    const project = {
      slug: 'custom', sourceProfile: 'custom', theme: 'custom-theme', plugin: 'custom-model',
      pluginMain: 'custom-model.php', livePages: ['/'], routeCount: 23,
      requiredPlugins: [], disabledPlugins: [], contentMarkers: [], contentCounts: [],
      media: {sources: []}, seed: {enabled: false, script: 'scripts/seed.php', data: 'content/site-data.json'},
      paths: {theme: 'theme', plugin: 'plugin', content: 'content'},
    };
    const report = await auditProject(root, project, {phpBin: 'wasm:8.3'});
    assert.equal(report.pass, true);
    assert.equal(report.gates.some(gate => gate.name === 'page-template-contract'), false);
    assert.equal(report.gates.some(gate => gate.name === 'ui-component-contracts'), false);
    const routes = report.gates.find(gate => gate.name === 'routes');
    assert.equal(routes.checks.some(check => check.name === 'count'), false);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});

test('WASM PHP lint rejects compile errors and continues without executing source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-wasm-'));
  try {
    const valid = join(root, 'valid.php');
    const invalid = join(root, 'invalid.php');
    const invalidBreak = join(root, 'break.php');
    const duplicateParameter = join(root, 'duplicate.php');
    const validAfterErrors = join(root, 'valid-after-errors.php');
    await writeFile(valid, "<?php throw new Exception('This must never execute');");
    await writeFile(invalid, '<?php function broken( {');
    await writeFile(invalidBreak, '<?php break;');
    await writeFile(duplicateParameter, '<?php function sample($a, $a) {}');
    await writeFile(validAfterErrors, "<?php function sample($a) {} throw new Exception('Still must not execute');");
    const files = [valid, invalid, invalidBreak, duplicateParameter, validAfterErrors];
    const report = await checkPhpSyntax(files, {phpBin: 'wasm:8.3'});
    assert.equal(report.status, 'tested');
    assert.equal(report.pass, false);
    assert.deepEqual(report.checks.map(check => check.file), files);
    assert.deepEqual(report.checks.map(check => check.pass), [true, false, false, false, true]);
    assert.match(report.version, /^8\.3\./);
    assert.match(report.checks[1].detail, /syntax|unexpected/i);
    assert.match(report.checks[2].detail, /break.*loop|switch/i);
    assert.match(report.checks[3].detail, /parameter.*\$a/i);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('WASM PHP checker fails closed on incomplete results or a worker timeout', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-wasm-failure-'));
  try {
    const file = join(root, 'valid.php');
    await writeFile(file, '<?php');
    for (const execFile of [
      () => JSON.stringify({version: '8.3.32', checks: []}),
      () => {throw Object.assign(new Error('worker timed out'), {code: 'ETIMEDOUT'});},
    ]) {
      const report = await checkPhpSyntax([file], {phpBin: 'wasm:8.3', execFile});
      assert.equal(report.pass, false);
      assert.equal(report.status, 'not-tested');
      assert.deepEqual(report.checks.map(check => [check.file, check.pass]), [[file, false]]);
      assert.match(report.checks[0].detail, /incomplete coverage|timed out/);
    }
  } finally {await rm(root, {recursive: true, force: true});}
});

test('missing syntax checker and omitted files cannot pass a source audit', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-coverage-'));
  try {
    await mkdir(join(root, 'theme'));
    await mkdir(join(root, 'plugin'));
    await writeFile(join(root, 'theme/style.css'), '/* Theme Name: Custom */');
    await writeFile(join(root, 'theme/index.php'), '<?php function broken( {');
    await writeFile(join(root, 'plugin/model.php'), '<?php /* Plugin Name: Model */');
    const project = {sourceProfile: 'custom', pluginMain: 'model.php', livePages: ['/'],
      paths: {theme: 'theme', plugin: 'plugin', content: 'content'}, seed: {data: 'content/site-data.json'}};
    const missing = await auditProject(root, project);
    assert.equal(missing.pass, false);
    assert.equal(missing.gates.find(gate => gate.name === 'php-syntax').status, 'not-tested');
    let checked = 0;
    for (let index = 0; index < 205; index++) await writeFile(join(root, 'theme', `part-${index}.php`), '<?php');
    const complete = await auditProject(root, project, {phpBin: 'fake-php', execFile: () => {checked++;}});
    assert.equal(checked, 207);
    assert.equal(complete.gates.find(gate => gate.name === 'php-syntax').checks.length, 207);
    const limited = await auditProject(root, project, {phpBin: 'fake-php', phpFileLimit: 200, execFile: () => {}});
    assert.equal(limited.pass, false);
    assert.match(limited.gates.find(gate => gate.name === 'php-syntax').checks.at(-1).detail, /7 PHP file/);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('custom minimum structure accepts a Block Theme and rejects missing entry files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-block-'));
  try {
    await mkdir(join(root, 'theme/templates'), {recursive: true});
    await mkdir(join(root, 'plugin'));
    const project = {pluginMain: 'model.php', paths: {theme: 'theme', plugin: 'plugin'}};
    assert.equal(checkSourceStructure(root, project).pass, false);
    await writeFile(join(root, 'theme/style.css'), '/* Theme Name: Block */');
    await writeFile(join(root, 'theme/theme.json'), '{"version":3}');
    await writeFile(join(root, 'theme/templates/index.html'), '<!-- wp:post-content /-->');
    await writeFile(join(root, 'plugin/model.php'), '<?php /* Plugin Name: Model */');
    assert.equal(checkSourceStructure(root, project).pass, true);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('check --json uses managed PHP without probing system PHP or Docker', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-cli-'));
  const previousPath = process.env.PATH;
  const previousProbeLog = process.env.HARNESS_PHP_PROBE_LOG;
  try {
    await mkdir(join(root, 'theme'));
    await mkdir(join(root, 'plugin'));
    await writeFile(join(root, 'project.json'), JSON.stringify({title: 'CLI test', domain: '',
      theme: 'test-theme', plugin: 'test-model', sourceProfile: 'custom', requiredPlugins: []}));
    await writeFile(join(root, 'theme/style.css'), '/* Theme Name: Custom */');
    await writeFile(join(root, 'theme/index.php'), '<?php');
    await writeFile(join(root, 'plugin/test-model.php'), '<?php /* Plugin Name: Model */');
    const probeLog = join(root, 'system-probes.log');
    if (process.platform !== 'win32') {
      const bin = join(root, 'bin');
      await mkdir(bin);
      for (const name of ['php', 'docker']) {
        const executable = join(bin, name);
        await writeFile(executable, '#!/bin/sh\nprintf "%s\\n" "$0 $*" >> "$HARNESS_PHP_PROBE_LOG"\nexit 0\n');
        await chmod(executable, 0o755);
      }
      process.env.HARNESS_PHP_PROBE_LOG = probeLog;
      process.env.PATH = bin + delimiter + (previousPath ?? '');
    }
    const output = [];
    assert.equal(await main(['--project', root, 'check', '--json'], line => output.push(line), line => output.push(line)), 0);
    assert.equal(output.length, 1);
    const report = JSON.parse(output[0]);
    assert.equal(report.pass, true);
    assert.equal(report.scope, 'source-checks');
    assert.deepEqual(report.runtimeRequirements, ['heading-hierarchy']);
    assert.equal(report.gates.find(gate => gate.name === 'heading-hierarchy').pass, null);
    const syntax = report.gates.find(gate => gate.name === 'php-syntax');
    assert.equal(syntax.backend, 'wasm:8.3');
    assert.match(syntax.version, /^8\.3\./);
    assert.equal(syntax.checks.length, 2);
    await writeFile(join(root, 'theme', 'break.php'), '<?php break;');
    output.length = 0;
    assert.equal(await main(['--project', root, 'check', '--json'], line => output.push(line), line => output.push(line)), 1);
    assert.equal(output.length, 1);
    const failed = JSON.parse(output[0]);
    assert.equal(failed.pass, false);
    assert.equal(failed.gates.find(gate => gate.name === 'php-syntax').pass, false);
    await assert.rejects(access(probeLog), {code: 'ENOENT'});
  } finally {
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    if (previousProbeLog === undefined) delete process.env.HARNESS_PHP_PROBE_LOG;
    else process.env.HARNESS_PHP_PROBE_LOG = previousProbeLog;
    await rm(root, {recursive: true, force: true});
  }
});

async function mkdirSafe(path) {
  const {mkdir} = await import('node:fs/promises');
  await mkdir(path, {recursive: true});
}

test('client Starter redesign can change header CSS selectors without failing reference style checks', async () => {
  const {initFromStarter}=await import('../../harness/init.mjs');
  const {loadProject}=await import('../../harness/lib/config.mjs');
  const {readFile}=await import('node:fs/promises');
  const parent=await mkdtemp(join(tmpdir(),'builder-redesign-check-'));
  try {
    const root=initFromStarter({name:'client-redesign',projectsRoot:parent,git:false});
    for (const path of ['theme/style.css','theme/header.php']) {
      const file=join(root,path); await writeFile(file,(await readFile(file,'utf8')).replaceAll('site-header','customer-header'));
    }
    const report=await auditProject(root,loadProject(root),{phpBin:'wasm:8.3'});
    assert.equal(report.pass,true);
    assert.equal(report.gates.some(gate=>gate.name==='ui-component-contracts'),false);
  } finally {await rm(parent,{recursive:true,force:true});}
});

test('Starter-derived client may rename templates, use slug layouts and remove unused examples while retaining binding checks', async () => {
  const {initFromStarter}=await import('../../harness/init.mjs');
  const {loadProject}=await import('../../harness/lib/config.mjs');
  const {readFile,rename}=await import('node:fs/promises');
  const parent=await mkdtemp(join(tmpdir(),'builder-client-contract-'));
  try {
    const root=initFromStarter({name:'client-contract',projectsRoot:parent,git:false});
    const plugin=join(root,'plugin/starter-model.php');
    await writeFile(plugin,(await readFile(plugin,'utf8')).replace("defined('ABSPATH')",'defined("ABSPATH")'));
    const about=join(root,'theme/page-templates/about.php');
    await writeFile(about,(await readFile(about,'utf8')).replace('Template Name: About page','Template Name: Client company'));
    await rename(about,join(root,'theme/page-templates/company.php'));
    await rm(join(root,'theme/page-templates/landing.php'));
    await rm(join(root,'config/editor-block-patterns.json'));
    await writeFile(join(root,'theme/page-custom.php'),'<?php ?><h1>Client layout</h1><div class="faq-item">A single client disclosure</div>');
    const project=loadProject(root);
    const customer=await auditProject(root,project,{phpBin:'wasm:8.3'});
    assert.equal(customer.pass,true,JSON.stringify(customer.gates.filter(g=>!g.pass)));
    assert.ok(!customer.gates.some(g=>['page-template-contract','component-duplication','editor-patterns'].includes(g.name)));
    const reference=await auditProject(root,project,{phpBin:'wasm:8.3',starterReference:true});
    assert.equal(reference.gates.find(g=>g.name==='page-template-contract').pass,false);
    assert.equal(reference.gates.find(g=>g.name==='editor-patterns').pass,false);
    await writeFile(join(root,'theme/page-custom.php'),"<?php field_text('unregistered_client_field');");
    const broken=await auditProject(root,project,{phpBin:'wasm:8.3'});
    assert.equal(broken.gates.find(g=>g.name==='acf-binding').pass,false);
  } finally {await rm(parent,{recursive:true,force:true});}
});

test('active native Page mappings validate file, header and post type; disabled historical seed is not a live contract', async () => {
  const root=await mkdtemp(join(tmpdir(),'builder-template-map-'));
  try {
    await mkdir(join(root,'theme/layouts'),{recursive:true});
    await mkdir(join(root,'content'));
    const project={paths:{theme:'theme'},seed:{enabled:true,data:'content/site-data.json'}};
    const data={pages:{company:{title:'Company',slug:'company'}},page_templates:{company:'layouts/company.php',unused:'retired.php'}};
    await writeFile(join(root,'content/site-data.json'),JSON.stringify(data));
    assert.equal(checkTemplateAssignments(root,project).pass,false);
    await writeFile(join(root,'theme/layouts/company.php'),'<?php\r/*\r * Template Name: Client company\r * Template Post Type: page, client_solution\r */');
    assert.equal(checkTemplateAssignments(root,project).pass,true);
    await writeFile(join(root,'theme/layouts/company.php'),'<?php\n/* Template Name: Product only */\n/* Template Post Type: starter_product */');
    assert.equal(checkTemplateAssignments(root,project).pass,false);
    for (const value of [false,'../outside.php','/tmp/outside.php','layouts/','layouts/missing.php']) {
      data.page_templates.company=value;
      await writeFile(join(root,'content/site-data.json'),JSON.stringify(data));
      assert.equal(checkTemplateAssignments(root,project).pass,false,String(value));
    }
    for (const value of ['', 'default']) {
      data.page_templates.company=value;
      await writeFile(join(root,'content/site-data.json'),JSON.stringify(data));
      assert.equal(checkTemplateAssignments(root,project).pass,true);
    }
    data.page_templates.company='missing.php';
    await writeFile(join(root,'content/site-data.json'),JSON.stringify(data));
    for (const invalid of [null,[],false]) {
      await writeFile(join(root,'content/site-data.json'),JSON.stringify({pages:{company:{}},page_templates:invalid}));
      assert.equal(checkTemplateAssignments(root,project).pass,false);
    }
    await writeFile(join(root,'content/site-data.json'),JSON.stringify(data));
    project.seed.enabled=false;
    assert.equal(checkTemplateAssignments(root,project).status,'not-required');
    assert.equal(checkTemplateAssignments(root,project).pass,true);
  } finally {await rm(root,{recursive:true,force:true});}
});


test('seed checks follow the active import, not Starter origin or historical collection names', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-seed-contract-'));
  try {
    await mkdir(join(root, 'content'));
    const data = join(root, 'content/input.json');
    const project = {sourceProfile: 'starter', paths: {theme: 'theme'}, seed: {enabled: false, data: 'content/input.json'}};
    await writeFile(data, '{obsolete invalid JSON');
    assert.equal(checkContent(root, project).status, 'not-required');
    project.seed.enabled = true;
    assert.equal(checkContent(root, project).pass, false);
    await rm(data);
    assert.equal(checkContent(root, project).pass, false, 'enabled missing input must fail');
    for (const value of [{catalog: []}, [{label: 'pressure < 5', image_key: 'custom-external-key'}], {products: []}]) {
      await writeFile(data, JSON.stringify(value));
      assert.equal(checkContent(root, project).pass, true);
      assert.equal(checkTemplateAssignments(root, project).pass, true);
    }
    await writeFile(data, JSON.stringify({products: [{image_key: 'absent', excerpt: 'UGR<19'}]}));
    const reference = checkContent(root, project, {starterReference: true});
    assert.equal(reference.pass, false);
    assert.deepEqual(reference.checks[0].missingMedia, ['absent']);
    assert.equal(reference.checks[0].strayAngleBrackets.length, 1);
  } finally {await rm(root, {recursive: true, force: true});}
});

test('native PHP class analysis honors imports, aliases, scopes and literal text', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quality-php-imports-'));
  try {
    await mkdir(join(root, 'theme'));
    const project = {paths: {theme: 'theme', plugin: 'plugin'}};
    const source = String.raw`<?php
namespace ClientA {
  use WP_Query;
  use WP_Post as WP_Article;
  use Vendor\{WP_Custom, function wp_helper};
  new WP_Query([]); new WP_Article(); new WP_Custom();
  $ok = $item instanceof WP_Query;
  // new WP_Missing();
  $text = 'new WP_String();';
  $doc = <<<'TEXT'
new WP_Heredoc();
TEXT;
  class WP_Local {} new WP_Local();
}
namespace ClientB {
  use function WP_Function;
  new WP_Query();
  new WP_Function();
  new \WP_Query();
}
namespace {new WP_Query();}
namespace ClientC {use WP_Query as WP_Imported; new WP_Imported();}
`;
    await writeFile(join(root, 'theme/test.php'), source);
    const report = checkWordPressClasses(root, project);
    assert.equal(report.status, 'tested');
    assert.deepEqual(report.checks.map(row => [row.namespace, row.class]), [['ClientB','WP_Query'],['ClientB','WP_Function']]);
    await writeFile(join(root, 'theme/test.php'), String.raw`<?php namespace Customer; use WP_Query; new WP_Query();`);
    assert.equal(checkWordPressClasses(root, project).pass, true);
  } finally {await rm(root, {recursive: true, force: true});}
});
