# Blog & article example contract

Source checked: 2026-10-09, Asia/Shanghai. This document describes the shipped Classic Starter. Client composition, type, media ratios and supporting actions come from the selected client design. The reusable article/CMS workflow lives in the Design skill; this file is loaded when inspecting or adapting the example.

## Source and content ownership

| Concern | Shipped source / owner |
| --- | --- |
| Archive | `theme/home.php`, `parts/blog-card.php`, native posts and categories |
| Single route | `theme/single.php` → `parts/single-post.php` |
| Article copy | Native Title, Excerpt, Featured Image and `post_content`, with the Classic Editor |
| Heading IDs, dates and related posts | `theme/inc/blog.php` |
| Article appearance and interactions | `theme/assets/css/article.css`, `theme/assets/js/article.js` |
| Author profile | Native WordPress User plus `plugin/includes/author-profile.php`, `theme/inc/author-profile.php` and `parts/article-author.php` |
| Inquiry | Existing shared `component_product_inquiry` / Fluent Forms instance |

The article renderer applies WordPress content filters once and retains rich media and shortcodes. It does not copy the body into ACF. Wide tables receive a locally scrollable region. Related-card rendering restores the original global post so later components keep the article's identity.

## Archive and single-page composition

The archive presents its introduction, category filter, a featured lead article, a card grid and pagination. The single-page example uses breadcrumbs, a left reading column and a right column containing a collapsible table of contents and the shared inquiry. The reading column contains title, optional excerpt, byline/dates, optional featured media, full body, author introduction and previous/next links. Related articles span the grid beneath it.

At narrower widths, the body remains expanded, a collapsible table of contents appears before it, and the same inquiry follows related articles. The example's white background, thin dividers, column widths and card shapes are presentation choices. Use `article.css` for the actual current values; old `.article-layout` rules in the base stylesheet do not describe this renderer.

The byline uses the real author and native publication time. A visible Updated date appears when modification time is at least one day later. `blog_reading_time()` remains a helper, but the current single renderer does **not** display a reading-time label. The theme does **not** emit its own Article/BlogPosting JSON-LD; check the configured SEO plugin's actual output and author identity. A saved date, author card or schema alone does not establish content quality or ranking.

## Table of contents and inquiry

- A table of contents appears for at least three H2/H3 headings. IDs come from the actual filtered body and are made unique for repeated headings.
- Native `details`/`summary` provides collapse and keyboard behavior. `article.js` tracks the current section, measures the visible header and avoids double-counting root scroll padding in anchor offsets.
- The desktop inquiry uses CSS sticky within its column. The current article stylesheet limits its height and permits internal overflow; this is distinct from the product/category bidirectional reading controller. Verify all fields and the submit button with the actual form and viewport before using this composition for a client.
- On narrow screens the inquiry is in normal flow. Keep the same form identity, notifications, attachments and attribution when adapting its container.
- Empty optional excerpt, image/caption, author introduction and related content leave no empty wrapper. Missing required article identity or body is a content gap to report.

## Author example and saved-value protection

`post_author` is the canonical identity. Native display name and Biographical Info own the public name and introduction; user-level ACF owns the local portrait, public role/title and optional social links. Account permissions and public job title are different fields. Changing the article author selects that user's profile; updating one user updates their articles. Local portrait integration also supplies the native avatar API for consumers such as SEO.

The example author introduction is a white, thin-bordered block after the body, before neighboring/related articles. It contains avatar, name, public role, biography and valid social links, without a separate “view all articles” action. An empty biography hides the block; an absent portrait, role or final social row leaves no blank element. Filter missing/unsafe URLs and duplicate platforms; an explicit clear does not restore demo values.

Alex Morgan is a deliberately fictional example initialized once with a small bundled portrait, explanatory biography and `example.com` social links. Initialization does not claim an existing same-login account, overwrite later edits or recreate a deleted initialized example. Ordinary code updates and external/adopt do not assign this author. New explicitly marked demo imports may select it; existing article authors remain unchanged. Replace example details with accurate client information before publication.

## Verification boundary

Check the actual single route on desktop and phone, its visible native editor, save/reopen and original public URL. Exercise repeated headings, short/long articles, missing optional content, rich media, wide tables, TOC keyboard/current-state behavior and all inquiry fields. Check the same author's profile on two articles, switch authors, and clear portrait/socials/biography through their real owner. Keep SEO output and visible authorship consistent.

Local source, native editing, visual comparison, user acceptance and public delivery are separate results. Historical Starter checks do not verify a redesigned client page or a new mail delivery. There is no fixed `/news/` URL or 24-route requirement for arbitrary clients; verify the project's actual posts page, permalinks and declared routes.
