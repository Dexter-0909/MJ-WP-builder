import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadProject, projectSchema, normalizeLegacyProject} from '../../harness/lib/config.mjs';

test('project schema applies safe defaults and accepts minimal new projects', () => {
  const parsed = projectSchema.safeParse({
    title: 'Demo Site', theme: 'demo-theme', plugin: 'demo-model', domain: '',
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.paths.theme, 'theme');
  assert.deepEqual(parsed.data.requiredPlugins, ['advanced-custom-fields', 'seo-by-rank-math', 'fluentform', 'fluent-smtp', 'classic-editor']);
  assert.equal(parsed.data.mode, 'source');
  assert.equal(parsed.data.sourceProfile, 'custom');
  assert.equal(parsed.data.permalinkStructure, undefined, 'Loading a legacy project must not choose a new URL format');
});

test('legacy Starter projects are detected without forcing Starter rules onto custom projects', () => {
  const starter = normalizeLegacyProject({
    title: 'Starter', mode: 'source', theme: 'starter-theme', plugin: 'starter-model',
    requiredPlugins: ['advanced-custom-fields', 'seo-by-rank-math', 'fluentform', 'classic-editor'],
    routeCount: 24,
  });
  const custom = normalizeLegacyProject({
    title: 'Custom', mode: 'source', theme: 'custom-theme', plugin: 'custom-model',
    requiredPlugins: [],
  });
  assert.equal(starter.sourceProfile, 'starter');
  assert.equal(custom.sourceProfile, 'custom');
});

test('normalized planning importer is explicit, strict and bound to its script fingerprint', () => {
  const base = {title: 'Planning', theme: 'demo', plugin: 'model', domain: ''};
  assert.equal(projectSchema.parse(base).seed.planContract, undefined);
  const planContract = {kind: 'normalized-v2', scriptSha256: 'a'.repeat(64)};
  assert.deepEqual(projectSchema.parse({...base, seed: {planContract}}).seed.planContract, planContract);
  for (const value of [{kind: 'normalized-v2'}, {...planContract, kind: 'guess'}, {...planContract, scriptSha256: 'x'.repeat(64)}, {...planContract, skipReview: true}]) {
    assert.equal(projectSchema.safeParse({...base, seed: {planContract: value}}).success, false);
  }
});

test('legacy project fields are normalized into generic content counts', () => {
  const normalized = normalizeLegacyProject({
    title: 'Legacy', themeName: 'legacy-theme', pluginSlug: 'legacy-model',
    partPostType: 'legacy_part', guidePostType: 'legacy_guide', rfqPostType: 'legacy_rfq',
  });
  assert.equal(normalized.theme, 'legacy-theme');
  assert.deepEqual(normalized.contentCounts.map(item => item.postType), ['legacy_part', 'legacy_guide', 'legacy_rfq']);
});

test('loadProject resolves key paths and rejects unsafe slugs', () => {
  const root = mkdtempSync(join(tmpdir(), 'project-config-'));
  try {
    writeFileSync(join(root, 'project.json'), JSON.stringify({title: 'Config Fixture', theme: 'config-theme', plugin: 'config-model', pluginMain: 'site-model.php', domain: 'config.test', ssh: {host:'127.0.0.1', user:'fixture', keyPath:'keys/fixture', wpPath:'/tmp/wp'}}));
    const project = loadProject(root);
    assert.equal(project.title, 'Config Fixture');
    assert.equal(project.pluginMain, 'site-model.php');
    assert.equal(project.ssh.keyPath, join(root, 'keys/fixture'));
  } finally { rmSync(root, {recursive: true, force: true}); }
  assert.equal(projectSchema.safeParse({title: 'Bad', theme: 'Bad', plugin: 'x', domain: ''}).success, false);
});

test('database recovery defaults to production files-only and requires both disposable declarations', () => {
  const base = {title:'Policy',domain:'policy.test',theme:'demo',plugin:'model'};
  const defaults = projectSchema.parse(base);
  assert.equal(defaults.environment,'production'); assert.equal(defaults.recoveryPolicy,'files-only');
  assert.equal(projectSchema.safeParse({...base,recoveryPolicy:'disposable-test'}).success,false);
  assert.equal(projectSchema.safeParse({...base,environment:'test',recoveryPolicy:'disposable-test'}).success,true);
});

test('explicit core URL selection and alias expectations reject unsafe or unverified destinations', () => {
  const base = {title: 'URL contract', domain: '', theme: 'demo', plugin: 'model', livePages: ['/old/', '/articles/owned/']};
  for (const permalinkStructure of ['/%postname%/', '/%year%/%monthnum%/%day%/%postname%/', '/index.php/%post_id%', '']) {
    assert.equal(projectSchema.parse({...base, permalinkStructure}).permalinkStructure, permalinkStructure);
  }
  for (const permalinkStructure of ['https://other.test/', '//other.test/', '/%postname%/?page=1', '/bad\\path/', '/line\nbreak/']) {
    assert.equal(projectSchema.safeParse({...base, permalinkStructure}).success, false);
  }
  assert.deepEqual(projectSchema.parse({...base, routeRedirects: {'/old/': '/articles/owned/'}}).routeRedirects, {'/old/': '/articles/owned/'});
  for (const routeRedirects of [{'/old/': 'https://other.test/'}, {'/old/': '//other.test/'}, {'/old/': '/missing/'},
    {'/old/': '//[invalid/'},
    {'/missing/': '/articles/owned/'}, {'/old/': '/old/'}, {'/old/': '/articles/owned/', '/articles/owned/': '/old/'}]) {
    assert.equal(projectSchema.safeParse({...base, routeRedirects}).success, false, JSON.stringify(routeRedirects));
  }
});
