---
name: MJ-WP-builder
description: Plan, build and maintain WordPress B2B websites; install, reuse or update the shared WordPress Harness from a supplied package, prepare each website's project entry, and route design, content, deployment and recovery.
---

# MJ-WP-builder Router

This is the main entrypoint for the MJ-WP-builder skill suite. It routes work to `MJ-WP-builder-setup`, `MJ-WP-builder-content`, `MJ-WP-builder-design` or `MJ-WP-builder-delivery`.

An updated Harness ZIP is a shared-tool maintenance task. Route it to Setup's [installed Harness update](../MJ-WP-builder-setup/references/environment.md#update-installed-harness); do not interpret it as the website `update` command or start a new site.

The primary workflow is a new site built with an owned Classic PHP custom theme, page templates, CPT/taxonomy and ACF, followed by maintenance of that same site. Preserve the existing adoption, Builder Core and Block/FSE capabilities; load their workflows only when the user explicitly requests them. Do not broaden ordinary new-site work or acceptance into compatibility research for unrelated themes or editors.

A natural-language building or maintenance goal is sufficient; do not require an initialization prompt, command or Skill name. The user may supply a GitHub repository URL or complete archive; obtaining its source is Codex's preparation. Follow [First use and resume](references/workflow-routing.md#first-use-and-resume) for both first use and an already installed Harness. For a new website, including a request to review its architecture before design, verify the shared tool source/readiness and create or merge its independent [planning entry and current summary](../MJ-WP-builder-setup/references/project-agents.md#before-source-initialization), then read both back from the actual workspace before continuing. These precede requirements, mockups and source initialization. Continue an existing website from its original entry instead. A standalone audit, or an explicit restriction on installation or file writes, retains that narrower scope.

Use Setup's [automatic environment preparation](../MJ-WP-builder-setup/references/environment.md#automatic-preparation-before-building): reuse a verified matching installation and prepare only missing requirements. A directory, same-named Skill or old ready result alone is insufficient; source/build/dependency changes or unknown readiness need the relevant existing checks. Guide the user to **完全访问权限 / Full access** only when current access prevents preparation. Codex handles available installation steps; user-owned system confirmations and sign-in remain with the person. Briefly explain what was obtained or reused, what was checked or remains pending, the customer workspace/entry, and the next authorized step. Local preparation does not authorize public deployment or other external writes.

For new sites, default to recommending and initializing Starter as the working foundation for plugins, inquiries and editable content. Use independent custom scaffolding only for an explicit user choice or a concrete technical constraint, recording the reason; a different appearance or field model alone is not such a constraint. Before page implementation, route to Design to AI-generate core-page mockups and obtain the user's selection, including when reference-site URLs are supplied. Then implement the selected design and its ACF editing model; using Starter does not mean accepting its appearance. Follow Design's [page-template/ACF playbook](../MJ-WP-builder-design/references/page-template-acf.md) for this sequence, already-selected images and explicit user choices.

For every new source site with inquiry conversion, include global attribution in the build baseline even when the user does not name it. Load Content’s [forms contract](../MJ-WP-builder-content/references/forms.md), preserve its business-plugin module during Design, and hand off to Delivery for each inquiry form’s exact saved attribution and matching inbox receipt. Starter and generic `init` now scaffold the module; existing/custom implementations must be inspected before claiming it is active.

New source/Starter sites also preinstall the official Tidio chat plugin through the pinned plugin contract. Once a public review site is available, proactively route to Setup's [Tidio connection](../MJ-WP-builder-setup/references/plugins.md#tidio-live-chat) to connect the customer's account, then Delivery's [chat acceptance](../MJ-WP-builder-delivery/references/release-verification.md#tidio-live-chat). Registration/verification and account authorization may need the person; Codex resumes configuration afterward. Pending connection does not block temporary-domain review. Preserve existing bindings; do not replace inquiry forms or the Hostinger email route.

