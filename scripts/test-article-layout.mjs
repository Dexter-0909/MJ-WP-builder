#!/usr/bin/env node
/** Scoped real WordPress output checks; native editor and viewport evidence are recorded separately. */
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {randomBytes} from 'node:crypto';

const project = resolve(process.env.ARTICLE_TEST_PROJECT || '');
if (!process.env.ARTICLE_TEST_PROJECT) throw new Error('Supply an owned disposable ARTICLE_TEST_PROJECT');
const connection = JSON.parse(readFileSync(join(project, '.wordpress-builder/local/artifacts/connection.json'), 'utf8'));
const site = connection.site;
if (!['127.0.0.1', 'localhost'].includes(new URL(site).hostname) || process.env.ARTICLE_TEST_ALLOW_FIXTURES !== '1') throw new Error('Owned loopback fixture authorization required');
const output = resolve(process.env.ARTICLE_TEST_OUTPUT || '.lab/article-layout');
mkdirSync(output, {recursive: true, mode: 0o700});
const stateFile = join(output, 'fixture.json');
const auth = 'Basic ' + Buffer.from(connection.username + ':' + connection.password).toString('base64');
const mode = process.argv[2] || 'check';
if (!['setup', 'check', 'cleanup'].includes(mode)) throw new Error('Expected setup, check or cleanup');
const checks = [];
const check = (name, value) => { assert.ok(value, name); checks.push({name, result: 'PASS'}); };
async function api(path, method = 'GET', data) {
    const response = await fetch(site + '/wp-json/wp/v2/' + path, {
        method, headers: {Authorization: auth, ...(data ? {'Content-Type': 'application/json'} : {})},
        body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    if (!response.ok) throw new Error('WordPress REST ' + response.status + ': ' + (result.code || path));
    return result;
}
async function page(url) {
    const response = await fetch(url);
    assert.equal(response.status, 200, 'original public route');
    return response.text();
}
if (mode === 'setup') {
    const token = 'article-qa-' + randomBytes(5).toString('hex');
    const owner = await api('users/me');
    const state = {site, token, owner: owner.id, posts: [], categories: [], author: 0, media: 0};
    const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2), {mode: 0o600});
    save();
    const category = await api('categories', 'POST', {name: 'Article layout QA', slug: token});
    state.categories.push(category.id); save();
    const emptyCategory = await api('categories', 'POST', {name: 'Article empty QA', slug: token + '-empty'});
    state.categories.push(emptyCategory.id); save();
    const author = await api('users', 'POST', {username: token, email: token + '@example.test', password: randomBytes(28).toString('hex'), name: 'Article QA editor', description: 'This author biography belongs only to the isolated layout fixture.', roles: ['author']});
    state.author = author.id; save();
    let imageUrl = '';
    if (process.env.ARTICLE_TEST_IMAGE) {
        const image = readFileSync(resolve(process.env.ARTICLE_TEST_IMAGE));
        const response = await fetch(site + '/wp-json/wp/v2/media', {method: 'POST', headers: {Authorization: auth, 'Content-Type': 'image/jpeg', 'Content-Disposition': 'attachment; filename="' + token + '.jpg"'}, body: image});
        assert.ok(response.ok, 'fixture cover upload');
        const media = await response.json(); state.media = media.id; imageUrl = media.source_url; save();
        await api('media/' + media.id, 'POST', {alt_text: 'Illustrative excavator image for isolated testing', caption: 'Local layout fixture image.'});
    }
    let video = '';
    if (process.env.ARTICLE_TEST_VIDEO) {
        const response = await fetch(site + '/wp-json/wp/v2/media', {method: 'POST', headers: {Authorization: auth, 'Content-Type': 'video/mp4', 'Content-Disposition': 'attachment; filename="' + token + '.mp4"'}, body: readFileSync(resolve(process.env.ARTICLE_TEST_VIDEO))});
        assert.ok(response.ok, 'fixture video upload');
        const media = await response.json(); state.video = media.id; save();
        video = '<video controls><source src="' + media.source_url + '" type="video/mp4"></video>';
    }
    const paragraph = '<p>Choose equipment by the work it must perform, available space, access and the attachments needed. Confirm actual specifications with the supplier before ordering. This isolated article demonstrates native editing and readable typography.</p>';
    const table = '<table><thead><tr>' + Array.from({length: 8}, (_, i) => '<th>Comparison column ' + (i + 1) + '</th>').join('') + '</tr></thead><tbody><tr>' + Array.from({length: 8}, () => '<td>Confirm dimensions and configuration</td>').join('') + '</tr></tbody></table>';
    const content = '<h2>Choose a working area</h2>' + paragraph.repeat(2) + '<h3>Access and clearance</h3><ul><li>Measure access width.</li><li>Confirm ground conditions.</li></ul><h2>Compare configurations</h2>' + table + (imageUrl ? '<figure><img src="' + imageUrl + '" alt="Fixture inline media"><figcaption>Saved inline caption.</figcaption></figure>' : '') + video + '<h2>Compare configurations</h2>' + paragraph + '<blockquote><p>Match configuration to the actual task.</p></blockquote><pre><code>configuration = confirmed;</code></pre><h2>Final checklist</h2>' + paragraph.repeat(3) + '<p><a href="https://example.com/">Reference link</a></p>';
    for (const [key, data] of Object.entries({
        long: {title: 'How to choose a mini excavator for your project', content, excerpt: 'A practical demonstration of the single article reading layout.', featured_media: state.media, author: state.author, categories: [category.id]},
        related: {title: 'Related configuration guide', content: paragraph, author: state.author, featured_media: state.media, categories: [category.id]},
        short: {title: 'A short article without a cover or summary', content: paragraph, categories: [emptyCategory.id]},
        empty: {title: 'A long article title '.repeat(8), content: '', categories: [category.id]},
    })) {
        const post = await api('posts', 'POST', {...data, status: 'publish', slug: token + '-' + key});
        state.posts.push(post.id); state[key] = {id: post.id, url: post.link}; save();
    }
    // A real owned product and category for comparing the shared RFQ identity.
    const term = await api('product-categories', 'POST', {name: 'Article QA product range', slug: token + '-products'});
    state.productCategory = term.id; state.productCategoryUrl = term.link; save();
    const product = await api('products', 'POST', {title: 'Article QA shared form product', slug: token + '-product', status: 'publish', 'product-categories': [term.id]});
    state.product = product.id; state.productUrl = product.link; save();
    console.log(JSON.stringify({mode, site, long: state.long.url, short: state.short.url, stateFile}));
} else if (mode === 'cleanup') {
    const state = JSON.parse(readFileSync(stateFile, 'utf8'));
    assert.equal(state.site, site);
    for (const id of state.posts) {
        const post = await api('posts/' + id + '?context=edit');
        assert.ok(post.slug.startsWith(state.token), 'owned post before deletion');
        await api('posts/' + id + '?force=true', 'DELETE');
    }
    if (state.product) await api('products/' + state.product + '?force=true', 'DELETE');
    if (state.productCategory) await api('product-categories/' + state.productCategory, 'DELETE');
    for (const id of state.categories) await api('categories/' + id, 'DELETE');
    if (state.media) await api('media/' + state.media + '?force=true', 'DELETE');
    if (state.video) await api('media/' + state.video + '?force=true', 'DELETE');
    if (state.author) await api('users/' + state.author + '?force=true&reassign=' + state.owner, 'DELETE');
    console.log('Owned article fixtures removed; other data preserved');
} else {
    const state = JSON.parse(readFileSync(stateFile, 'utf8'));
    assert.equal(state.site, site);
    const html = await page(state.long.url);
    check('new owned template is served at the original post URL', html.includes('article-reading-grid'));
    check('single H1 and filtered native headings', (html.match(/<h1\b/g) || []).length === 1 && html.includes('id="compare-configurations"') && html.includes('id="compare-configurations-2"'));
    check('both responsive TOCs point to real unique headings', html.includes('href="#compare-configurations-2"') && html.includes('article-mobile-toc') && html.includes('article-desktop-toc'));
    check('saved native formatting is preserved', html.includes('<blockquote') && html.includes('<pre>'));
    if (state.media) check('cover and saved inline caption are preserved', html.includes('article-cover') && html.includes('Saved inline caption.'));
    if (state.video) check('uploaded video is preserved', html.includes('<video') && !html.includes('/fixture-video.mp4'));
    check('wide table has a locally focusable scrolling region', html.includes('class="article-table-scroll" role="region" aria-label="Scrollable table" tabindex="0"'));
    check('real author biography and related article links', html.includes('isolated layout fixture') && html.includes('article-related-heading') && html.includes(state.related.url));
    check('removed topic labels and promotional CTA band remain absent', !html.includes('class="article-tags"') && !html.includes('Have a question about this update?'));
    const formId = html.match(/data-form_id="(\d+)"/)?.[1];
    check('shared Fluent Forms instance with attribution is present', !!formId && html.includes('wb_attribution_payload'));
    for (const url of [state.productUrl, state.productCategoryUrl]) {
        const comparison = await page(url);
        check('article shares product/category form identity: ' + new URL(url).pathname, comparison.includes('data-form_id="' + formId + '"'));
    }
    const short = await page(state.short.url);
    check('short post has no empty TOC, cover, summary or fabricated author biography', !short.includes('article-mobile-toc') && !short.includes('article-desktop-toc') && !short.includes('class="article-cover"') && !short.includes('class="article-summary"') && !short.includes('class="article-author"'));
    check('last related article removed leaves no empty related section', !short.includes('article-related-heading'));
    const empty = await page(state.empty.url);
    check('long title and missing content still retain identity and contact path', empty.includes('article-intro') && empty.includes('product-inquiry'));
    check('exactly one Article schema owner from the installed SEO plugin', (html.match(/"@type"\s*:\s*"(?:BlogPosting|Article)"/g) || []).length === 1);
    const cssUrl = html.match(/href=['"]([^'"]*\/assets\/css\/article\.css[^'"]*)['"]/)?.[1]?.replaceAll('&amp;', '&');
    check('article stylesheet is actually enqueued', !!cssUrl);
    const css = await fetch(cssUrl); check('article CSS returns 200 with the candidate rules', css.ok && (await css.text()).includes('.article-reading-grid'));
    writeFileSync(join(output, 'output-checks.json'), JSON.stringify({site, mode, checks, fixture: state.token}, null, 2));
    console.log(JSON.stringify({checks: checks.length, result: 'PASS', evidence: join(output, 'output-checks.json')}));
}
