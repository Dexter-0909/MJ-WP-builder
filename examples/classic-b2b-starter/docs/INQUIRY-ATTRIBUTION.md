# Global inquiry attribution: project build and acceptance

New Builder source projects, both Starter and custom, include the attribution PHP/JS in their owned business plugin. The active theme may be redesigned. Keep WordPress head/footer hooks on all public templates; the tracking code belongs to the plugin.

## Build contract

1. Read `project.json.inquiryAttribution`: `required: true` declares a required feature for source checks and `verify-form`; `module` and `script` are paths relative to the owned plugin; `entryRoute` is a real same-origin entry route, preferably a page without a form. These are validation settings, not runtime consent/retention switches. Do not silently remove the declaration to pass a failing gate.
2. Confirm the business plugin is active, its bootstrap loads the PHP file once and calls `\WordPressBuilder\Attribution\Module::boot()` with the public JS asset URL. Confirm the asset is readable and `window.WordPressBuilderAttribution.getData()` exists on home, products, articles and other public page types, including entry pages without forms. Copying a theme or adding hidden HTML alone is insufficient.
3. Inventory every inquiry form and the routes that render it: shared RFQ, contact, campaign pages, multiple forms on one page and dynamic forms. Record form ID, route, actual input names, required fields, recipient, ownership and acceptance result under `docs/acceptance/`. Automatic scope is email + textarea, including nested fields. Password/payment forms are excluded. Explicitly opt in other real inquiry forms using option `wordpress_builder_attribution_form_ids` or filter `wordpress_builder_attribution_track_form`; newsletter-only forms are not automatically included. Resolve reserved-name conflicts before release.
4. The adapter backs up original definitions/notifications, registers eight labelled hidden fields plus one encoded transport, and handles new/duplicated/imported/updated forms. Verify the definitions in Fluent Forms admin after migration. Ordinary form fields, confirmations, recipients, conditional rules and historical entries must remain intact.
5. Configure the site's retention, internal hosts and applicable consent integration in owned plugin PHP using `wordpress_builder_attribution_retention_days`, `wordpress_builder_attribution_internal_hosts`, `wordpress_builder_attribution_storage_allowed`. Retention defaults to 90 days, constrained to 1–365. The client consent event is `MJ-WP-builder:attribution-consent`, `detail: {granted: boolean}`; denial clears module data and leaves inquiry submission working. Internal-host configuration does not share localStorage across origins or subdomains.
6. Configure Fluent Forms notifications and FluentSMTP's business sender/intended recipient through Setup. The module adds attribution to default `{all_data}` or custom notifications once. It does not change recipients or configure a mailbox. Each inquiry form's mail route must be checked, not just the shared Starter RFQ.

## Saved data and rules

| Field | Meaning |
| --- | --- |
| `wb_first_landing_url`, `wb_first_referrer`, `wb_first_touch_at` | First observed arrival URL, browser-provided referrer and UTC timestamp; absolute expiry |
| `wb_last_landing_url`, `wb_last_referrer`, `wb_last_touch_at` | Most recent non-direct/campaign arrival; internal navigation and untagged direct returns retain it |
| `wb_submission_url` | Actual full URL of this inquiry's form page |
| `wb_attribution_status` | Capture quality / consent / missing-data flags |

Capture is on every public WordPress page. Full observed URLs retain unknown/duplicate parameters, UTM and Google/Bing click IDs, fragments and percent encoding. Credential values are redacted and over-limit/invalid values are marked. HTTP(S) URLs are bounded to 16 KiB each. The internal `wb_attribution_payload` is validated/decoded after Fluent Forms sanitization and removed before storing/emailing; it is not a ninth reporting field.

The plugin uses WordPress's `redirect_canonical` filter to preserve the original query serialization when Core's same-host redirect changes only query encoding or repeated-key serialization. Core still normalizes the destination path and consumes routing/preview variables when their meaning changes. This does not disable canonical redirects or recover parameters already removed by a proxy, cache or another plugin. Verify the original entry URL with redirects disabled and then in a fresh browser.

