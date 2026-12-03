import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {main} from '../../harness/cli.mjs';
import {pageRobots, robotsAllows, verifyCorePages, verifyCoreSitemaps} from '../../harness/lib/indexing-checks.mjs';
import {indexingReminder, prepareReviewIndexing, readNativeIndexing, recordNewInstallationIndexing, releaseChecklistSchema, releaseSiteIndexing} from '../../harness/lib/indexing.mjs';
import {verifyRankMath} from '../../harness/lib/seo.mjs';
import {wordpressCoreOptions} from '../../harness/lib/wordpress-core.mjs';
import {commandContract} from '../../harness/lib/command-map.mjs';
const {Response, Headers} = globalThis;

function fixture(initial = 0) {
  const root = mkdtempSync(join(tmpdir(), 'builder-indexing-'));
  const project = {title: 'Owned', domain: 'owned.test', theme: 'owned-theme', plugin: 'owned-model', requiredPlugins: ['seo-by-rank-math'],
    hostinger: {user: 'u_owned', order: 42}, ssh: {host: 'ssh.owned.test', user: 'u_owned', keyPath: 'private-key', wpPath: '/owned'},
    seo: {initialIndexing: 'noindex'}};
  writeFileSync(join(root, 'project.json'), JSON.stringify(project));
  const checklist = {domain: project.domain, approvedForRelease: true, pages: [
    {role: 'home', path: '/', seoTitle: 'Owned & reliable', contentReviewed: true, seoTitleReviewed: true, contentMarkers: ['Verified factory capability']},
    {role: 'category', path: '/categories/core/', seoTitle: 'Core category | Owned', contentReviewed: true, seoTitleReviewed: true, contentMarkers: ['Reviewed category selection guide']},
  ]};
  const state = {blogPublic: initial, calls: [], visited: [], wrongTitle: false, missingContent: false, headerNoindex: false,
    pageNoindex: false, wrongCanonical: false, robots: 'User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n',
    loseWriteResponse: false, wrongHost: false, omitCategory: false};
  const ssh = {run: command => command.includes('if mkdir ') ? 'acquired' : '', wp: args => {
    state.calls.push(args);
    if (args[0] === 'cache') return 'Success';
    if (args[0] === 'plugin') return JSON.stringify([{name: 'seo-by-rank-math'}]);
    const code = args[1];
    const write = code.match(/update_option\('blog_public', '([01])'\)/);
    if (write) {
      state.blogPublic = Number(write[1]);
      if (state.loseWriteResponse) {state.loseWriteResponse = false; throw new Error('SSH response lost');}
    }
    if (code.includes('RANK_MATH_VERSION')) return JSON.stringify({version: '1.0.279', pro: false, registrationSkip: true, configured: true, frontend: true, blogPublic: state.blogPublic});
    return JSON.stringify({home: state.wrongHost ? 'https://foreign.test/' : 'https://owned.test/', blogPublic: state.blogPublic});
  }};
  const fetchImpl = async url => {
    const path = new URL(url).pathname;
    state.visited.push(path);
    if (path === '/robots.txt') return new Response(state.robots);
    if (path === '/sitemap_index.xml') return new Response('<sitemapindex><sitemap><loc>https://owned.test/page-sitemap.xml</loc></sitemap><sitemap><loc>https://owned.test/empty-sitemap.xml</loc></sitemap><sitemap><loc>https://owned.test/category-sitemap.xml</loc></sitemap></sitemapindex>', {headers: {'X-Robots-Tag': 'noindex'}});
    if (path === '/page-sitemap.xml') return new Response('<urlset><url><loc>https://owned.test/</loc></url></urlset>');
    if (path === '/category-sitemap.xml') return new Response(`<urlset>${state.omitCategory ? '' : '<url><loc>https://owned.test/categories/core/</loc></url>'}</urlset>`);
    if (path === '/empty-sitemap.xml') return new Response('No posts', {status: 404});
    const page = checklist.pages.find(item => item.path === path);
    if (!page) return new Response('Not core', {status: 404});
    const title = state.wrongTitle ? 'Wrong SEO title' : page.seoTitle.replace('&', '&amp;');
    const noindex = state.blogPublic === 0 || state.pageNoindex && page.role === 'category';
    const canonical = state.wrongCanonical ? 'https://foreign.test/' : url;
    return new Response(`<html><head><title>${title}</title><meta content="${noindex ? 'noindex' : 'follow'}" name="robots"><link href="${canonical}" rel="canonical"></head><body><main><h1>Reviewed</h1><p>${state.missingContent ? 'Missing' : page.contentMarkers[0]}</p></main></body></html>`,
      {headers: state.headerNoindex ? {'X-Robots-Tag': 'googlebot: noindex'} : {}});
  };
  return {root, project, checklist, state, ssh, fetchImpl, clean: () => rmSync(root, {recursive: true, force: true})};
}
const writes = state => state.calls.filter(args => /update_option\('blog_public'/.test(args[1] ?? '')).map(args => Number(args[1].match(/update_option\('blog_public', '([01])'\)/)[1]));

test('release checklist requires approved homepage and selected categories with actual titles/content', () => {
  const f = fixture();
  try {
    assert.equal(releaseChecklistSchema.safeParse(f.checklist).success, true);
    for (const value of [
      {...f.checklist, approvedForRelease: false}, {...f.checklist, pages: [f.checklist.pages[0]]},
      {...f.checklist, pages: f.checklist.pages.map(page => ({...page, seoTitleReviewed: false}))},
      {...f.checklist, pages: f.checklist.pages.map(page => ({...page, contentMarkers: []}))},
      {...f.checklist, pages: [...f.checklist.pages, {...f.checklist.pages[1], path: '//foreign.test/'}]},
      {...f.checklist, pages: [...f.checklist.pages, {...f.checklist.pages[1], path: '/categories/core'}]},
      {...f.checklist, pages: [f.checklist.pages[0], {...f.checklist.pages[1], path: '/categories/core/../../'}]},
      {...f.checklist, pages: [...f.checklist.pages, {...f.checklist.pages[1], path: '/categories/%63ore/'}]},
    ]) assert.equal(releaseChecklistSchema.safeParse(value).success, false);
    assert.equal(commandContract('configure-seo', ['--release', 'docs/release-checklist.json']).skill, 'MJ-WP-builder-delivery');
  } finally {f.clean();}
});

test('robots meta/header restrictions cannot be cancelled by another index tag', () => {
  assert.equal(pageRobots('<meta content="index" name="robots"><meta NAME=GOOGLEBOT content=none>').noindex, true);
  assert.equal(pageRobots('<meta name="robots" content="index">', new Headers({'x-robots-tag': 'googlebot: noindex'})).noindex, true);
  assert.equal(pageRobots('<script>const x="<meta name=robots content=noindex>"</script><!-- <meta name=robots content=noindex> -->').noindex, false);
  assert.equal(pageRobots('<meta name="robots" content="follow">', new Headers({'x-robots-tag': 'otherbot: noindex'})).noindex, false);
});

test('robots.txt respects selected Google groups, empty groups, wildcards, encoding and Allow precedence', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/categories/core/'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nAllow: /categories/', '/categories/core/'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nUser-agent: Googlebot/1.2\nAllow: /', '/'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow:\nUser-agent: Otherbot\nDisallow: /', '/'), true);
  assert.equal(robotsAllows('User-agent: Googlebot\nDisallow: /categories/\nUser-agent: Googlebot*\nAllow: /categories/core/', '/categories/core/'), true);
  assert.equal(robotsAllows('User-agent: *\nAllow: /page\nDisallow: /*.htm', '/page.htm'), false);
  assert.equal(robotsAllows('User-agent: *\nAllow: /page\nDisallow: /*.ph', '/page.php5'), true);
  assert.equal(robotsAllows('User-agent: *\nAllow: /\nDisallow: /$', '/'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /产品/', '/%E4%BA%A7%E5%93%81/core/'), false);
});

