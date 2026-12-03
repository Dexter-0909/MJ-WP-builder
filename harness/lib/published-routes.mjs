import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {modelKeyError} from './model-keys.mjs';

export const publishedRouteLimits = Object.freeze({pageSize: 100, maxObjects: 2000, maxBytes: 4 * 1024 * 1024, timeoutMs: 30000});
const marker = 'wordpress-builder-published-routes/1';
const schemaVersion = 'wordpress-builder-published-inventory/1';
const internalTypes = ['attachment', 'revision', 'nav_menu_item', 'custom_css', 'customize_changeset', 'oembed_cache', 'user_request', 'wp_block', 'wp_template', 'wp_template_part', 'wp_navigation', 'wp_global_styles', 'wp_font_family', 'wp_font_face'];
const internalTaxonomies = ['nav_menu', 'wp_theme', 'wp_template_part_area'];
const integer = z.number().int().nonnegative().safe();
const id = integer.positive();
const urlValue = z.string().min(1).max(65536).nullable();
const postKey = z.string().refine(value => !modelKeyError(value, 'post'));
const termKey = z.string().refine(value => !modelKeyError(value, 'term'));
const canonicalPostSchema = z.discriminatedUnion('status', [
  z.object({status: z.literal('resolved'), method: z.literal('url-to-postid-existing-rules/1'), rewriteRulesSha256: z.string().regex(/^[a-f0-9]{64}$/),
    post: z.object({model: postKey, id, url: z.string().min(1).max(65536)}).strict()}).strict(),
  z.object({status: z.literal('unresolved'), reason: z.enum(['missing-rewrite-rules', 'invalid-rewrite-rules', 'unsupported-hook', 'resolver-failed', 'unresolved', 'backing-mismatch', 'snapshot-drift'])}).strict(),
]);
// Keep registration flags intact. Eligibility comes from official viewability,
// including the post-type filter, rather than guessing from public/queryable.
const modelFlags = {public: z.boolean(), publiclyQueryable: z.boolean(), builtin: z.boolean(), showInRest: z.boolean(), viewable: z.literal(true)};
const scopeSchema = z.object({
  postTypes: z.array(z.object({name: postKey, ...modelFlags, hasArchive: z.boolean()}).strict()).max(2000),
  taxonomies: z.array(z.object({name: termKey, ...modelFlags, objectTypes: z.array(postKey).min(1).max(2000)}).strict()).max(2000),
  excludedModels: z.array(z.object({kind: z.enum(['post', 'term']), model: z.string().min(1).max(32), reason: z.enum(['internal', 'not-viewable', 'no-public-object-type'])}).strict()).max(4000),
  hideEmpty: z.literal(false),
  queryContext: z.literal('wp-cli-current-filters'),
}).strict();
const targetSchema = z.object({homeUrl: z.string(), siteUrl: z.string(), showOnFront: z.enum(['posts', 'page']), pageOnFront: integer, pageForPosts: integer}).strict();
const snapshotSchema = z.object({target: targetSchema, scope: scopeSchema}).strict();
const postRecord = z.object({kind: z.literal('post'), model: postKey, id, url: urlValue, status: z.enum(['publish', 'draft', 'private', 'pending', 'future', 'trash', 'auto-draft', 'inherit']), passwordProtected: z.boolean()}).strict();
const termRecord = z.object({kind: z.literal('term'), model: termKey, id, url: urlValue, empty: z.boolean(), canonicalPost: canonicalPostSchema.optional()}).strict();
const entryRecord = z.discriminatedUnion('kind', [
  z.object({kind: z.literal('home'), model: z.literal('page').nullable(), id: id.nullable(), url: urlValue}).strict(),
  z.object({kind: z.literal('posts'), model: z.enum(['page', 'post']), id: id.nullable(), url: urlValue}).strict(),
  z.object({kind: z.literal('archive'), model: postKey, id: z.null(), url: urlValue}).strict(),
]);
const pageSchema = z.object({index: id, offset: integer, limit: id.max(100), ids: z.array(id).max(100), total: integer}).strict();
const collectionSchema = z.object({kind: z.enum(['post', 'term']), model: z.string(), expectedBefore: integer, expectedAfter: integer,
  pages: z.array(pageSchema).max(2000), records: z.array(z.discriminatedUnion('kind', [postRecord, termRecord])).max(2000), exhausted: z.boolean()}).strict();
const receiptBase = {marker: z.literal(marker), requestId: z.string().uuid(), limits: z.object({pageSize: id, maxObjects: id, maxBytes: id, timeoutMs: id}).strict()};
const receiptSchema = z.discriminatedUnion('status', [
  z.object({...receiptBase, status: z.enum(['complete', 'partial']), finished: z.literal(true), before: snapshotSchema, after: snapshotSchema,
    entries: z.array(entryRecord).max(2000), collections: z.array(collectionSchema).max(4000)}).strict(),
  z.object({...receiptBase, status: z.literal('failed'), finished: z.literal(false), failure: z.enum(['query-failed', 'output-limit'])}).strict(),
]);
const sourceKey = record => [record.kind, record.model ?? '', record.id ?? ''].join(':');
const collectionKey = value => value.kind + ':' + value.model;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const unique = values => new Set(values).size === values.length;
const gap = (code, detail = {}) => ({code, ...detail});
const unsafeUrlWhitespace = value => [...value].some(character => character.codePointAt(0) <= 32 || character.codePointAt(0) === 127);

