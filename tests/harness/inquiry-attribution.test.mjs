import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {TextEncoder} from 'node:util';
import {runInNewContext} from 'node:vm';

const code = readFileSync(new URL('../../examples/classic-b2b-starter/plugin/assets/js/inquiry-attribution.js', import.meta.url), 'utf8');
const context = {URL, TextEncoder, btoa: value => Buffer.from(value, 'binary').toString('base64')};
runInNewContext(code, context);
const {createTracker, encodePayload, storageKey} = context.WordPressBuilderAttribution;
const DAY = 86400000;
const START = Date.UTC(2026, 8, 30);

function store({readDenied = false, writeDenied = false} = {}) {
  const data = new Map();
  return {
    getItem(key) {if (readDenied) throw new Error('Storage read denied'); return data.get(key) ?? null;},
    setItem(key, value) {if (writeDenied) throw new Error('Storage write denied'); data.set(key, value);},
    removeItem(key) {if (writeDenied) throw new Error('Storage write denied'); data.delete(key);},
    data,
  };
}

function visitor({local = store(), session = store(), config = {}} = {}) {
  const page = {url: 'https://site.test/', referrer: '', now: START};
  const tracker = createTracker({
    url: () => page.url, referrer: () => page.referrer, now: () => page.now,
    local: () => local, session: () => session,
  }, {internalHosts: ['site.test'], ...config});
  const arrive = (url, referrer = '', elapsed = 1000) => {
    page.url = url; page.referrer = referrer; page.now += elapsed; tracker.capture(); return tracker.read();
  };
  return {tracker, page, local, session, arrive};
}

test('first touch preserves the entire observed Google URL, unknown/repeated parameters and encoded text', () => {
  const v = visitor();
  const url = 'https://site.test/?gclid=A%2BB&extra=%E4%B8%AD%E6%96%87&x=1&x=2&utm_content=steel%20cab#specs';
  const data = v.arrive(url, 'https://www.google.com/');
  assert.equal(data.wb_first_landing_url, url);
  assert.equal(data.wb_last_landing_url, url);
  assert.equal(data.wb_first_referrer, 'https://www.google.com/');
  assert.equal(data.wb_attribution_status, 'captured');
});

test('internal pages do not overwrite acquisition URL/referrer; submission uses the current page', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/products/?gclid=Google', 'https://www.google.com/');
  const data = v.arrive('https://site.test/contact/?form=rfq', first.wb_first_landing_url);
  assert.equal(data.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(data.wb_last_referrer, 'https://www.google.com/');
  assert.equal(data.wb_submission_url, 'https://site.test/contact/?form=rfq');
  assert.equal(data.wb_last_touch_at, first.wb_last_touch_at);
});

test('a Bing click-ID-only return replaces last non-direct while retaining first touch', () => {
  const v = visitor();
  const google = v.arrive('https://site.test/?gclid=Google', 'https://www.google.com/');
  const bing = v.arrive('https://site.test/products/?msclkid=Bing', 'https://www.bing.com/', DAY);
  const result = v.arrive('https://site.test/contact/', bing.wb_last_landing_url);
  assert.equal(result.wb_first_landing_url, google.wb_first_landing_url);
  assert.equal(result.wb_first_referrer, 'https://www.google.com/');
  assert.equal(result.wb_last_landing_url, bing.wb_last_landing_url);
  assert.equal(result.wb_last_referrer, 'https://www.bing.com/');
});

test('untagged direct returns do not replace the most recent identifiable source', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?utm_source=linkedin&utm_medium=social', 'https://www.linkedin.com/');
  const result = v.arrive('https://site.test/contact/', '', DAY);
  assert.equal(result.wb_last_landing_url, first.wb_last_landing_url);
  assert.equal(result.wb_last_touch_at, first.wb_last_touch_at);
});

test('repeating campaign tags on internal links does not refresh touch time or change its entry page', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/entry/?utm_source=google&utm_campaign=one&gclid=ABC');
  const result = v.arrive('https://site.test/contact/?gclid=ABC&utm_campaign=one&utm_source=google', first.wb_first_landing_url, DAY);
  assert.equal(result.wb_last_landing_url, first.wb_last_landing_url);
  assert.equal(result.wb_last_touch_at, first.wb_last_touch_at);
});