test('formal release opens only native indexing and checks core content/titles and actual sitemap coverage', async () => {
  const f = fixture();
  try {
    const result = await releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl});
    assert.equal(result.pass, true); assert.equal(f.state.blogPublic, 1);
    assert.deepEqual(writes(f.state), [1]);
    assert.equal(result.seo.sitemap.scope, 'reviewed-core-URLs');
    assert.ok(result.seo.sitemap.results.some(item => item.path === '/empty-sitemap.xml' && !item.pass), 'empty non-core type is not a content release gate');
    assert.ok(!f.state.calls.some(args => args[0] === 'eval-file' || args.includes('install') || args.includes('activate')));
    const receipt = join(f.root, '.wordpress-builder/evidence/release.json');
    if (process.platform !== 'win32') assert.equal(statSync(receipt).mode & 0o777, 0o600);
    assert.equal(JSON.parse(readFileSync(receipt, 'utf8')).manualAcceptance.googleIndexed, 'not-tested');
  } finally {f.clean();}
});

test('formal release and ordinary verification agree on active heading elements', async () => {
  const f = fixture(1);
  try {
    for (const [extra, expected] of [
      ['<template><h1>Unused title</h1></template><!-- <h1>Old</h1> --><script>"<h1>Later</h1>"</script>', true],
      ['<h1>Second active title</h1>', false],
    ]) {
      const result = await verifyCorePages('https://owned.test', f.checklist.pages, {publicIndexing: true, fetchImpl: async url => {
        const original = await f.fetchImpl(url);
        return new Response((await original.text()).replace('</main>', `${extra}</main>`), {status: original.status, headers: original.headers});
      }});
      assert.equal(result.pass, expected);
      assert.equal(result.results.every(page => page.failures.includes('expected one main heading')), !expected);
    }
  } finally {f.clean();}
});

