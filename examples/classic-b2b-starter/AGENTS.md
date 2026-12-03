# b2b-starter

Classic PHP theme + ACF project.

Starter is a working technical example for plugin setup, inquiry delivery and editable templates. Expect client-specific visuals from reference websites or a selected generated mockup. Replace example styling/layouts as needed; keep data/form bindings working and update affected checks together. For this project's page/field decisions read `docs/EDITOR-OWNERSHIP.md`; when the Harness skills are available, use Design's page-template/ACF playbook.

- Presentation lives in `theme/`; business models and ACF fields live in `plugin/`.
- Global inquiry attribution is owned by the business plugin. Read `docs/INQUIRY-ATTRIBUTION.md` for form inventory, retention/consent and per-form DB/admin/inbox acceptance. Preserve it when replacing templates; `project.json.inquiryAttribution` declares the required validation contract.
- Fill `project.json` before deploy. Never commit credentials.
- Run the central harness `check` before deploy and verify the original public URL after deploy.

## Backend CMS rules

1. Keep content registration in `plugin/starter-model.php`.
2. Every business content value must have one editable native WordPress, ACF or global-settings owner. Presentation belongs in theme code.
3. Templates and components must not hardcode company-specific claims.
4. Rich category pages use `starter_category` content with a `product_collection` association and native publishing/templates. Read page-owned ACF through the category adapter; qualified `product_collection_{$term_id}` is only for unmigrated term archives. Preserve one public URL and saved empty/draft semantics.
5. Use assigned page templates, not slug-bound `page-*.php` templates.
6. Every editable ACF field needs a label, useful admin instructions and a valid location. Preserve the Starter's per-field REST audit metadata for public content; verify actual REST exposure separately from backend editability.
7. The bundled ACF PRO package is the default for new Starter sites. Use its advanced fields when they fit the editing model, with a clear admin editing and server-rendering contract. Do not start a package replacement or official activation workflow unless the user explicitly requests the latest official ACF stable release.
8. Run `cms-audit` and `audit-fields` after changing content model:
   ```bash
   node /path/to/MJ-WP-builder.mjs --project <project> cms-audit
   node /path/to/MJ-WP-builder.mjs --project <project> audit-fields
   ```
9. Keep ACF field groups organised with tabs when a group exceeds roughly eight fields.
10. Preserve navigation during normal deploys; rebuild only with explicit `--with-nav`.

Routine code updates use `update --scope theme|plugin|code`, chosen from changed owned files. Upload new definitions/templates before assigning templates or populating values; verify editor round trips and affected routes. Failed routine updates restore selected code files, not the database.

## 正式完整发布

首次部署默认待审核并保留原生 noindex。正式发布必须完成 `docs/RELEASE-CHECKLIST.md` 与 Agent 填写的 `docs/release-checklist.json`：实际审阅首页及选定核心分类页的内容/SEO 标题，其余产品/文章无需全部完成。已有正式发布授权时直接 `configure-seo --release` 开放并核验；手动备用路径是后台设置 → 阅读 → 取消勾选建议不索引 → 保存，回读前不得称正式发布完成。后续维护保留用户选择；Rank Math 单页和感谢页 noindex 不取消。