Persistence uses same-origin localStorage, then sessionStorage, then current-page memory. Missing JS, blocked/cleared storage, limited referrers, redirects, other devices and unconfigured iframe/SPA/cross-origin flows can lose the original source. Never infer the missing entry page from the submission page. The fields are visitor-reported metadata, not proof of an ad click or a conversion upload to Google/Bing. Submission time comes from the native Fluent Forms entry `created_at`; record the site timezone when comparing it with UTC first/last timestamps. There is no ninth reporting timestamp.

## Executable acceptance

Use the CLI installation recorded in this project's AGENTS.md. Codex chooses its existing browser tools, inspects actual input names and confirmation behavior, and completes the intended entry → form journey. For the default strict path, before submitting, collect the eight currently bound string values listed above into a plain private JSON object; exclude internal `wb_attribution_payload`. Use actual observed URLs/referrers/times, not invented campaign expectations.

```bash
node /path/to/MJ-WP-builder.mjs --project <site-dir> check
node /path/to/MJ-WP-builder.mjs --project <site-dir> verify-form prepare \
  --route <actual-form-route> --form-id <actual-id> --fields '<exact-fields-json>' \
  --attribution-file <private-eight-field-json>
# Use the returned marked fields for one browser submission.
node /path/to/MJ-WP-builder.mjs --project <site-dir> verify-form readback --operation <operation-uuid>
```

Prepare reads native WordPress form/notification/SMTP settings and persists intent in this project's ignored private evidence: operationId, operationMarker, exact `fields`, target/form, count/watermark and expected eight values. It does not launch a browser, submit or send mail. Text output gives the operation and private file path; explicit `--json` returns full private preparation data. Do not paste field/attribution PII into shared reports or Git. Prepare pass only means prechecks and intent saved.

Codex fills the returned marked fields and submits once using the selected browser tool. Even if the page times out or confirmation is unclear, read back the same operation before considering another action. Readback matches the exact new entry after the stored watermark, compares fields and all eight expected values, and rejects missing/duplicate/mismatched results. Unknown is not proof that nothing was written; do not automatically resubmit or create a fresh operation to bypass it. DB/attribution PASS is not full business acceptance.

With `inquiryAttribution.required: true`, supply the eight-field file for strict verification; do not remove the declaration to bypass a failure. If the current browser tool cannot disclose the actual values, follow the installed Suite's Content/Delivery limited-attribution procedure: record the specific reason with `--attribution-unavailable` before the authorized single submission. Matching business data with a valid saved attribution shape and no explicit module errors remains PARTIAL (exit 2), never strict attribution acceptance; missing/invalid fields or explicit module errors fail (exit 1). Do not treat saved values as independent pre-submit expectations or replay a submission. An undeclared project may omit it for ordinary entry verification, or supply it to verify an already-installed compatible module. Bare `verify-form` and its old automatic browser flags are retired with explicit errors. External/custom sites require actual adapter and source-custody checks; verification does not install tracking. Each result covers the chosen route/form, not the whole inventory.

Separately inspect actual browser confirmation, the same marked entry in native Fluent Forms admin, and its corresponding notification in the intended inbox: full first/last/submission URLs, referrers, timestamps, one attribution section and clickable links. Readback leaves browser/inbox `not-tested`; SMTP logs, direct test mail or another inquiry cannot replace this matching notification. Use the original URL and inspect actual redirect/confirmation behavior without changing a valid site to suit a probe. Journey semantics, source changes and consent/storage states still need the project's own acceptance.

The Builder repository's `test:inquiry-attribution:lab` is a maintainer regression for a disposable Starter lab. Its fixture is not a customer-site installer and must not be deployed. Local simulated campaigns/loopback SMTP do not establish production inbox delivery.