function getLimits(overrides = {}) {
  const limits = {...publishedRouteLimits, ...overrides};
  if (Object.keys(overrides).some(key => !(key in publishedRouteLimits)) || Object.entries(limits).some(([key, value]) => !Number.isSafeInteger(value) || value < 1 || value > publishedRouteLimits[key])) throw new Error('invalid-limits');
  return limits;
}

// domain is the actual public-origin contract used by CLI/verify. remote.siteUrl,
// when present, also binds the installed WP path; it never overrides domain.
function expectedTarget(project) {
  if (typeof project?.domain !== 'string' || !/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(project.domain)) throw new Error('project-target-required');
  const origin = new URL('https://' + project.domain).origin;
  const installed = project.remote?.siteUrl;
  if (installed !== undefined) {
    const parsed = new URL(installed);
    if (parsed.origin !== origin || parsed.username || parsed.password || parsed.search || parsed.hash || unsafeUrlWhitespace(installed) || installed.includes('#') || installed.includes('?') || installed.includes('\\')) throw new Error('project-target-invalid');
  }
  return {origin, siteUrl: installed === undefined ? null : installed.replace(/\/$/, '')};
}

function targetMatches(actual, expected) {
  try {
    return ['homeUrl', 'siteUrl'].every(key => {
      const raw = actual[key];
      const value = new URL(raw);
      return /^https:\/\//i.test(raw) && !unsafeUrlWhitespace(raw) && !raw.includes('#') && (key === 'homeUrl' || !raw.includes('?')) && !raw.includes('\\') && value.origin === expected.origin && !value.username && !value.password;
    }) && (expected.siteUrl === null || actual.siteUrl.replace(/\/$/, '') === expected.siteUrl);
  } catch { return false; }
}

function scopeValid(scope) {
  const posts = scope.postTypes.map(row => row.name);
  const terms = scope.taxonomies.map(row => row.name);
  const excluded = scope.excludedModels.map(collectionKey);
  const registered = new Set([...posts, ...scope.excludedModels.filter(row => row.kind === 'post').map(row => row.model)]);
  return unique(posts) && unique(terms) && unique(excluded) && registered.has('page') && registered.has('post')
    && !posts.some(name => internalTypes.includes(name)) && !terms.some(name => internalTaxonomies.includes(name))
    && scope.taxonomies.every(row => row.publiclyQueryable && unique(row.objectTypes) && row.objectTypes.some(name => posts.includes(name)))
    && !scope.excludedModels.some(row => (row.kind === 'post' ? posts : terms).includes(row.model));
}

function normalizeScope(scope) {
  return {...scope, postTypes: [...scope.postTypes].sort((a, b) => a.name.localeCompare(b.name)),
    taxonomies: scope.taxonomies.map(row => ({...row, objectTypes: [...row.objectTypes].sort()})).sort((a, b) => a.name.localeCompare(b.name)),
    excludedModels: [...scope.excludedModels].sort((a, b) => collectionKey(a).localeCompare(collectionKey(b)))};
}

function declaredModelGaps(project, scope) {
  const declared = [
    ...(project.contentCounts ?? []).map(row => ({kind: row.kind === 'term' ? 'term' : 'post', model: row.postType})),
    ...(project.seo?.postTypes ?? []).map(row => ({kind: 'post', model: row.name})),
    ...(project.seo?.taxonomies ?? []).map(row => ({kind: 'term', model: row.name})),
  ];
  const registered = new Set([...scope.postTypes.map(row => 'post:' + row.name), ...scope.taxonomies.map(row => 'term:' + row.name), ...scope.excludedModels.map(collectionKey)]);
  return [...new Set(declared.filter(row => !registered.has(collectionKey(row))).map(collectionKey))].map(model => gap('declared-model-missing', {model}));
}

