import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initFromStarter, initProject} from '../../harness/init.mjs';
import {loadProject} from '../../harness/lib/config.mjs';
import {writeProjectAgents} from '../../harness/lib/project-agents.mjs';
import {localRuntimeVersions} from '../../harness/lib/local-content.mjs';

test('fresh previews request latest stable and existing previews keep their core unless explicitly selected', () => {
  assert.deepEqual(localRuntimeVersions(), {wp:'latest', php:'8.3'});
  assert.deepEqual(localRuntimeVersions({}, '6.9.12'), {wp:'6.9.12', php:'8.3'});
  assert.deepEqual(localRuntimeVersions({wp:'7.1.5'}, '6.9.12'), {wp:'7.1.5', php:'8.3'});
});

function assertRuntimeRequirements(source, runtime) {
  for (const [header, actual] of [['Requires at least', runtime.wp], ['Requires PHP', runtime.php]]) {
    const required = source.match(new RegExp(header + ':\\s*([\\d.]+)'))?.[1];
    assert.ok(required, header + ' must be declared');
    const segments = value => value.split('.').map(Number);
    const minimum = segments(required);
    const available = segments(actual);
    let difference = 0;
    for (let i = 0; i < Math.max(minimum.length, available.length); i++) {
      difference = (available[i] ?? 0) - (minimum[i] ?? 0);
      if (difference) break;
    }
    assert.ok(difference >= 0, `${header}: ${required} exceeds default local ${actual}`);
  }
}

test('generated custom theme and business plugin can use WordPress 7.1.5 and default PHP', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-init-runtime-'));
  try {
    const root = initProject({name: 'custom-runtime', projectsRoot: parent, git: false});
    const project = loadProject(root);
    const runtime = localRuntimeVersions({wp:'7.1.5'});
    for (const file of ['theme/style.css', join(project.paths.plugin, project.pluginMain)]) {
      assertRuntimeRequirements(readFileSync(join(root, file), 'utf8'), runtime);
    }
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});

test('init scaffolds a generic classic theme and valid config', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-init-'));
  try {
    const root = initProject({name: 'demo-site', projectsRoot: parent, git: false});
    const project = loadProject(root);
    assert.equal(project.theme, 'demo-site-theme');
    assert.equal(project.seo.initialIndexing, 'noindex');
    assert.equal(JSON.parse(readFileSync(join(root, 'docs/release-checklist.json'))).approvedForRelease, false);
    assert.match(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /Formal complete publication/);
    assert.equal(project.permalinkStructure, '/%postname%/');
    assert.equal(project.plugin, 'demo-site-model');
    assert.equal(project.pluginMain, 'demo-site-model.php');
    assert.deepEqual(project.requiredPlugins, ['advanced-custom-fields-pro', 'seo-by-rank-math', 'fluentform', 'fluent-smtp', 'classic-editor', 'google-site-kit', 'gtranslate', 'tidio-live-chat', 'litespeed-cache']);
    assert.deepEqual(project.pluginVersions, JSON.parse(readFileSync('config/wordpress-plugins.json', 'utf8')).classicStarter.wordpressOrgVersions);
    assert.equal(existsSync(join(root, 'vendor/acf-pro.zip')), false);
    assert.equal(project.acfPro, undefined);
    assert.equal(existsSync(join(root, 'theme/functions.php')), true);
    assert.equal(existsSync(join(root, 'plugin/demo-site-model.php')), true);
    assert.equal(existsSync(join(root, 'plugin/site-model.php')), false);
    assert.equal(project.inquiryAttribution.required,true);
    assert.equal(project.inquiryAttachments.required,true);
    for(const file of ["includes/inquiry-attachments.php","includes/inquiry-attachment-field.php","assets/js/inquiry-attachments.js","assets/css/inquiry-attachments.css"]) assert.equal(existsSync(join(root,project.paths.plugin,file)),true);
    assert.equal(readFileSync(join(root,'docs/INQUIRY-ATTRIBUTION.md'),'utf8'),readFileSync('examples/classic-b2b-starter/docs/INQUIRY-ATTRIBUTION.md','utf8'), 'the customer receives the current attribution contract unchanged');
    for (const relative of [project.inquiryAttribution.module,project.inquiryAttribution.script]) {
      assert.equal(readFileSync(join(root,'plugin',relative),'utf8'),readFileSync(join('examples/classic-b2b-starter/plugin',relative),'utf8'));
    }
    assert.match(readFileSync(join(root,'plugin/demo-site-model.php'),'utf8'),/\\WordPressBuilder\\Attribution\\Module::boot/);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/verify-form readback --operation/);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/hide empty modules, wrappers and navigation together/);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/bind one complete content editor to each template using native ACF Location Rules/);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/Rich category landing pages needing publishing\/preview use a Page\/CPT linked to taxonomy classification/);
    assert.equal(existsSync(join(root, 'theme/single-site_product.php')), false);
    assert.equal(existsSync(join(root, 'theme/theme.json')), false);
    assert.match(await import('node:fs').then(fs => fs.readFileSync(join(root, 'project.json'), 'utf8')), /demo-site_product/);
    assert.match(await import('node:fs').then(fs => fs.readFileSync(join(root, '.gitignore'), 'utf8')), /\.content-state\.json/);
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});

