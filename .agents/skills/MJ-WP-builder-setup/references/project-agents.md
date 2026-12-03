# Project AGENTS

Project AGENTS.md records project-specific facts, not general workflow:

1. domain and environment;
2. project mode and source profile;
3. source ownership;
4. theme/plugin paths;
5. production safety rules;
6. verification requirements;
7. credentials location without secrets.

Keep AGENTS.md small. Put repeatable workflows in the MJ-WP-builder skill suite.

Use two layers. The authorized Harness setup installs the five primary Skills once as sibling directory links at Codex's user-level `~/.agents/skills/<skill-name>`, each pointing to its complete folder in the same checkout. Page modules, vendor, scripts and references remain with their owners. Every independent customer Git root receives uppercase `AGENTS.md` with its own project facts, exact CLI and matching Router/Suite paths. Global discovery makes the Skills available; the project entry identifies the intended tool source. Installing the Suite does not load every Skill body into every task. Codex reads the selected Skill/resources progressively.

## Before source initialization

For an authorized new site, Codex first verifies the actual dedicated workspace and any existing files/Git history. Reuse a user-created workspace for that site; create a separate sibling for another site. Keep the shared installation and each website in independent directory trees: neither may contain the other. Do not extract the tool ZIP into the website workspace or initialize a website inside the tool directory; check real paths when aliases exist. Reuse a suitable installed tool without reinstalling it for each project. Preserve existing materials when correcting a misplaced installation and its entry pointers. Existing website/source/runtime evidence means resume or reconcile the original project, even if its configuration is missing.

Before collecting requirements or generating mockups, create/merge a short planning entry and one current summary. Keep existing customer instructions and any equivalent summary; add one explicit project-relative pointer using this format. Replace the example installation paths with the actual shared source:

```markdown
# Customer website
<!-- MJ-WP-builder:workspace -->

- Current summary: [Website state and next task](<docs/CURRENT.md>)
- Shared Builder CLI: `/absolute/path/to/MJ-WP-builder/MJ-WP-builder.mjs`
- Matching Router: [MJ-WP-builder](</absolute/path/to/MJ-WP-builder/.agents/skills/MJ-WP-builder/SKILL.md>)

For this website's planning, building or maintenance, first read the current summary and matching Router, then load only the resources needed for the requested task. Reuse the shared tools and keep this website's files in this workspace.
```

After creating or merging the entry, read the actual AGENTS.md and selected summary, confirm the CLI/Router and document paths resolve, and follow them in the current session. Writing a pointer does not establish that its linked instructions have been read. Preserve existing user text and an equivalent summary; do not replace them with an installation report or create another current-state document.

The existing entry reader accepts both `<docs/STATUS.md>` and ordinary `docs/STATUS.md` Markdown link destinations. Use angle brackets for paths containing spaces. Empty, malformed or multiple explicit `Current summary` pointers must be reconciled before refreshing or initializing; they do not authorize falling back to a second summary.

The workspace marker identifies the site boundary without claiming source initialization. Record the confirmed current task, whether source exists, brief/design links, selected image/version, and next step in the linked summary. Save planning materials in this workspace, for example `docs/brief.md` and `docs/design/`; use the existing project layout when present. Do not create a managed-project capsule or invented site configuration as a substitute for inspection.

