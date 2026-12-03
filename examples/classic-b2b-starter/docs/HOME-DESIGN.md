# Corporate homepage contract

The approved Home V2 is a local example for an industrial B2B site. Its buyer path is product discovery → manufacturing evidence → procurement guidance → inquiry. Client sites may redesign this path and extend the ACF schema from a selected reference or mockup; this example is not a fixed visual requirement.

## Layout and editor map

| Visible order | CMS owner and content | Empty behavior |
| --- | --- | --- |
| Hero | Native Page title, featured image as full-width factory banner, Home eyebrow/description | Keep live text and usable product/contact links; absent photo uses a neutral background |
| Product ranges | Enabled Home section; existing leaf product categories with published product counts | No empty cards grid; links/media use the category content adapter |
| Company introduction | Home full rich editor, optional photo and About link | Empty rich content hides entire section |
| Manufacturing & delivery | Home full rich editor, optional photo/page link | Title or image alone does not create a section |
| Quality & documents | Home full rich editor/photo, labeled native File rows | Useful rich content or valid labeled file required |
| Company evidence | Home title, brief introduction and decorative background; canonical Business Profile facts/certifications with visibility toggles; sortable image/name client logos, optional URL | Useful introduction, complete fact pairs, valid logos or certifications enable the banner; title/background alone do not; optional empty rows leave no gaps |
| Applications | Home sortable title/image/description/link rows | Title plus image or useful description required |
| Cooperation | Home sortable title/description rows | Complete rows required; display numbers follow saved order |
| Articles | Home ordered relationship to existing native posts | Published posts only; empty selection has no automatic refill |
| FAQs & inquiry | One section: native FAQ rows on the left, same shared RFQ component on the right | Require complete QA pairs; explicit form toggle; a single surviving module uses one column, neither hides wrapper |

The corporate Home editor has ten visible tabs: Hero, Product ranges, Company introduction, Manufacturing & delivery, Quality & documents, Company evidence, Applications, Cooperation, Articles, FAQs & inquiry. A separate Inquiry tab and its existing CTA copy remain available only for the three older layouts. The complete editor follows this order, with rich media editors and native image/file/link controls. Model definitions belong to `plugin/includes/home-content.php`; values belong to the Home Page. The renderer and valid-content controller are in `theme/templates/home/corporate.php` and `theme/inc/home.php`. Colors and spacing are scoped in `theme/assets/css/home.css`.

This iteration retains the existing Home layout selector (`corporate`, `product-led`, `conversion`, `industrial`). Only `corporate` was redesigned. Home is currently selected through `front-page.php`, not four native custom Page template files. New corporate-only tabs use ACF conditional logic within the existing complete Home group. Do not describe this compatibility contract as a completed native Home-template migration. A future change to that routing needs its own complete template/field/migration acceptance.

## Styling

White dominates, with restrained neutral `#f6f6f6` bands, the site's existing accent and charcoal text. Keep the shared header/footer. Use a full-width factory background with live white text on the left, image/name-only product family cards, an independent full-width pale world-map evidence banner after Quality & documents and before Applications, alternating photo/text rows, simple article cards and native FAQ disclosures. The background has subdued left negative space and the main machine on the right. Explicit heading colors and the inherited inner shell width keep text readable and aligned; on phones the crop preserves machinery and a stronger neutral overlay protects readability. Do not bake text or navigation into the image. Do not add article card category/date/read-time or a redundant “Read article” link. Inquiry uses the existing outline form and charcoal submit button, without changing its fields, notifications or attribution.

Desktop has four range cards, three application cards, four cooperation steps and a 430px inquiry column beside FAQs. Facts use an adaptive grid with two columns on small screens; logos use six then three columns. Certifications are compact optional text labels, with optional notes. Narrower screens use two range columns, then stack photo/text and form content. Missing photographs collapse to useful copy, never a decorative empty image frame. Images below the hero load lazily; the hero uses one eager image with explicit dimensions. Do not add carousel JavaScript merely to display logos.

## Examples and extensibility

