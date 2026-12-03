# Classic PHP + ACF default

Current Starter baseline uses the user-specified ACF PRO package at `vendor/acf-pro.zip` and a private Business Profile post for global fields. The default install workflow does not ask the user to enter an activation key. Keep this package by default; only switch when the user explicitly asks for the latest official ACF stable release. Then use the ZIP obtained from the user's ACF account, deploy the replacement, and have the user activate it in WordPress admin. See the [package record](../../../../examples/classic-b2b-starter/vendor/README.md).

Public `contact_email`, `contact_phone`, `contact_address` and `contact_hours` are edited in Business Profile → Business contact details, using stable `field_profile_contact_*` keys. They supply shared Header/Footer contacts; Contact page rich text, inquiry recipients, SMTP identities and author profiles have separate owners. The private Profile remains outside REST: use authorized native admin/WP-CLI for these fields, not a public content endpoint. Brand/display settings remain in the Customizer.

Until contact metadata exists, the frontend and first editor load use the active stylesheet's previous theme_mod values. Loading is read-only; the ordinary native save persists the displayed values. Saved blanks take priority and hide the corresponding output. Do not extend the older Profile migration marker or backfill blanks on page loads. Verify save/reopen, explicit clear and the actual consumers. This uses [ACF load_value](https://www.advancedcustomfields.com/resources/acf-load_value/) and [metadata presence](https://developer.wordpress.org/reference/functions/metadata_exists/), rather than a truthy fallback. Before an existing client's theme identity change, identify its actual old source and save/adapt the needed values; do not guess other themes' settings. Code rollback must still understand Profile contacts, and never restore stale values over new customer data. Stored values alone do not make an unrelated theme render them.

The local `npm run test:acf-pro:lab` probe covers ACF's six PRO feature families: Repeater, Gallery, Flexible Content, Clone, Options Pages and ACF Blocks. Current cases include nested repeater data and its registered limits/layout/pagination settings; multi-image order and Gallery array/ID return formats; multiple Flexible Content layouts with nested repeater values; Clone Group/prefix and seamless modes; parent/subpage Options registration and API save/readback; and persisted ACF Block v3 markup rendering. It runs against the default ZIP on WordPress Playground 7.1.2 / PHP 8.5.8. This is a capability matrix, not exhaustive coverage of every field setting, admin interaction, permission scenario or ACF field type. On a new Hostinger acceptance site running WordPress 7.1.2 / PHP 8.3.33, Gallery, Repeater, FAQ Repeater, select, post-object and legacy image fields saved and read back, and the relevant controls appeared in the product editor. Product Gallery and Repeater content is editable and server-rendered; legacy textarea/image slots preload the new controls only until those controls are saved; an intentionally cleared value must not resurrect legacy data. Only when the user explicitly requests the latest official ACF stable release may the project source switch with `acf pro use --zip <file>`; deploy replaces an older version and the user completes activation. Keep every field value editable and verify saved values in a real WordPress admin session. Project/version evidence is scoped to those recorded environments; customer fields still need actual admin and front-end acceptance.

## Choose the editor by content ownership

`post_content` is the WordPress main editor; `the_content()` renders it only on templates that call it. An ACF WYSIWYG field offers a similar editing toolbar but stores a named module value, formatted by `acf_the_content`. WYSIWYG is available in ACF itself and is not one of the PRO-only field families. Do not tell users to edit a main body that the selected template never displays.

Use the main editor for a blog, standalone guide, narrative case study or genuinely free-form long article. Fixed-layout product details, category buying guides, About, industry and campaign modules use named ACF WYSIWYG fields in the corresponding task tabs, including full toolbar and media for complete narratives. Use ACF Text/Textarea for short fixed copy, ACF WYSIWYG for one fixed-position formatted section, Gallery for product images, Repeater for bounded same-shape rows, and a small allowed set of Flexible Content layouts only where section order/type must vary. The form body and notification belong to Fluent Forms. Assign one visible content owner per module and verify admin save/reopen plus front-end output. [Starter editor ownership](../../../../examples/classic-b2b-starter/docs/EDITOR-OWNERSHIP.md) lists route-specific decisions and legacy fallbacks.

