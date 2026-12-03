---
name: MJ-WP-builder-design
description: Design or refactor owned Classic PHP custom themes, page templates, components and ACF/CMS editors for new B2B sites and their ongoing redesigns; retain explicit alternative-renderer workflows.
---

# WordPress Design and Theme Engineering

Use this skill for visual direction, theme architecture, page templates, components, CSS, responsive behavior and accessibility.

Default to an owned Classic PHP custom theme with page templates, CPT/taxonomy and ACF. The client's design and fields may differ completely from Starter. Block/FSE and legacy-editor capabilities remain available for explicit requests; their compatibility is not a default new-site design or acceptance goal.

For local-only or post-launch redesign, use Router's [workflow routing](../MJ-WP-builder/references/workflow-routing.md). Keep local implementation and authorized public update as separate stages. Creating records or changing Header labels/links under installed templates belongs to Content; dropdown layout/behavior belongs here.

## First checks

Use these checks when implementation begins; selecting mockups does not require a running WordPress instance.

1. Is this a `source` project or `external`?
2. Is the source profile Starter or custom?
3. Which owned PHP theme and source revision does the runtime load?
4. Which template actually controls the route? For explicitly requested Block/FSE or hybrid work only, run `project inspect --route-set core` and use the selected template, selected parts and `source: theme|custom` as the ownership evidence.
5. Which ACF/CMS fields provide the content?
6. Which local or public runtime is the user actually viewing, and which source/content does it load? A code commit, generated package and running site are separate delivery states.

For a new template with CPT/field definitions, remain the task owner and consult Content’s [model extension](../MJ-WP-builder-content/references/model-extension.md). Plan code definitions, content values and acceptance routes together. Reusing an installed template needs only record/content/assignment operations; a new PHP template must be uploaded before assignment.

## From approved design to reviewable implementation

For new-site design, AI-generate core-page mockups and obtain the user's selection before implementing templates and editable CMS content, including when reference-site URLs are supplied. Follow the [page-template/ACF playbook](references/page-template-acf.md) for core-page scope, already-selected images and explicit user choices. Continue the selected direction for local corrections and ordinary content maintenance.

Use the selected reference/mockup and the latest user feedback as one evolving page contract. Identify the exact reference and extract its composition, module order, media roles and typography before choosing Starter renderers. Preserve functional/data contracts while adapting or replacing markup and CSS to realize that design. A palette/font change alone does not establish that the design was implemented.

For a new site that can reuse Starter's foundations, prefer adapting Starter in the customer project even when the desired appearance is completely different. Apply the [Starter refactoring prompt](references/page-template-acf.md#基于-starter-重构的执行提示) to map reference requirements to reusable technical bindings and presentation changes. Respect an explicit custom-source choice; the design and verification standard is the same.

