---
name: MJ-WP-builder-delivery
description: Check, publish and maintain owned custom WordPress source sites; verify custom domains, inquiries, Tidio live chat, SEO, backups and scoped recovery, with retained explicit external-site safeguards.
---

# WordPress Delivery

Use this skill for local/live checks, source deployment, inquiry email delivery acceptance, release checks, backup, rollback and recovery.

Default acceptance covers the newly built custom Classic PHP site and its later content/code updates. Keep existing external/Block/FSE acceptance records and safeguards, but run compatibility work only for an explicit request; it is not a release gate for a new custom theme.

Read Router's [workflow routing](../MJ-WP-builder/references/workflow-routing.md) for local acceptance, first release, post-launch update or interrupted work. Local checks finish locally when that is the requested outcome. Content-only changes need targeted destination acceptance, not full deploy; code updates use the scoped update path. Resume the unfinished check after a Setup/Content/Design repair.

For an authorized new-site public deployment, provide the Hostinger temporary-domain review site once the host and project are ready; do not wait for custom-domain or business-mail setup. Reuse already-ready confirmed configuration. Follow [review access and user handoff](references/release-verification.md#临时域名体验与用户交接), keep review noindex, and state pending business checks before continuing formal delivery.

Before a full public launch, proactively confirm the intended public domain from existing project data and user instructions. If no choice is recorded, ask whether to connect an owned domain or retain the temporary address; a generated temporary domain is not the customer's confirmed choice. Local and temporary-domain review do not require this decision. When the deliverable includes a custom domain, hand missing site binding/DNS setup to Setup's [custom-domain procedure](../MJ-WP-builder-setup/references/hostinger-account.md#自定义域名接入), then complete [custom-domain acceptance](references/release-verification.md#自定义域名接入验收) on that domain before formal release. Reconcile project/WordPress URL identity, HTTPS, pages/assets and real inquiry receipt; a temporary-domain pass does not close these checks. Preserve existing mail and live data, and resume the original project rather than provisioning again.

A standalone request to connect an existing site's domain follows that same procedure with affected checks. It does not start a full release, redeployment, indexing change, PageSpeed campaign, chat setup or additional inquiry/email submission. Continue a previously authorized complete release when that is the actual task; do not expand a domain-only request into it.

For inquiry email, keep three results separate: form submission accepted, entry saved in WordPress, and notification received at the intended inbox. If mailbox, SMTP or notification-recipient settings are missing, route to `MJ-WP-builder-setup` to configure them, then resume delivery acceptance; do not finish by only reporting the gap.

New source/Starter sites preinstall Tidio. Follow [chat acceptance](references/release-verification.md#tidio-live-chat) for the customer's actual Project, representative public pages/mobile and website → Inbox → visitor reply. If account connection or reception settings are missing, hand off through Router to Setup's [Tidio procedure](../MJ-WP-builder-setup/references/plugins.md#tidio-live-chat), then resume. Pending user authorization does not block temporary-domain review; explicitly record unconnected/untested chat. Preserve its binding during code updates and recheck after domain changes.

For a new or redesigned site, require Design's [reference-to-page comparison](../MJ-WP-builder-design/references/page-template-acf.md#设计到实现的核对) before calling its visual implementation complete. Review the selected reference and actual page evidence; generated images, changed brand tokens, screenshots without comparison and functional PASS do not establish design fidelity. Keep unresolved visual differences separate while continuing independently useful business tests, and return design corrections to Design.

After the first public review deployment, complete site release on the intended domain, or a substantial redesign/performance-affecting change, proactively complete [post-deployment browser and official PageSpeed checks](references/release-verification.md#post-deploy-browser-pagespeed). A domain-only connection needs affected access checks; unchanged performance evidence may be reused without a new scoring round. Use available Computer Use on the actual site and Google's PageSpeed Insights, cover representative page structures on mobile/desktop, diagnose concrete issues, repair within the authorized scope, and retest affected behavior. Unless the user sets another target, stop score tuning for each representative page once mobile and desktop Performance scores are both at least 90; use the reference's bounded repair/stop rules below target, and still fix clear page or business defects. For installed LiteSpeed Cache, hand site-specific cache preparation through Router to Setup's [native configuration procedure](../MJ-WP-builder-setup/references/plugins.md#litespeed-cache), then resume this acceptance; plugin activation alone does not establish an effective cache or performance improvement. Expected review-stage indexing restrictions are not defects; ordinary maintenance needs only affected checks.

For every new inquiry site, read [release verification](references/release-verification.md#询盘准备单次提交与只读核对) and Content’s [forms contract](../MJ-WP-builder-content/references/forms.md). Codex chooses its browser tools and actual page actions. For each form/route, collect actual native fields and the eight current attribution strings when required; run `verify-form prepare` to persist a unique marker, exact fields, target and watermark before submitting once. When the tool prevents hidden-value capture, only the explicit reasoned `--attribution-unavailable` path allows partial same-entry acceptance; attribution remains required and `not-verified`. Requested owned attachments use pre-submit `--attachments-file` fingerprints. Then run `verify-form readback --operation <UUID>` even if page confirmation is lost; do not automatically resubmit. Prepare exit 0 means intent saved; readback exit 0 means declared entry/attribution checks matched, exit 2 means entry matched with attribution unverified, and exit 1 means failed/unknown checks. Browser confirmation, native backend display and the matching actual inbox notification/MIME remain separate acceptance.

## Mode rules

### Source

May run:

```bash
check
backup
update --scope theme
update recover <operation-id>
verify
rollback
```

### External

May run:

```bash
check
backup
status
verify
```

Must not run `deploy`, `update`, `media`, `content`, `setup` or `configure-seo`.

## References

For new/redesigned owned CMS pages, including custom source projects, require the [module visibility acceptance matrix](references/release-verification.md): actual admin save/reopen and original-page checks for empty, one valid item, partial rows and deleting the last item. Check module wrappers and navigation together. Static checks and Starter fixture results do not establish a customer's custom renderer behavior.

- [Local checks](references/local-checks.md)
- [Deployment](references/deployment.md)
- [Release verification](references/release-verification.md)
- [Email setup handoff](../MJ-WP-builder-setup/references/email-setup.md)
- [SEO acceptance](references/seo-acceptance.md)
- [Backup and rollback](references/backup-rollback.md)
- [Incident recovery](references/incident-recovery.md)

## Handoff

Give the owner the [user handoff](references/release-verification.md#临时域名体验与用户交接) appropriate to review or formal delivery, then return to `MJ-WP-builder`. For an interrupted/failed source code update, use [incident recovery](references/incident-recovery.md) and the original operation ID before another code write. For failed full deployment, use backup/rollback guidance. For failed content or design, return to the owning skill.

## Professional modules: consult only when triggered

These fixed-version upstream modules provide technical guidance; the current domain Skill remains the task owner. Do not load all modules for basic field-value edits. Project authorization and the Builder project contract take precedence.

| Trigger | Consult |
| --- | --- |
| 超出现成 Harness 的 WP-CLI 操作/备份/排障 | [wp-wpcli-and-ops](../MJ-WP-builder/vendor/wordpress/skills/wp-wpcli-and-ops/SKILL.md) |
| 隔离 WordPress 回归或失败复现 | [wp-playground](../MJ-WP-builder/vendor/wordpress/skills/wp-playground/SKILL.md) |
| 任务已有 PHPStan 合同或新增 PHP 类型检查 | [wp-phpstan](../MJ-WP-builder/vendor/wordpress/skills/wp-phpstan/SKILL.md) |

## 正式完整发布的索引步骤

正式发布必须执行[完整发布清单与原生索引流程](references/indexing-release.md)：实际审阅首页和用户选定核心分类页的内容/SEO 标题，在已有正式发布授权内直接运行 `configure-seo --release` 开放 WordPress 原生索引并验证。其他产品/文章无需全部完成。待审核部署必须主动提醒索引未开放；只能手动时明确后台设置 → 阅读 → 取消勾选建议不索引 → 保存，回读前不得称正式发布完成。保持 Rank Math 单页/感谢页 noindex。
