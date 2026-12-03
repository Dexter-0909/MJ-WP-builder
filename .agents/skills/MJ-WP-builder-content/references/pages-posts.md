# Pages and Posts

For adding/editing products, category landing pages or articles under installed templates, and bounded batch work, start with [content maintenance](content-maintenance.md). These are destination record operations; local files are inputs, not a reason to re-deploy code or rerun the full seed.

Before editing, fetch/inspect the current remote state. Use `--adopt-remote` only after the user accepts replacement of remote content.

For a new source site's local-first content/media/navigation import, follow Setup's [explicit project preview import](../../MJ-WP-builder-setup/references/starter-project.md). Remote `content`/`media` commands remain SSH operations. Local mappings/seed receipts stay in the project's private preview artifacts; never treat local attachment/record IDs as remote IDs. An ordinary local restart preserves CMS edits; replacing imported local content or rebuilding its menu requires the explicit import flags.

Editor ownership uses optional metadata lists: an absent Elementor mode is normal for a Classic/Builder page. Empty metadata must not block a native content update; a real WP-CLI/SSH error or malformed response must still fail. A detected third-party editor-owned record stays in its native editor. This check is about the target record, not a requirement to install Elementor.

`edit-page` updates the body. `post push` manages title, body and explicitly supplied excerpt/status; omitted excerpt/status preserve existing values (new records default to an empty excerpt and published status). An explicit empty excerpt clears it. No-op detection and readback cover all managed fields and the native author. A legacy body hash authorizes only a body change; it cannot authorize overwriting unknown title, excerpt or status changes. Inspect and explicitly adopt such remote changes first.

Per-record editor markers or builder shortcodes block generic writes. When an installed builder has no reliable negative ownership evidence for the record, stop with an ownership error. Beaver Builder's public `FLBuilderModel::is_builder_enabled($id)` predicate supports native-record checks; this does not establish compatibility with every paid editor/version. Site-level plugin installation alone does not make every page editor-owned.

```bash
node MJ-WP-builder.mjs --project . edit-page <slug> --file body.html
node MJ-WP-builder.mjs --project . post push article.json
```

After writing, verify:

1. status and ID;
2. canonical URL;
3. rendered body;
4. H1/heading order;
5. links and media;
6. backend editability.

For classic page-template assignment, validate against the official WordPress template inventory (`WP_Theme::get_page_templates(null, $post_type)`) rather than a path prefix. Plugin-owned templates such as `builder-templates/landing.php` are valid when WordPress exposes them; a slug that is absent from that inventory is invalid even if it looks like a template path.

## Explicit external-site and Builder Core workflows

Load this section only for an explicit external-site, Block/FSE navigation or Builder Core request, or an affected record with evidence of that ownership. It does not add a compatibility gate to ordinary new Classic PHP sites or their maintenance. Consult the Router before a change of source custody or write scope.

For requested Block/FSE navigation, inspect the actual route first. Supported flat lists use a reviewed plan:

```bash
node MJ-WP-builder.mjs --project . project inspect --route-set core --json
node MJ-WP-builder.mjs --project . nav block plan --route / --file content/block-nav.json
node MJ-WP-builder.mjs --project . nav block apply --plan <plan-id>
```

### External limits

- Do not deploy.
- Do not overwrite theme/plugin code.
- Classic navigation and classic page-template assignment are verified capabilities.
- Block navigation requires route-level ownership. A supported flat `wp_navigation` list may use `nav block plan` then `nav block apply`; inline navigation, submenus and template-part markup still require an authorized source-custody workflow. Do not use classic menu commands as a workaround.
- Page-builder layouts require builder-specific inspection before markup or template claims.
- `edit-page` updates `post_content`; it must not be presented as visible editing for an Elementor-owned historical page. The command refuses `_elementor_edit_mode=builder` writes instead of silently changing fallback content.
- If PHP/template code must change, stop and propose a scoped source-custody upgrade.
- Existing content, navigation and page-template writes create a lightweight restore snapshot in `.backups/external-writes/`.

### Builder-managed new pages

For an existing Elementor, Divi or custom-editor site, do not convert old pages. Install Builder Core, then create new pages with Builder CPTs, ACF fields and plugin-owned page templates:

```bash
node MJ-WP-builder.mjs --project . builder install
node MJ-WP-builder.mjs --project . builder form install --notify-to owner@example.com
node MJ-WP-builder.mjs --project . builder page plan --file content/builder-page.json
node MJ-WP-builder.mjs --project . builder page apply --plan <plan-id>

# Legacy surgical path when the dedicated workflow is not suitable:
node MJ-WP-builder.mjs --project . post push new-page.json
node MJ-WP-builder.mjs --project . template assign new-page --template builder-templates/landing.php
node MJ-WP-builder.mjs --project . template assign service --template builder-templates/canvas.php --post-type builder_service
```

Historical Elementor/Divi/Bricks pages stay on their original rendering owner. Builder Core only adds the parallel Builder content layer. Editing third-party page-builder data is a product non-goal: old editor pages are left to their native editor, while new Builder-managed pages use the Builder CPT/ACF/template architecture.

For the supported templates, fields, dependency contract and setup details, use Setup's [Builder Core reference](../../MJ-WP-builder-setup/references/builder-core.md); it is a separate optional architecture, not a prerequisite for owned Classic PHP sites.