Organize large ACF groups with task-named Tabs (Hero, Specifications, FAQ, CTA), but Tabs do not store content. Group fields change saved value names; do not turn existing flat fields into Groups without a tested migration. Clone field reuse also requires a prefix/naming decision. The current Starter uses Tabs for major product, home, category, contact, factory and landing editing tasks. Before moving long copy from `post_content` to ACF, verify internal search and SEO behavior for that site.

## 保存内容与可选模块显隐

新建/重新设计的 Starter 或 custom source 页面都遵守 Design 的 [组件显隐合同](../../MJ-WP-builder-design/references/component-contracts.md)。内容操作前核对项目的模块/字段映射：哪些子字段使一条记录有效、允许标题说明还是完整QA、是否读取全局资料。新增空行、默认标题或启用开关不代表已填写内容；没有有效记录时对应模块及导航都应隐藏。

以真实编辑器保存并重开验证：零条→一条有效记录→混合有效/空行→删除最后一条；完整富文本→清空（含只剩空段落的情况）。已保存空值优先于旧正文/旧列表回退；不能用 `value || legacy` 恢复已删内容，也不能把合法数值 `0` 当空。证据需包括原始前台路由，不能仅以后台字段或API响应通过认定组件已隐藏。既有客户项目按自己的字段和渲染系统执行，不搬用 Starter 示例内容或实验测试命令。

## 保存回读与草稿预览

持久化字段、后台重开和原生预览分别验收。对本次使用的模板/字段，等待编辑器保存完成，按实际记录 ID 回读并重开后台，再使用该编辑器生成的授权预览 URL，比较本次填充或清空后的内容。记录实际 post/revision 身份与页面模块；草稿无需为验收而转为公开发布。