test('a changed click identifier is a new campaign touch even after a same-site redirect', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?gclid=one');
  const result = v.arrive('https://site.test/?gclid=two', 'https://site.test/redirect/');
  assert.equal(result.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(result.wb_last_landing_url, 'https://site.test/?gclid=two');
  assert.equal(result.wb_last_referrer, '');
});

test('reloads with the same external referrer within the visit do not refresh touch time', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?gclid=one', 'https://www.google.com/');
  const result = v.arrive(first.wb_first_landing_url, first.wb_first_referrer, 5000);
  assert.equal(result.wb_last_touch_at, first.wb_last_touch_at);
});

test('an external referral without UTM is retained, including its browser-exposed path', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/blog/', 'https://www.linkedin.com/company/example/');
  const result = v.arrive('https://site.test/contact/', first.wb_first_landing_url);
  assert.equal(result.wb_first_referrer, 'https://www.linkedin.com/company/example/');
  assert.equal(result.wb_last_landing_url, first.wb_first_landing_url);
});

test('missing referrer remains empty rather than an invented Google/organic URL', () => {
  const v = visitor();
  const result = v.arrive('https://site.test/');
  assert.equal(result.wb_first_referrer, '');
  assert.equal(result.wb_last_referrer, '');
  assert.equal(result.wb_attribution_status, 'captured');
});

test('a configured internal subdomain cannot become an acquisition referral', () => {
  const v = visitor({config: {internalHosts: ['site.test', 'docs.site.test']}});
  const first = v.arrive('https://site.test/?gclid=one', 'https://www.google.com/');
  const result = v.arrive('https://site.test/contact/', 'https://docs.site.test/article/');
  assert.equal(result.wb_last_referrer, first.wb_last_referrer);
});

