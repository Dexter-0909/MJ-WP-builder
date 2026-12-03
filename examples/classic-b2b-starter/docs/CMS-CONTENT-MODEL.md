# CMS Content Model & Governance

Status: active content contract for the B2B Starter.  
Goal: keep the WordPress admin predictable, every displayed value editable, and every edit location discoverable.

## Core content types

| Type | Purpose | Admin owner |
|---|---|---|
| `page` | Site pages and assigned page templates | Page editor for long narrative; template-specific ACF for fixed modules |
| `starter_product` | SKU/product catalogue entries | Native title/excerpt/featured image + Product content ACF; legacy body fallback |
| `product_collection` | Product membership and parent/child classification | Native taxonomy term editor |
| `starter_category` | Rich product category landing pages | Native content editor, linked classification and complete Category content ACF |
| `starter_industry` | Industry solution landing content | Native title/excerpt/image + five-tab Industry details ACF |
| `starter_guide` | B2B technical guides | Guide editor + archive/global copy |
| `post` | Company news and editorial articles | Post editor + Classic Editor body |
| Fluent Forms | RFQ submissions and notifications | Fluent Forms |

## Registration contract

Every public content type must register:

- a public route or archive;
- REST access;
- complete admin labels (`name`, `singular_name`, `menu_name`, `all_items`, `edit_item`, `add_new_item`, `search_items`);
- predictable rewrites without `with_front`;
- revisions, thumbnail, editor, excerpt and custom-fields support where relevant;
- `map_meta_cap: true`.

The product category taxonomy is hierarchical, REST-enabled, public, attached only to products, and exposed in the admin list.

## ACF editing contract

- Local ACF fields are registered by `plugin/starter-model.php` and its focused `plugin/includes/` definitions.
- Every displayed business value has one admin-editable field.
- Every non-tab ACF field has a label and admin instructions.
- Every non-tab ACF field is REST-enabled.
- Every field group has a valid edit location.
- Legacy term fields use the qualified ACF object ID `product_collection_{$term_id}`. Rich category content is owned by the linked `starter_category` record.
- ACF tabs are used to organise large field groups, but tabs never store values.
- ACF PRO is the new Starter baseline. Product images use Gallery; quick/full specifications and FAQ use Repeater. Older image slots and textarea rows preload the new controls before their first save; saved empty values stay empty. Factory capabilities/process and category selection/FAQ are bounded Repeaters.
- ACF Tab fields organize editing tasks but store no value. WYSIWYG fields own fixed-position rich-text modules; the WordPress main editor owns free-form long articles. See [Editor ownership](EDITOR-OWNERSHIP.md).
- Starter page seed rows may include an `acf` object; first-site seeding writes those named fields to the created page. Normal `deploy --skip-content` leaves later admin edits intact.

## Current field groups

| Group | Location | Purpose |
|---|---|---|
| Product content | `starter_product` | Tabbed Gallery, specifications, FAQ, WYSIWYG details, related products |
| Category content | `starter_category` | Linked classification, hero, optional product listing, media/text modules, guide, parameter tables, FAQ and CTA |
| Industry details | `starter_industry` | Overview constraints; image/video & rich text applications; selected products; planning steps/table; FAQ & shared inquiry |
| Homepage content & sections | Front page | Hero, section visibility/titles/counts and CTA |
| About page story | About template | WYSIWYG company introduction; existing page body fallback |
| Landing page content | Landing template | Campaign copy, Repeater feature rows, WYSIWYG page details and CTA |
| Factory profile | Business Profile private singleton post | Factory proof, capabilities, certifications, process, QC and export markets; old option values migrate once |
| Site copy & conversion | Business Profile private singleton post | Archive descriptions, response promise, About CTA; editable in the same record |
| Contact page content | Contact template | Contact intro, three inquiry paths, checklist, form title/note and after-submission steps |

## Stored-value rule

A value displayed on the frontend must have a matching ACF field definition. Third-party fields such as Rank Math are excluded from the ACF editable-value audit.

## Audit commands

```bash
node MJ-WP-builder.mjs --project <project> cms-audit
node MJ-WP-builder.mjs --project <project> audit-fields
node MJ-WP-builder.mjs --project <project> verify
```

`cms-audit` checks:

- expected CPTs and taxonomies exist;
- public and REST registration;
- admin labels;
- required supports;
- ACF group locations and activity;
- labels, instructions, types and REST on every editable field;
- orphan post meta and term meta;
- static front page/posts page assignment;
- unexpected page templates.

`audit-fields` performs the focused legacy post-meta audit.

## Frontend/backend contract

A template may not hardcode a business claim if it changes per company or product. It should read through `page-data.php` or another controller. Generic labels such as “Specifications” may live in templates. Company-specific values such as “ISO 9001”, “3 production lines” or “40,000 pcs / month” must come from ACF/Customizer.

## Industry archive and examples

`/industries/` is the native `starter_industry` archive; it lists published solutions. A registered type and its ACF editor do not create or publish content. The explicit excavator showroom declares two complete examples: landscaping and utility trenching, including native title/excerpt/featured media, editable application modules, planning steps/table, FAQ and selected products. Its routes and expected published count are part of `project.overlay.json` acceptance.

`industry_products` stores native product IDs in editor order. Only selected, published `starter_product` objects render; empty/cleared selections omit the entire product section instead of loading the catalogue. Missing case studies or results must not be invented. These examples describe a planning outcome, not measured customer results.

The industry module field map, visibility rules and local validation boundaries are in [Industry detail design](INDUSTRY-DETAIL-DESIGN.md). Existing named rich text and CTA keys remain compatible; this is an editor/layout extension, not a new content type or a whole-site reseed.
