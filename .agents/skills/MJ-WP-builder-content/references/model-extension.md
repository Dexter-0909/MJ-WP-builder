# 模型与字段扩展

独立 CPT/taxonomy/字段定义任务由 Content 负责；与新模板、页面一起实施时由 Design 负责贯通。按需读取 ACF 和 Delivery 更新规范，保持同一 owner。字段定义是业务插件代码；图片 ID、参数行、富文本等值是对应记录的内容。用户描述需求，Agent 根据实际文件选择 theme/plugin/code 更新范围。

本流程也适用于已上线 `source` 客户站新增任意内容类型：按该客户的实际需求定义名称、字段、模板和路由，作为客户项目的增量扩展。用户举例的类型用于说明场景，不构成 Starter 默认模型的新增要求。

## 先选择内容对象

分类身份/层级/产品归属使用 taxonomy。需要丰富模块、原生草稿/发布/预览及多套页面模板的类目落地页，默认使用专用 CPT 或已有 Page 并关联分类；轻量聚合归档仍可采用 term 字段。不能仅通过 term 表单 CSS 模拟内容对象的生命周期。与设计一起实施时遵循 Design 的 [页面模板与完整编辑区合同](../../MJ-WP-builder-design/references/page-template-acf.md)及[类目模块](../../MJ-WP-builder-design/modules/wordpress-product-category/SKILL.md)。

迁移明确一分类一个内容页、唯一公开 URL、独立产品查询、旧值备份和幂等行为；已迁移页面主动清空或转草稿时，不能从旧 term 复活内容。新增类型的代码更新、数据迁移、路由刷新和限定 SEO 配置分别执行与验收。

下方先代码、后创建记录的顺序适用于新增模型。改动已有保存值的模型时，先按 Design 的[历史内容过渡合同](../../MJ-WP-builder-design/references/page-template-acf.md#live-redesign-and-saved-content)核对读取者与映射，确定兼容代码/值转换顺序；不能在旧值转换前发布只读新字段的模板。纯新增记录不加载该改版流程。

## 顺序与合同

注册 key 是持久化身份，与项目目录/品牌名称分开。[CPT key](https://developer.wordpress.org/reference/functions/register_post_type/)最多20字符，[taxonomy key](https://developer.wordpress.org/reference/functions/register_taxonomy/)最多32字符，只用小写字母、数字、下划线或连字符。custom `init` 的短名称保留 `<slug>_product`；较长名称为新模型生成稳定的 `p_<10位SHA256>_product`，插件、single模板与验收计数使用同一key。schema/check验证已声明的模型，不扫描任意动态PHP注册表达式，也不自动重命名既有模型；旧非法key需独立迁移记录与路由合同。

1. 明确买家任务、事实来源、独立内容价值、模型名称及已有记录；决定 public、archive、URL、REST、capabilities 和收录策略。内部记录可以私有，不为审计或 SEO 暴露。

   `contentCounts` 只声明数量核对，不要求模型公开、REST 或固定的 title/revisions 支持。`cms-audit` 返回实际特性供业务审阅；未注册的声明模型仍报错。没有具名 Page Template 时空清单合法，已有模板分配仍须指向真实可用模板。元数据按实际 ACF 引用与定义核对：已确认 ACF 的存量值缺定义仍报错；WordPress/插件归属未确认的值保留可见复核提示，不据此补 ACF、删除数据或宣称可编辑。
2. 在受管业务插件注册 CPT/taxonomy 和字段定义。列 field key/name/type、location、返回格式、说明/Tab、空值行为；保留已有 key 和存储关系。改名、删字段、改类型前读取旧值并设计有范围的数据迁移。

   退役 ACF 定义前核对仍在用的读取者：数据库保留原值，不保证 [`get_field()/get_fields()` 的格式化类型、空值或字段集合](https://www.advancedcustomfields.com/resources/get_fields/)不变。确需保持旧读取合同时，保留必要字段定义与返回格式并从不适用编辑区排除，使定义在实际读取上下文可用；或显式迁移、适配读取者。按受影响类型比较代表值及实际消费者；没有读取或保留合同的历史字段不要求永久注册。

3. 主题使用原生 `single-{type}.php` / `archive-{type}.php` 或可选模板。可选模板须有 `Template Name` 和正确的 `Template Post Type`；调用 `the_content()` 或声明 `Template Content Source: ACF`。Core 模板选择及 `_wp_page_template` 是唯一整页模板入口。
4. 本地验证注册、权限、REST、模板、后台字段及代表内容，声明项目 SEO 类型并规划新路由。线上先用 Delivery `update --scope plugin|code` 上传代码；plugin/code 会刷新路由。此次 `livePages` 只包含已有的有效回归路由，以及仅靠新代码即可访问的路由；尚未创建线上记录的新详情 URL 留在规划中，否则更新会因 404 失败并尝试恢复代码。不得用全站 seed 或 setup 代替增量任务。
5. 初始 Rank Math 已配置时执行 `configure-seo --post-type <type> [--taxonomy <taxonomy>]`：要求类型在项目 SEO 合同中且线上已注册，保存回读，只更新该类型 meta box/robots/schema/sitemap 和 known post types，不重置其他类型或全局设置。独立收录策略仍须验证实际 robots 和 sitemap，不能从命令成功推断。私有类型声明 sitemap false；收录为 noindex 的类型可按业务决定 sitemap。
6. 以稳定 slug 创建/填写代表内容；复用已安装模板只需内容操作，新模板先上传再分配。原生默认用 `template assign <slug> --template default --post-type <type>`。本地内容/媒体使用目标站 ID 映射增量迁移，线上已有编辑值须先核对。记录发布后再把新详情 URL、预期内容数量加入项目验收合同，执行新旧路由验证；草稿按原生授权预览检查，不作为匿名公开页面。必要导航单独新增，保留旧项。
7. 打开实际后台编辑、保存并重开，检查 ACF location、Core 模板选择、SEO 编辑入口；检查单条/归档路由、REST/匿名权限、桌面/手机、服务端内容及代表旧类型。代码、字段值、SEO 和页面验收分别记录。

## 修改既有 ACF 值

读取目标记录和真实字段定义 → 保存目标字段 → 清缓存并回读 → 后台重开 → 前台验证。新增值按 [ACF 官方 update_field 合同](https://www.advancedcustomfields.com/resources/update_field/)使用 field key；Gallery 写已导入的 attachment IDs，Repeater 写符合 sub-field 定义的行数组，WYSIWYG 写审阅过的 HTML。用明确 WP-CLI `eval-file` 和 JSON 输入复用 `update_field()/get_field()`，不把 `edit-page` 或 `post push` 当 Gallery/Repeater 的更新入口。内容值修改不触发代码更新。

旧值只在新字段尚未保存时回退；保存空图库、空参数或空富文本后必须仍为空，不能用 empty 判断恢复旧内容。复制 fixture/合成内容仅用于测试，不作为企业事实。

## 恢复与范围

代码失败按 update 的所选目录文件恢复；数据迁移不会随文件恢复撤销。内容/SEO 步骤记录本次旧值和记录归属，失败只针对可确认的字段/选项恢复；不明确时保留备份并报告已完成/失败部分，不自动整库回退。新增依赖需显式 Setup 任务；external 不允许普通源码更新，只按已接管能力精确操作。