test('init rejects non-kebab-case names before writes', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-init-bad-'));
  try {
    assert.throws(() => initProject({name: 'Bad Name', projectsRoot: parent, git: false}), /kebab-case/);
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});

test('init --from-starter copies the B2B starter into a safe live project', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-starter-init-'));
  try {
    const root = initFromStarter({name: 'factory-site', projectsRoot: parent, git: false});
    const project = loadProject(root);
    assert.equal(project.seo.initialIndexing, 'noindex');
    assert.equal(JSON.parse(readFileSync(join(root, 'docs/release-checklist.json'))).approvedForRelease, false);
    assert.equal(existsSync(join(root, 'docs/RELEASE-CHECKLIST.md')), true);
    assert.equal(project.permalinkStructure, '/%postname%/');
    assert.equal(project.title, 'factory-site');
    assert.equal(project.slug, 'factory-site');
    assert.equal(project.domain, '');
    assert.equal(project.theme, 'b2b-starter-theme');
    assert.equal(project.plugin, 'starter-model');
    assert.equal(project.seed.enabled, false);
    assert.equal(project.showroom, undefined);
    assert.deepEqual(project.livePages, ['/']);
    const data = JSON.parse((await import('node:fs')).readFileSync(join(root, 'content/site-data.json'), 'utf8'));
    assert.deepEqual(data.products, []);
    assert.deepEqual(data.terms, []);
    assert.deepEqual(data.global_options, {});
    assert.deepEqual(readdirSync(join(root, 'content'), {recursive: true}).filter(file => /\.html?$/i.test(file)), [],
      'Neutral initialization must not distribute old business-copy fragments outside the disabled seed');
    assert.equal(project.ssh, undefined);
    assert.equal(existsSync(join(root, 'project.json')), true);
    assert.equal(existsSync(join(root, 'theme/templates/products/standard.php')), true);
    assert.equal(existsSync(join(root, 'plugin/starter-model.php')), true);
    assert.equal(project.inquiryAttribution.required,true);
    assert.equal(project.inquiryAttachments.required,true);
    for(const file of ["includes/inquiry-attachments.php","includes/inquiry-attachment-field.php","assets/js/inquiry-attachments.js","assets/css/inquiry-attachments.css"]) assert.equal(existsSync(join(root,project.paths.plugin,file)),true);
    assert.equal(readFileSync(join(root,'docs/INQUIRY-ATTRIBUTION.md'),'utf8'),readFileSync('examples/classic-b2b-starter/docs/INQUIRY-ATTRIBUTION.md','utf8'), 'the customer receives the current attribution contract unchanged');
    assert.equal(existsSync(join(root,'plugin',project.inquiryAttribution.script)),true);
    assert.equal(existsSync(join(root, 'config/editor-block-patterns.json')), true);
    assert.deepEqual(project.requiredPlugins, ['advanced-custom-fields-pro', 'seo-by-rank-math', 'fluentform', 'fluent-smtp', 'classic-editor', 'google-site-kit', 'gtranslate', 'tidio-live-chat', 'litespeed-cache']);
    assert.deepEqual(project.pluginVersions, JSON.parse(readFileSync('config/wordpress-plugins.json', 'utf8')).classicStarter.wordpressOrgVersions);
    assert.equal(existsSync(join(root, 'vendor/acf-pro.zip')), false);
    assert.equal(project.acfPro, undefined);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/empty → one valid item → partial rows → delete last item/);
    assert.match(readFileSync(join(root,'AGENTS.md'),'utf8'),/allow unrelated templates to own different schemas/);
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});