Inspect the real route and editable sources, implement one representative page, then compare the actual WordPress screenshot with the reference before extending its components to other page families. Record material differences and their reasons using the [design-to-implementation comparison](references/page-template-acf.md#设计到实现的核对). User-authorized autonomous selection does not require another approval, but still requires this comparison. For concrete visual feedback, correct the responsible template/component/token and remove obsolete markup/styles rather than accumulating page overrides.

Record module purpose, content owner and empty/mobile behavior through the [page-template/ACF playbook](references/page-template-acf.md). Classic color and layout decisions use the [Classic design system](references/design-system-classic.md); runtime/source and live-path checks use [Theme code](references/theme-code.md). Recheck affected shared page families after changing common tokens or components. Keep technical checks, native CMS behavior, user visual review and public deployment as distinct evidence; project/version results belong in project records.

## Block/FSE template patches: explicit requests only

For a Block/FSE or hybrid route, use the two-phase scoped patch workflow:

```bash
node MJ-WP-builder.mjs --project . block-template plan --route / --part header --file content/template-patch.json
node MJ-WP-builder.mjs --project . block-template apply --plan <plan-id>
```

The patch must contain one unique `find`, one `replace` and `verifyText`. The target must be the selected route template or one of its selected parts. Theme-source targets become WordPress custom overrides; they are not edited as theme files. Inline navigation, submenus and arbitrary full-template overwrites remain outside this command.

## Starter and custom contracts

- Starter provides working plugin, inquiry and CMS examples. Implement the selected page design through the page-template/ACF playbook; layouts, modules and ACF schemas can evolve together. Reuse fields whose meaning still fits, add fields for new editable content, and bind each template's complete editor through the page-template/ACF playbook. Keep working data/form bindings, or update them together with the templates and checks when requirements change. A visual redesign alone does not require changing `sourceProfile`.
- On inquiry sites, preserve the owned business-plugin attribution PHP/JS and WordPress head/footer hooks in all public templates, including articles and entry pages without forms. Theme redesign must not reduce capture to Contact or remove the declared `inquiryAttribution` feature. Form changes go through Content’s forms contract; Delivery tests the actual entry and each inquiry route.
- The distributable package excludes product/company demo media; client projects supply approved imagery and useful missing-media states. The explicitly approved small fictional author portrait is a documented Starter exception, initialized once with editable user-owned example information; it is not evidence of real expertise.
- Custom source projects must not be forced into Starter templates, routes or component markup. For required capabilities, consult the [functional code reference](../MJ-WP-builder/references/starter-vs-existing.md#functional-code-reference-for-independent-custom-source), inspect dependencies and adapt the technical implementation independently of its UI.
- External projects do not receive theme deployments.
- Every new or redesigned owned page, including custom source projects, follows the [optional CMS module visibility contract](references/component-contracts.md): derive module and navigation visibility from valid saved content, omit empty wrappers and verify adding one item and deleting the last item. Define the customer's module/field map instead of assuming Starter markup or names.

## References

For the default custom PHP route, use the [Classic design system](references/design-system-classic.md) already linked above. Only explicitly requested Block/FSE or hybrid routes using block templates load [Block design system](references/design-system.md); do not apply `theme.json`-only rules to a Classic PHP template. Consult [Starter DESIGN](../../../examples/classic-b2b-starter/DESIGN.md) and its relevant page contract when inspecting or reusing the shipped implementation. Its geometry, module order and visual choices describe that example; they do not select the client's design or establish visual acceptance.

For reference-site or design-image implementation, custom templates, or ACF editing UX, load [Page template + ACF playbook](references/page-template-acf.md). It owns the combined page contract; consult Content's ACF reference only for field semantics needed by the task and hand off to Delivery for live checks.

- [Theme code](references/theme-code.md)
- [Page architecture](references/page-architecture.md)
- [Component contracts](references/component-contracts.md)
- [Accessibility](references/accessibility.md)
- [Native navigation](references/navigation.md) — load for menu content ownership, dropdown interactions and responsive/keyboard acceptance.

## Handoff

Keep ownership of template-plus-field work while consulting Content's references; standalone copy or existing field-value edits belong to Content. Return through Router for a change of task owner. Delivery verifies the implemented pages and inquiry route.

## 页面专项 Skill 模块

创建、重设计或审计下列页面时，只加载对应专项模块。它们属于 Design 的专业能力，使用同一套项目权限、字段归属与 Delivery 验收；客户模板可自行设计，Starter 只提供可运行参考。

| 页面任务 | 按需加载 | 重点验收 |
| --- | --- | --- |
| 产品详情：图集、参数、服务、资料与询盘 | [wordpress-product-detail](modules/wordpress-product-detail/SKILL.md) | 当前模板完整编辑区、图库/参数、阅读与询盘位置、空内容 |
| 产品类目：列表、比较与选型指南 | [wordpress-product-category](modules/wordpress-product-category/SKILL.md) | 类目关联、产品数量/显隐、指南编辑及发布预览 |
| 行业方案：工况、方案、产品与案例 | [wordpress-industry-solution](modules/wordpress-industry-solution/SKILL.md) | 目录与详情、真实工况媒体、所选产品、准备步骤/表格、共享询盘 |
| 文章single post：正文阅读与相关内容 | [wordpress-article](modules/wordpress-article/SKILL.md) | 原生正文/作者、阅读目录、相关内容与共享询盘 |

模块共同覆盖布局、信息结构、CMS/ACF owner、样式、空内容与验证；实例实施/验证状态维护在客户项目。不要把四类页面的所有模块同时加载，也不要把已有模板存在当成规范全部实现。

## Professional modules: consult only when triggered

These fixed-version upstream modules provide technical guidance; the current domain Skill remains the task owner. Do not load all modules for basic field-value edits. Project authorization and the Builder project contract take precedence.

| Trigger | Consult |
| --- | --- |
| 用户明确要求开发 Block Theme/FSE 模板与 theme.json | [wp-block-themes](../MJ-WP-builder/vendor/wordpress/skills/wp-block-themes/SKILL.md) |
| 用户明确要求开发自定义区块、block.json 或动态渲染 | [wp-block-development](../MJ-WP-builder/vendor/wordpress/skills/wp-block-development/SKILL.md) |
| 编写主题配套业务插件 | [wp-plugin-development](../MJ-WP-builder/vendor/wordpress/skills/wp-plugin-development/SKILL.md) |