Harness owns WordPress identities, native data/configuration, drift checks, exact inquiry readback and scoped recovery. Codex chooses existing browser tools and the actual navigation, input, confirmation and visual comparison for the task. Inquiry acceptance keeps a durable boundary: Delivery prepares a unique private intent before one browser submission, then reads back the same operation; DB/attribution checks do not establish browser, native admin or inbox acceptance. Read the detailed procedure only when an inquiry is being tested.

Select the user's workflow before commands: local preview, first publish, live content maintenance, live redesign/model extension or recovery. Read [Workflow routing](references/workflow-routing.md) for lifecycle transitions or ambiguous requests. A new product/category/article using an installed template belongs to Content; a published Starter site remains a source project.

Use the existing Builder commands with Hostinger CLI/API, WordPress REST API and SSH/WP-CLI. WordPress/Hostinger MCP is outside this Harness workflow: do not install, recommend or switch to it during building, maintenance or troubleshooting. See Setup's [Hostinger account](../MJ-WP-builder-setup/references/hostinger-account.md) for transport ownership.

Before a write, identify:

1. Project mode: `source` or `external`.
2. Source profile: `starter` or `custom`.
3. The owned PHP theme, selected template and actual content model; inspect other rendering systems only for an explicit request or evidence that this route uses one.
4. Whether the user authorized production writes.
5. The actual local/live target, requested outcome and changed layer (records, code, definitions or settings); preserve any unfinished operation's return point.

For an existing remote WordPress target with configured SSH, use `node <builder-repo>/MJ-WP-builder.mjs --project <site-dir> project inspect` when ownership is unknown. This is a remote inspection, not a local-source preflight. For local work, read the customer AGENTS.md, project.json and owned source, then use Setup’s local preview workflow; do not request Hostinger access just to inspect a local project. For explicitly requested Block/FSE or hybrid work, add `--route-set core` or explicit `--routes`; route ownership, not object existence, decides the safe adapter. A site built and published from this Harness's source project stays on that project for maintenance.

## Routing

