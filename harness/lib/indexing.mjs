import {createHash, randomUUID} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {z} from 'zod';
import {evidenceFingerprint} from './evidence.mjs';
import {verifyCorePages, verifyRobotsAccess} from './indexing-checks.mjs';
import {verifyRankMath} from './seo.mjs';

const route = z.string().regex(/^\/(?!\/)[^\s?#\\]*$/).refine(value => {
  try {return !/%(?:2f|5c|00)/i.test(value) && decodeURI(new URL(value, 'https://release.invalid').pathname) === decodeURI(value);}
  catch {return false;}
}, 'Use a normal same-site page path');
export const releaseChecklistSchema = z.object({
  domain: z.string().trim().min(1),
  approvedForRelease: z.literal(true),
  pages: z.array(z.object({
    role: z.enum(['home', 'category']), path: route,
    seoTitle: z.string().trim().min(1),
    contentReviewed: z.literal(true), seoTitleReviewed: z.literal(true),
    contentMarkers: z.array(z.string().trim().min(1)).min(1),
  }).strict()).min(2).max(64),
}).strict().superRefine((value, context) => {
  if (value.pages.filter(page => page.role === 'home' && page.path === '/').length !== 1
    || value.pages.some(page => page.role === 'home' && page.path !== '/' || page.role === 'category' && page.path === '/')) {
    context.addIssue({code: 'custom', message: 'Review exactly one homepage at /'});
  }
  if (!value.pages.some(page => page.role === 'category')) context.addIssue({code: 'custom', message: 'Select the core category page(s)'});
  const pathKey = path => {try {return decodeURI(path).replace(/\/+$/, '') || '/';} catch {return path;}};
  if (new Set(value.pages.map(page => pathKey(page.path))).size !== value.pages.length) context.addIssue({code: 'custom', message: 'Duplicate core page'});
});

function privateJson(path, value) {
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, {mode: 0o600});
  chmodSync(path, 0o600);
}
function readJson(path) {return JSON.parse(readFileSync(path, 'utf8'));}
function initialPath(root) {return join(root, '.wordpress-builder', 'initial-indexing.json');}

export function readReleaseChecklist(path, project) {
  const checklist = releaseChecklistSchema.parse(readJson(path));
  if (checklist.domain.toLowerCase() !== project.domain.toLowerCase()) throw new Error('Release checklist belongs to another domain');
  return checklist;
}

export function readNativeIndexing(project, ssh) {
  const state = JSON.parse(ssh.wp(['eval', "echo wp_json_encode(['home'=>home_url('/'),'blogPublic'=>(int)get_option('blog_public',1)]);"], {operation: 'read'}));
  if (![0, 1].includes(state.blogPublic) || URL.parse(state.home)?.host.toLowerCase() !== URL.parse(`https://${project.domain}`)?.host.toLowerCase()) {
    throw new Error('Cannot verify native indexing state and target identity');
  }
  return {...state, allowed: state.blogPublic === 1};
}

/** Caller holds the existing target lock. This changes only the native option, never Rank Math settings. */
function writeNativeIndexing(project, ssh, expected, value) {
  const homeHost = Buffer.from(new URL(`https://${project.domain}`).host.toLowerCase()).toString('base64');
  const code = `if (strtolower(wp_parse_url(home_url('/'), PHP_URL_HOST) . (wp_parse_url(home_url('/'), PHP_URL_PORT) ? ':' . wp_parse_url(home_url('/'), PHP_URL_PORT) : '')) !== base64_decode('${homeHost}')) throw new RuntimeException('Indexing target changed');
if ((int)get_option('blog_public',1) !== ${expected}) throw new RuntimeException('Native indexing changed outside this operation');
update_option('blog_public', '${value}'); wp_cache_flush();
if ((int)get_option('blog_public',1) !== ${value}) throw new RuntimeException('Native indexing readback failed');
echo wp_json_encode(['home'=>home_url('/'),'blogPublic'=>(int)get_option('blog_public',1)]);`;
  const state = JSON.parse(ssh.wp(['eval', code], {operation: 'write'}));
  if (state.blogPublic !== value) throw new Error('Native indexing readback differs');
  return state;
}

