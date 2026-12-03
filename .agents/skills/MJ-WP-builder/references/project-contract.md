# Project Contract

First choose the requested workflow and actual local/live target using [workflow routing](workflow-routing.md). Code custody, publication readiness and the changed data layer are independent facts. For existing-template content creation/import, follow Content's [maintenance workflow](../../MJ-WP-builder-content/references/content-maintenance.md); a new record alone does not require new design or a new model.

## Minimum task facts

Confirm these facts from the project and actual state; reuse unchanged facts already verified in this task:

1. Which source project and local/live destination does the request concern?
2. Who owns the source and affected record/template, and which supported adapter applies?
3. Does the request change content values, presentation code, model definitions, configuration or publication?
4. What is authorized, what step remains unfinished, and what scoped recovery and verification are required?

These are execution facts, not four mandatory user questions. Inspect what tools and source can establish; ask only for missing information that materially affects scope or results. For an owned Classic PHP site, inspect its actual templates and models. Investigate other editors/renderers only when explicitly requested or when the affected route has evidence of that ownership.

Apply the relevant change class below. A text edit does not require a fresh inventory of all fields, unrelated navigation or every rendering system; a template/model change still requires complete data binding and native editability checks.

## Change classes

| Change | Required checks |
| --- | --- |
| Existing-template record/ACF value/media | Destination identity, writable fields, omitted/cleared values, native template/classification/author/media IDs, draft/public readback; targeted frontend/CMS checks |
| CSS token/spacing/color only | Visual regression, responsive QA |
| Component markup | ACF/CMS source, heading order, accessibility, template route |
| New section | Data source, ACF/location, template inclusion, editability, live render |
| New field | ACF group/location/REST, template binding, backend edit, live output |
| New page template | Template header/route ownership, explicit owner for each section (`the_content()` only if the main editor is actually used), ACF field binding, page assignment and live render; Block/FSE/hybrid sites also need selected route template/source evidence |
| FSE template patch | Selected route owner, unique find/replace, markup validation, custom override strategy, rollback, live text verification |
| New route/page | IA, template, CMS ownership, SEO, verification |
| Navigation | Menu mechanism, selected route owner, affected labels, front-end path, rollback; `wp_navigation` must use plan/apply when supported |
| External theme/plugin code | Stop; propose explicit source-custody upgrade |

ACF-only Classic page templates declare `Template Content Source: ACF` in the PHP template header so `template assign` can distinguish them from templates that accidentally discard the editor body. The marker is an ownership claim, not proof that fields render; verify the assigned page in wp-admin and on the original URL.

For explicitly requested alternative renderers, theme/editor type signals the adapter and rendering owner. The default new-site route is the owned Classic PHP architecture; retained adapter capabilities do not establish compatibility with every third-party theme/editor.

Starter origin is provenance, not a permanent promise to preserve the example names, files or optional modules. Check the customer's declared import, installed template assignments and actual field consumers. Starter release checks still enforce the shipped example; static customer checks do not prove dynamic PHP, live assignments or native editing behavior.

No styling-only claim is valid if markup or data binding changed.

## Required inquiry attribution in new source projects

Both `init` paths include PHP/JS in the owned business plugin, project-local `docs/INQUIRY-ATTRIBUTION.md` and `inquiryAttribution: {required: true, module: "includes/inquiry-attribution.php", script: "assets/js/inquiry-attribution.js", entryRoute: "/"}`. Paths are relative to the owned plugin; `entryRoute` is a same-origin journey hint for Codex, not a command that opens a browser. This declares required attribution verification, not runtime retention/consent settings. Preserve it during theme redesign. `check` validates declared source/boot/dependency. Codex inspects the actual form, collects its eight bound string values into a private JSON object and runs `verify-form prepare --route <route> --form-id <id> --fields <JSON> --attribution-file <private-file>` before submitting the returned marked fields once. Prepare persists target/fields/marker/watermark and expected values; `verify-form readback --operation <UUID>` checks the exact new DB record even if browser confirmation failed, without resubmission. Preparation is not submission, and DB/attribution PASS does not establish browser/admin/inbox acceptance. Inventory every inquiry form through Content → Setup → Delivery. Old undeclared projects may omit attribution expectations only when that capability is not being verified; supplying the file verifies an installed compatible module. External adoption does not install or grant source custody.