for (const failure of ['wrongTitle', 'missingContent']) test(`${failure} stops formal release before opening native indexing`, async () => {
  const f = fixture();
  try {
    f.state[failure] = true;
    await assert.rejects(releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl}), /content\/SEO title/);
    assert.deepEqual(writes(f.state), []); assert.equal(f.state.blogPublic, 0);
  } finally {f.clean();}
});

for (const failure of ['headerNoindex', 'pageNoindex', 'wrongCanonical', 'omitCategory', 'robots']) test(`${failure} cannot produce a successful formal release`, async () => {
  const f = fixture();
  try {
    f.state[failure] = failure === 'robots' ? 'User-agent: *\nDisallow: /' : true;
    await assert.rejects(releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl}), /Formal release incomplete/);
    assert.deepEqual(writes(f.state), [1, 0]); assert.equal(f.state.blogPublic, 0);
    const receipt = JSON.parse(readFileSync(join(f.root, '.wordpress-builder/evidence/release.json'), 'utf8'));
    assert.equal(receipt.pass, false); assert.equal(receipt.recovery, 'native-option-restored-to-review');
  } finally {f.clean();}
});

test('manual native opening and repeated formal release preserve existing public choice', async () => {
  const f = fixture(1);
  try {
    await releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl});
    await releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl});
    assert.deepEqual(writes(f.state), []);
    f.state.pageNoindex = true;
    await assert.rejects(releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl}), /Formal release incomplete/);
    assert.equal(f.state.blogPublic, 1); assert.deepEqual(writes(f.state), []);
  } finally {f.clean();}
});

test('lost opening response is reconciled and restored without repeating the opening write', async () => {
  const f = fixture();
  try {
    f.state.loseWriteResponse = true;
    await assert.rejects(releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {fetchImpl: f.fetchImpl}), /SSH response lost/);
    assert.deepEqual(writes(f.state), [1, 0]); assert.equal(f.state.blogPublic, 0);
  } finally {f.clean();}
});

test('formal SEO verification never treats native noindex as a preview pass', async () => {
  const f = fixture();
  try {
    await assert.rejects(verifyRankMath(f.project, f.ssh, {expectedIndexing: 'public', fetchImpl: f.fetchImpl}), /preview noindex cannot pass/);
    assert.deepEqual(f.state.visited, []);
  } finally {f.clean();}
});

test('first-publish noindex is proven once and does not reset a later admin opening', () => {
  const f = fixture(1);
  try {
    recordNewInstallationIndexing(f.root, f.project, f.project.domain, 'u_owned');
    assert.equal(prepareReviewIndexing(f.root, f.project, f.ssh).allowed, false);
    assert.deepEqual(writes(f.state), [0]);
    f.state.blogPublic = 1;
    assert.equal(prepareReviewIndexing(f.root, f.project, f.ssh).scope, 'saved-choice-preserved');
    assert.equal(f.state.blogPublic, 1); assert.deepEqual(writes(f.state), [0]);
    assert.equal(Object.hasOwn(wordpressCoreOptions(f.project), 'blog_public'), false);
  } finally {f.clean();}
});

