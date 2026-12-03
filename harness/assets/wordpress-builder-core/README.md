# MJ-WP-builder Core

Theme-independent plugin installed by MJ-WP-builder. It registers Builder content types, taxonomies, ACF fields and page templates without modifying the active theme.

## Version

Current version: `1.2.0`

## Content layer

The plugin registers:

- `builder_project`
- `builder_service`
- `builder_category`
- Builder Canvas page template
- Builder Landing page template

All templates support `page`, `builder_project`, and `builder_service`. They call `get_header()`, `get_footer()`, and `the_content()`, so the existing site chrome and main editable body remain intact.

## Reusable RFQ form

On an adopted site, create or reuse the purpose-built Fluent Forms form:

```bash
node MJ-WP-builder.mjs --project . builder form install --notify-to owner@example.com
```

The command installs/activates Fluent Forms when needed, creates `Builder equipment RFQ`, uses the site admin email for notification, and prints the numeric shortcode for `wbc_form_shortcode`.
## Editable fields

Builder Core exposes ten free-ACF fields with individual REST exposure and admin instructions:

| Field | Type | Landing usage |
| --- | --- | --- |
| `wbc_subtitle` | text | Hero eyebrow |
| `wbc_summary` | textarea | Hero summary |
| `wbc_cta_label` | text | Primary action |
| `wbc_cta_url` | url | Primary action destination |
| `wbc_benefits` | textarea | Buyer benefit cards |
| `wbc_specifications` | textarea | Specification table |
| `wbc_faq` | textarea | FAQ disclosures |
| `wbc_form_shortcode` | text | Numeric Fluent Forms shortcode rendered after FAQ |
| `wbc_secondary_cta_label` | text | Bottom action |
| `wbc_secondary_cta_url` | url | Bottom action destination |

Line-based fields use one item per line:

```text
Benefit | Supporting detail
Label | Value
Question | Answer
```

No Repeater, Gallery, Flexible Content, or ACF PRO feature is required. The form shortcode is restricted to `[fluentform id=123]` when supplied through `builder page plan/apply`; the Rich Landing template renders it after FAQ and before the bottom CTA.

## Scoped styles

Styles live in:

```text
assets/css/wordpress-builder-core.css
```

They are scoped under `.wordpress-builder-template`, loaded only for supported content using a Builder template, and do not replace the active theme's header, footer, fonts, or global styles.

## Existing editor sites

Builder Core is intentionally parallel to historical Elementor, Divi, Bricks, or custom-editor pages:

- old pages stay untouched;
- no third-party editor data is interpreted or rewritten;
- new Builder-managed pages use the Builder CPT/ACF/plugin-template layer.