function validateCollections(receipt, limits) {
  const gaps = [];
  const records = [];
  const coverage = [];
  const scope = receipt.before.scope;
  const expected = new Set([...scope.postTypes.map(row => 'post:' + row.name), ...scope.taxonomies.map(row => 'term:' + row.name)]);
  const observedCollections = new Set();
  const globalPostIds = new Set();
  let observedObjects = receipt.entries.length;
  for (const collection of receipt.collections) {
    const key = collectionKey(collection);
    if (!expected.has(key) || observedCollections.has(key)) throw new Error('protocol-collection-scope');
    observedCollections.add(key);
    const fail = code => gaps.push(gap(code, {collection: key}));
    const ids = new Set();
    let offset = 0;
    let previousId = 0;
    for (const [index, page] of collection.pages.entries()) {
      const remaining = limits.maxObjects - observedObjects;
      if (remaining < 1 || page.limit !== Math.min(limits.pageSize, remaining)) throw new Error('protocol-page-budget');
      if (page.index !== index + 1 || page.offset !== offset || page.ids.length > page.limit || page.ids.some(value => value <= previousId)) fail('page-sequence');
      if (page.total !== collection.expectedBefore) fail('count-drift');
      for (const value of page.ids) {
        if (value <= previousId || ids.has(value)) fail('duplicate-or-unordered-id');
        if (collection.kind === 'post') {
          if (globalPostIds.has(value)) fail('post-id-ownership');
          globalPostIds.add(value);
        }
        ids.add(value);
        previousId = value;
      }
      observedObjects += page.ids.length;
      offset += page.ids.length;
      if (observedObjects > limits.maxObjects) throw new Error('protocol-object-limit');
      if (!page.ids.length && offset < collection.expectedBefore) fail('missing-page');
    }
    const seenRecords = new Set();
    for (const row of collection.records) {
      if (row.kind !== collection.kind || row.model !== collection.model) throw new Error('protocol-record-scope');
      if (!ids.has(row.id) || seenRecords.has(row.id)) {fail('record-id-mismatch'); continue;}
      seenRecords.add(row.id);
      if (row.kind === 'post' && (row.status !== 'publish' || row.passwordProtected)) {fail('non-public-record'); continue;}
      records.push({...row});
    }
    if (seenRecords.size !== ids.size) fail('missing-record');
    if (collection.expectedBefore !== collection.expectedAfter) fail('count-drift');
    if (ids.size !== collection.expectedBefore || !collection.exhausted) fail('collection-incomplete');
    coverage.push({kind: collection.kind, model: collection.model, expectedBefore: collection.expectedBefore, expectedAfter: collection.expectedAfter,
      observed: ids.size, exhausted: collection.exhausted, pages: collection.pages.map(page => ({...page, ids: [...page.ids]}))});
  }
  for (const key of expected) if (!observedCollections.has(key)) gaps.push(gap('missing-collection', {collection: key}));
  return {gaps, records, coverage, observedObjects};
}

function validateEntries(receipt, records) {
  const target = receipt.before.target;
  const expected = new Map([['home', {kind: 'home', model: target.showOnFront === 'page' ? 'page' : null, id: target.showOnFront === 'page' ? target.pageOnFront : null}]]);
  if (target.showOnFront === 'posts' || target.pageForPosts > 0) expected.set('posts', {kind: 'posts', model: target.showOnFront === 'posts' ? 'post' : 'page', id: target.showOnFront === 'posts' ? null : target.pageForPosts});
  for (const row of receipt.before.scope.postTypes) if (!['page', 'post'].includes(row.name) && row.hasArchive) expected.set('archive:' + row.name, {kind: 'archive', model: row.name, id: null});
  const gaps = [];
  const valid = [];
  const seen = new Set();
  for (const row of receipt.entries) {
    const key = row.kind === 'archive' ? 'archive:' + row.model : row.kind;
    const wanted = expected.get(key);
    if (!wanted || !same({...wanted, url: row.url}, row) || seen.has(key)) throw new Error('protocol-entry-scope');
    seen.add(key);
    if (row.model === 'page' && (!row.id || !records.some(record => record.kind === 'post' && record.model === 'page' && record.id === row.id))) {
      gaps.push(gap('entry-backing-not-public-or-unread', {entry: key})); continue;
    }
    if (row.kind === 'home' && row.url !== target.homeUrl) {gaps.push(gap('home-url-mismatch')); continue;}
    valid.push({...row});
  }
  for (const key of expected.keys()) if (!seen.has(key)) gaps.push(gap('missing-entry', {entry: key}));
  return {records: valid, gaps};
}

function validateCanonicalPostAliases(records, scope, origin) {
  const aliases = new Map();
  const gaps = [];
  const postTypes = new Set(scope.postTypes.filter(row => row.viewable).map(row => row.name));
  const taxonomies = new Set(scope.taxonomies.filter(row => row.viewable).map(row => row.name));
  const posts = records.filter(row => row.kind === 'post');
  const hashes = new Set();
  for (const row of records) {
    if (row.kind !== 'term' || row.canonicalPost === undefined) continue;
    const parsed = canonicalPostSchema.safeParse(row.canonicalPost);
    if (!parsed.success || !taxonomies.has(row.model) || records.filter(other => sourceKey(other) === sourceKey(row)).length !== 1) throw new Error('protocol-alias-proof');
    const proof = parsed.data;
    if (proof.status === 'unresolved') {
      gaps.push(gap(proof.reason === 'snapshot-drift' ? 'alias-snapshot-drift' : 'alias-unresolved', {source: sourceKey(row), reason: proof.reason}));
      continue;
    }
    const backing = posts.filter(post => post.id === proof.post.id);
    if (backing.length !== 1 || backing[0].model !== proof.post.model || !postTypes.has(proof.post.model)
      || backing[0].status !== 'publish' || backing[0].passwordProtected !== false || row.url !== proof.post.url || backing[0].url !== row.url
      || routeFromUrl(row.url, origin).gap) throw new Error('protocol-alias-proof');
    hashes.add(proof.rewriteRulesSha256);
    if (hashes.size > 1) throw new Error('protocol-alias-proof');
    // A resolver selecting one post cannot disambiguate two independently read posts.
    if (posts.filter(post => post.url === row.url).length === 1) aliases.set(sourceKey(row), sourceKey(backing[0]));
  }
  return {aliases, gaps};
}