test('new local directory cannot silently close an unknown existing remote site', () => {
  const f = fixture(1);
  try {
    assert.throws(() => prepareReviewIndexing(f.root, f.project, f.ssh), /verified new first-publish target/);
    assert.deepEqual(writes(f.state), []);
    assert.equal(prepareReviewIndexing(f.root, {...f.project, seo: {}}, f.ssh).scope, 'legacy-preserved');
    writeFileSync(join(f.root, '.deploy-state.json'), JSON.stringify({domain: f.project.domain}));
    assert.equal(prepareReviewIndexing(f.root, f.project, f.ssh).scope, 'existing-site-preserved');
    assert.equal(f.state.blogPublic, 1);
  } finally {f.clean();}
});

test('lost initial noindex response reads back zero once and preserves later admin choice', () => {
  const f = fixture(1);
  try {
    recordNewInstallationIndexing(f.root, f.project, f.project.domain, 'u_owned');
    f.state.loseWriteResponse = true;
    assert.equal(prepareReviewIndexing(f.root, f.project, f.ssh).allowed, false);
    assert.deepEqual(writes(f.state), [0]);
    f.state.blogPublic = 1;
    assert.equal(prepareReviewIndexing(f.root, f.project, f.ssh).allowed, true);
  } finally {f.clean();}
});

test('native target identity mismatch prevents changing indexing', () => {
  const f = fixture(1);
  try {f.state.wrongHost = true; assert.throws(() => readNativeIndexing(f.project, f.ssh), /target identity/); assert.deepEqual(writes(f.state), []);}
  finally {f.clean();}
});

test('sitemap foreign children cannot be used to satisfy same-site core coverage', async () => {
  const urls = [];
  const result = await verifyCoreSitemaps('https://owned.test', ['/', '/categories/core/'], {fetchImpl: async url => {
    urls.push(url); return new Response('<sitemapindex><sitemap><loc>https://foreign.test/stolen.xml</loc></sitemap></sitemapindex>');
  }});
  assert.equal(result.pass, false); assert.deepEqual(urls, ['https://owned.test/sitemap_index.xml']);
});

test('a foreign release verification base and HTML masquerading as XML cannot pass', async () => {
  const f = fixture();
  try {
    await assert.rejects(releaseSiteIndexing(f.root, f.project, f.ssh, f.checklist, {base: 'https://foreign.test', fetchImpl: f.fetchImpl}), /another target/);
    assert.deepEqual(writes(f.state), []);
    const result = await verifyCoreSitemaps('https://owned.test', ['/'], {fetchImpl: async () => new Response('<html><body><urlset><loc>https://owned.test/</loc></urlset></body></html>')});
    assert.equal(result.pass, false);
  } finally {f.clean();}
});

test('CLI formal release emits clean JSON, locks target, and status surfaces missing/native-open release state', async () => {
  const f = fixture();
  try {
    const output = [], errors = [];
    const dependencies = {createSSH: () => f.ssh, fetchImpl: f.fetchImpl, clearHostingerCache: () => ({pass: true})};
    assert.equal(await main(['--project', f.root, 'status', '--json'], value => output.push(value), value => errors.push(value), dependencies), 0);
    assert.equal(JSON.parse(output.pop()).indexing.formalRelease, 'pending');
    writeFileSync(join(f.root, 'release.json'), JSON.stringify(f.checklist));
    assert.equal(await main(['--project', f.root, 'configure-seo', '--release', 'release.json', '--json'], value => output.push(value), value => errors.push(value), dependencies), 0, errors.join('\n'));
    assert.equal(output.length, 1); assert.equal(JSON.parse(output.pop()).pass, true);
    mkdirSync(join(f.root, 'docs'));
    writeFileSync(join(f.root, 'docs/release-checklist.json'), JSON.stringify(f.checklist));
    assert.equal(await main(['--project', f.root, 'configure-seo', '--release', '--json'], value => output.push(value), value => errors.push(value), dependencies), 0);
    assert.equal(output.length, 1); assert.equal(JSON.parse(output.pop()).pass, true);
    assert.equal(await main(['--project', f.root, 'status', '--json'], value => output.push(value), value => errors.push(value), dependencies), 0);
    assert.equal(JSON.parse(output.pop()).indexing.formalRelease, 'recorded');
    assert.deepEqual(errors, []);
    const reminder = indexingReminder(f.project, {allowed: false});
    assert.match(reminder, /SEARCH INDEXING IS STILL DISABLED/);
    assert.match(reminder, /uncheck/);
    assert.doesNotMatch(reminder, /DEPLOYED FOR REVIEW/);
  } finally {f.clean();}
});