| Task | Load |
| --- | --- |
| Install or update the shared Harness from a supplied ZIP; repair or move its installation | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md), then its [installed Harness update](../MJ-WP-builder-setup/references/environment.md#update-installed-harness) for an existing installation |
| Environment, Hostinger, SSH key, new project; adoption only on explicit request | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md) |
| Find the current Hostinger review URL and connect an owned domain from any registrar | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md), then [MJ-WP-builder-delivery](../MJ-WP-builder-delivery/SKILL.md) for domain acceptance on the same site |
| Business mailbox, SMTP sender or inquiry email route setup | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md), then [MJ-WP-builder-delivery](../MJ-WP-builder-delivery/SKILL.md) for live delivery acceptance |
| Tidio instant chat, account connection or reception settings | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md), then [MJ-WP-builder-delivery](../MJ-WP-builder-delivery/SKILL.md) for global display and two-way chat acceptance |
| Multilingual provider, languages and account setup | [MJ-WP-builder-setup](../MJ-WP-builder-setup/SKILL.md), then its multilingual reference; return through Router for template/content work and live acceptance |
| Pages, posts, navigation, existing ACF values, standalone model definitions, forms, CMS audit | [MJ-WP-builder-content](../MJ-WP-builder-content/SKILL.md) |
| Add/import products, category pages or articles using installed templates; change Header menu entries | [MJ-WP-builder-content](../MJ-WP-builder-content/SKILL.md), then its content maintenance reference; no implicit redesign or full deploy |
| Inquiry attachment uploads, private storage, size/type limits and mail attachments | [MJ-WP-builder-content](../MJ-WP-builder-content/SKILL.md), then its forms reference |
| Inquiry attribution, first/last landing URLs, referrers, tracking hidden fields and notification contents | [MJ-WP-builder-content](../MJ-WP-builder-content/SKILL.md), then its forms reference |
| Design system, theme, page template, component, accessibility | [MJ-WP-builder-design](../MJ-WP-builder-design/SKILL.md) |
| Reference website or selected design image → custom WordPress pages | [MJ-WP-builder-design](../MJ-WP-builder-design/SKILL.md), then its page-template/ACF playbook |
| Custom page template plus ACF field ownership and admin editing UX | [MJ-WP-builder-design](../MJ-WP-builder-design/SKILL.md), then its page-template/ACF playbook |
| Product detail, product category, industry solution or single post template | [MJ-WP-builder-design](../MJ-WP-builder-design/SKILL.md), then only the matching page-specific Skill module listed there |
| Check, first publish, scoped code update, backup, release verification, recovery | [MJ-WP-builder-delivery](../MJ-WP-builder-delivery/SKILL.md) |
| Post-deployment browser checks, official PageSpeed diagnosis and optimization retests | [MJ-WP-builder-delivery](../MJ-WP-builder-delivery/SKILL.md), then its [post-deployment acceptance](../MJ-WP-builder-delivery/references/release-verification.md#post-deploy-browser-pagespeed) |

For maintenance, distinguish field definitions (plugin code) from field values (database content), and first publishing from routine updates. A combined template + model + record task stays with Design; a standalone model task stays with Content. Consult [model extension](../MJ-WP-builder-content/references/model-extension.md) only for new CPT/taxonomy/field definitions. The agent chooses the update scope from changed files and explains it in ordinary language; users need not choose CLI flags.

## References: load only what the task needs

- For content, design or remote writes, read [Project contract](references/project-contract.md) and [Mode safety](references/mode-safety.md).
- For new-site stages, post-launch work or recovery, read [Workflow routing](references/workflow-routing.md); then only the selected workflow's references.
- When choosing an executable command, read [Command map](references/command-map.md); `node <builder-repo>/MJ-WP-builder.mjs commands --json` exposes canonical command contracts and the separate REST helper’s entrypoint/reference. The Content adapter table selects between them; REST content operations are not canonical CLI subcommands.
- For ambiguous task ownership, consult the concrete scenarios in [Suite manifest](suite-manifest.json). They are routing acceptance contracts, not proof of every Agent run.
- When choosing Starter versus custom source, or handling explicitly requested adoption, read [Starter versus existing](references/starter-vs-existing.md). Existing-site compatibility is not a prerequisite for a new custom site.
- For a new Starter project only, read [V2 Starter workflow](references/starter-v2-workflow.md).
- When work crosses Skill boundaries, read [Handoff rules](references/handoff-rules.md).

## Hard safety rules

1. Starter is the default preferred starting point for new sites, while an explicit independent custom-source choice remains supported. Maintain existing owned sites in their current source; this preference never authorizes reinitializing or replacing them.
1a. A new Starter project starts with no demo facts. A showroom is explicit and local-only; do not use it as a customer seed. The explicitly approved small fictional author profile is a documented Starter editing example, not a company fact or real expertise; see Design’s Starter contract.
2. For explicitly requested `external` projects, obey the runtime subcommand contracts exposed by `commands --json` and the scoped operations in Mode safety; no full source replacement without establishing source custody.
3. Production writes require user authorization and a backup or recovery plan. Reuse authorization already given for the same target and scope; do not ask repeatedly. Full database rollback is limited to explicitly disposable test projects.
4. Only explicitly requested external work may install isolated Builder Core or apply supported route-owned Block/FSE patches through the existing scoped workflows. Other PHP/theme/plugin source changes require a scoped source-custody upgrade; inspect ownership first. Keep these safeguards without making external compatibility part of the default new-site acceptance.
5. After a write, verify affected fields, routes and data through the operation’s readback contract. Hand off to Delivery for changed live behavior, deployment or release acceptance; a local plan write does not trigger whole-site acceptance.
6. If delivery finds a missing mailbox, SMTP sender or form recipient, hand off to setup to complete the email route, then resume delivery verification. Do not stop at reporting the missing settings.

Return to this router when the user changes task type or when the selected skill says another discipline is required.

Formal publication includes Delivery's [homepage/core-category checklist and native indexing release](../MJ-WP-builder-delivery/references/indexing-release.md). A successful review deployment may remain noindex; explicitly surface it and finish the authorized native opening/readback before reporting formal publication complete.
