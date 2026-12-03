import {verifyRenderedAssets} from './asset-verify.mjs';
import {existsSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {headingReport} from './quality.mjs';

export function normalizeBase(base) {
  return String(base).replace(/\/$/, '');
}

export function samePageUrl(left, right) {
  if (!left || !right) return false;
  const route = url => url.pathname.replace(/\/+$/, '') || '/';
  return !left.username && !left.password && !right.username && !right.password &&
    left.origin === right.origin && route(left) === route(right) && left.search === right.search;
}

export async function fetchPage(base, path, {fetchImpl = fetch, timeoutMs = 15000, canonicalPath} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const requested = `${normalizeBase(base)}${path}`;
    const request = {
      signal: controller.signal,
      headers: {'Cache-Control': 'no-cache'},
      redirect: 'follow',
    };
    let redirect;
    if (canonicalPath !== undefined) {
      const canonical = new URL(`${normalizeBase(base)}${canonicalPath}`);
      if (canonical.origin !== new URL(requested).origin || canonical.hash || canonical.username || canonical.password) throw new Error('Invalid declared redirect destination');
      const initial = await fetchImpl(requested, {...request, redirect: 'manual'});
      const html = await initial.text();
      const location = initial.headers.get('location');
      const destination = location ? URL.parse(location, requested) : null;
      redirect = {status: initial.status, destination: destination?.href ?? null};
      if (![301, 308].includes(initial.status) || !destination || !samePageUrl(destination, canonical)) {
        return {response: initial, html, redirect, redirectError: 'Declared redirect did not return 301/308 to its expected canonical page'};
      }
      const response = await fetchImpl(canonical.href, request);
      return {response, html: await response.text(), redirect};
    }
    const response = await fetchImpl(requested, request);
    return {response, html: await response.text()};
  } finally {
    clearTimeout(timer);
  }
}

export function inspectPage(response, html, path, markers = []) {
  const headings = headingReport(html);
  const missingMarkers = markers.filter(marker => !html.includes(marker));
  const fatal = /There has been a critical error on this website/i.test(html);
  const availabilityPass = response.status === 200 && headings.h1 === 1 && missingMarkers.length === 0 && !fatal;
  return {
    path,
    status: response.status,
    h1: headings.h1,
    headings: headings.headings,
    skips: headings.skips,
    missingMarkers,
    fatal,
    availabilityPass,
    pass: availabilityPass && headings.skips === 0,
  };
}

export async function verifyPages(base, paths, markers = [], options = {}) {
  const results = [];
  const assetCache = new Map();
  for (const path of paths) {
    let attemptsLeft = options.transportRetries ?? 2;
    let result;
    for (;;) {
      try {
        const canonicalPath = Object.hasOwn(options.redirects ?? {}, path) ? options.redirects[path] : undefined;
        const {response, html, redirect, redirectError} = await fetchPage(base, path, {...options, canonicalPath});
        result = inspectPage(response, html, path, path === '/' ? markers : []);
        if (redirect) result.redirect = redirect;
        if (redirectError) {result.pass = false; result.availabilityPass = false; result.detail = redirectError;}
        if (response.url) {
          const requested = new URL(`${normalizeBase(base)}${canonicalPath ?? path}`);
          const final = new URL(response.url);
          result.finalUrl = final.href;
          // A trailing slash is canonicalization; every other destination needs an explicit expectation.
          if (!samePageUrl(requested, final)) {
            result.pass = false;
            result.availabilityPass = false;
            result.detail = `Unexpected redirect: ${requested.href} → ${final.href}`;
          }
        }
        if (options.assets !== false && result.availabilityPass) {
          result.assets = await verifyRenderedAssets(response.url || `${normalizeBase(base)}${path}`, html, {...options, cache: assetCache});
          if (!result.assets.pass) {result.pass = false; result.availabilityPass = false; result.detail = 'Rendered CSS, script or image is unreadable';}
        }
      } catch (error) {
        result = {path, status: 0, h1: 0, headings: 0, skips: 0, missingMarkers: [], fatal: false, availabilityPass: false, pass: false, detail: error.message};
      }
      // Retry only transport failures (status 0); HTTP failures are real answers.
      if (result.pass || result.status !== 0 || attemptsLeft === 0) break;
      attemptsLeft -= 1;
      if (options.transportRetryDelayMs) await new Promise(resolve => setTimeout(resolve, options.transportRetryDelayMs));
    }
    results.push(result);
  }
  return {pass: results.every(result => result.pass), availabilityPass: results.every(result => result.availabilityPass), results};
}