大型 Repeater/嵌套表单出现输入变量超限警告或保存缺值时，核对该实例实际 `max_input_vars` 与本次请求；DOM 控件数量只作排查线索，不能当作实际提交变量数。超限会截断后续变量，先核对同一记录已保存的完整字段和关系，再通过环境支持的 PHP 启动/主机配置处理并读回生效值，保留原数据库。该项为 `INI_PERDIR`，业务插件中的运行时 `ini_set` 不能修改；容量按实际需要确定，不统一指定固定数值。修复后保存授权改动、重开并比较未改的嵌套值、媒体与关系及对应页面/授权预览。本地与线上分别验证，CLI/REST 成功不能替代原生表单保存。依据：[PHP 输入变量限制](https://www.php.net/manual/en/info.configuration.php#ini.max-input-vars)、[配置可修改范围](https://www.php.net/manual/en/configuration.changes.modes.php)。

原生 ACF 的修改检测依赖字段事件。使用浏览器工具时，输入框值正确还需核对编辑器已识别修改；可用逐字键盘输入并自然离开字段（如 Tab）完成输入路径，不直接设置隐藏修改标志或补发脚本事件制造通过。直接填值后若后台正确、预览缺值，先比较实际 `input`/`change` 事件、提交的修改标志与新修订，再决定是否修产品代码；保留原失败记录与旧修订。

Classic 自动保存可能临时给 Save Draft 添加 `disabled` 样式类，而 HTML `disabled` 仍为 false。自动化应按实际按钮合同等待样式与 HTML 禁用状态均解除，再点击一次；单独 `isEnabled()` 不足以判断 Core 会接受点击。保存提示等待超时后先有界只读核对当前提示、实际 ID 和已存数据，结果不明不自动再保存。原生预览标签登记也可能稍晚于点击返回；有界轮询只在观察到唯一新标签后继续，仍未观察到时保留为待对账，不以固定延时或重复点击认定成功。

本地 Classic 对照（WordPress 6.9.10 / ACF 6.8.9 / Rank Math 1.0.279）中，CUA 直接填值仅触发 `input`，未通知 ACF 修改；SEO 前置更新产生空修订，后续保存沿用它。逐字输入并离开字段触发 `change`，生成完整新修订，保存/重开/原生预览通过。该结论限此工具与环境，不推断人工操作或其他填值工具的行为。

原生预览验收应在编辑器脚本和校验就绪后点击实际 Preview 控件，等待表单处理及当前页或命名预览标签完成导航，再采集结果；不要关闭仍在 about:blank 的异步目标。单独访问控件的 href 只能证明预览 GET 可访问，不能证明原生保存链已执行。记录点击前后的请求和修订身份：已有 revision ID 不等于本次新生成了修订，没有 POST 也不能据此声称字段已由编辑器再次保存。结果缺模块时先核对脚本错误、校验提示和真实保存请求，不绕过校验或修改内容来制造一次成功。

后台控件采集要与实际模板的预期字段集合核对；有 ACF 字段的模板采到空集合应判失败，不能因保存前后都为空而通过。Repeater/Flexible Content 的 `acfcloneindex` 和 disabled 模板控件不是已存行；填写与比较须按实际 field key、父路径、真实行及 layout 定位，避免重复选择器误中未启用的复制模板。切换 Tab 后检查真实控件，不把所有暂时隐藏字段排除，也不用第一个同名节点猜测。纯正文模板按其原生编辑器核对，不强加 ACF 控件。

预览仍显示旧内容时，先比较已存字段、编辑器保存/自动保存状态、实际预览记录/修订及模板读取的内容来源。用真实 HTML/模块选择器核对，不凭空猜选择器，也不只以 H1 或截图生成成功认定新值已显示。保留不一致证据，修正已确认的问题后复验；回归通过与根因确定分别记录。

REST 字段写入与编辑器的修订保存是不同的调用链。API 读回正确后，仍需核对原生授权预览实际读取的 post/revision；一次改动控件再保存使预览恢复，只能证明这次预览可用，不能证明原问题已修复。修订不一致时保留旧 revision 的字段快照，查清当前保存与新 revision 的生成时序后再决定项目修复，不将当前值直接复制到旧历史 revision。

项目确需衔接 REST 与修订保存时，由其业务插件负责：在字段保存后核对完整值及引用快照，让 WordPress 对真实变化生成新 revision，并验证该实际新 ID 的字段。仅改标题时也需带上正确字段；无变化、重复请求及拒绝写入不能额外产生修订。先检查原生 ACF 或 [Gutenberg Datastore](https://www.advancedcustomfields.com/resources/using-the-acf-datastore/) 是否已处理，避免重复。Datastore 改变编辑器保存合同，不为一次 Classic 预览问题自动启用。

此前独立 Classic 实验（WordPress 7.1.2、ACF 6.8.9）验证了限定项目适配的首次填值、仅字段/标题更新、嵌套清空、合法 `0`/`false`、原生保存/预览与旧修订保留。当时没有公共默认适配器。实装 ACF helper 的存在不等于稳定接口承诺；字段保存成功而修订复制失败属于部分完成，须保留已知 ID/任务并修复预览链，不能重建内容或报告全部成功。项目未验收该保存合同前，只报告已持久化的事实。

Starter 2.22.26 的业务插件提供 [限定 REST 修订衔接](../../../../examples/classic-b2b-starter/plugin/includes/acf-rest-revisions.php)：在其 Page/Post/产品/类目/行业/Guide 的原生单条 REST 更新保存字段后，比较完整 ACF 值与 key 引用，让 WordPress 对真实变化生成修订，只复制到该次实际新 ID。首次创建沿用 Core 行为，无改动不强行生成修订；不处理 term/options、附件、autosave 路由、原生 ACF 保存或 Datastore，不改字段公开范围。客户新增或改名的类型可通过 `starter_acf_revision_post_types` 明确扩展其业务插件范围，无需固定字段名或嵌套形状。该衔接使用实装 ACF 的 metadata helper，升级插件时需复核其行为；不是所有 ACF 版本/自定义 REST 控制器的通用保证。

新建独立 WordPress6.9.10/PHP8.3.32/ACF6.8.9 实验已复现旧保存链的字段/修订不一致；候选通过同记录新修订、字段与仅标题更新、嵌套清空、合法0/false、无变化不增修订、旧修订原始 metadata 保留，以及注入修订丢值后的真实HTTP500/同ID对账续办。原生编辑/预览另做实际验收；不能用这些REST/原始数据结果替代页面可编辑性。更新已有项目仅安装代码，不在加载或升级时回填旧修订；已发生的差异在对账后，通过该记录的明确保存生成完整新修订，原任务回执与历史证据保留。

项目保存后 hook 失败要通过真实 REST 响应表达，并回读区分字段保存与修订失败；从 action 返回 `WP_Error` 不会自动改变 HTTP 结果。可按实际权限/路由使用 [rest_request_after_callbacks](https://developer.wordpress.org/reference/hooks/rest_request_after_callbacks/) filter。独立受控实验确实出现 HTTP500 同时字段已保存，不能据错误认定零写入或删除任务重传；沿[私有 HTTP 失败与部分完成合同](content-maintenance.md#http-failures-and-partial-completion)对账。该实验不证明自然网络/并发故障根因；Starter 的限定衔接也不自动修复所有项目或回填历史修订。

原生 Preview 可能实际提交编辑表单；按真实请求核对，未改控件不等于没有字段写入。上述 Classic 实验中，预览提交会补空字段/引用及调整 false 的原始存储表示，业务值与渲染仍正确。分别核对业务值、接口格式和原始修订快照；格式差异本身不等于内容丢失，不据此重传字段或循环生成修订。修订复制绑定当次保存后的实际快照；原生预览后若合同仍不一致，保留差异，查实际保存顺序再决定项目处理，不把实验中的额外恢复动作变成所有客户必做步骤。

## Choose PRO fields by editing task

| Feature | Appropriate Starter use | Acceptance check |
| --- | --- | --- |
| [Gallery](https://www.advancedcustomfields.com/resources/gallery/) | Multi-angle product photographs with a featured image fallback | Save images in admin; verify IDs/alt text, thumbnail switch and full-size URL on desktop/mobile. |
| [Repeater](https://www.advancedcustomfields.com/resources/repeater/) | Bounded lists of specifications, quick facts and FAQ rows | Save multiple rows, edit and reorder them, read back through `get_field()` and inspect rendered HTML. |
| [Flexible Content](https://www.advancedcustomfields.com/resources/flexible-content/) | A small curated set of optional modules when page types genuinely differ | Define allowed layouts and required subfields; verify each layout's server render and empty state. Do not turn it into an unconstrained page builder. |
| [Clone](https://www.advancedcustomfields.com/resources/clone/) | Reuse a shared field group across page types | Decide group/seamless display and name prefix before data migration; save the parent field and verify the actual returned shape. |
| [Options Pages](https://www.advancedcustomfields.com/resources/acf_add_options_page/) | Truly sitewide settings that belong in one admin location | Verify capability, single source of truth, save/readback and front-end rendering. Current Starter keeps global business copy in its private Business Profile post; move it only for a specific usability reason. |
| [ACF Blocks](https://www.advancedcustomfields.com/resources/blocks/) | Approved editable blocks when the customer uses the native block editor | Register with `block.json`, define a server render template, save in the editor and verify the resulting HTML. The Classic Starter's PHP page templates remain the default. |

For first-time programmatic values use the field key per [ACF's `update_field()` guidance](https://www.advancedcustomfields.com/resources/update_field/). The local probe uses field keys and confirms one representative path for each row; client delivery still needs real wp-admin edit, save and readback for the fields used on that site. Media must be imported before the seed writes attachment IDs. A repeat seed overwrites backend content, so require `--replace-content` after the first import.

## Field storage and imports

Keep CPT/taxonomy/field definitions in the business plugin and values in WordPress. Resolve actual field names/keys and installed capabilities before writing; do not create unused definitions to satisfy a marker. Media values use destination attachment IDs after import. When the edited object is a taxonomy term, use its qualified ACF object context (`<taxonomy>_<id>`); a term acceptance count declares `kind: "term"`. A Taxonomy selection on a post uses the destination term IDs/value shape required by that field, not that term-owned object context.

Saved values have three states: never saved (legacy fallback may apply), saved nonempty, and explicitly saved empty (must stay empty). Respect valid numeric `0`; preserve unrelated/hidden template values. Group and Clone prefix changes affect storage identity and require a reviewed migration. Plain raw `<` in copy may be consumed as an HTML tag; use intended escaped text and inspect saved/rendered output.

Judge clears by the field's actual contract and content owner. Clearing a Gallery does not clear its independent featured image; clearing a manual related-product selection may select automatic recommendations when the field explicitly defines that behavior. Verify the stored empty selection and the rendered source separately rather than treating every remaining image/card as a revived old value.

When preserving reused media, include attachment parent, file and relevant metadata in the affected-record snapshot/readback. Native WordPress/ACF media operations may associate a previously unattached file with the new post. Check related records as well as the filled post; correct an unintended association through native APIs within the authorized scope and report legitimate modification-time changes, rather than rewriting timestamps to make a preservation receipt appear identical.

### 关联字段的实际保存合同

先查实际字段类型、目标对象类型及保存设置，不能把任意整数字段当成关联 ID。[ACF 双向关联](https://www.advancedcustomfields.com/resources/bidirectional-relationships/)只同步配置的目标字段；不会自动配置反方向，也不连锁传播。目标字段的位置及单值/数量限制有官方边界，不能仅凭编辑器可以选择就保证完整关系成立。

本次变更涉及的对象包括源记录、仍选中的目标和被移除的旧目标。写前声明这些预期变化并确认权限；写后核对源字段的完整值/顺序，以及目标字段的完整反向列表。增加或移除当前源 ID 时，其他来源的关系必须保留。清空选择是解除当前关系，不是删除目标记录或附件。原任务重复返回成功后，仍需按该关系合同读回受影响对象，不能只查看源页面。

[Taxonomy 的 Save Terms 和 Load Terms](https://www.advancedcustomfields.com/resources/taxonomy/)是独立设置。启用 Save Terms 的字段同时核对 ACF 值与 WordPress 分类关系；Load Terms 开启时还要确认读回来自哪一层。无效、错 taxonomy 或已失效的 term 须按目的站实际对象验证。通用 helper 不支持这些原生关系参数时，使用有范围且已验证的项目路径，保持原有严格读回；保存后的额外变化不是放宽校验的理由。

单值或列表的清空按实装字段/API合同选择，不能猜 `null`、`0`、空串、`[]` 等价。原生保存可能规范化空值，分别核对业务值、存储投影和实际渲染来源；部分完成仍沿[原任务对账](content-maintenance.md#http-failures-and-partial-completion)，不要重建内容。

公开消费与后台存储分开核对。项目只允许推荐已发布、未受密码保护的目标时，按实际类型、ID和当前状态筛选前台列表、菜单及匿名API；目标转草稿、私密或失效后同样要生效。公开过滤不写回删除原关联，不代替管理端的权限和完整值读回，也不自动启用双向关系。

[ACF REST接口](https://www.advancedcustomfields.com/resources/wp-rest-api-integration/)的字段值格式化与关联链接是两条输出路径：仅过滤 `acf` 值不能据此认为 `_links` 同样受限。需要时由项目插件按实际字段key连接 `acf/rest/format_value_for_rest` 和 `acf/rest/get_field_links`，核对实装签名；保持合法编辑者的授权读写，不全局禁用无关字段或链接。验收匿名light/standard响应的值与链接；使用 `_embed` 的消费者另查嵌入结果。在独立ACF6.8.9项目中，两种格式的关联值/链接、失效目标和前台上下文已通过限定测试；这不证明所有字段类型、身份或嵌入场景均通过。

### Starter seed values and portable media

Explicit Starter product imports pass every supplied registered `products[].acf` field through the canonical field-key importer, including services, nested attribute/packaging tables, lead times, documents and `product_show_factory: false`. Unknown field names fail instead of being silently ignored. Legacy `quick_specs`, `spec_table` and `product_faq` normalize to the structured fields only when the corresponding canonical value is absent; an explicit empty canonical list wins.

For `terms[].acf.category_content_sections` and `industries[].acf.industry_modules`, rows accept `image_key`, `video_key` and `video_poster_key`. Product document rows accept `badge_key` and `document_key`; product `gallery_keys` preserves declared order. These source filename-stem keys resolve through each destination's own media map before the original ACF field keys are written. Empty keys clear the selected media; missing nonempty keys fail. Omitted gallery/related fields are not automatically cleared. Preserve numeric IDs only within the same destination; do not copy local attachment or relationship IDs into the remote payload. Home/About media declarations keep their documented formats.

Verify an actual first import, representative nested rows/media and false switches, then an explicit clear/reimport and save/readback. A complete importer receipt alone does not prove supplied fields were stored or rendered. Existing client projects own their seed script; updating the public Starter does not replace that file automatically. Review the seed diff, preserve client extensions and retest the used fields before publishing.

Explicit public contact imports use `global_options`; the previous `theme_mods.contact_*` input is accepted and written to the Profile only. A canonical value, including `""`, wins over legacy input. Omitted contacts are left alone. Home/Blog bindings change only when their corresponding Pages are supplied; a partial import is still an explicit import, with navigation behavior selected separately. Daily code `update` never seeds these values. Do not use a seed run as a substitute for scoped maintenance on an existing customer site.

## Load the responsible workflow only when needed

- Definitions/extensions and record imports: [model extension](model-extension.md) and [pages/posts](pages-posts.md).
- Template/field co-design, component rendering and PHP ownership: [Design page-template contract](../../MJ-WP-builder-design/references/page-template-acf.md).
- Form definitions, inquiry storage and notifications: [forms](forms.md); sender/SMTP credentials: [Setup email](../../MJ-WP-builder-setup/references/email-setup.md).
- Plugin/source initialization: [Setup plugin contract](../../MJ-WP-builder-setup/references/plugins.md).
- Code deployment and recovery: [Delivery](../../MJ-WP-builder-delivery/SKILL.md); SEO: [SEO acceptance](../../MJ-WP-builder-delivery/references/seo-acceptance.md); backups: [backup/rollback](../../MJ-WP-builder-delivery/references/backup-rollback.md).

This reference owns field/editor/storage behavior and does not carry a second deployment, SMTP or SEO procedure.

## 模板选择边界

Page/CPT 的整页模板使用 WordPress 原生 Template 选择和 `_wp_page_template`；不要用 ACF 再创建同用途的模板选择器。ACF 负责页面内容及编辑分组。旧产品布局迁移规则见 [页面模板规范](../../MJ-WP-builder-design/references/page-template-acf.md)。

## 多模板字段组

不同 PHP 模板可各自绑定完全不同的 ACF 字段组，使用原生 Location Rules；具体 Page/CPT/default 条件和 taxonomy 边界见 Design 的[模板字段组合同](../../MJ-WP-builder-design/references/page-template-acf.md#模板切换与后台字段组)。默认每套模板绑定自己的完整内容编辑区，共有字段在底层复用，不强制拼接多个可见面板；原生Clone引用须核对存储name/key保持。切换隐藏的字段不做清空写入。保存重开后切回原模板验证值保留，不能只检查前台模块减少。

## CMS auditing and imports

`cms-audit` and `audit-fields` share the installed WordPress/ACF inventory, including explicitly declared private models. Use ACF's resolved field-group locations for each record, rather than treating a post-type match as sufficient for every template. Count declarations do not require public/REST access or fixed title/revisions support; model features depend on actual content ownership. ACF REST exposure is a field-group/API decision, not a requirement for every admin control. Simple controls can be self-explanatory without instructions; tabs/messages do not own stored content.

Keep blocking findings (missing declared models, invalid fields/assigned templates, unavailable field types and unmapped values with actual ACF ownership) separate from review notes (unconfirmed metadata owners, registered values outside the current editor, optional model labels, inactive groups and missing help text). Native/plugin metadata without an ACF definition is not proof of an orphan; inspect its owner. An explicit empty named-template inventory is valid. Review notes remain visible and do not prove editability, frontend fallback or historical migration correctness. Legacy payloads missing ownership evidence retain their previous strict findings. Never erase historical content or add unused fields solely to pass an audit.

In static-homepage mode, `cms-audit` checks the assigned home Page and any configured posts Page exist, are published and are distinct. A native posts Page is optional; a customer may have no blog or render its article list through a custom template. Do not create a Blog just to satisfy an audit. Validate promised article-list routes separately. Dormant Page IDs in latest-posts mode are not active assignments. See WordPress [static homepage setup](https://wordpress.org/documentation/article/create-a-static-front-page/) and [Reading settings](https://wordpress.org/documentation/article/settings-reading-screen/).

A scoped native writer must validate applicable fields, types, choices, row limits and destination references before saving, including the site's business constraints. For example, the current rich category contract permits one page per classification, including drafts. A `WP_Error` from `get_term()` is not a valid term. A direct [`update_field()`](https://www.advancedcustomfields.com/resources/update_field/) save does not run the same pipeline as the native form's [`acf/validate_value`](https://www.advancedcustomfields.com/resources/acf-validate_value/) checks; inspect the actual adapter and hooks. An unchanged value can make `update_field()` return false, so verify persisted values rather than treating that return alone as a failed write.

REST is a third validation path: the bundled ACF REST adapter invokes WordPress schema validation and `acf/validate_rest_value/type=…`, then saves through `acf_update_value`; it does not automatically run the native form's `acf/validate_value` rules. Calling the native validator function is not proof the editor blocks a save. The installed ACF post form allows drafts to save without that validation. Test draft saving and published-record validation separately.

Keep a project's shared business check in its owned plugin and connect it deliberately to the used native and REST paths. If an integrity rule must also reject invalid drafts, enforce it on the server before that editor processes the save; verify the actual record, capability, nonce and applicable field keys. A local project test verified rejected native drafts, rejected published edits and rejected REST edits, with valid writes accepted and affected inventory preserved. This is evidence for that scoped adapter, not a generic handler for all editors or nested fields. Conditional visibility is not write authorization.

For shared native/REST business checks, test a valid optional-field clear as well as valid and invalid selections. A native control may submit an empty string where REST exposes null or an array. Use the installed field's type, required/empty settings and observed input; preserve the used path's object scope, capability and nonce checks. Do not broadly allow blank/zero values or bypass permissions to unblock clearing.

Term group auditing uses the installed ACF taxonomy editor's location context (`taxonomy`); a term's storage identity is separate from that screen. Supplying a post ID while matching term groups can both hide valid taxonomy fields and activate unrelated post rules. Keep matching with ACF itself, retain hidden saved values for review, and compare the audit with the real editor before changing definitions or content.

The current CMS inventory resolves actual record groups but is an audit view, not a complete native-writer schema: choices, all constraints and custom hook semantics still require installed definitions/interfaces. A third-party composite field may inherit a generic string/null REST schema while its native editor stores an object. Confirm schema, conversion and validation against that type before uploading; an incompatible API contract calls for a verified project adapter, not guessed strings or raw meta. See [record-specific REST maintenance](content-model.md#实际记录与新建上下文) and [affected relationship objects](content-model.md#关联字段与受影响对象).

When a custom type supplies a complete [ACF REST integration](https://www.advancedcustomfields.com/resources/integrating-custom-field-types/), reuse its discovered schema and conversion rather than adding its business field names to the generic uploader. An isolated composite-type test verified dynamic object input, preserved numeric `0`/boolean `false`, shape rejection before POST, server business-rule rejection, and native save/reopen/preview. Other custom types and nested combinations still require their own contract checks.

Compare Repeater/Clone readback using the installed field definitions and the chosen format. Unformatted `get_field(..., false)` rows can contain child field keys rather than the names used in the input or formatted output. Resolve those identities recursively for comparison, retain the raw response and report unexpected keys. A comparison/normalization failure after a saved write is not proof that creation failed: reconcile the known record ID and stored values before deciding whether any further write is needed.

Clone 的有效字段定义、后台保存与 REST schema 分开核对。独立试验（ACF 6.8.9）中，重复名称的两个控件不能保留独立值；带前缀的嵌套 Clone 在原生编辑器可保留两值，但按其实际 REST schema 上传后读回不一致，严格校验正确拒绝。遇到这种接口缺口，保留 responded 任务和实际值，对账后按需要改用经验证的项目原生路径；不猜子键、写 raw meta 或放宽读回。字段身份冲突及引用循环回到 Design 的[完整编辑区与复用合同](../../MJ-WP-builder-design/references/page-template-acf.md#模板切换与后台字段组)处理，不给通用上传器加入示例字段名或固定嵌套层数。

Seamless Clone expands field keys for the editor. Those expanded keys may not resolve through `acf_get_field()` when imported; do not use them as database keys or assume `update_field()` will resolve them. REST can return complete rows while the template’s `get_field()` resolves only a row count from a saved expanded reference; inspect the actual stored reference and registered definition when API readback and rendering disagree. Starter seed selects registered storage definitions whose names match, then writes through their original field keys; unknown imports fail explicitly. Test real Repeater save/readback and the template’s formatted value, not only the REST response. Prefer the verified native field-key adapter for an incompatible REST path; one failed Clone configuration does not justify removing Clone globally. Existing orphan duplicates need a reviewed, recoverable data correction; prefer the current editor's canonical values. Retain the original database backup and reviewed correction receipt rather than overwriting newer edits or introducing another live history model just for cleanup.