/** Persist new-install provenance before the asynchronous Hostinger installation request. */
export function recordNewInstallationIndexing(root, project, domain, hostingerUser) {
  if (project.seo?.initialIndexing !== 'noindex') return;
  const path = initialPath(root);
  if (existsSync(path)) {
    const current = readJson(path);
    if (current.domain !== domain || current.hostingerUser !== hostingerUser || current.phase === 'applied') throw new Error('Reconcile the prior indexing initialization before creating another WordPress installation');
    return {existing: true};
  }
  privateJson(path, {id: randomUUID(), domain, hostingerUser, phase: 'pending', createdAt: new Date().toISOString(), origin: 'new-hostinger-installation'});
  return {existing: false};
}

/** New installation only; completed initialization must never override a later native-admin choice. */
export function prepareReviewIndexing(root, project, ssh, {explicit = false} = {}) {
  if (!explicit && project.seo?.initialIndexing !== 'noindex') return {scope: 'legacy-preserved'};
  const path = initialPath(root);
  let receipt = existsSync(path) ? readJson(path) : null;
  if (receipt && receipt.domain !== project.domain) throw new Error('Initial indexing receipt belongs to another target');
  if (!explicit && receipt?.phase === 'applied') return {scope: 'saved-choice-preserved', ...readNativeIndexing(project, ssh)};
  if (!explicit && !receipt) {
    const deployed = join(root, '.deploy-state.json');
    if (existsSync(deployed) && readJson(deployed).domain === project.domain) return {scope: 'existing-site-preserved', ...readNativeIndexing(project, ssh)};
    throw new Error('New-site indexing initialization is missing. For a verified new first-publish target, run configure-seo --prepare-review before deploy; do not infer a new site from a missing local receipt.');
  }
  if (receipt?.hostingerUser && receipt.hostingerUser !== project.hostinger?.user) throw new Error('Initial indexing hosting identity differs');
  const before = readNativeIndexing(project, ssh);
  if (!explicit && receipt?.phase === 'writing' && before.blogPublic !== 0) throw new Error('Initial indexing write outcome is unresolved; inspect before retrying or changing the native setting');
  if (explicit) receipt = {id: randomUUID(), domain: project.domain, phase: 'pending', origin: 'explicit-first-publish-review', createdAt: new Date().toISOString()};
  receipt = {...receipt, previous: receipt.previous ?? before.blogPublic, phase: 'writing'};
  privateJson(path, receipt);
  if (before.blogPublic !== 0) {
    try {writeNativeIndexing(project, ssh, before.blogPublic, 0);}
    catch (error) {
      if (readNativeIndexing(project, ssh).blogPublic !== 0) throw error;
      receipt.reconciledAfterLostResponse = true;
    }
  }
  const state = readNativeIndexing(project, ssh);
  if (state.blogPublic !== 0) throw new Error('Review noindex was not applied; customer code/content upload must stop');
  privateJson(path, {...receipt, phase: 'applied', appliedAt: new Date().toISOString()});
  return {scope: 'first-publish-review', ...state};
}

export function indexingReminder(project, state, release) {
  const url = `https://${project.domain}/wp-admin/options-reading.php`;
  return state.allowed
    ? release?.pass && release.contractState === 'matches-local-contract'
      ? 'Native indexing is allowed; the formal homepage/core-category release checklist is recorded. Google indexing remains separate.'
      : 'Native indexing is allowed. Complete the homepage/core-category release checklist before declaring formal publication; Google indexing remains separate.'
    : `REVIEW REQUIRED — SEARCH INDEXING IS STILL DISABLED. Review homepage and core category content/SEO titles, then run configure-seo --release docs/release-checklist.json. Manual fallback: ${url} → uncheck “Discourage search engines from indexing this site” → Save Changes, then verify the original core URLs. Do not report formal publication complete while this remains disabled.`;
}

function saveRelease(root, receipt) {
  const directory = join(root, '.wordpress-builder', 'evidence');
  privateJson(join(directory, `${receipt.id}.json`), receipt);
  privateJson(join(directory, 'release.json'), receipt);
}

