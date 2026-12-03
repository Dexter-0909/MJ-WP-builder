# Template Suite & Selection

## Market research conclusion

High-performing industrial/B2B templates commonly offer multiple presentation paths instead of one fixed layout. Across ThemeForest, Webflow, Framer and Next.js catalogue products, the strongest patterns are:

- two or more homepage variants (corporate, product-led, conversion, capability-first);
- dedicated product/category catalogue pages;
- service and capability pages;
- case studies / project proof;
- resource centres for datasheets and technical guides;
- quote/request-first conversion pages;
- explicit factory, certification and QC sections;
- structured CMS ownership for products, categories, resources and case studies.

These research patterns inform custom designs; they are not a requirement to ship multiple choices before each design and its editor have been built and reviewed.

## Template selection model

| Content | Selection method | Templates |
|---|---|---|
| Product | WordPress `Template` selector in the `Page Template` panel | Standard (native default), Simple |
| Product category | Dedicated content CPT linked to a classification; no selector needed with one layout | Standard only |
| Static home page | ACF `Homepage layout` select | Corporate, Product-led, Conversion, Industrial capability |
| Regular page | WordPress `Template` selector in the `Page Template` panel | About, Contact/RFQ, Landing, Full width, Product catalogue, Factory capability, Case study, Resource center |

## Product layouts

### Standard

The current approved product design: gallery and hero, valid services/attributes/documents, shared factory information, complete Description, FAQ, the real inquiry form and related products. Optional modules and navigation depend on valid saved content.

### Simple

The same gallery and hero, followed by the full ACF Description and the same right-hand inquiry form. Mobile places the form after Description. Services, attributes, packaging, lead time, documents, factory, FAQ and related products are omitted. A valid Description retains one section navigation link and its divider, using the same measured inquiry spacing/sticky alignment as Standard. The first Description block has no duplicate top divider. An empty Description has no navigation, heading or wrapper; the inquiry remains available. Content values are shared with Standard and are not deleted when switching.

The native default option is labeled `Product: Standard`; only `Product: Simple` needs a declared custom template file. The retired explicit Standard/Technical/Project/Compact assignments are archived and normalized to the native default; supported Simple and unrelated customer template assignments are preserved.

## Product editor field groups

Each template owns one complete content editor. `group_starter_product` is the Standard editor with all nine tabs in their original order; Location Rules require `post_type == starter_product` and `post_template == default`. `group_starter_product_simple` is the Simple editor with Gallery, Overview and Description; it binds only to `page-templates/product-simple.php`. Switching the native selector replaces the complete visible group through ACF, including before saving.

Standard defines the canonical fields once. Simple uses an ACF PRO seamless Clone with name/label prefixes disabled to reuse its selected fields and existing storage. A third template with different fields owns a separate group bound to its own path and inherits neither editor. Saving Simple preserves hidden Standard data; changes to shared values appear in Standard after saving. This replaces the earlier two-panel shared-plus-exclusive organization. PHP template registration and ACF group binding remain separate native contracts.

## Category layout

Only Standard is provided: an optional hero image, optional automatic product query, editable media/text rows, full buying guide, attribute tables, FAQ and inquiry form. One complete ACF content group owns its five tabs; classification and SEO stay separate. Core omits the template selector when no custom alternatives exist, so this sole group matches Post Type.

Catalogue, Conversion and Editorial entries, partials and editor groups have been removed. Explicit migration archives their old native assignment and selects the default without deleting saved content. Do not register speculative variants; a future design must include its real PHP entry, complete editor and live acceptance before being offered.

## Homepage layouts

### Corporate / manufacturer

Balanced brand, products, industries, factory capability and knowledge.

### Product-led catalogue

Products and categories are promoted immediately.

### Conversion / RFQ first

Quotation process and product proof receive higher priority.

### Industrial capability first

Manufacturing capacity and QC lead the page.

## WordPress registration contract

Custom templates declare:

```php
/**
 * Template Name: Product: Simple
 * Template Post Type: starter_product
 */
```

WordPress then exposes them in the product editor. Product category Standard uses the native single-CPT template hierarchy. Homepage variants retain their separate ACF select and controlled loader.

## Harness contract

- All selectable templates must have valid headers.
- Template names/choices must exist in `template-loader.php`.
- Each available layout must match its renderer and complete editor. With multiple native templates, bind mutually exclusive template Location Rules; with a sole default layout and no Core selector, match the content Post Type.
- Every template file must pass PHP syntax and local quality gates.
- Every core content route must remain in the live verification manifest.