After the user selects the design, follow [workspace initialization](starter-project.md#initialize-the-selected-workspace) with `--into` pointing to this same directory. Init retains the planning entry, recognizes its single `Current summary` pointer, preserves that document and adds the managed segment. Codex then reconciles the actual result and updates the original summary. No second summary, Harness copy, user-level Skill installation or global state database is needed for each site.

## Managed project entry

The managed entry distinguishes code custody from local/live workflow. Existing-template record/media/menu changes go to Content without a full deploy; source redesign goes local first then scoped code update. It points to Router's workflow routing and Content's maintenance reference instead of copying their procedures. It does not store a guessed permanent publication stage: inspect current receipts/target when the task resumes. A published source project remains source, and a new record does not imply a new CPT.

init (custom/Starter) and explicitly requested adopt write a managed capsule with the actual installation CLI and Router/Suite paths, ownership, production recovery defaults, verification and ignored credential locations. They create docs/acceptance, docs/process and a concise docs/CURRENT.md when absent; AGENTS links the current summary. Initial entries are unreconciled, not a claim that a site is new, unpublished or accepted. Existing AGENTS text remains; only the marked capsule is replaced. Malformed, reversed or duplicate markers reject the refresh before writing. project.json declares the configured contract; current remote targets and results still require actual inspection/readback.

For an authorized older-project entry refresh, reuse `writeProjectAgents` against that project and review the changed managed segment. Do not rerun init/adopt, scan other projects, deploy or modify WordPress data as part of this entry repair. Recheck paths after moving or changing the intended Harness checkout. A correct Router/direct domain/module selection can be reused while continuing the same task; reading a technical reference does not require a routing loop or a second authorization.

## Current summary and portable handoff

Before refreshing an existing entry, inspect its records. If an equivalent current summary already exists, select it with `writeProjectAgents(root, project, {currentDocument: 'docs/STATUS.md'})` using its actual project-relative Markdown path. The generator preserves the file and remembers that link for later refreshes; it does not search arbitrary documents for equivalent meaning. Reuse the existing summary rather than creating a second state record.

Codex maintains this short summary at first delivery, significant redesign/publication, or an unfinished-work handoff. Reread it before merging the changed facts: exact site/project, last checked live result and evidence/time, local unpublished changes, next task or unknown operation, and links to existing preferences, brief, design/field map and key history. Record the actual tool source/ref and verified customer code evidence when checked; the global Skill installation is not a version pin. Keep detailed history in existing acceptance/process records. A small content edit needs only relevant updates, not a full inventory or periodic report.

When resuming, inspect the facts relevant to the requested change. A summary can lag native WordPress edits; pending work is an investigation point, not an instruction to repeat an unknown write. Use existing operation receipts and actual target readback. Creating a summary or refreshing AGENTS never initializes, adopts or publishes a website.

For a known project directory or parent, `sites status --local --root <directory> --json` reports projects with local `project.json` and readable entry/summary links without contacting Hostinger. A custom summary such as `docs/STATUS.md` follows the managed capsule pointer, or a single explicit `Current summary` line in an unmanaged entry. Other unmanaged entries remain available for direct reading; no inferred CURRENT file is substituted. Preparation-only workspaces without project configuration are not listed; read their known entry directly. Follow Router's resume procedure to select and reconcile the intended project; the listing does not repair or rewrite customer files.

For moving machines or handing over the project, Codex checks the actual transferable files, not just the presence of a Git repository:

- Original customer source and assets, AGENTS, current summary, relevant design/field decisions and history.
- Actual project.json plus necessary deployment/code-baseline and pending-operation receipts from the existing private locations. Starter ignores project.json, .deploy-state.json and .wordpress-builder; a Git clone can therefore omit them. Preserve needed referenced recovery artifacts for unfinished operations, without requiring a full database backup for every session.
- Restore authorized access using the existing account/SSH/private-configuration procedures, repair local paths, and reconcile the target. Never manufacture a verified baseline or rerun init/provision/seed because a file is missing. Missing prior code evidence requires comparison of the affected local and remote source before an update.

Keep private files out of public Git and the public Harness; use the customer's authorized private handoff location. Shared Harness upgrades do not automatically replace customer source or data. For several customer sites, maintain a small project-location index only when needed, linking each site's own entry rather than duplicating its state. Use accessible project pointers; an unrelated empty chat cannot discover arbitrary folders just because an index exists. No global instruction rewrite or whole-machine scan is required.

The capsule also requires optional CMS modules and their navigation to follow valid saved content on owned/new Builder-managed templates. Custom and Starter initialization both inherit empty → one valid item → delete last item acceptance and intentional-clear semantics. Define the customer's field/module map using Design's [component contract](../../MJ-WP-builder-design/references/component-contracts.md); repeatable details stay in the skills. Existing external editor pages remain outside this source rule. Older projects are not automatically rewritten; when a project-entry update is authorized, merge only the owned capsule and preserve customer instructions.

The managed capsule also carries the template CMS ownership rule: owned Classic Page/CPT templates default to one complete content editor each, bound through native ACF Location Rules. Shared fields may be reused without forcing multiple visible panels; independent templates may own unrelated schemas. Check native switching, save/reopen and hidden-value preservation. Custom and Starter init inherit the same rule; rich category landing pages use a Page/CPT linked to taxonomy classification and one public URL; lightweight archives may use term conditions. Detailed implementation stays in Design's [template/ACF contract](../../MJ-WP-builder-design/references/page-template-acf.md#模板切换与后台字段组); preserve customer text when refreshing an authorized existing capsule.
