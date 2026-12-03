import {closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {z} from 'zod';
import {loadProject, projectFile} from './config.mjs';
import {modelKeyError} from './model-keys.mjs';
import {buildPublishedRouteReport, collectPublishedRouteInventory} from './published-routes.mjs';

const routePattern = /^\/(?:[a-z0-9-]+\/)*$/;
const slugPattern = /^[a-z0-9][a-z0-9-]*$/;
const businessRoles = ['home', 'company', 'inquiry'];
const pageSchema = z.object({
  path: z.string().regex(routePattern),
  buyerTask: z.string(),
  status: z.enum(['draft', 'ready']),
  roles: z.array(z.enum(businessRoles)).min(1).optional(),
});

const commonPlanSchema = z.object({
  business: z.object({name: z.string(), summary: z.string(), contactEmail: z.string()}),
  buyers: z.array(z.string()),
  conversionGoal: z.enum(['rfq', 'consultation']),
  factoryEvidence: z.array(z.object({claim: z.string(), source: z.string(), status: z.enum(['pending', 'verified'])})),
  pages: z.array(pageSchema),
  design: z.object({preset: z.enum(['catalogue', 'solutions', 'manufacturing']), brand: z.object({primary: z.string().regex(/^#[0-9a-fA-F]{6}$/), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/), surface: z.string().regex(/^#[0-9a-fA-F]{6}$/)})}),
  contentSources: z.array(z.string()),
});

const familiesSchema = z.array(z.object({slug: z.string().regex(slugPattern), buyerTask: z.string()}));
const requiredContentSchema = z.object({
  dataKey: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/),
  postType: z.string().superRefine((value, context) => {
    const message = modelKeyError(value);
    if (message) context.addIssue({code: 'custom', message});
  }),
  entryPath: z.string().regex(routePattern),
  routePrefix: z.string().regex(routePattern),
  minimumPublished: z.number().int().positive(),
  buyerTask: z.string(),
  status: z.enum(['draft', 'ready']),
});

export const sitePlanSchema = z.discriminatedUnion('schemaVersion', [
  commonPlanSchema.extend({schemaVersion: z.literal(1), productFamilies: familiesSchema}),
  commonPlanSchema.extend({schemaVersion: z.literal(2), productFamilies: familiesSchema.default([]),
    requiredContent: z.array(requiredContentSchema).min(1)}),
]);

// These defaults belong to the existing Starter importer, not to arbitrary CPTs.
const legacyCollections = [
  {dataKey: 'products', postType: 'starter_product', routePrefix: '/products/'},
  {dataKey: 'terms', postType: 'starter_category', routePrefix: '/product-category/', titleKey: 'name'},
  {dataKey: 'industries', postType: 'starter_industry', routePrefix: '/industries/'},
  {dataKey: 'guides', postType: 'starter_guide', routePrefix: '/guides/'},
  {dataKey: 'news', postType: 'post', routePrefix: '/'},
];
const nonPublicStatuses = new Set(['draft', 'private', 'pending', 'future', 'trash', 'auto-draft', 'inherit']);

/** Derive reviewed publication expectations from source input, never live inventory. */
export function deriveSeedRoutes(data, requiredContent = [], {includeLegacy = true} = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Site data must be an object');
  const collections = new Map(includeLegacy ? legacyCollections.map(item => [item.dataKey, {...item, defaultStatus: 'publish'}]) : []);
  const gaps = [];
  const declared = new Set();
  for (const item of requiredContent) {
    if (declared.has(item.dataKey)) gaps.push(`requiredContent: duplicate dataKey ${item.dataKey}`);
    declared.add(item.dataKey);
    const legacy = legacyCollections.find(known => known.dataKey === item.dataKey && known.postType === item.postType);
    collections.set(item.dataKey, {...item, requireTitle: true, titleKey: legacy?.titleKey ?? 'title',
      defaultStatus: legacy && includeLegacy ? 'publish' : undefined});
  }
  const routes = [];
  const counts = {};
  const eligibleSlugs = {};
  const unknown = [];
  const excluded = [];
  const ownersByPath = new Map();
  for (const [dataKey, collection] of collections) {
    const rows = data[dataKey] ?? [];
    if (!Array.isArray(rows)) throw new Error(`Seed collection ${dataKey} must be an array`);
    const frequency = new Map();
    for (const row of rows) {
      if (row && typeof row.slug === 'string') frequency.set(row.slug, (frequency.get(row.slug) ?? 0) + 1);
    }
    const slugs = [];
    for (const [index, row] of rows.entries()) {
      const validSlug = row && !Array.isArray(row) && typeof row.slug === 'string' && slugPattern.test(row.slug);
      const path = validSlug ? `${collection.routePrefix}${row.slug}/` : undefined;
      const fail = reason => {
        unknown.push({dataKey, index, ...(path ? {path} : {}), reason});
        gaps.push(`content.${dataKey}[${index}]: ${reason}`);
      };
      if (!validSlug) {fail('valid record slug required'); continue;}
      if (frequency.get(row.slug) > 1) {fail(`duplicate slug ${row.slug}`); continue;}
      const status = row.status ?? collection.defaultStatus;
      if (status !== 'publish' && !nonPublicStatuses.has(status)) {fail('known publication status required'); continue;}
      if (status === 'publish' && Object.hasOwn(row, 'reviewStatus') && row.reviewStatus !== 'ready') {
        // The existing importer honors status; it does not suppress unreviewed rows.
        fail('unreviewed input requests publish; use a non-public status before importing');
        excluded.push({dataKey, index, path, reason: 'not-reviewed'});
        continue;
      }
      if (status !== 'publish' || collection.status === 'draft') {
        excluded.push({dataKey, index, path, reason: status !== 'publish' ? status : 'not-reviewed'});
        continue;
      }
      const titleKey = collection.titleKey ?? 'title';
      if (collection.requireTitle && (typeof row[titleKey] !== 'string' || !row[titleKey].trim())) {fail(`public record ${titleKey} required`); continue;}
      routes.push(path);
      const owners = ownersByPath.get(path) ?? [];
      owners.push({dataKey, postType: collection.postType, slug: row.slug});
      ownersByPath.set(path, owners);
      slugs.push(row.slug);
    }
    counts[dataKey] = slugs.length;
    eligibleSlugs[dataKey] = slugs;
  }
  for (const [path, owners] of ownersByPath) {
    if (owners.length < 2) continue;
    unknown.push({path, reason: 'conflicting-seed-objects', owners});
    gaps.push(`routes.${path}: conflicting seed objects in ${owners.map(owner => owner.dataKey).join(', ')}`);
  }
  return {routes: [...new Set(routes)], counts, eligibleSlugs, gaps, unknown, excluded};
}

function routeReport(plannedRoutes, livePages, seedUnknown) {
  const retained = [...new Set(livePages ?? [])];
  const added = plannedRoutes.filter(path => !retained.includes(path));
  const proposedRemoval = retained.filter(path => !plannedRoutes.includes(path));
  return {routes: [...retained, ...added], routeDifference: added, routeChanges: {
    retained, added, proposedRemoval,
    unknown: [...proposedRemoval.map(path => ({path, reason: 'not-confirmed-by-local-input'})), ...seedUnknown],
  }};
}

function inspectImporterContract(projectRoot, project, plan) {
  const contract = project.seed.planContract;
  if (!contract) return {normalized: false, gaps: []};
  const gaps = [];
  if (contract.kind !== 'normalized-v2' || plan.schemaVersion !== 2) gaps.push('seed.planContract: normalized-v2 requires site plan schema version 2');
  let hash;
  try { hash = createHash('sha256').update(readFileSync(projectFile(projectRoot, project.seed.script))).digest('hex'); }
  catch { gaps.push('seed.planContract: cannot read the declared importer script'); }
  if (hash && hash !== contract.scriptSha256) gaps.push('seed.planContract: importer script changed; repeat its isolated rehearsal before updating the fingerprint');
  return {normalized: gaps.length === 0, gaps};
}

/** Opt-in purposes reuse the Page inventory; legacy plans keep their old contract. */
function inspectBusinessPages(plan, data, project, {normalized}) {
  const explicit = plan.pages.some(page => page.roles !== undefined);
  const excluded = [];
  const publishedRoutes = [];
  if (!explicit && !normalized) return {explicit, gaps: [], excluded, publishedRoutes};
  const gaps = [];
  for (const role of explicit ? businessRoles : []) {
    const owners = plan.pages.filter(page => page.roles?.includes(role));
    if (owners.length !== 1) gaps.push(`pages.roles.${role}: exactly one page must own this business role`);
    if (role === 'home' && owners.some(page => page.path !== '/')) gaps.push('pages.roles.home: the home role must use /');
  }
  if (!data.pages || typeof data.pages !== 'object' || Array.isArray(data.pages)) {
    return {explicit, gaps: [...gaps, 'content.pages: normalized Page object required for declared business roles or importer'], excluded, publishedRoutes};
  }
  const byPath = new Map();
  const slugs = new Set();
  for (const [key, row] of Object.entries(data.pages)) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.slug !== 'string' || !slugPattern.test(row.slug)) {
      if (normalized) gaps.push(`content.pages.${key}: valid Page record slug required`);
      continue;
    }
    // This is the normalized, top-level Page input contract, not live permalink discovery.
    const path = key === 'home' ? '/' : `/${row.slug}/`;
    byPath.set(path, [...(byPath.get(path) ?? []), {key, row}]);
    if (slugs.has(row.slug)) gaps.push(`content.pages.${key}: duplicate Page slug ${row.slug}`);
    slugs.add(row.slug);
    if (normalized) {
      if (row.status !== 'publish' && !nonPublicStatuses.has(row.status)) gaps.push(`content.pages.${key}: explicit known publication status required`);
      const unreviewed = Object.hasOwn(row, 'reviewStatus') && row.reviewStatus !== 'ready';
      if (row.status !== 'publish' || unreviewed) excluded.push({dataKey: 'pages', key, path, reason: unreviewed ? 'not-reviewed' : row.status ?? 'unknown-status'});
      if (row.status === 'publish') {
        publishedRoutes.push(path);
        if (typeof row.title !== 'string' || !row.title.trim()) gaps.push(`content.pages.${key}: public Page title required`);
        if (unreviewed) gaps.push(`content.pages.${key}: unreviewed input requests publish; use a non-public status before importing`);
      } else if (plan.pages.some(page => page.path === path && page.status === 'ready')) {
        gaps.push(`content.pages.${key}: non-public Page cannot supply a ready planned route`);
      }
    }
  }
  for (const page of plan.pages.filter(page => page.roles !== undefined)) {
    if (new Set(page.roles).size !== page.roles.length) gaps.push(`pages.${page.path}: duplicate business role`);
    const records = byPath.get(page.path) ?? [];
    if (records.length !== 1) {
      gaps.push(`content.pages.${page.path}: exactly one matching Page input with a valid slug required; found ${records.length}`);
      continue;
    }
    const {key, row} = records[0];
    if (typeof row.title !== 'string' || !row.title.trim()) gaps.push(`content.pages.${key}: public Page title required`);
    const status = row.status ?? (!normalized && project.sourceProfile === 'starter' ? 'publish' : undefined);
    if (status !== 'publish' || (Object.hasOwn(row, 'reviewStatus') && row.reviewStatus !== 'ready')) {
      gaps.push(`content.pages.${key}: business role requires reviewed public Page input`);
    }
  }
  return {explicit, gaps, excluded, publishedRoutes};
}

export function inspectSitePlan(projectRoot, project) {
  if (!project.sitePlan) throw new Error('This project has no site-plan.json contract');
  const planPath = projectFile(projectRoot, project.sitePlan);
  if (!existsSync(planPath)) throw new Error(`Site plan not found: ${planPath}`);
  const plan = sitePlanSchema.parse(JSON.parse(readFileSync(planPath, 'utf8')));
  const dataPath = projectFile(projectRoot, project.seed.data);
  const data = existsSync(dataPath) ? JSON.parse(readFileSync(dataPath, 'utf8')) : {};
  const version2 = plan.schemaVersion === 2;
  const requiredContent = version2 ? plan.requiredContent : [];
  const importer = inspectImporterContract(projectRoot, project, plan);
  const seed = deriveSeedRoutes(data, requiredContent, {includeLegacy: !version2 || (!importer.normalized && project.sourceProfile === 'starter')});
  const businessPages = inspectBusinessPages(plan, data, project, importer);
  const excludedPagePaths = new Set(businessPages.excluded.map(page => page.path));
  const plannedRoutes = [...new Set([...plan.pages.filter(page => page.status === 'ready' && !excludedPagePaths.has(page.path)).map(page => page.path), ...seed.routes])];
  const pagePaths = new Set([...plan.pages.filter(page => page.status === 'ready').map(page => page.path), ...businessPages.publishedRoutes]);
  const pageOverlaps = [...pagePaths].filter(path => seed.routes.includes(path)).map(path => ({path}));
  // v1 may already use a page plan as a record-route review; expose ambiguity
  // without changing that legacy readiness contract. New v2 inputs must resolve it.
  const pageRouteGaps = version2 || businessPages.explicit ? pageOverlaps.map(page => `routes.${page.path}: planned Page overlaps a seed object; clarify the route owner`) : [];
  const routeState = routeReport(plannedRoutes, project.livePages,
    [...seed.unknown, ...pageOverlaps.map(page => ({path: page.path, reason: 'planned-page-seed-overlap'}))]);
  const gaps = [...importer.gaps, ...seed.gaps, ...pageRouteGaps, ...businessPages.gaps];
  if (new Set(plan.pages.map(page => page.path)).size !== plan.pages.length) gaps.push('pages: duplicate path');
  if (new Set(plan.productFamilies.map(item => item.slug)).size !== plan.productFamilies.length) gaps.push('productFamilies: duplicate slug');
  const business = plan.business;
  if (!business.name.trim() || /^(your company|example|demo)/i.test(business.name.trim())) gaps.push('business.name: verified public company name required');
  if (!business.summary.trim()) gaps.push('business.summary: describe the actual business scope');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(business.contactEmail)) gaps.push('business.contactEmail: usable business email required');
  if (!plan.buyers.some(item => item.trim())) gaps.push('buyers: identify at least one actual buyer group');
  if (!version2 && !plan.productFamilies.length) gaps.push('productFamilies: define at least one supported product family');
  for (const family of plan.productFamilies) {
    if (!family.buyerTask.trim()) gaps.push(`productFamilies.${family.slug}: buyer task required`);
    if (!Array.isArray(data.terms) || !data.terms.some(item => item?.slug === family.slug)) {
      gaps.push(`productFamilies.${family.slug}: matching category content required`);
    }
  }
  const requiredPaths = new Set([
    ...(businessPages.explicit ? [] : ['/', '/about/', '/contact/']),
    ...(version2 ? requiredContent.map(item => item.entryPath) : ['/products/']),
  ]);
  for (const required of requiredPaths) {
    if (!plan.pages.some(page => page.path === required)) gaps.push(`pages: ${required} required`);
  }
  for (const page of plan.pages) {
    if (page.status !== 'ready' || !page.buyerTask.trim()) {
      gaps.push(`pages.${page.path}: buyer task and ready review required`);
    }
  }
  for (const evidence of plan.factoryEvidence) {
    if (evidence.status !== 'verified' || !evidence.source.trim()) gaps.push(`factoryEvidence: verify source for ${evidence.claim || 'unnamed claim'}`);
  }
  if (!version2 && !seed.counts.products) gaps.push('content: at least one real public product required');
  for (const item of requiredContent) {
    if (item.status !== 'ready' || !item.buyerTask.trim()) gaps.push(`requiredContent.${item.dataKey}: buyer task and ready review required`);
    const count = seed.counts[item.dataKey] ?? 0;
    if (count < item.minimumPublished) gaps.push(`content.${item.dataKey}: at least ${item.minimumPublished} reviewed public record(s) required; found ${count}`);
  }
  if (!businessPages.explicit && (!data.pages?.home || !data.pages?.about || !data.pages?.contact)) gaps.push('content: home, about and contact page content required');
  if (project.sourceProfile === 'starter' && !importer.normalized) {
    for (const [key, page] of Object.entries(data.pages ?? {})) {
      if ((page?.status !== undefined && page.status !== 'publish') || (page && Object.hasOwn(page, 'reviewStatus') && page.reviewStatus !== 'ready')) {
        gaps.push(`content.pages.${key}: Starter Page importer publishes supplied pages; draft or unreviewed input must stay out of the seed`);
      }
    }
  }
  if (!project.seed.enabled) gaps.push('seed: enable client content import after review');
  if (project.showroom) gaps.push('showroom: demonstration content cannot be published');
  if (routeState.routeDifference.length) gaps.push(`routes: sync ${routeState.routeDifference.length} planned path(s) into project.json`);
  return {ready: gaps.length === 0, ...routeState, gaps, plan, plannedRoutes, seedRoutes: seed.routes,
    seedRouteGaps: [...seed.gaps, ...pageRouteGaps], excludedRecords: [...seed.excluded, ...businessPages.excluded], readinessScope: 'source-inputs', liveInventory: 'not-inspected'};
}

export function syncSitePlanRoutes(projectRoot, project, {syncDesign = false} = {}) {
  const file = join(projectRoot, 'project.json');
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  // A previously loaded project must not remove routes added before this sync.
  if (raw.livePages !== undefined && !Array.isArray(raw.livePages)) throw new Error('project.json livePages must be an array');
  const report = inspectSitePlan(projectRoot, {...project, livePages: raw.livePages ?? project.livePages});
  raw.livePages = report.routes;
  if (report.plan.business.name.trim()) {
    raw.title = report.plan.business.name.trim();
    raw.contentMarkers = [report.plan.business.name.trim()];
    raw.seo = {...(raw.seo ?? {}), organization: report.plan.business.name.trim()};
  }
  if (report.plan.business.summary.trim()) raw.description = report.plan.business.summary.trim();
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
  const dataPath = projectFile(projectRoot, project.seed.data);
  if (syncDesign && existsSync(dataPath)) {
    const data = JSON.parse(readFileSync(dataPath, 'utf8'));
    data.theme_mods = {
      ...(data.theme_mods ?? {}),
      brand_primary: report.plan.design.brand.primary,
      brand_accent: report.plan.design.brand.accent,
      brand_surface: report.plan.design.brand.surface,
      contact_email: report.plan.business.contactEmail,
    };
    // Presets describe planning intent. Template selection belongs to Design/ACF,
    // and must never overwrite a saved client layout during route synchronization.
    writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
  }
  const gaps = report.gaps.filter(gap => !gap.startsWith('routes:'));
  return {...report, routeDifference: [], gaps, ready: gaps.length === 0,
    writes: ['project.json', ...(syncDesign && existsSync(dataPath) ? [project.seed.data] : [])]};
}

/** Published metadata and preparation inputs are independent; no filesystem writes. */
export async function inspectPublishedSitePlan(projectRoot, project, {wp} = {}) {
  const source = project.sitePlan ? inspectSitePlan(projectRoot, project) : null;
  const inventory = await collectPublishedRouteInventory(project, {wp});
  return {...buildPublishedRouteReport(project.livePages, inventory), inventory,
    sourceInputs: source ? {readinessScope: 'source-inputs', ready: source.ready, gaps: source.gaps, plannedRoutes: source.plannedRoutes} : {readinessScope: 'source-inputs', status: 'not-declared'},
    writes: []};
}

const publishedTarget = project => JSON.stringify({mode: project.mode, domain: project.domain, remote: project.remote, ssh: project.ssh});

/** Append explicitly selected complete observations. Never withdraw old paths or write WP. */
export async function syncPublishedSitePlanRoutes(projectRoot, project, {wp, additions = []} = {}) {
  if (project.mode === 'external') throw new Error('Published plan sync requires a source project');
  if (project.showroom || project._isExample) throw new Error('Published plan sync requires an actual client project');
  if (!Array.isArray(additions) || !additions.length || additions.some(path => typeof path !== 'string' || !path.startsWith('/'))) throw new Error('Select published paths with --add <path>');
  const file = projectFile(projectRoot, 'project.json');
  const lock = projectFile(projectRoot, '.wordpress-builder/plan-published.lock');
  mkdirSync(join(projectRoot, '.wordpress-builder'), {recursive: true, mode: 0o700});
  let fd;
  try {fd = openSync(lock, 'wx', 0o600);}
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('Published plan sync is locally locked; inspect .wordpress-builder/plan-published.lock ownership before removing an abandoned lock', {cause: error});
    throw error;
  }
  const token = randomUUID();
  const lockContents = JSON.stringify({token, pid: process.pid, operation: 'plan sync --published', startedAt: new Date().toISOString()}) + '\n';
  let staged;
  try {
    writeFileSync(fd, lockContents);
    const before = readFileSync(file);
    const current = loadProject(projectRoot);
    if (publishedTarget(current) !== publishedTarget(project)) throw new Error('Project target changed before published scan; reload the project');
    const report = await inspectPublishedSitePlan(projectRoot, current, {wp});
    if (!readFileSync(file).equals(before)) throw new Error('project.json changed during published scan; no route update was written');
    if (!existsSync(lock) || readFileSync(lock, 'utf8') !== lockContents) throw new Error('Local published sync lock changed; no route update was written');
    if (!report.canProposeAdditions) return {...report, pass: false};
    const selected = [...new Set(additions)];
    if (selected.some(path => !report.proposedAdditions.includes(path) && !report.retained.includes(path))) throw new Error('Selected path is not a complete published candidate; inspect the current inventory');
    const added = selected.filter(path => !report.retained.includes(path));
    const routes = [...report.retained, ...added];
    if (!added.length) return {...report, pass: true, added, routes};
    const raw = JSON.parse(before.toString());
    raw.livePages = routes;
    const output = Buffer.from(JSON.stringify(raw, null, 2) + '\n');
    staged = projectFile(projectRoot, '.wordpress-builder/plan-published-' + token + '.json');
    writeFileSync(staged, output, {flag: 'wx', mode: statSync(file).mode & 0o777});
    if (!readFileSync(file).equals(before)) throw new Error('project.json changed before published write; no route update was written');
    renameSync(staged, file);
    staged = undefined;
    if (!readFileSync(file).equals(output)) throw new Error('Published route write readback changed; inspect the current project before retrying');
    return {...report, pass: true, added, routes, writes: ['project.json']};
  } finally {
    closeSync(fd);
    if (staged && existsSync(staged)) unlinkSync(staged);
    // Never delete another call's lock or restore a whole config on ambiguous readback.
    if (existsSync(lock) && readFileSync(lock, 'utf8') === lockContents) unlinkSync(lock);
  }
}
