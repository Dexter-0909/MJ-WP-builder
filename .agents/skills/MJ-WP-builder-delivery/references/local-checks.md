# Local Checks

Source `check` includes minimum Classic/Block theme and plugin entry structure, plus all PHP files. It consistently uses the locked Playground PHP 8.3 runtime with standard `php -l` semantics in an isolated process, without executing client code or selecting a system PHP/Docker backend. Missing/partial coverage, a failed lint or an unavailable worker fails the gate. `check --json` returns the complete report. These static gates do not prove live rendering or editor behavior.

For source projects:

```bash
node MJ-WP-builder.mjs --project . check
```

Starter-derived customer projects run executable structure, PHP, known ACF binding and declared capability checks. `sourceProfile: starter` does not require the shipped template filenames, English labels, component directories or unused editor-pattern configuration. Those exact reference contracts remain mandatory for Starter distribution and packaging. Custom source projects run generic structure, syntax, secrets, route and content checks declared by the project.

Enabled seed input's explicit `page_templates` entries are checked for native Page file/header/post-type validity, only for records in that import. Disabled historical seed JSON is not proof of current live assignments. The shipped seed honors these entries over its legacy About/Contact defaults and preflights the effective mappings before import writes. Custom importers must consume their declared input themselves. Static checks cannot resolve arbitrary PHP or prove live metadata/ACF location; use targeted CMS readback and original-route acceptance. Run the existing `editor-audit` separately when using editor patterns; a parsed default config path alone does not enable that capability.

The zero-media gate applies to the distributable package, not customer projects. A client can import authorized media; inspect image keys, alt, source rights and actual frontend loading. New V2 Starter projects also run `plan inspect` before remote provision/deploy. This readiness check does not replace CMS save/readback, visual review or RFQ/email verification.

Declared `inquiryAttribution.required: true` adds a source gate for the owned PHP module, public JS, business-plugin bootstrap and Fluent Forms dependency on either Starter or custom source. It does not depend on theme selectors. A missing script/boot is a failed gate, not a reason to remove the capability declaration. `check` is static; Codex checks the actual journey and captures current eight-field expectations, uses `verify-form prepare` before one browser submission, then same-operation `readback` for exact DB values and separate admin/inbox inspection. Existing undeclared projects remain `not-required` in this static gate; do not claim they have tracking.

Do not use Starter-only failures to reject a custom source project.

Tool regression fixtures must be self-contained: create temporary project contracts, never read the author's customer directories. Keep platform-specific clipboard/browser executors injectable. Run the same release gate in a clean supported Node environment; use a consistent test reporter so failure summaries survive bounded CI logs. SSH stream failure must settle both child and local file streams before backup recovery or cleanup continues.

For a Playground acceptance lab, declare matching `preferredVersions` in the blueprint and inspect actual `PHP_VERSION` / WordPress version through the running site. With CLI 3.1.52, a lab launched with `--php=8.3` but a blueprint without a version declaration was observed running PHP 8.5.8; declaring `preferredVersions.php: "8.3"` and restarting the owned lab produced 8.3.32. Preserve the first observation in the evidence and bind results to the actual runtime, not the console banner. This local lab observation is not a production-host claim.

The public project lab now requests matching versions in both CLI and Blueprint and checks actual WordPress/PHP before content import. Explicit `--with-content` uses the same project seed with a separate local media map; normal restart remains non-importing. Verify actual local original routes, native CMS save/reopen, image/video URLs and hierarchical navigation after import; static `check` or a complete import receipt is not visual/CMS/RFQ/inbox acceptance. Re-import failures preserve the database and report local failed state; inspect before explicit replacement. See Setup's [preview/import/restart contract](../../MJ-WP-builder-setup/references/starter-project.md).
