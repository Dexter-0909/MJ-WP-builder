---
name: MJ-WP-builder-content
description: Add, import or edit WordPress products, category pages, articles, ACF values, media and menu entries using installed templates; maintain standalone models/forms with editor ownership enforced.
---

# WordPress Content and CMS

Use this skill for page bodies, posts, navigation, ACF fields, CPT/taxonomy questions, forms, media mappings and CMS audits.

The default workflow maintains a site built with this Harness's owned Classic PHP theme, templates, CPT and ACF. Keep its source project after launch. Existing-site, Block/FSE and page-builder adapters are retained for explicit requests; do not turn ordinary product/article/menu maintenance into compatibility research.

For content-only creation, batches and live catalog/menu maintenance, load [Content maintenance](references/content-maintenance.md), including its natural-language category/page intent and user guidance. Reuse installed models/templates; missing design or schema is a scoped Router handoff. Inspect and write the destination's records through supported CLI/API adapters, without a code deploy or whole-site reseed. Local input files are not a live database mirror.

## First checks

1. Confirm `mode` and the requested local/live destination; source custody does not imply a published site.
2. Confirm the installed model, selected PHP template and actual ACF read/write schema for this record.
3. For explicitly requested external projects, inspect ownership with `project inspect`; add `--route-set core` only when the requested route uses Block/FSE or a hybrid renderer.
4. Confirm the actual menu location and entries; inspect alternative navigation adapters only when the target requires them.
5. Reuse the installed template and its editor for content uploads; a template or schema change returns through Router to Design or model extension.
6. Confirm whether any new field is editable in WordPress admin.

## Commands

The commands below, including `cms-audit` and `audit-fields`, operate on the configured remote SSH destination. For a local-preview task or an unconnected source project, inspect its source/model first and use its local WordPress preview workflow when authorized; missing remote SSH is not a reason to configure hosting or publish. If the destination cannot be inferred, clarify it before writes. A source field definition alone does not prove that the local/live editor has loaded it. See [local preview](../MJ-WP-builder-setup/references/starter-project.md) and [content maintenance](references/content-maintenance.md).

```bash
node MJ-WP-builder.mjs --project . status
node MJ-WP-builder.mjs --project . project inspect --json
node MJ-WP-builder.mjs --project . edit-page about --file body.html --adopt-remote
node MJ-WP-builder.mjs --project . post push article.json
node MJ-WP-builder.mjs --project . nav add Products --url /products/
node MJ-WP-builder.mjs --project . nav remove 'Old label'
node MJ-WP-builder.mjs --project . template assign about --template page-templates/customer.php
node MJ-WP-builder.mjs --project . cms-audit
node MJ-WP-builder.mjs --project . audit-fields
```

Field definitions are code; field values are content. For standalone CPT/taxonomy/field definitions, load [Model extension](references/model-extension.md). Use [ACF](references/acf.md) for existing Gallery/Repeater/WYSIWYG values; `edit-page` and `post push` only update the main body/basic record and do not fill fixed ACF modules.

For implementing a new model or form capability in custom source, inspect applicable Starter code through the [functional reference index](../MJ-WP-builder/references/starter-vs-existing.md#functional-code-reference-for-independent-custom-source). Adapt actual dependencies and field consumers; do not import example models or change code for an ordinary content-value update.

When adding or clearing optional module values on new/redesigned owned pages, use the project's valid-content mapping and [ACF visibility/save contract](references/acf.md). Verify empty → one valid item → cleared output and matching navigation; an intentionally cleared value must not revive legacy data. This also applies to custom source designs.

For requested uploads, follow the same [forms contract](references/forms.md): optional limits, private storage, native custom field, explicit mail attachments and real inbox acceptance.

For any new site with inquiries, adding/changing an inquiry form, or attribution/landing URL/referrer/UTM/click ID/hidden-field/notification work, load [Forms and inquiry attribution](references/forms.md). New Starter and custom source initialization both include the reusable first/last non-direct module and a required project capability. Inventory all inquiry forms/routes, opt in atypical inquiry forms and inspect actual plugin/form coverage. Codex collects the actual eight bound attribution values, then `verify-form prepare` fixes private expectations before one browser submission and same-operation `readback`. If the browser tool prevents that capture, use the reference's explicit reasoned limited path: matched entry acceptance remains partial and required attribution remains unverified. Fix requested owned-attachment fingerprints before submission; inbox/MIME acceptance stays separate. One chosen form is covered at a time, and the local maintainer matrix is separate. Content owns that contract; Setup supplies the mail route and Delivery verifies exact saved fields and inbox receipt. Do not claim a custom/external site has the tracker merely because the reference exists.

## Explicit external-site requests

When the user explicitly requests external-site or Builder Core work, load [the scoped page workflow](references/pages-posts.md#explicit-external-site-and-builder-core-workflows). Preserve the existing rendering owner; external mode does not authorize theme/plugin deployment. Routine owned-source content work uses the maintenance reference above.

## References

- [Content model](references/content-model.md)
- [Content maintenance](references/content-maintenance.md)
- [Model extension](references/model-extension.md)
- [ACF](references/acf.md)
- [Pages and posts](references/pages-posts.md)
- [Navigation](references/navigation.md)
- [Forms](references/forms.md)
- [Media](references/media.md)
- [Search quality](references/search-quality.md)

## Professional modules: consult only when triggered

These fixed-version upstream modules provide technical guidance; the current domain Skill remains the task owner. Do not load all modules for basic field-value edits. Project authorization and the Builder project contract take precedence.

| Trigger | Consult |
| --- | --- |
| 新增或维护独立业务插件/CPT/字段定义 | [wp-plugin-development](../MJ-WP-builder/vendor/wordpress/skills/wp-plugin-development/SKILL.md) |
| 实现或诊断 REST endpoint、权限与 schema | [wp-rest-api](../MJ-WP-builder/vendor/wordpress/skills/wp-rest-api/SKILL.md) |