Keep private entry/mail evidence out of Git. Record the candidate/version, URL, form inventory, operationId and exact entry ID, first/last model, retention/consent decisions and remaining gaps in project acceptance. Source update uses the owned plugin/code scope and preserves live inquiries; a file rollback does not reverse form-definition migrations.

## Journey expectations and failure boundaries

Keep each touch as one coherent URL/referrer/time record. A fresh direct arrival initializes first and the placeholder last; an observable later external referral or campaign updates last only. Direct/Unknown includes suppressed referrers (for example `rel="noreferrer"`); it cannot identify a source that the browser withheld. A Google/Bing hostname alone is a search/referral observation, not verified organic traffic or an ad purchase.

Same-origin ordinary CTA parameters and repeated identical campaign signatures preserve last. A changed nonempty `utm_*` or supported click ID is deliberately treated as a new campaign, even with a same-origin referrer, to retain tagged arrivals through same-site redirect paths. Do not put acquisition UTM/click IDs on ordinary internal CTA links; use a separate UI parameter such as `cta=quote`. The module cannot distinguish a newly tagged internal CTA from a campaign redirect solely from those observations. Identical external URL/referrer arrivals within 30 minutes are deduplicated; a later identical external arrival can refresh last. This is a fixed product rule, not verified session identity. Reloads without referrer/parameters that establish a new source retain history.

First and last expire independently and absolutely from their capture times (90 days by default). After first expires, a new non-internal arrival can initialize a new first while a newer old last remains valid. If storage is lost/expired on an internal page, first remains missing; never manufacture the original landing from the form URL. A persisted record read successfully does not prove it is still writable. Module 1.0.2 selects the newest valid page-memory/local/session record, so failed writes cannot resurrect an older readable last touch. `page_only` means the newest state has not persisted and is lost on navigation/reload; `captured` is a storage-quality label, not proof of a known channel.

Tabs on one origin read the latest persisted record and refresh form fields before serialization. This does not provide atomic ordering for truly simultaneous writes, identify a person across devices or guarantee a 90/365-day browser lifetime. Dynamic inquiry forms need the registered nine hidden inputs; arbitrary DOM input injection cannot bypass Fluent Forms' accepted-field definitions. The submission/click capture handlers refill stale hidden values, including the encoded transport. Without the attribution JS/transport, PHP preserves ordinary inquiry data, saves `unavailable` and leaves unknown attribution empty.

For a target-site journey audit, define URL/referrer update expectations before reading tracker output. Check observable timestamps against the visit interval, then assert preservation or replacement across steps. Use a fresh owned context per independent visitor, and a unique submission marker per final journey. Real external navigation must be an actual link from a controlled outside-origin page or a public source. A CDP `referrer` option or patched `document.referrer` is a simulation and must be labelled as such. One prepared submission/readback covers the selected operation and exact saved values; it does not itself prove the browser journey or a multi-visit attribution audit.


### Native success redirect

The shared Starter RFQ now defaults to an editable native `Thank you` Page initialized on business-plugin activation. Existing saved confirmations require explicit migration; code update does not change them. All eight attribution values, including `wb_submission_url`, are captured and stored before Fluent Forms performs its native customPage redirect. The submission URL must remain the actual Contact/product form URL, never the thank-you URL. Keep this distinction when checking the exact new entry and its matching notification. Page refresh/back/direct visits do not create inquiry entries or send mail.

The Page is noindex and excluded from sitemaps/default navigation; it is still publicly accessible. It can support Google's simple URL conversion rule with a customer Google tag and Count One (one per ad click). Pageviews, Ads conversions and total saved inquiries are different measures. No Google tag/account connection is implied by the Page or Site Kit installation. Setup/migration boundaries and official rules are in [the form contract](../../../.agents/skills/MJ-WP-builder-content/references/forms.md#starter-success-destination).