test('persistent records survive a new tracker/browser visit on another page', () => {
  const local = store();
  const first = visitor({local}).arrive('https://site.test/?gclid=one', 'https://www.google.com/');
  const next = visitor({local});
  const result = next.arrive('https://site.test/contact/', '', DAY);
  assert.equal(result.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(result.wb_last_landing_url, first.wb_last_landing_url);
});

test('first expiry is absolute; a later touch does not extend it, and last has its own window', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?gclid=one');
  const last = v.arrive('https://site.test/?msclkid=two', 'https://www.bing.com/', 80 * DAY);
  const result = v.arrive('https://site.test/contact/', '', 11 * DAY);
  assert.notEqual(result.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(result.wb_first_landing_url, 'https://site.test/contact/');
  assert.equal(result.wb_last_landing_url, last.wb_last_landing_url);
});

test('expired storage on an internal page does not mislabel that page as the original landing', () => {
  const v = visitor();
  v.arrive('https://site.test/?gclid=one');
  const result = v.arrive('https://site.test/contact/', 'https://site.test/products/', 91 * DAY);
  assert.equal(result.wb_first_landing_url, '');
  assert.equal(result.wb_last_landing_url, '');
  assert.equal(result.wb_submission_url, 'https://site.test/contact/');
  assert.match(result.wb_attribution_status, /first_missing/);
});

test('corrupt storage is rejected without interrupting capture or a submission', () => {
  const v = visitor();
  v.local.setItem(storageKey, '{invalid JSON');
  const result = v.arrive('https://site.test/?gclid=new', 'https://www.google.com/');
  assert.equal(result.wb_first_landing_url, 'https://site.test/?gclid=new');
  assert.equal(result.wb_attribution_status, 'captured');
});

test('future-dated or wrong-version persisted data cannot be used as old attribution', () => {
  for (const version of [1, 2]) {
    const v = visitor();
    v.local.setItem(storageKey, JSON.stringify({version, first: {url: 'https://site.test/?gclid=fake', referrer: '', at: new Date(START + DAY).toISOString()}, last: null, flags: [], updatedAt: START + DAY}));
    const result = v.arrive('https://site.test/?gclid=real');
    assert.equal(result.wb_first_landing_url, 'https://site.test/?gclid=real');
  }
});

test('blocked persistent storage falls back to session persistence and marks the result', () => {
  const local = store({readDenied: true, writeDenied: true});
  const session = store();
  const first = visitor({local, session}).arrive('https://site.test/?gclid=one');
  const result = visitor({local, session}).arrive('https://site.test/contact/', first.wb_first_landing_url);
  assert.equal(result.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(result.wb_attribution_status, 'session_only');
});

test('denied storage properties fall back to this page without faking previous internal landing history', () => {
  const denied = () => {throw new Error('SecurityError');};
  const v = visitor();
  const tracker = createTracker({url: () => 'https://site.test/contact/', referrer: () => 'https://site.test/products/', now: () => START, local: denied, session: denied}, {internalHosts: ['site.test']});
  tracker.capture();
  const result = tracker.read();
  assert.equal(result.wb_first_landing_url, '');
  assert.equal(result.wb_submission_url, 'https://site.test/contact/');
  assert.equal(result.wb_attribution_status, 'page_only|first_missing');
  assert.equal(v.local.getItem(storageKey), null);
});

test('a session fallback written after a failed local write wins over stale readable local data', () => {
  const backing = store();
  const v = visitor({local: backing});
  v.arrive('https://site.test/?gclid=old');
  const local = {getItem: key => backing.getItem(key), setItem: () => {throw new Error('QuotaExceeded');}, removeItem: () => {}};
  const next = visitor({local});
  const current = next.arrive('https://site.test/?msclkid=new', 'https://www.bing.com/', DAY);
  assert.equal(next.tracker.read().wb_last_landing_url, current.wb_last_landing_url);
  assert.equal(next.tracker.read().wb_attribution_status, 'session_only');
});

test('consent denial suppresses history, and revocation clears only this module storage keys', () => {
  const v = visitor();
  v.local.setItem('unrelated-setting', 'keep');
  v.arrive('https://site.test/?gclid=one');
  v.tracker.setStorageAllowed(false);
  assert.equal(v.local.getItem(storageKey), null);
  assert.equal(v.local.getItem('unrelated-setting'), 'keep');
  assert.equal(v.tracker.read().wb_first_landing_url, '');
  assert.equal(v.tracker.read().wb_submission_url, '');
  assert.equal(v.tracker.read().wb_attribution_status, 'consent_denied');
});

test('initial denied consent does not read or write browser storage', () => {
  let accesses = 0;
  const tracker = createTracker({url: () => 'https://site.test/', referrer: () => '', now: () => START, local: () => {accesses++; return store();}, session: () => {accesses++; return store();}}, {storageAllowed: false});
  tracker.capture();
  assert.equal(tracker.read().wb_attribution_status, 'consent_denied');
  assert.equal(accesses, 0);
});

test('another tab can update last touch without overwriting first, and an older tab reads that update', () => {
  const local = store();
  const firstTab = visitor({local});
  const first = firstTab.arrive('https://site.test/?gclid=first');
  const secondTab = visitor({local});
  const last = secondTab.arrive('https://site.test/?msclkid=latest', 'https://www.bing.com/', DAY);
  firstTab.page.now = secondTab.page.now; // Both tabs observe the same system clock.
  assert.equal(firstTab.tracker.read().wb_last_landing_url, last.wb_last_landing_url);
  assert.equal(firstTab.tracker.read().wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(firstTab.tracker.read().wb_submission_url, first.wb_first_landing_url);
});

test('credential-bearing URLs are rejected or selectively redacted without removing marketing parameters', () => {
  const v = visitor();
  const result = v.arrive('https://site.test/?gclid=A%2BB&access_token=private&x=%20&x=2#id_token=private&section=one');
  assert.equal(result.wb_first_landing_url, 'https://site.test/?gclid=A%2BB&access_token=REDACTED&x=%20&x=2#id_token=REDACTED&section=one');
  assert.match(result.wb_attribution_status, /redacted/);
  const invalid = context.WordPressBuilderAttribution.inspectUrl('https://user:password@site.test/');
  assert.equal(invalid.url, '');
  assert.equal(invalid.flags[0], 'invalid_url');
});

test('over-limit or unsafe URLs are marked and never silently truncated into a different URL', () => {
  const v = visitor();
  const result = v.arrive('https://site.test/?x=' + 'a'.repeat(17000));
  assert.equal(result.wb_first_landing_url, '');
  assert.equal(result.wb_submission_url, '');
  assert.match(result.wb_attribution_status, /url_too_long/);
  assert.equal(context.WordPressBuilderAttribution.inspectUrl('https://site.test/?x=<script>').url, '');
});

test('encoded transport preserves UTF-8, percent sequences and literal ampersands through JSON/base64', () => {
  const v = visitor();
  const data = v.arrive('https://site.test/?gclid=A%2BB&extra=%E4%B8%AD&x=1&x=2#specs');
  const transported = JSON.parse(Buffer.from(encodePayload(data), 'base64').toString('utf8'));
  assert.equal(transported.version, 1);
  assert.deepEqual(transported.data, JSON.parse(JSON.stringify(data)));
  assert.equal(encodePayload({oversized: 'a'.repeat(140000)}), '');
});

test('submission reads the current URL even if history changes after the initial page capture', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?gclid=first');
  v.page.url = 'https://site.test/contact/?variant=2#rfq';
  const result = v.tracker.read();
  assert.equal(result.wb_first_landing_url, first.wb_first_landing_url);
  assert.equal(result.wb_submission_url, v.page.url);
});

test('new direct visitor keeps the initial arrival through internal pages; later referral updates only last', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/');
  const internal = v.arrive('https://site.test/products/?cta=quote', 'https://site.test/');
  assert.equal(internal.wb_first_landing_url, 'https://site.test/');
  assert.equal(internal.wb_last_touch_at, first.wb_last_touch_at);
  const referral = v.arrive('https://site.test/article/', 'https://external.test/', DAY);
  assert.equal(referral.wb_first_landing_url, 'https://site.test/');
  assert.equal(referral.wb_first_referrer, '');
  assert.equal(referral.wb_last_landing_url, 'https://site.test/article/');
  assert.equal(referral.wb_last_referrer, 'https://external.test/');
});

test('noreferrer return retains known last source but never invents the suppressed referrer', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?utm_source=campaign-a');
  const result = v.arrive('https://site.test/article/', '', DAY);
  assert.equal(result.wb_last_landing_url, first.wb_last_landing_url);
  assert.equal(result.wb_last_referrer, '');
});

