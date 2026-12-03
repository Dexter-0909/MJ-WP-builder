#!/usr/bin/env node
/** Check the scoped, real WordPress native-action receipt plus original article output. */
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const path = process.env.ARTICLE_AUTHOR_RECEIPT;
assert.ok(path, 'Supply the receipt from the native author QA action');
const receipt = JSON.parse(readFileSync(resolve(path), 'utf8'));
assert.equal(receipt.success, true);
assert.equal(receipt.data.pass, true);
assert.ok(receipt.data.checks.length >= 12);
for (const check of receipt.data.checks) assert.equal(check.pass, true, check.name);
const site = process.env.ARTICLE_AUTHOR_SITE;
assert.ok(site && ['127.0.0.1', 'localhost'].includes(new URL(site).hostname), 'Owned local WordPress required');
const routes = process.env.ARTICLE_AUTHOR_ROUTES?.split(',') || ['mini-excavator-transport-checklist/', 'excavator-attachment-compatibility/'];
const results = [];
for (const route of routes) {
    const url = new URL(route, site).href;
    const response = await fetch(url);
    assert.equal(response.status, 200, url);
    const html = await response.text();
    assert.equal((html.match(/<aside class="article-author[" ]/g) || []).length, 1);
    assert.ok(html.includes('Alex Morgan') && html.includes('article-author-socials'));
    assert.ok(!html.includes('View all articles') && !html.includes('critical error'));
    const scripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    const graph = scripts.flatMap(script => script['@graph'] || [script]);
    const articles = graph.filter(node => ['Article', 'BlogPosting', 'NewsArticle'].includes(node['@type']) || (Array.isArray(node['@type']) && node['@type'].some(type => ['Article', 'BlogPosting', 'NewsArticle'].includes(type))));
    assert.equal(articles.length, 1, 'One SEO-owned article graph');
    const identity = Array.isArray(articles[0].author) ? articles[0].author[0] : articles[0].author;
    const person = identity?.['@id'] ? graph.find(node => node['@id'] === identity['@id']) : identity;
    assert.equal(person?.name, 'Alex Morgan', 'Visible and schema author identity agree');
    results.push({url, pass: true, schemaAuthor: person.name});
}
writeFileSync(resolve(process.env.ARTICLE_AUTHOR_OUTPUT || '.lab/article-author-1002/output.json'), JSON.stringify({checks: receipt.data.checks, results, environment: receipt.data.environment}, null, 2));
console.log('PASS ' + receipt.data.checks.length + ' real PHP checks and ' + results.length + ' original article routes/schema');
