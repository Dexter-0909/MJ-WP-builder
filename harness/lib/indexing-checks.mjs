import {fetchPage, samePageUrl} from './verify.mjs';
import {headingReport} from './quality.mjs';

function text(value) {
  const entities = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“'};
  return String(value).replace(/&#(x[0-9a-f]+|\d+);|&([a-z]+);/gi, (match, numeric, named) => {
    if (!numeric) return entities[named.toLowerCase()] ?? match;
    const point = numeric[0].toLowerCase() === 'x' ? parseInt(numeric.slice(1), 16) : Number(numeric);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  }).replace(/\s+/g, ' ').trim();
}

function markup(html) {return html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');}
function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([a-z_:][-a-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    result[match[1].toLowerCase()] = text(match[2] ?? match[3] ?? match[4]);
  }
  return result;
}

/** Google web-search rules, including restrictive duplicates and applicable HTTP headers. */
export function pageRobots(html, headers) {
  const rules = [];
  for (const match of markup(html).matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if (['robots', 'googlebot'].includes(attrs.name?.toLowerCase())) rules.push(...(attrs.content ?? '').toLowerCase().split(/[\s,]+/));
  }
  let agent = '*';
  for (const part of (headers?.get('x-robots-tag') ?? '').toLowerCase().split(',')) {
    const scoped = part.trim().match(/^([a-z][a-z0-9_-]*):\s*(.*)$/);
    if (scoped) agent = scoped[1];
    if (['*', 'googlebot'].includes(agent)) rules.push(...(scoped?.[2] ?? part).trim().split(/\s+/));
  }
  return {noindex: rules.includes('noindex') || rules.includes('none'), rules: [...new Set(rules.filter(Boolean))]};
}

/** Only the reviewed homepage/category URLs are the content and title release gate. */
export async function verifyCorePages(base, pages, {fetchImpl = fetch, publicIndexing = false} = {}) {
  const results = [];
  for (const page of pages) {
    try {
      const {response, html} = await fetchPage(base, page.path, {fetchImpl});
      const source = markup(html);
      const titles = [...source.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)].map(match => text(match[1]));
      const body = source.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1] ?? source.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1] ?? '';
      const content = text(body.replace(/<[^>]+>/g, ' '));
      const missingMarkers = page.contentMarkers.filter(marker => !content.includes(text(marker)));
      const canonicals = [...source.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0]))
        .filter(attrs => (attrs.rel ?? '').toLowerCase().split(/\s+/).includes('canonical'));
      const expected = new URL(page.path, base);
      const canonical = canonicals.length === 1 && canonicals[0].href ? URL.parse(canonicals[0].href, expected) : null;
      const robots = pageRobots(source, response.headers);
      const failures = [];
      if (response.status !== 200) failures.push(`HTTP ${response.status}`);
      if (response.url && !samePageUrl(URL.parse(response.url), expected)) failures.push('unexpected redirect');
      if (titles.length !== 1 || titles[0] !== text(page.seoTitle)) failures.push('SEO title differs from reviewed title');
      if (missingMarkers.length) failures.push('reviewed core content missing');
      if (headingReport(html).h1 !== 1) failures.push('expected one main heading');
      if (/There has been a critical error on this website/i.test(source)) failures.push('WordPress fatal error');
      if (publicIndexing && robots.noindex) failures.push('effective noindex remains');
      if (publicIndexing && (!canonical || !samePageUrl(canonical, expected))) failures.push('canonical differs from core URL');
      results.push({path: page.path, role: page.role, status: response.status, title: titles[0] ?? null,
        robots, canonical: canonical?.href ?? null, missingMarkers, failures, pass: failures.length === 0});
    } catch (error) {results.push({path: page.path, role: page.role, status: 0, pass: false, failures: [error.message]});}
  }
  return {pass: results.every(result => result.pass), results};
}

