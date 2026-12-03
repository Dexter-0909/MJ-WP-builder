#!/usr/bin/env node
/** Accept real WordPress and native editor receipts, then verify the actual original Home route. */
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {basename, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {initFromStarter} from '../harness/init.mjs';
import {importMedia} from '../harness/lib/ops.mjs';
const directory = process.env.HOME_V2_RECEIPTS;
const site = process.env.HOME_V2_SITE;
assert.ok(directory && site, 'HOME_V2_RECEIPTS and HOME_V2_SITE are required');
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(site).hostname), 'Owned local site required');
// Exercise real project generation and media discovery; record WP-CLI calls without remote writes.
const distributionRoot = mkdtempSync(resolve(tmpdir(), 'home-media-distribution-'));
let mediaDistribution;
try {
    const generated = initFromStarter({name: 'home-media-qa', projectsRoot: distributionRoot, git: false, showroom: 'excavator'});
    const project = JSON.parse(readFileSync(resolve(generated, 'project.json'), 'utf8'));
    const imported = [];
    const transfers = [];
    const map = await importMedia(generated, project, {
        run() {},
        rsync(local, remote) {assert.ok(existsSync(local)); transfers.push({local: local.replace(generated, '<project>'), remote});},
        wp(args) {assert.deepEqual(args.slice(0, 2), ['media', 'import']); imported.push(basename(args[2])); return String(imported.length);},
    });
    const expected = ['home-factory-banner-v2', 'home-evidence-map-v1', 'home-sample-document', ...['a', 'b', 'c', 'd', 'e', 'f'].map(letter => `home-client-placeholder-${letter}`)];
    for (const key of expected) assert.ok(Number.isInteger(map[key]) && map[key] > 0, `Generated media import coverage: ${key}`);
    assert.ok(!imported.some(file => file.endsWith('.json')), 'Prompt metadata is not uploaded as media');
    assert.ok(transfers.some(row => row.local.endsWith('/content/showroom-media/home')));
    mediaDistribution = {pass: true, mode: 'Real init + importer discovery; WP-CLI command capture only', expected, imported, transfers};
    writeFileSync(resolve(directory, 'media-distribution.json'), JSON.stringify(mediaDistribution, null, 2));
} finally {
    rmSync(distributionRoot, {recursive: true, force: true});
}
const read = name => JSON.parse(readFileSync(resolve(directory, name), 'utf8'));
const native = read('native-checks.json');
assert.equal(native.success, true);
assert.equal(native.data.pass, true);
assert.ok(native.data.checks.length >= 20);
for (const check of native.data.checks) assert.equal(check.pass, true, check.name);
const populated = read('evidence-native-populated.json');
assert.equal(populated.reopened.title, 'Manufacturing expertise. Built for your market.');
assert.ok(populated.reopened.intro.length > 0);
assert.equal(populated.reopened.imageVisible, true);
assert.equal(populated.front.facts, 4);
assert.equal(populated.front.certifications, 1);
assert.equal(populated.front.forms, 1);
const empty = read('evidence-native-empty.json');
assert.equal(empty.reopened.intro, '');
assert.equal(empty.reopened.imageVisible, true);
assert.ok(empty.reopened.title.length > 0);
assert.equal(empty.reopened.facts, false);
assert.equal(empty.reopened.certifications, false);
assert.equal(empty.front.bands, 0, 'Title and background alone do not render empty proof');
assert.equal(empty.front.forms, 1);
const states = read('visual-checks.json');
for (const name of ['desktop', 'tablet', 'mobile', 'narrow']) {
    const state = states.find(row => row.state === name);
    assert.ok(state, name);
    assert.equal(state.overflow, false, name);
    assert.equal(state.broken.length, 0, name);
    assert.equal(state.forms, 1, name);
    assert.equal(state.formPosition, 'static', name);
    assert.equal(state.h1, 1, name);
}
const desktop = states.find(row => row.state === 'desktop');
assert.equal(desktop.heroFullWidth, true);
assert.equal(desktop.heroHeadingColor, 'rgb(255, 255, 255)');
assert.equal(desktop.inquiryColumns, 2);
assert.equal(desktop.proofAfterQuality, true);
assert.equal(desktop.proofBeforeApplications, true);
assert.equal(desktop.proofBackgroundLoaded, true);
assert.equal(desktop.rangeColumns, 4);
assert.equal(desktop.formWidth, 430);
for (const name of ['mobile', 'narrow']) {
    const state = states.find(row => row.state === name);
    assert.equal(state.heroFullWidth, true, name);
    assert.equal(state.inquiryColumns, 1, name);
    assert.equal(state.applicationColumns, 1, name);
}
const cleanup = read('cleanup.json');
assert.equal(cleanup.success, true);
assert.equal(cleanup.data.trashed, native.data.id);
const response = await fetch(site);
assert.equal(response.status, 200);
const html = await response.text();
assert.equal((html.match(/<main id="main"/g) || []).length, 1);
assert.equal((html.match(/<h1\b/g) || []).length, 1);
assert.equal((html.match(/<form[^>]+class="[^"]*fluent_form_3/g) || []).length, 1);
assert.ok(!html.includes('critical error'));
assert.ok(!html.includes('Category content test'));
for (const module of ['home-proof-band', 'home-ranges', 'home-company-band', 'home-delivery', 'home-quality', 'home-applications', 'home-process', 'home-articles', 'home-faq-inquiry']) assert.ok(html.includes(module), module);
assert.ok(!html.includes('Client logo examples'));
assert.ok(!html.includes('Placeholder logos for this demo.'));
assert.ok(!html.includes('Let’s discuss your requirements'));
assert.ok(!html.includes('home-inquiry-band'));
assert.ok(html.includes('>FAQs</h2>'));
assert.ok(html.indexOf('home-quality') < html.indexOf('home-proof-band'));
assert.ok(html.indexOf('home-proof-band') < html.indexOf('home-applications'));
assert.ok(html.includes('home-proof-background'));
assert.ok(html.includes('Manufacturing expertise. Built for your market.'));
const proofStates = read('proof-visual-checks.json');
for (const state of proofStates) {
    assert.equal(state.overflow, false);
    assert.equal(state.facts, 4);
    assert.equal(state.certifications, 1);
    assert.ok(state.factColumns >= 2);
}
assert.equal(proofStates.length, 2);
const articleSection = html.split('home-band home-articles')[1]?.split('</section>')[0] || '';
assert.ok(!articleSection.includes('blog-meta'));
assert.ok(!articleSection.includes('Read article'));
const stylesheet = html.match(/href=['"]([^'"]*\/assets\/css\/home\.css[^'"]*)['"]/);
assert.ok(stylesheet, 'Home stylesheet on original route');
assert.equal((await fetch(stylesheet[1].replaceAll('&amp;', '&'))).status, 200);
const links = read('links.json');
assert.ok(links.length >= 8);
for (const link of links) assert.equal(link.status, 200, link.url);
writeFileSync(resolve(directory, 'output.json'), JSON.stringify({pass: true, native: native.data.checks, populated, empty, states, links, mediaDistribution, originalRoute: site}, null, 2));
console.log(`PASS ${native.data.checks.length} real PHP checks; native evidence save/clear, four responsive states, ${links.length} links, original Home route and nine Home media import keys`);