`builder form install --notify-to` sets the initial recipient when it creates or updates the Builder Core RFQ form; it does not configure SMTP. For a complete email route or recipient change, use `MJ-WP-builder-setup`'s `email-setup` command, then have `MJ-WP-builder-delivery` verify actual receipt. This command does not retarget the separate Classic Starter `[starter_rfq_form]` form. Installing Builder Core alone does not add the global attribution module to an external site; inspect the active owned business plugin, and return through Router for an authorized code integration when it is missing.

## Article authors and CLI imports

The native `post_author` links an article to a WordPress user. A new article created in an authenticated editor defaults to its creator; subsequent edits preserve that author. User-level display name, biography and optional uploaded portrait supply the byline/card. An empty biography intentionally hides the Starter footer card. Write permissions and public author role/title are separate.

A CLI import has no logged-in browser user. For a new `post push` article, include `"author": "existing-user-login"` in the JSON. Resolve the login on the destination and require `edit_posts`; never carry a local numeric user ID across sites or silently pick the first administrator. The command preserves an existing article's author even if the JSON names another user; explicit reassignment is a separately reviewed native `wp post update <id> --post_author=<destination-user-id>` operation with a snapshot and readback. Identical-content pushes do not change authors. Existing author `0` is a data defect to investigate, not a reason to invent a fallback author in the theme.

For Starter seed, new `news` entries may name an existing destination login or the explicitly enabled `starter_example`; an authenticated WP-CLI current user is the fallback only when eligible. The importer resolves all new article authors before writing site identity, catalogue records or pages, and checks again at insertion. Repeated seed preserves existing article authors, including historical defects that need an explicit scoped repair. This early check is not a transaction for the whole import; explicitly initializing the example author may create its user and portrait. Native Classic Editor Author is available through Screen Options; a hidden panel does not mean author selection is unsupported.

Verify the destination post's actual `post_author`, user/profile and image attachment, editor reopen, byline/footer visibility and SEO author identity. Profile presence alone is insufficient. Preserve deliberate empty profile fields and unrelated authors. Official defaults: [wp_insert_post](https://developer.wordpress.org/reference/functions/wp_insert_post/).

## Privacy and website terms for B2B sites

A reusable legal page supplies a structure, not universal legal compliance. Before claiming a policy is ready for formal use, establish the actual operator/legal entity, country and target markets, reachable privacy contact, purposes/legal bases where required, recipients and processing countries, retention criteria and request-handling process. Use current official regulator/law sources for applicable requirements. Do not invent a company, privacy mailbox, chosen court, provider agreement, warranty or assurance that all tracking already obtains consent.

Audit actual behavior before writing: public inquiry fields and technical records, database/email copies, attribution scripts, cookies and local/session storage, expiry behavior, embedded videos and external services. Distinguish browser expiry from server/email retention and an attribution script's behavior from form/hosting logs. Document the actual configuration; a Starter's storage key, retention period and provider are project facts, not mandatory defaults for all client sites. Privacy text does not itself implement storage consent, access/deletion rights or international-transfer safeguards. If these facts or operations remain unknown, deliver a complete reviewable draft and state what still needs validation.

For a typical B2B inquiry website, Terms should distinguish website browsing/inquiries from order acceptance and the separately agreed transaction documents. Explain the need to confirm model/specification/documents, quotation scope, payment and delivery conditions. Where an Incoterms rule is used, identify the rule, named place/port and edition in the transaction document; do not treat it as a complete contract. Do not fabricate blanket warranty/return terms, exclusions of mandatory rights, or an exclusive governing-law/forum choice for a generic template.

Keep long legal text editable in the site's appropriate native body editor. When canonical routes change, update the owned footer menu and WordPress privacy-page binding where authorized. Verify the page ID/status/body, editor reopen, H1, internal links, responsive reading and sticky-header anchor clearance. Validate the intended public permalink and observed SEO tags separately: a local `noindex` environment may deliberately suppress canonical tags; do not change global indexing to make a local assertion pass.

Back up raw content and native settings before writes. Update only authorized properties through the project's supported content tools or native WordPress APIs. Classic Editor/TinyMCE can normalize the editor HTML; use raw content when proving preservation rather than treating DOM formatting differences as database loss. Preserve stock drafts and unrelated settings; inspect slug collisions before allocating a canonical route.

Do not assume a Page's old slug redirects automatically. Core `wp_old_slug_redirect()` skips hierarchical post types, including Pages. Use an existing managed redirect facility where available and authorized, with exact source paths and explicit destinations. After an uncertain save, inspect current rules and actual HTTP behavior before retrying; do not duplicate rules. Verify the supplied old URL returns the intended 301, the destination returns 200 without a loop, and native settings/rules reopen correctly. Do not introduce a new global redirect helper or flush rewrite rules for an isolated content/link fix when the existing facility suffices.

Official references: [WordPress Privacy](https://wordpress.org/documentation/article/wordpress-privacy/), [EDPB transparency and individual rights](https://www.edpb.europa.eu/sme/be-compliant/respect-individuals-rights_en), [ICO storage and access technologies](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-storage-and-access-technologies/), [Trade.gov Incoterms](https://www.trade.gov/know-your-incoterms).