The explicit local showroom can show generated factory/product illustrations and Client A–F placeholder logos. Placeholders are labeled; they are not real endorsements, certifications, factory facts or capacity claims. Customer Starter defaults have no such proof. Use approved customer photographs, logos and verified evidence when building a real website.

Company-wide facts, contact settings and form delivery remain under their existing global owners. Home fields provide page-specific narrative and selection, not a second global Business Profile. Reuse field identities when their meaning is unchanged. When a design adds new modules, evolve PHP, ACF schema, editable values and delivery checks together. Do not force richer designs into these example tabs. The Home Company evidence tab links to the existing Business Profile editor, whose factory facts support adding/removing/reordering rows. It does not create duplicate global figures. Legacy logo heading/context values remain stored but are no longer registered as active corporate fields or displayed. No replacement values are inserted when users clear saved content.

## Acceptance

Verify the actual original `/` route, native Home save/reopen, full rich editing, optional image/link variants, complete and incomplete Repeater rows, add-one/remove-last behavior, explicit empty rich content, manual article order, a single shared form, links/files, responsive overflow and keyboard FAQ interaction. Check both/FAQ-only/form-only/neither compositions. Exercise populated canonical proof and visibility toggles without changing shared company values: request-local samples are limited to an owned, marked local QA Page and are removed with its test helper. Check hero full width, explicit white heading, left/right composition and mobile crop. Temporary local QA Pages are separately marked, use nonce/capability protection and are moved to Trash after checks. Do not change `page_on_front` to run QA. Full-page screenshots must load lazy images by scrolling, then return to the top before capture; a blank screenshot slot is not by itself proof that an image is missing.

See the shared [page-template/ACF playbook](../../../.agents/skills/MJ-WP-builder-design/references/page-template-acf.md) for customer template planning and [component contracts](../../../.agents/skills/MJ-WP-builder-design/references/component-contracts.md) for optional-module rules. Home V2's local PHP/native/responsive checks do not establish public hosting, email inbox delivery or customer visual acceptance.

## Generated banner asset

The local showroom uses [home-factory-banner-v2.webp](../../starter-showrooms/excavator/media/home/home-factory-banner-v2.webp), 1983×793, approximately 162 KB, generated with the built-in image_gen tool. The [final prompt and provenance](../../starter-showrooms/excavator/media/home/home-factory-banner-v2.prompt.json) identify it as an illustrative factory, not a verified manufacturer photograph. Native media description retains that provenance; the page renders no caption below a background image. Customer deployments use approved imagery or explicitly approved illustration. Core text remains server-rendered and editable.

The excavator showroom overlay declares `content/showroom-media/home` as a media source alongside the existing product source. Real project generation and importer discovery must cover the hero banner, decorative world map, six placeholder logos and sample PDF; the prompt JSON is provenance, not an uploadable media item. `test-home-v2.mjs` checks this through real `initFromStarter` and importer discovery with captured WP-CLI commands. This distribution check does not claim a fresh WordPress import; the actual homepage separately verifies uploaded images and its existing document link.

## Company evidence banner

The world map is a decorative background with empty alt text and no market markers, routes, embedded copy or metrics. The live heading/intro, canonical figures, client logos and certifications stay separate CMS content. The excavator example uses [home-evidence-map-v1.webp](../../starter-showrooms/excavator/media/home/home-evidence-map-v1.webp), 1920×819, 13,038 bytes; [provenance](../../starter-showrooms/excavator/media/home/home-evidence-map-v1.prompt.json) records built-in image_gen generation. Neutral gray contrast, generous section spacing, theme-colored figures and one logo row keep the banner independent of adjacent photo/text modules.

Empty shared figures or certifications are omitted, including their grid and spacing. The title and background do not keep an empty banner alive. Clear the introduction and remove/hide the last useful row to hide the entire section; saved empty values are never refilled. Validate the new fields through native save/reopen and this empty state; retain prior native repeater/order acceptance as historical evidence instead of rerunning unrelated workflows for a presentation revision. The middle-page position is this example's approved design, not a forced position for every customer site.