function robotGroups(source) {
  const groups = [];
  let group;
  for (const line of source.split(/\r?\n/)) {
    const match = line.replace(/#.*$/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!match) continue;
    const key = match[1].toLowerCase(), value = match[2].trim();
    if (key === 'user-agent') {
      if (!group || group.startedRules) {group = {agents: [], rules: [], startedRules: false}; groups.push(group);}
      group.agents.push(value.toLowerCase());
    } else if (group && ['allow', 'disallow'].includes(key)) {
      group.startedRules = true;
      if (value) group.rules.push({allow: key === 'allow', path: value});
    }
  }
  const google = groups.filter(item => item.agents.some(agent => agent.split(/[/*]/, 1)[0].trim() === 'googlebot'));
  return (google.length ? google : groups.filter(item => item.agents.includes('*'))).flatMap(item => item.rules);
}

/** WordPress/Rank Math robots files: merged Googlebot groups, wildcards and longest Allow/Disallow. */
export function robotsAllows(source, path) {
  const encoded = value => Array.from(value).map(character => character.codePointAt(0) > 127 ? encodeURIComponent(character) : character).join('')
    .replace(/%[0-9a-f]{2}/gi, code => {
      const character = String.fromCharCode(parseInt(code.slice(1), 16));
      return /^[a-z0-9._~-]$/i.test(character) ? character : code.toUpperCase();
    });
  const matches = robotGroups(source).map(rule => ({...rule, path: encoded(rule.path)})).filter(rule => {
    const terminal = rule.path.endsWith('$');
    const pattern = (terminal ? rule.path.slice(0, -1) : rule.path).split('*')
      .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${pattern}${terminal ? '$' : ''}`).test(encoded(path));
  }).sort((a, b) => b.path.replace(/\*+$/, '').length - a.path.replace(/\*+$/, '').length || Number(b.allow) - Number(a.allow));
  return !matches.length || matches[0].allow;
}

export async function verifyRobotsAccess(base, paths, {fetchImpl = fetch} = {}) {
  try {
    const {response, html} = await fetchPage(base, '/robots.txt', {fetchImpl});
    if (response.url && new URL(response.url).origin !== new URL(base).origin) throw new Error('robots.txt redirects to another origin');
    // Google treats ordinary 4xx robots responses as no robots file; 429 is a server failure.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) return {pass: true, status: response.status, results: paths.map(path => ({path, allowed: true}))};
    if (response.status !== 200 || /<html\b/i.test(html)) throw new Error(`Unreadable robots.txt (${response.status})`);
    const results = paths.map(path => ({path, allowed: robotsAllows(html, new URL(path, base).pathname)}));
    return {pass: results.every(item => item.allowed), status: response.status, results};
  } catch (error) {return {pass: false, detail: error.message};}
}

function locations(xml) {
  return [...xml.matchAll(/<loc(?:\s[^>]*)?>([\s\S]*?)<\/loc\s*>/gi)].map(match => text(match[1].replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1')));
}

/** Actual Rank Math index/child maps; only reviewed core URLs are required, empty other types are not. */
export async function verifyCoreSitemaps(base, paths, {fetchImpl = fetch, maxMaps = 64} = {}) {
  const pending = ['/sitemap_index.xml'], seen = new Set(), found = new Set(), results = [];
  const expected = paths.map(path => new URL(path, base));
  while (pending.length && seen.size < maxMaps && found.size < expected.length) {
    const path = pending.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    try {
      const {response, html} = await fetchPage(base, path, {fetchImpl});
      const index = /<sitemapindex\b[\s\S]*<\/sitemapindex\s*>/i.test(html);
      const leaf = /<urlset\b[\s\S]*<\/urlset\s*>/i.test(html);
      if (response.status !== 200 || /<html\b/i.test(html) || !index && !leaf || response.url && new URL(response.url).origin !== new URL(base).origin) throw new Error(`Invalid XML sitemap (${response.status})`);
      for (const location of locations(html)) {
        const url = URL.parse(location);
        if (!url || url.origin !== new URL(base).origin || url.username || url.password || url.hash) continue;
        if (index) pending.push(url.pathname + url.search);
        else for (const wanted of expected) if (samePageUrl(url, wanted)) found.add(wanted.href);
      }
      results.push({path, status: response.status, isXml: true, pass: true});
    } catch (error) {results.push({path, pass: false, detail: error.message});}
  }
  const missing = expected.filter(url => !found.has(url.href)).map(url => url.pathname);
  return {pass: missing.length === 0, scope: 'reviewed-core-URLs', missing, results, limitReached: pending.length > 0 && seen.size >= maxMaps};
}