/** A starter that ships no media must also have no remote attachments after seed. */
export function isBlankMediaContract(projectRoot, project = {}) {
  if ((project.media?.sources ?? []).length) return false;
  const contentDir = project.paths?.content ?? 'content';
  const mediaMapPath = join(resolve(projectRoot), contentDir, 'media-map.json');
  if (!existsSync(mediaMapPath)) return false;
  try {
    const map = JSON.parse(readFileSync(mediaMapPath, 'utf8'));
    return map && typeof map === 'object' && Object.keys(map).length === 0;
  } catch {
    return false;
  }
}

// WP-CLI's count formatter emits one decimal integer. SSH captures stdout and
// stderr separately; mixed diagnostics on stdout are not trustworthy count data.
function parseCount(output) {
  const value = typeof output === 'string' ? output.trim() : '';
  if (!/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

export function contentCountLines(report) {
  const status = report.status === 'not-configured' ? 'NOT CONFIGURED' : report.pass ? 'PASS' : 'FAIL';
  return [
    `Content counts: ${status} (${report.executedChecks}/${report.configuredChecks} checks; ${report.wpQueries} WP-CLI reads)`,
    ...report.results.map(item => {
      const expectation = item.expected === undefined ? '' : `; ${item.comparison === 'equals' ? 'exactly' : 'minimum'} ${item.expected}`;
      const reason = item.reason ? ` (${item.reason})` : '';
      return `  ${item.pass ? 'OK' : 'FAIL'} ${item.label} (${item.kind ?? 'post'}:${item.postType}): ${item.count ?? 'unknown'}${expectation}${reason}`;
    }),
  ];
}

export async function verifyDatabase(project, options = {}) {
  let wpQueries = 0;
  const wp = args => {
    if (!options.wp) return '';
    wpQueries += 1;
    return options.wp(args);
  };
  const counts = project.contentCounts ?? [];
  const results = [];
  for (const item of counts) {
    const countArgs = item.kind === 'term'
      ? ['term', 'list', item.postType, '--format=count']
      : ['post', 'list', '--post_type=' + item.postType, '--format=count'];
    let attemptsLeft = options.wpRetries ?? 2;
    let output;
    for (;;) {
      try {
        output = wp(countArgs);
        break;
      } catch (error) {
        // Shared-host SSH connections drop intermittently; counts are read-only and safe to retry.
        if (attemptsLeft === 0 || !/timed out|connection|aborted/i.test(error.message)) throw error;
        attemptsLeft -= 1;
        if (options.wpRetryDelayMs) await new Promise(resolve => setTimeout(resolve, options.wpRetryDelayMs));
      }
    }
    const count = parseCount(output);
    const pass = count !== null && (item.expected === undefined || count >= item.expected);
    results.push({label: item.label, postType: item.postType, kind: item.kind, count, expected: item.expected, pass,
      ...(count === null ? {reason: 'invalid-count-output'} : {})});
  }
  if (options.blankMedia) {
    const managedIds = (options.managedMediaIds ?? []).map(Number);
    if (!managedIds.length) {
      // A zero-source Starter permits owner uploads after handover; it must not ship or import media.
      results.push({label: 'Harness-managed media', postType: 'attachment', kind: 'post', count: 0, expected: 0, comparison: 'equals', pass: true});
    } else {
      const output = wp(['post', 'list', '--post_type=attachment', '--post_status=any', '--fields=ID', '--format=csv']);
      const lines = typeof output === 'string' ? output.trim().split(/\r?\n/) : [];
      const remoteIds = lines.slice(1).map(parseCount);
      const valid = lines[0] === 'ID' && remoteIds.every(id => id !== null && id > 0) &&
        managedIds.every(id => Number.isSafeInteger(id) && id > 0);
      const count = valid ? remoteIds.filter(id => managedIds.includes(id)).length : null;
      results.push({label: 'Harness-managed media', postType: 'attachment', kind: 'post', count, expected: 0, comparison: 'equals', pass: count === 0,
        ...(count === null ? {reason: 'invalid-media-output'} : {})});
    }
  }
  const pass = results.every(item => item.pass);
  return {pass, status: results.length ? (pass ? 'passed' : 'failed') : 'not-configured', scope: 'content-counts',
    configuredChecks: counts.length + (options.blankMedia ? 1 : 0), executedChecks: results.length, wpQueries, results};
}