test('project capsule refresh carries CMS visibility rules without overwriting customer instructions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-project-capsule-'));
  const path = join(root, 'AGENTS.md');
  const prefix = '# Customer rules\n\nKeep this approved content owner.\n\n';
  const suffix = '\n## Customer acceptance\nKeep this project-specific field map.\n';
  try {
    writeFileSync(path, prefix + '<!-- MJ-WP-builder:project:start -->\nObsolete capsule\n<!-- MJ-WP-builder:project:end -->' + suffix);
    const project = {title: 'Custom Design', mode: 'source', sourceProfile: 'custom'};
    writeProjectAgents(root, project);
    const first = readFileSync(path, 'utf8');
    assert.ok(first.startsWith(prefix));
    assert.ok(first.endsWith(suffix));
    assert.doesNotMatch(first, /Obsolete capsule/);
    assert.match(first, /saved empty values must not revive legacy content/);
    assert.match(first, /the customer's own design/);
    assert.match(first, /Template CMS ownership/);
    assert.match(first, /preserve hidden values/);
    assert.match(first, /mode expresses code custody, not publication stage/);
    assert.match(first, /Local-only work does not authorize public provisioning/);
    assert.match(first, /no full deploy\/reseed for ordinary content changes/);
    assert.match(first, /A new record is not a new CPT/);
    writeProjectAgents(root, project);
    assert.equal(readFileSync(path, 'utf8'), first);
    writeProjectAgents(root, {...project, mode: 'external'});
    const external = readFileSync(path, 'utf8');
    assert.ok(external.startsWith(prefix) && external.endsWith(suffix));
    assert.match(external, /Preserve external historical editor pages/);
    assert.match(external, /Do not provision, deploy, update, seed or synchronize local code/);
    assert.match(external, /supported destination CLI\/API operations/);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});

test('excavator showroom is explicit and kept separate from client initialization', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-showroom-init-'));
  try {
    const root = initFromStarter({name: 'showroom-test', projectsRoot: parent, git: false, showroom: 'excavator'});
    const project = loadProject(root);
    const data = JSON.parse((await import('node:fs')).readFileSync(join(root, 'content/site-data.json'), 'utf8'));
    assert.equal(project.showroom, 'excavator');
    assert.equal(project.seed.enabled, true);
    assert.ok(data.terms.some(item => item.slug === '1-ton-mini-excavators'));
    assert.ok(data.terms.some(item => item.slug === '2-ton-mini-excavators'));
    assert.ok(data.products.length >= 2);
    assert.equal(data.industries.length, 2);
    for (const industry of data.industries) {
      assert.equal(industry.status, 'publish');
      assert.ok(industry.acf.industry_planning_rows.length >= 3);
      assert.equal(industry.acf.industry_modules.length, 2);
      for (const module of industry.acf.industry_modules) assert.ok(module.image_key && module.body);
      assert.ok(industry.acf.industry_faq.length >= 2);
      assert.ok(industry.product_slugs.length >= 1);
      assert.ok(industry.product_slugs.every(slug => data.products.some(product => product.slug === slug)));
      assert.ok(project.livePages.includes('/industries/' + industry.slug + '/'));
    }
    assert.ok(project.livePages.includes('/industries/'));
    assert.equal(existsSync(join(root, 'content/showroom-media/industries/landscaping-planting-v1.webp')), true);
    assert.equal(existsSync(join(root, 'content/showroom-media/products/demo-mini-excavator.jpg')), true);
    assert.equal(existsSync(join(root, 'content/showroom-media/products/demo-6ton-excavator.jpg')), true);
    assert.equal(data.products.some(item => item.gallery_keys?.length > 1), true);
    assert.ok(new Set(data.products.map(item => item.image_key)).size >= 4);
    assert.throws(() => initFromStarter({name: 'bad-showroom', projectsRoot: parent, git: false, showroom: 'missing'}), /Unknown showroom/);
    assert.equal(existsSync(join(parent, 'bad-showroom')), false);
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});

test('precision-components showroom uses the same starter with its own media and category tree', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'harness-precision-init-'));
  try {
    const root = initFromStarter({name: 'precision-test', projectsRoot: parent, git: false, showroom: 'precision-components'});
    const project = loadProject(root);
    const data = JSON.parse((await import('node:fs')).readFileSync(join(root, 'content/site-data.json'), 'utf8'));
    assert.equal(project.showroom, 'precision-components');
    assert.equal(project.seed.enabled, true);
    assert.equal(project.seo.organization, 'Precision Components Demo');
    assert.equal(existsSync(join(root, 'content/showroom-media/products/demo-machined-shafts.jpg')), true);
    assert.ok(data.terms.some(item => item.parent === 'precision-components'));
    assert.ok(data.products.every(item => item.gallery_keys?.length > 0));
  } finally {
    await rm(parent, {recursive: true, force: true});
  }
});