/** Formal publication closes the checklist and enables indexing without reinitializing SEO or deploying code. */
export async function releaseSiteIndexing(root, project, ssh, checklist, {
  fetchImpl = fetch, base = `https://${project.domain}`, clearCache = () => ({pass: false, scope: 'host-cache-not-configured'}),
  logger = () => {}, verifySeo = verifyRankMath,
} = {}) {
  checklist = releaseChecklistSchema.parse(checklist);
  if (checklist.domain.toLowerCase() !== project.domain.toLowerCase()) throw new Error('Release checklist belongs to another domain');
  const target = URL.parse(base);
  if (!target || !['http:', 'https:'].includes(target.protocol) || target.username || target.password
    || target.host.toLowerCase() !== new URL(`https://${project.domain}`).host.toLowerCase()) throw new Error('Release verification URL belongs to another target');
  const initialization = existsSync(initialPath(root)) ? readJson(initialPath(root)) : null;
  if (initialization && initialization.domain !== project.domain) throw new Error('Initial indexing receipt belongs to another target');
  const receipt = {id: randomUUID(), kind: 'release', domain: project.domain, at: new Date().toISOString(),
    fingerprint: evidenceFingerprint(root, project), checklistHash: createHash('sha256').update(JSON.stringify(checklist)).digest('hex'),
    state: 'pending', pass: false, corePaths: checklist.pages.map(page => page.path),
    manualAcceptance: {content: 'reviewed-core-pages', seoTitles: 'reviewed-core-pages', googleIndexed: 'not-tested'}};
  let before, attempted = false;
  try {
    before = readNativeIndexing(project, ssh);
    receipt.before = before.blogPublic;
    saveRelease(root, receipt);
    receipt.preflight = await verifyCorePages(base, checklist.pages, {fetchImpl});
    if (!receipt.preflight.pass) throw new Error('Core page content/SEO title differs from the approved release checklist');
    if (before.blogPublic === 0) {attempted = true; writeNativeIndexing(project, ssh, 0, 1);}
    ssh.wp(['cache', 'flush'], {operation: 'write'});
    receipt.cache = await clearCache();
    if (!receipt.cache?.pass) logger(`  WARN host cache clearance not confirmed: ${receipt.cache?.detail ?? receipt.cache?.scope ?? 'unknown'}; checking the actual core responses`);
    receipt.corePages = await verifyCorePages(base, checklist.pages, {fetchImpl, publicIndexing: true});
    receipt.robots = await verifyRobotsAccess(base, receipt.corePaths, {fetchImpl});
    if (!receipt.corePages.pass || !receipt.robots.pass) throw new Error('Native switch is open but core pages are not eligible for indexing; inspect robots, headers, canonical and cache');
    receipt.seo = await verifySeo(project, ssh, {fetchImpl, base, logger, expectedIndexing: 'public', corePaths: receipt.corePaths});
    if (!receipt.seo.pass) throw new Error('Core sitemap/Rank Math release verification failed');
    receipt.after = readNativeIndexing(project, ssh).blogPublic;
    if (receipt.after !== 1) throw new Error('Native indexing changed before release completed');
    // A later full deploy preserves the now-approved choice even if the site was connected directly.
    if (project.seo?.initialIndexing === 'noindex') {
      privateJson(initialPath(root), {...initialization, id: initialization?.id ?? randomUUID(), domain: project.domain, phase: 'applied', origin: 'formal-release', appliedAt: new Date().toISOString()});
    }
    receipt.state = 'passed'; receipt.pass = true; receipt.finishedAt = new Date().toISOString();
    saveRelease(root, receipt);
    logger('  OK  Formal release checklist passed: homepage/core categories reviewed, native indexing enabled and actual core URLs/sitemaps verified. Google indexing remains not-tested.');
    return receipt;
  } catch (error) {
    receipt.state = 'failed'; receipt.detail = error.message;
    if (attempted && before?.blogPublic === 0) {
      try {
        const current = readNativeIndexing(project, ssh);
        if (current.blogPublic === 1) writeNativeIndexing(project, ssh, 1, 0);
        receipt.rollbackCache = await clearCache();
        receipt.after = readNativeIndexing(project, ssh).blogPublic;
        receipt.recovery = receipt.after === 0 ? 'native-option-restored-to-review' : 'unknown';
      } catch {receipt.recovery = 'unknown-inspect-before-retry';}
    } else receipt.recovery = 'prior-native-choice-preserved';
    receipt.finishedAt = new Date().toISOString();
    saveRelease(root, receipt);
    throw new Error(`Formal release incomplete: ${error.message}; ${receipt.recovery}.`, {cause: error});
  }
}