function ownerKey(row, target, aliases) {
  if (row.kind === 'home') return target.showOnFront === 'posts' ? 'native:posts-home' : 'post:page:' + target.pageOnFront;
  if (row.kind === 'posts') return target.showOnFront === 'posts' ? 'native:posts-home' : 'post:page:' + target.pageForPosts;
  return aliases.get(sourceKey(row)) ?? sourceKey(row);
}

function routeFromUrl(raw, origin) {
  if (raw === null) return {gap: 'link-unavailable'};
  try {
    const url = new URL(raw);
    const match = /^(https?:\/\/[^/?#]+)([^#]*)$/i.exec(raw);
    if (!match || match[1].includes('\\') || unsafeUrlWhitespace(raw) || raw.includes('#') || url.username || url.password || url.origin !== origin) return {gap: 'url-target-or-syntax'};
    const nativeRoute = match[2];
    // HTTP requests an implicit empty root as /; keep every explicit path/query byte.
    const route = nativeRoute === '' || nativeRoute.startsWith('?') ? '/' + nativeRoute : nativeRoute;
    const path = route.split('?')[0];
    const supportedForSync = path.startsWith('/') && !path.startsWith('//') && !route.includes('\\')
      && !path.split('/').some(segment => /^(?:\.|%2e){1,2}$/i.test(segment)) && !/%(?![0-9a-f]{2})/i.test(path);
    return {route, supportedForSync};
  } catch { return {gap: 'url-target-or-syntax'}; }
}

function groupRoutes(records, target, origin, aliases = new Map()) {
  const byRoute = new Map();
  const gaps = [];
  let partial = false;
  for (const row of records) {
    const parsed = routeFromUrl(row.url, origin);
    if (parsed.gap) {gaps.push(gap(parsed.gap, {source: sourceKey(row)})); partial = true; continue;}
    const source = {kind: row.kind, model: row.model, id: row.id};
    const entry = byRoute.get(parsed.route) ?? {route: parsed.route, url: row.url, supportedForSync: parsed.supportedForSync, sources: [], owners: new Set()};
    entry.sources.push(source);
    entry.owners.add(ownerKey(row, target, aliases));
    byRoute.set(parsed.route, entry);
  }
  const routes = [...byRoute.values()].map(({owners, ...row}) => ({...row, ambiguous: owners.size > 1}));
  for (const row of routes) {
    if (!row.supportedForSync) gaps.push(gap('consumer-url-unsupported', {route: row.route}));
    if (row.ambiguous) gaps.push(gap('ambiguous-route-owner', {route: row.route}));
  }
  return {routes, gaps, partial};
}

function baseResult(expected, limits, startedAt) {
  return {schemaVersion, readinessScope: 'published-metadata', status: 'failed', protocolValidated: false, target: {expectedOrigin: expected?.origin ?? null, expectedSiteUrl: expected?.siteUrl ?? null},
    limits, scope: null, coverage: [], observedObjects: 0, records: [], routes: [], eligibleRoutes: [], gaps: [], syncBlocked: true,
    startedAt, completedAt: null};
}

/**
 * Inject a bound createSSH(project).wp reader (or equivalent honoring timeout and
 * maxBuffer). One eval, read policy, one attempt; no local/remote filesystem writes.
 * complete describes the declared metadata scan window, not anonymous rendering.
 */
export async function collectPublishedRouteInventory(project, {wp, limits: overrides} = {}) {
  const startedAt = new Date().toISOString();
  let limits = publishedRouteLimits;
  let expected;
  let timer;
  let result;
  try {
    limits = getLimits(overrides);
    expected = expectedTarget(project);
    result = baseResult(expected, limits, startedAt);
    if (typeof wp !== 'function') throw new Error('reader-required');
    const requestId = randomUUID();
    const php = readScript({requestId, limits});
    const output = await Promise.race([
      Promise.resolve().then(() => wp(['eval', php], {operation: 'read', attempts: 1, timeout: limits.timeoutMs, maxBuffer: limits.maxBytes})),
      new Promise((resolve, reject) => {timer = setTimeout(() => reject(new Error('read-timeout')), limits.timeoutMs);}),
    ]);
    if (typeof output !== 'string' && !Buffer.isBuffer(output)) throw new Error('protocol-output-type');
    if (Buffer.byteLength(output) > limits.maxBytes) throw new Error('output-limit');
    let decoded;
    try { decoded = JSON.parse(output.toString()); } catch { throw new Error('protocol-json'); }
    const parsed = receiptSchema.safeParse(decoded);
    if (!parsed.success) throw new Error('protocol-shape');
    const receipt = parsed.data;
    if (receipt.requestId !== requestId || !same(receipt.limits, limits)) throw new Error('protocol-request');
    if (receipt.status === 'failed') throw new Error('remote-' + receipt.failure);
    if (!targetMatches(receipt.before.target, expected) || !targetMatches(receipt.after.target, expected)) throw new Error('target-mismatch');
    if (!scopeValid(receipt.before.scope) || !scopeValid(receipt.after.scope)) throw new Error('protocol-model-scope');
    const checked = validateCollections(receipt, limits);
    if (checked.observedObjects > limits.maxObjects) throw new Error('protocol-object-limit');
    const entries = validateEntries(receipt, checked.records);
    const records = [...checked.records, ...entries.records];
    const canonical = validateCanonicalPostAliases(records, receipt.before.scope, expected.origin);
    const grouped = groupRoutes(records, receipt.before.target, expected.origin, canonical.aliases);
    const gaps = [...checked.gaps, ...entries.gaps, ...declaredModelGaps(project, receipt.before.scope), ...canonical.gaps, ...grouped.gaps];
    if (!same(receipt.before.target, receipt.after.target)) gaps.push(gap('target-drift'));
    if (!same(normalizeScope(receipt.before.scope), normalizeScope(receipt.after.scope))) gaps.push(gap('model-drift'));
    if (receipt.status === 'partial') gaps.push(gap('remote-incomplete'));
    const blockingOnly = new Set(['consumer-url-unsupported', 'ambiguous-route-owner', 'alias-unresolved']);
    const partial = grouped.partial || gaps.some(row => !blockingOnly.has(row.code));
    const status = partial ? 'partial' : 'complete';
    const syncBlocked = partial || gaps.length > 0;
    result = {...result, status, protocolValidated: true, target: {...result.target, ...receipt.before.target}, scope: normalizeScope(receipt.before.scope),
      coverage: checked.coverage, observedObjects: checked.observedObjects,
      records: records.map(row => routeFromUrl(row.url, expected.origin).gap ? {...row, url: null} : row),
      routes: grouped.routes, gaps, syncBlocked,
      eligibleRoutes: syncBlocked ? [] : grouped.routes.map(row => row.route)};
  } catch (error) {
    const known = new Set(['invalid-limits', 'project-target-required', 'project-target-invalid', 'reader-required', 'read-timeout', 'protocol-output-type', 'output-limit', 'protocol-json', 'protocol-shape', 'protocol-request', 'remote-query-failed', 'remote-output-limit', 'target-mismatch', 'protocol-model-scope', 'protocol-collection-scope', 'protocol-page-budget', 'protocol-object-limit', 'protocol-record-scope', 'protocol-entry-scope', 'protocol-alias-proof']);
    const code = known.has(error?.message) ? error.message : (error?.code === 'ENOBUFS' ? 'output-limit' : (error?.code === 'ETIMEDOUT' || error?.signal === 'SIGTERM' ? 'read-timeout' : 'read-failed'));
    result = {...baseResult(expected, limits, startedAt), gaps: [gap(code)]};
  } finally { clearTimeout(timer); }
  return {...result, completedAt: new Date().toISOString()};
}

/** Proposals only: every existing value/order/duplicate survives; no write set. */
export function buildPublishedRouteReport(existingLivePages, inventory) {
  if (!Array.isArray(existingLivePages) || existingLivePages.some(value => typeof value !== 'string')) throw new Error('existingLivePages must be a string array');
  const retained = [...existingLivePages];
  const valid = inventory?.schemaVersion === schemaVersion && ['complete', 'partial', 'failed'].includes(inventory.status)
    && (inventory.status === 'failed' ? inventory.protocolValidated === false && inventory.routes?.length === 0 : inventory.protocolValidated === true)
    && Array.isArray(inventory.routes) && inventory.routes.every(row => typeof row.route === 'string' && Array.isArray(row.sources)) && Array.isArray(inventory.gaps);
  let routeProof = false;
  let routeSafe = false;
  if (valid && inventory.status === 'complete') {
    try {
      const scope = scopeSchema.parse(inventory.scope);
      if (!scopeValid(scope) || !Array.isArray(inventory.records) || inventory.records.length > publishedRouteLimits.maxObjects) throw new Error('record-proof');
      const records = inventory.records.map(row => (row.kind === 'post' ? postRecord : row.kind === 'term' ? termRecord : entryRecord).parse(row));
      if (records.some(row => row.kind === 'post' ? row.status !== 'publish' || row.passwordProtected || !scope.postTypes.some(type => type.name === row.model)
        : row.kind === 'term' && !scope.taxonomies.some(tax => tax.name === row.model))) throw new Error('record-proof');
      const canonical = validateCanonicalPostAliases(records, scope, inventory.target?.expectedOrigin);
      const grouped = groupRoutes(records, inventory.target, inventory.target?.expectedOrigin, canonical.aliases);
      routeProof = !grouped.partial && same(grouped.routes, inventory.routes);
      routeSafe = canonical.gaps.length === 0 && grouped.gaps.length === 0;
    } catch { /* A report must never promote forged or removed alias evidence. */ }
  }
  const complete = valid && inventory.status === 'complete' && routeProof;
  const canProposeAdditions = complete && routeSafe && inventory.syncBlocked === false && inventory.gaps.length === 0
    && inventory.routes.every(row => {
      const native = routeFromUrl(row.url, inventory.target?.expectedOrigin);
      return row.supportedForSync === true && row.ambiguous === false && row.sources.length > 0 && native.supportedForSync === true && native.route === row.route;
    });
  const observed = new Set(complete ? inventory.routes.map(row => row.route) : []);
  const existing = new Set(retained);
  return {readinessScope: 'published-metadata', status: valid ? (inventory.status === 'complete' && !routeProof ? 'failed' : inventory.status) : 'failed', retained,
    proposedAdditions: canProposeAdditions ? [...observed].filter(route => !existing.has(route)) : [],
    unconfirmedAbsent: complete ? [...new Set(retained.filter(route => !observed.has(route)))] : [],
    absenceKnown: complete, canProposeAdditions: Boolean(canProposeAdditions), syncBlocked: !canProposeAdditions,
    gaps: valid ? [...inventory.gaps.map(row => ({...row})), ...(inventory.status === 'complete' && !routeProof ? [gap('validated-route-proof-required')] : [])] : [gap('validated-inventory-required')]};
}

function readScript(request) {
  const encoded = Buffer.from(JSON.stringify(request)).toString('base64');
  const excludedTypes = JSON.stringify(internalTypes);
  const excludedTerms = JSON.stringify(internalTaxonomies);
  return `$request = json_decode(base64_decode('${encoded}'), true);
$limits = $request['limits'];
$internal_types = json_decode('${excludedTypes}', true);
$internal_terms = json_decode('${excludedTerms}', true);
$target = static function () {
  return array('homeUrl' => home_url('/'), 'siteUrl' => site_url('/'), 'showOnFront' => (string) get_option('show_on_front', 'posts'), 'pageOnFront' => (int) get_option('page_on_front'), 'pageForPosts' => (int) get_option('page_for_posts'));
};
$scope = static function () use ($internal_types, $internal_terms) {
  $posts = array(); $terms = array(); $excluded = array();
  foreach (get_post_types(array(), 'objects') as $name => $type) {
    $viewable = is_post_type_viewable($type);
    $reason = in_array($name, $internal_types, true) ? 'internal' : (!$viewable ? 'not-viewable' : null);
    if ($reason) { $excluded[] = array('kind' => 'post', 'model' => $name, 'reason' => $reason); continue; }
    $posts[$name] = array('name' => $name, 'public' => (bool) $type->public, 'publiclyQueryable' => (bool) $type->publicly_queryable, 'builtin' => (bool) $type->_builtin, 'showInRest' => (bool) $type->show_in_rest, 'viewable' => $viewable, 'hasArchive' => (bool) $type->has_archive);
  }
  ksort($posts);
  foreach (get_taxonomies(array(), 'objects') as $name => $tax) {
    $objects = array_values(array_intersect((array) $tax->object_type, array_keys($posts))); sort($objects);
    $viewable = is_taxonomy_viewable($tax);
    $reason = in_array($name, $internal_terms, true) ? 'internal' : (!$viewable ? 'not-viewable' : (empty($objects) ? 'no-public-object-type' : null));
    if ($reason) { $excluded[] = array('kind' => 'term', 'model' => $name, 'reason' => $reason); continue; }
    $terms[$name] = array('name' => $name, 'public' => (bool) $tax->public, 'publiclyQueryable' => (bool) $tax->publicly_queryable, 'builtin' => (bool) $tax->_builtin, 'showInRest' => (bool) $tax->show_in_rest, 'viewable' => $viewable, 'objectTypes' => $objects);
  }
  ksort($terms);
  return array('postTypes' => array_values($posts), 'taxonomies' => array_values($terms), 'excludedModels' => $excluded, 'hideEmpty' => false, 'queryContext' => 'wp-cli-current-filters');
};
$post_query = static function ($model, $limit, $offset) {
  global $wpdb;
  $query = new WP_Query(array('post_type' => $model, 'post_status' => 'publish', 'has_password' => false, 'fields' => 'ids', 'orderby' => 'ID', 'order' => 'ASC', 'posts_per_page' => $limit, 'offset' => $offset, 'ignore_sticky_posts' => true, 'no_found_rows' => false, 'cache_results' => false, 'update_post_meta_cache' => false, 'update_post_term_cache' => false));
  if ($wpdb->last_error) throw new RuntimeException('query-failed');
  return $query;
};
$term_query = static function ($model, $fields, $limit = 0, $offset = 0) {
  global $wpdb;
  $args = array('taxonomy' => $model, 'hide_empty' => false, 'hierarchical' => false, 'fields' => $fields, 'orderby' => 'term_id', 'order' => 'ASC', 'cache_results' => false, 'update_term_meta_cache' => false);
  if ($fields !== 'count') { $args['number'] = $limit; $args['offset'] = $offset; }
  $value = get_terms($args);
  if (is_wp_error($value) || $wpdb->last_error) throw new RuntimeException('query-failed');
  return $value;
};
$count = static function ($kind, $model) use ($post_query, $term_query) {
  if ($kind === 'post') return (int) $post_query($model, 1, 0)->found_posts;
  $value = $term_query($model, 'count');
  if (!is_numeric($value) || (int) $value < 0) throw new RuntimeException('query-failed');
  return (int) $value;
};
$canonical_posts = static function (&$collections, $home_url) use ($limits) {
  global $wp_rewrite, $wp_filter, $wpdb, $wp_version;
  $posts = array(); $candidates = array();
  foreach ($collections as $collection) foreach ($collection['records'] as $row) {
    if ($row['kind'] === 'post' && is_string($row['url'])) $posts[$row['url']][] = $row;
  }
  foreach ($collections as $collection_index => $collection) foreach ($collection['records'] as $record_index => $row) {
    if ($row['kind'] !== 'term' || !is_string($row['url']) || count($posts[$row['url']] ?? array()) !== 1) continue;
    $parts = parse_url($row['url']); $home = parse_url($home_url);
    if (!is_array($parts) || !is_array($home) || ($parts['scheme'] ?? '') !== ($home['scheme'] ?? '')
      || strtolower($parts['host'] ?? '') !== strtolower($home['host'] ?? '') || ($parts['port'] ?? 443) !== ($home['port'] ?? 443)
      || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment']) || strpos($row['url'], chr(92)) !== false) continue;
    $unsafe = false;
    foreach (str_split($row['url']) as $character) if (ord($character) <= 32 || ord($character) === 127) { $unsafe = true; break; }
    if ($unsafe) continue;
    $candidates[] = array('collection' => $collection_index, 'record' => $record_index, 'term' => $row, 'post' => $posts[$row['url']][0]);
  }
  if (!$candidates) return;
  $set = static function ($candidate, $proof) use (&$collections) {
    $collections[$candidate['collection']]['records'][$candidate['record']]['canonicalPost'] = $proof;
  };
  $unresolved = static function ($reason) use ($candidates, $set) {
    foreach ($candidates as $candidate) $set($candidate, array('status' => 'unresolved', 'reason' => $reason));
  };
  if (!is_string($wp_version) || !preg_match('/^[0-9]+[.][0-9]+(?:[.][0-9]+)?(?:-[A-Za-z0-9.-]+)?$/D', $wp_version)
    || version_compare($wp_version, '6.1', '<')) { $unresolved('unsupported-hook'); return; }
  $valid_rules = static function ($rules) use ($limits) {
    if (!is_array($rules) || !$rules || strlen(serialize($rules)) > $limits['maxBytes']) return false;
    foreach ($rules as $pattern => $query) {
      if (!is_string($pattern) || $pattern === '' || !is_string($query) || $query === '' || @preg_match('#^' . $pattern . '#', '') === false) return false;
    }
    return true;
  };
  $rules = get_option('rewrite_rules');
  if (empty($rules)) { $unresolved('missing-rewrite-rules'); return; }
  if (!$valid_rules($rules)) { $unresolved('invalid-rewrite-rules'); return; }
  if (!($wp_rewrite instanceof WP_Rewrite) || get_class($wp_rewrite) !== 'WP_Rewrite') { $unresolved('unsupported-hook'); return; }
  $native_rewrite = $wp_rewrite;
  $rules_hash = hash('sha256', serialize($rules));
  $guard = null;
  $guard = static function ($pre, $option, $default_value) use ($rules, $native_rewrite, &$guard) {
    if ($option !== 'rewrite_rules') return $pre;
    global $wp_filter, $wp_rewrite;
    $hook = $wp_filter['pre_option'] ?? null;
    $tail = $hook instanceof WP_Hook ? ($hook->callbacks[PHP_INT_MAX] ?? array()) : array();
    $last = end($tail);
    if ($wp_rewrite !== $native_rewrite || !$last || $last['function'] !== $guard) throw new RuntimeException('unsupported-hook');
    return $rules;
  };
  $removed = false;
  add_filter('pre_option', $guard, PHP_INT_MAX, 3);
  try {
    foreach ($candidates as $candidate) {
      $proof = array('status' => 'unresolved', 'reason' => 'unresolved');
      try {
        $resolved = url_to_postid($candidate['term']['url']);
        if ($wpdb->last_error) throw new RuntimeException('resolver-failed');
        if ($wp_rewrite !== $native_rewrite) throw new RuntimeException('unsupported-hook');
        if ($resolved > 0) {
          $post = get_post($resolved); $term = get_term($candidate['term']['id'], $candidate['term']['model']);
          $post_url = $post ? get_permalink($post) : false;
          $term_url = $term && !is_wp_error($term) ? get_term_link($term) : false;
          $type = $post ? get_post_type_object($post->post_type) : null;
          if ($post && $type && is_post_type_viewable($type) && (int) $post->ID === $candidate['post']['id'] && $post->post_type === $candidate['post']['model']
            && $post->post_status === 'publish' && $post->post_password === '' && $term && !is_wp_error($term) && (int) $term->term_id === $candidate['term']['id'] && $term->taxonomy === $candidate['term']['model']
            && $post_url === $candidate['post']['url'] && $term_url === $candidate['term']['url'] && $post_url === $term_url) {
            $proof = array('status' => 'resolved', 'method' => 'url-to-postid-existing-rules/1', 'rewriteRulesSha256' => $rules_hash,
              'post' => array('model' => $post->post_type, 'id' => (int) $post->ID, 'url' => $post_url));
          } else $proof['reason'] = 'backing-mismatch';
        }
      } catch (Throwable $error) { $proof = array('status' => 'unresolved', 'reason' => $error->getMessage() === 'unsupported-hook' ? 'unsupported-hook' : 'resolver-failed'); }
      $set($candidate, $proof);
    }
  } finally { $removed = remove_filter('pre_option', $guard, PHP_INT_MAX); }
  if (!$removed || $wp_rewrite !== $native_rewrite) { $unresolved('unsupported-hook'); return; }
  $after_rules = get_option('rewrite_rules');
  if (!$valid_rules($after_rules) || hash('sha256', serialize($after_rules)) !== $rules_hash) { $unresolved('snapshot-drift'); return; }
  foreach ($candidates as $candidate) {
    $post = get_post($candidate['post']['id']); $term = get_term($candidate['term']['id'], $candidate['term']['model']);
    if (!$post || $post->post_type !== $candidate['post']['model'] || $post->post_status !== 'publish' || $post->post_password !== ''
      || !$term || is_wp_error($term) || get_permalink($post) !== $candidate['post']['url'] || get_term_link($term) !== $candidate['term']['url']) {
      $set($candidate, array('status' => 'unresolved', 'reason' => 'snapshot-drift'));
    }
  }
};
$envelope = array('marker' => '${marker}', 'requestId' => $request['requestId'], 'limits' => $limits);
try {
  $before = array('target' => $target(), 'scope' => $scope());
  $t = $before['target'];
  $entries = array(array('kind' => 'home', 'model' => $t['showOnFront'] === 'page' ? 'page' : null, 'id' => $t['showOnFront'] === 'page' ? $t['pageOnFront'] : null, 'url' => $t['homeUrl']));
  if ($t['showOnFront'] === 'posts' || $t['pageForPosts'] > 0) $entries[] = array('kind' => 'posts', 'model' => $t['showOnFront'] === 'posts' ? 'post' : 'page', 'id' => $t['showOnFront'] === 'posts' ? null : $t['pageForPosts'], 'url' => get_post_type_archive_link('post') ?: null);
  foreach ($before['scope']['postTypes'] as $type) {
    if (in_array($type['name'], array('page', 'post'), true) || !$type['hasArchive']) continue;
    $link = get_post_type_archive_link($type['name']);
    $entries[] = array('kind' => 'archive', 'model' => $type['name'], 'id' => null, 'url' => is_wp_error($link) || !$link ? null : $link);
  }
  $partial = count($entries) > $limits['maxObjects'];
  $entries = array_slice($entries, 0, $limits['maxObjects']);
  $used = count($entries); $collections = array();
  $models = array();
  foreach ($before['scope']['postTypes'] as $type) $models[] = array('kind' => 'post', 'model' => $type['name']);
  foreach ($before['scope']['taxonomies'] as $tax) $models[] = array('kind' => 'term', 'model' => $tax['name']);
  foreach ($models as $model) {
    $kind = $model['kind']; $name = $model['model']; $total = $count($kind, $name);
    $pages = array(); $records = array(); $offset = 0;
    while ($offset < $total && $used < $limits['maxObjects']) {
      $limit = min($limits['pageSize'], $limits['maxObjects'] - $used);
      if ($kind === 'post') { $query = $post_query($name, $limit, $offset); $ids = $query->posts; $page_total = (int) $query->found_posts; }
      else { $ids = $term_query($name, 'ids', $limit, $offset); $page_total = $count($kind, $name); }
      $ids = array_map('intval', $ids);
      $pages[] = array('index' => count($pages) + 1, 'offset' => $offset, 'limit' => $limit, 'ids' => $ids, 'total' => $page_total);
      if ($page_total !== $total) $partial = true;
      foreach ($ids as $object_id) {
        if ($kind === 'post') {
          $post = get_post($object_id);
          if (!$post || $post->post_type !== $name || $post->post_status !== 'publish' || $post->post_password !== '') { $partial = true; continue; }
          $link = get_permalink($post);
          $records[] = array('kind' => 'post', 'model' => $name, 'id' => $object_id, 'url' => is_wp_error($link) || !$link ? null : $link, 'status' => 'publish', 'passwordProtected' => false);
        } else {
          $term = get_term($object_id, $name);
          if (!$term || is_wp_error($term)) { $partial = true; continue; }
          $link = get_term_link($term);
          $records[] = array('kind' => 'term', 'model' => $name, 'id' => $object_id, 'url' => is_wp_error($link) || !$link ? null : $link, 'empty' => (int) $term->count === 0);
        }
        if (!$link || is_wp_error($link)) $partial = true;
      }
      $used += count($ids); $offset += count($ids);
      if (count($ids) < $limit && $offset < $total) { $partial = true; break; }
    }
    $after_count = $count($kind, $name);
    $exhausted = $offset === $total;
    if (!$exhausted || $after_count !== $total) $partial = true;
    $collections[] = array('kind' => $kind, 'model' => $name, 'expectedBefore' => $total, 'expectedAfter' => $after_count, 'pages' => $pages, 'records' => $records, 'exhausted' => $exhausted);
  }
  if (!$partial) $canonical_posts($collections, $before['target']['homeUrl']);
  $after = array('target' => $target(), 'scope' => $scope());
  if ($before !== $after) $partial = true;
  $result = array_merge($envelope, array('status' => $partial ? 'partial' : 'complete', 'finished' => true, 'before' => $before, 'after' => $after, 'entries' => $entries, 'collections' => $collections));
  $json = wp_json_encode($result);
  if (!is_string($json)) throw new RuntimeException('query-failed');
  if (strlen($json) > $limits['maxBytes']) $json = wp_json_encode(array_merge($envelope, array('status' => 'failed', 'finished' => false, 'failure' => 'output-limit')));
  echo $json;
} catch (Throwable $error) {
  echo wp_json_encode(array_merge($envelope, array('status' => 'failed', 'finished' => false, 'failure' => 'query-failed')));
}`;
}
