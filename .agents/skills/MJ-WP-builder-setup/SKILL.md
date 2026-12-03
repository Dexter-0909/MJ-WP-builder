---
name: MJ-WP-builder-setup
description: Install, reuse or update the shared WordPress Harness from a supplied package; prepare website workspaces and project instructions, local tools, Hostinger, domains, SSH, business email and live chat; adopt existing sites only when explicitly requested.
---

# WordPress Setup

Use this skill when preparing a new website's planning workspace, initializing its selected design, or repairing environment, Hostinger, SSH or site connections. Existing installations still need the new customer's planning entry; an existing customer project is resumed in place.

For a request to update the installed Harness using a new ZIP, follow [installed Harness update](references/environment.md#update-installed-harness). Codex handles source comparison, backup, installation and readback through existing tools. Updating shared tools does not initialize or deploy a customer website.

The default target is a new owned Classic PHP custom site with templates, CPT and ACF. Reuse its source project after launch. Existing-site adoption and Builder Core setup are retained capabilities for explicit requests, not prerequisites for creating or maintaining this site.

Follow Router's [workflow routing](../MJ-WP-builder/references/workflow-routing.md) when distinguishing project initialization, local preview and target setup. A local preview does not authorize public provisioning. An already published source project stays source; repair only a missing dependency/connection, then return to its unfinished content/design/delivery task.

## Scope

- Repair local dependencies.
- Update an identified shared Harness installation from the requested package, preserving its stable path where suitable, existing Skill links and customer project data.
- Connect and verify Hostinger CLI.
- Find and report an existing site's current Hostinger URL; clarify brand/type candidates when the user does not know it, then connect the selected site to the specified domain using the [custom-domain procedure](references/hostinger-account.md#自定义域名接入). Explain required personal sign-in or account registration, complete authorized configuration through available Computer Use, keep the actual DNS provider and protect business email. The purchase platform need not be the DNS platform.
- Configure the reusable key for the Hostinger hosting account/SSH user, independently for different hosting users.
- Default new-site creation to `init --from-starter`. Use independent custom scaffolding only for an explicit user choice or a concrete technical constraint recorded in the project. A different visual design or field model alone does not require switching paths.
- Prepare the dedicated workspace and [planning entry](references/project-agents.md#before-source-initialization) before requirements/mockups; after design selection, initialize that same directory through [Starter's `--into` workflow](references/starter-project.md#initialize-the-selected-workspace). Reuse the shared Harness and each existing site's original source.
- When preparing an independent custom source, use Router's [functional code reference](../MJ-WP-builder/references/starter-vs-existing.md#functional-code-reference-for-independent-custom-source) for existing installation/integration examples; inspect what init already supplied before adding modules.
- Only on an explicit request, adopt existing WordPress sites as `external` and inspect their rendering/ownership boundaries.
- New source/Starter sites preinstall and activate the official free-to-install GTranslate plugin through the normal pinned plugin contract. On first installation, initialize the seven-language free instant-translation selector described in the plugin contract; preserve existing settings. Paid routes remain off. Recommend GTranslate Startup when upgrading; offer WPML + ACFML for WordPress language-content ownership, with Taobao as the preferred purchasing channel. Use the multilingual reference for paid service/domain setup and current commercial-use conditions; preinstallation does not include a subscription. WPML remains optional and must not run a second language-routing system alongside GTranslate.
- Use Hostinger Mail for enterprise mail and inquiry notifications. Reuse or create the mailbox, forward direct customer mail and send website form notifications to the same user-selected inbox. Guide the customer through destination confirmation and hand both inbox checks to Delivery.
- Preinstall official Tidio for new source/Starter sites, then proactively connect the customer's own account once the public review site is ready. Follow the existing [plugin connection procedure](references/plugins.md#tidio-live-chat); Codex completes available settings after user-owned signup/verification/authorization, preserves existing bindings and does not block temporary-domain review while connection is pending.
- Preinstall official LiteSpeed Cache for new source/Starter sites through the same pinned plugin contract. Initialize its conservative native settings only on a first installation; preserve existing settings. Use the [cache configuration procedure](references/plugins.md#litespeed-cache) for actual host capabilities, review-page cache isolation and affected browser/PageSpeed checks. Installation does not establish a cache hit or authorize QUIC.cloud services.

Not scope: page content editing, visual design, deployment or release acceptance.

## Automatic preparation before building

Follow [Environment](references/environment.md#automatic-preparation-before-building) for first use and reuse: confirm the intended source and current requirements, preserve valid checks, and repair missing or changed prerequisites. Before new-site requirements/mockups, create or merge the [planning entry](references/project-agents.md#before-source-initialization), unless the user explicitly forbids file writes. Codex handles available preparation, including Git/Node before clone or npm when necessary; do not turn repair hints into manual installation assignments. Use existing doctor/setup and official installers, not a new installer. Default local WordPress uses Playground/SQLite and source checks use managed PHP lint; Docker and system PHP are not required. Verify the actual project runtime separately, when the task reaches it.

Guide the initial Codex **完全访问权限 / Full access** selection only when needed; do not change Codex's security settings yourself. If an OS confirmation or account sign-in requires the person, identify that exact current step, continue independent preparation and resume automatically afterward. An installer returning success is not readiness: read back the installed tool and the relevant doctor checks. Repair a later missing dependency without repeating onboarding or recreating the site.

## Entry points

```bash
node scripts/harness-doctor.mjs --setup
node MJ-WP-builder.mjs hostinger setup --install --connect
node MJ-WP-builder.mjs sites list
node MJ-WP-builder.mjs sites status --root ../projects
node MJ-WP-builder.mjs ssh setup
node MJ-WP-builder.mjs init <project-name> --root ../projects --from-starter
# Remote WordPress only, after project SSH is configured
node MJ-WP-builder.mjs --project <site-dir> project inspect
node MJ-WP-builder.mjs --project <site-dir> email-setup
```

The old `node harness/cli.mjs` path remains a deprecated compatibility wrapper.

For explicitly requested existing-site adoption only, the retained entry is `node MJ-WP-builder.mjs adopt <project-name> --domain <domain>`; load its dedicated reference instead of adding adoption to a new-site build.

`sites list` inventories the connected Hostinger account. `sites status` adds local custody correlation: it maps remote domains to `project.json` directories and reports mode, source profile, active/configured theme, SSH presence, latest backup/deploy state and remote-inspection freshness. Duplicate matches are marked `ambiguous`; unmatched remote sites are never assigned to a guessed local project.

## References

- [Environment](references/environment.md)
- [Hostinger account](references/hostinger-account.md)
- [Account SSH key](references/account-ssh-key.md)
- [Starter project](references/starter-project.md)
- [Plugin initialization](references/plugins.md) — load when installing, reconciling or recovering project dependencies; it owns pins and official-package recovery.
- [External adoption](references/external-adoption.md) — explicit existing-site request only.
- [Builder Core](references/builder-core.md) — explicit independent-plugin/older-site request only; do not install it alongside the new Starter business plugin by default.
- [Business email setup](references/email-setup.md)
- [Multilingual choice and setup](references/multilingual.md) — load only for multilingual work; read the shared selection/acceptance contract and the chosen provider section.
- [Project AGENTS](references/project-agents.md)

## Handoff

After Tidio setup, record the actual site and customer Project, connection/settings state and any user-deferred step without tokens or callback URLs. Return through Router to Delivery's [chat acceptance](../MJ-WP-builder-delivery/references/release-verification.md#tidio-live-chat), then resume the original site delivery. Plugin activation alone is not a connected account or successful chat.

After custom-domain setup, record the verified site/account, canonical hostname, actual DNS provider and record changes, then return through Router to Delivery's [custom-domain acceptance](../MJ-WP-builder-delivery/references/release-verification.md#自定义域名接入验收). DNS saved or Hostinger connected is not HTTPS, page or inquiry acceptance; continue the original release task without recreating the site.

New source initialization (Starter or custom) includes the global attribution module and `project.json.inquiryAttribution` validation contract. On a new inquiry site, hand off through Router to Content’s forms contract to inventory forms, choose retention/consent and confirm runtime activation; scaffolding is not live acceptance. Do not install this code automatically during external adoption.

After email-route setup, return through Router to `MJ-WP-builder-content` to synchronize the selected public mailbox in the site's actual contact fields and mail links, and to maintain form structure/fields. Route both form-notification and external-mail forwarding acceptance to `MJ-WP-builder-delivery`. Missing email settings during a delivery task are a setup handoff, not a reason to stop with a status report. Return to `MJ-WP-builder` when the setup work is complete.

For multilingual setup, record provider, languages, account/package source and actual URL structure. Return through Router for Design’s template/field compatibility, Content’s translated records/navigation/forms, or Delivery’s live language routes/SEO/inquiry acceptance. The reference describes procedures and untested boundaries; it does not introduce an automatic multilingual CLI command.

## Professional modules: consult only when triggered

These fixed-version upstream modules provide technical guidance; the current domain Skill remains the task owner. Do not load all modules for basic field-value edits. Project authorization and the Builder project contract take precedence.

| Trigger | Consult |
| --- | --- |
| 隔离安装/复现 WordPress，先使用现有实验环境 | [wp-playground](../MJ-WP-builder/vendor/wordpress/skills/wp-playground/SKILL.md) |