test('empty campaign values and ordinary CTA parameters do not create a new touch', () => {
  const v = visitor();
  const first = v.arrive('https://site.test/?gclid=one');
  const result = v.arrive('https://site.test/contact/?utm_source=&gclid=&cta=quote', first.wb_first_landing_url);
  assert.equal(result.wb_last_landing_url, first.wb_last_landing_url);
  assert.equal(result.wb_last_touch_at, first.wb_last_touch_at);
});

test('readable stale persistence cannot replace a newer page-only touch after both writes fail', () => {
  const backing = store();
  const old = visitor({local: backing}).arrive('https://site.test/?utm_source=old');
  const local = {getItem: key => backing.getItem(key), setItem: () => {throw new Error('QuotaExceeded');}};
  const next = visitor({local, session: store({readDenied: true, writeDenied: true})});
  const result = next.arrive('https://site.test/?msclkid=new', '', DAY);
  assert.equal(result.wb_first_landing_url, old.wb_first_landing_url);
  assert.equal(result.wb_last_landing_url, 'https://site.test/?msclkid=new');
  assert.equal(result.wb_attribution_status, 'page_only');
  const reread = next.tracker.read();
  assert.equal(reread.wb_last_touch_at, result.wb_last_touch_at);
  // A different page cannot inherit unwritten memory; it sees only old persistence.
  assert.equal(visitor({local}).arrive('https://site.test/contact/', '', DAY).wb_last_landing_url, old.wb_last_landing_url);
});
