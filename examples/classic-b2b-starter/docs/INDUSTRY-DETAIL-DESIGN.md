# Industry application detail

Implemented in Starter 2.22.14; visual refinement in 2.22.15 and full-width sections in 2.22.16. The local excavator showroom follows the user-approved application-page concept. Client websites still use their approved design and factual content.

## Structure and editing

`starter_industry` remains a native content type with draft/publish/preview. Its title, excerpt and featured image own the hero. `plugin/includes/industry-fields.php` registers one complete Industry details group; the theme controller normalizes values before rendering.

| Editor tab | Fields and frontend |
| --- | --- |
| Overview | Optional `challenge`; `industry_constraints_title`; bounded `industry_constraints` label/value rows |
| Applications | `industry_applications_title`; sortable `industry_modules` with title, image/video choice, media ID, optional poster, Full WYSIWYG body, auto/left/right position and optional link; retained `industry_body` for additional rich text |
| Equipment | `industry_products_title`, introduction and the ordered `industry_products` relationship; only selected published products |
| Planning | Heading/introduction, complete `industry_steps` and `industry_planning_rows`, optional note and retained `outcome` |
| FAQ & inquiry | Heading, complete `industry_faq` rows, `industry_show_inquiry`, retained inquiry title/introduction/hero-button fields |

The public page uses a split scene hero, constraints, alternating media/text, relevant equipment, a preparation sequence/table and FAQ beside the existing Fluent Forms inquiry. Single products use a horizontal card; 2/3/4+ products use 2/3/up to 4 desktop columns, with smaller-screen reductions. Narrow screens stack media/text, steps, FAQ and form in reading order. Tables scroll within their region.

## Section presentation

Equipment is an unboxed list on the white page: no tinted outer panel or additional white card frame. Product media uses the shared 1:1 contain frame and preserves the complete image. The following preparation steps/table section uses a full-width pale gray band, as does the constraints section. The background reaches both page edges; an inner `.shell` keeps text and tables aligned with the hero and equipment. These sections use normal document flow, with no viewport-width/negative-margin breakout or rounded inset panel. Default surfaces use Home’s neutral `#F7F7F7`, with green reserved for brand accents. Native global navigation and hero equipment/inquiry links remain available; this page has no extra section-navigation bar or divider.

## Media and empty content

- Choose Image or Video explicitly. Images use attachment IDs and a 3:2 landscape frame. Uploaded MP4/WebM/OGV uses the shared real video renderer with controls, optional poster and no autoplay. Preserve the full video inside the frame; do not simulate footage with a play icon on a still image.
- A title plus body or valid selected media makes a module. Text-only modules are valid; blank titles or wholly empty content are omitted. An empty/invalid selected video does not reactivate a saved image. Automatic alternation follows valid displayed rows after filtering.
- Constraints, steps, planning tables and FAQs require complete label/value rows, including the valid value `0`. Clearing the last row hides the section. Clearing selected products also removes the hero equipment link.
- Switch off inquiry to omit the inline form. The hero inquiry action then links to the existing Contact route with application context. Attachments, attribution, entries and email configuration remain owned by the existing shared inquiry capability.
- Default headings apply before first save. Explicitly saved empty headings remain empty. Existing `challenge`, `outcome`, `industry_body` and CTA field keys are preserved; named rich text follows the canonical ACF formatting/legacy preload adapter. Do not bulk migrate or reseed unrelated records to change the design.
- Without a hero image, the text occupies a single reading column. Industry detail omits the section-navigation bar and its divider at every content count.

## Showroom and validation

The explicit excavator showroom contains landscaping and utility-trenching examples with two image/text modules, three constraints, three preparation steps, four planning rows, three FAQs and two relevant products each. Generated application photographs are illustrative, not customer proof. The generic Starter package does not include these showroom photographs.

Seed data uses `image_key` / `video_key` / `video_poster_key` for module media and product slugs for relationships. Resolve them to destination IDs before writing a solution. Missing declared media is rejected before the industry record is changed.

Local validation on WordPress 7.1.2 / PHP 8.3.32 covers native save/reopen, image/video conditional controls and position, uploaded H.264 playback, FAQ expansion, form required-field errors, last-FAQ removal, inquiry switch, all-empty modules, selected product counts and actual 1440/768/390/320px layouts. The two public example URLs and Industry menu children are present. PHP regressions cover selected-media exclusivity, valid-row filtering, zero, empty defaults, product order/publication and destination media resolution.

These checks do not certify other client environments, actual customer claims, every video codec, external inbox delivery or Hostinger deployment. Native browser video-control labels follow the visitor's browser language. Public form labels remain the shared English UI. Validate new media and successful inquiry delivery in the destination environment separately.
