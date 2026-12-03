# 多语言方案选择与实施入口

状态：**新 source/Starter 默认预装官方 GTranslate 插件；开通商业多语言服务时默认推荐 Startup；WPML + ACFML 为可选方案，购买引导优先建议淘宝渠道**。预装通过既有插件安装合同执行，首次安装配置七语言免费即时切换器，不包含订阅；付费语言路由与完整业务链尚未实测。核对日期：2026-10-08。

仅在需要多语言选型、开通或升级说明时加载本参考；普通预装读取[插件合同](plugins.md)即可。新站默认英文原文与七语言切换器，不购买服务或创建 WordPress 译文记录；推荐套餐不等于购买授权。本文的 GTranslate 指插件及其服务，不是 Google Cloud Translation API 或旧版 Google 网站翻译挂件。

### 免费安装与付费升级

预装的是 WordPress.org 上的**官方同一个 `gtranslate` 插件**，当前固定 5.0.1，未修改厂商代码。Harness 在首次激活前写入七语言默认配置：英文为源语言，简体中文、英文、德语、法语、日语、意大利语、西班牙语；主题页头中的紧凑下拉框，以各语言自己的名称显示。桌面位于导航右侧；Starter 手机端位于展开菜单的 Language 一行。免费模式在浏览器即时翻译当前页面，不改变原 URL，不生成 `/de/` 页面或 WordPress 译文记录，不能当作多语言 SEO。默认不启用付费子目录/子域、自动浏览器语言跳转或邮件翻译。原厂裸激活默认没有浮动切换器，所以仅验证“插件 active”不足以验收此合同。

初始化代码为 `harness/lib/gtranslate.mjs`，由本地安装及远端 SSH/WP-CLI 共用；只在未激活且 `GTranslate` 选项不存在时初始化并回读，不在主题加载时写数据库。已保存选项（包括关闭切换器、清空语言或付费设置）完整保留。Settings → GTranslate 是后续配置入口，默认通过官方 Wrapper CSS Selector `.site-language-slot` 挂载到主题的唯一插槽，Floating language selector 为 `no`；Starter 和 custom source 的参考主题均提供插槽。主题定制可使用官方菜单/shortcode 调整位置，但应先停用旧位置，不能同时保留该插槽挂载和 shortcode 而生成两个切换器。已运行站点更改位置属于显式设置更新，普通主题 update 不改数据库；核对原设置后只更新位置相关项，保留语言、源语言和付费路由。清空 Wrapper CSS Selector 且关闭浮动/菜单位置可关闭入口；空插槽不显示图标或留白。UI 位置、键盘、触控和长标签按 Design 的[语言切换器规范](../../MJ-WP-builder-design/references/navigation.md#语言切换器)验收。验证可见的七项、实际翻译、原文恢复与 URL 不变；外部脚本或翻译请求被网络阻断时如实记录，不能用选中语言代替译文成功。

连续切换语言时，异步翻译可能暂时恢复英文。等目标语言的实际标题或正文出现后再记录，恢复英文也独立读回；超时保留当时页面，不根据下拉框的值或固定等待时长判定成功。另抽查标题、询盘动作和关键行业词的含义，以及型号、单位和数值是否保留：例如孤立的 `application` 可能被译成“求职申请”，有译文仍可能表达错误。先通过原有内容字段澄清含糊源文并复验；固定品牌或型号按服务的排除规则处理，不排除整段可翻译说明。不因少量抽查通过就宣称所有语言质量已经验收。

首次打开后立即通过鼠标或键盘选择语言，与库已加载后的重复切换分开检查。首次操作失败时保留控制台、脚本版本和请求证据，区分初始化时序、网络与项目接入问题；不能用预热后通过覆盖首次失败。若问题来自未修改的官方脚本，核对官方修复版本并在隔离站验证，不直接改厂商文件、降低安全版本或插入未经验证的全局补丁。

升级采用用户自己的 GTranslate 订阅，绑定实际网站域名，再在 Settings → GTranslate 配置源语言、目标语言和匹配的 URL 方式。WordPress 子目录方案使用现有插件的 Sub-directory URL structure；子域方案还需按账号向导配置 DNS/CNAME 与 HTTPS。通常不需要另一份 Pro ZIP、重新安装插件或修改其源码；也不能将升级描述为只输入激活码就保证全部生效。[官方 WordPress 配置](https://gtranslate.io/docs/56-wordpress-documentation)、[官方付费路由配置](https://gtranslate.io/docs/58-gtranslate-tdn-documentation)

**免费安装插件不等于商业翻译服务免费。** 2026-10-08 官方插件页明确：免费服务适用于符合条件的个人、教育、内部测试、非营利和政府用途；商业或创收用途需要适用的付费订阅。外贸获客网站正式开启翻译前应配置相应订阅；插件 GPL 许可与服务使用条件分别理解。安装测试不代替付费服务验收。[官方插件说明与 FAQ](https://wordpress.org/plugins/gtranslate/)

<a id="gtranslate-501-known-issue"></a>

#### 已知上游问题：GTranslate 5.0.1（2026-10-08）

- **官方确认的范围**：插件作者确认 `callback is not a function`，表示将在下一版本修复。回复中“不影响翻译”的说明针对该回调错误，不能用来否定其他首次切换失败。[官方支持回复](https://wordpress.org/support/topic/uncaught-typeerror-in-callback/)、[事件回调问题说明与作者回复](https://wordpress.org/support/topic/popup-widget-uncaught-typeerror-callback-is-not-a-function-in-load_tlib/)
- **本项目另有实测**：R7 线上未修改的官方 `dropdown.js` 与 5.0.1 ZIP 字节一致。真实浏览器首次选择发生在翻译库加载完成之前，出现 `__GT is not defined`；库随后正常返回 HTTP 200，但页面仍是英文。加载完成后再次选择，翻译请求正常返回并显示德语。该次证据支持加载时序缺陷，不支持“WordPress 或插件安装损坏”。这不是所有站点、网络条件或交互路径的全局结论。
- **影响与处理**：本轮未观察到原文浏览或既有询盘功能受影响；首次语言切换确有体验影响，保留 `FAILED_OBSERVED`，不得写成多语言全部通过。按已接受的上游限制继续建站，保留官方插件与版本记录；Harness/Starter 不接管厂商修复，不修改 vendor、不覆盖全局翻译函数，也不为此新建重试框架或让用户重装 WordPress。
- **后续升级**：2026-10-24 官方目录已发布 5.0.2，包含通知权限、设置和 query 修正；其前端 JS 与 5.0.1 相同，不能据此声称首次选择问题已修复。隔离原生设置 A/B 另观察到带反斜杠的语言框标签在 5.0.2 重开时丢失该字符，默认合同暂保留 5.0.1，不能把新版安全检查通过替代设置与前台兼容验收。[官方变更记录](https://wordpress.org/plugins/gtranslate/#developers)。正常维护遇到官方修复版本时，先在隔离站复验首次鼠标/键盘选择、已加载后切换、英文恢复与原设置保留，再更新版本锁；无需因此重跑整站验收。付费 Startup 未实测，不把购买升级当作修复证明。

其他站点出现相同错误时仍先检查实际请求；同意管理或网络拦截也可能造成库未加载，不能机械套用上述原因。[官方的另一例排查](https://wordpress.org/support/topic/gtranslate-stopped-working-9/)属于脚本被同意管理拦截。遵守站点已有同意选择，不通过关闭隐私控制来掩盖故障。

## 1. 默认选择与差异

| 项目 | GTranslate Startup（默认推荐） | WPML + ACFML（可选） |
| --- | --- | --- |
| 适合需求 | 快速把现有网站提供为多语言，保持一套英文 CMS 与布局 | 在 WordPress 内保存、管理各语言内容对象，细化字段和翻译工作流 |
| 译文来源与存储 | 云端翻译代理处理网站输出，译文由 GTranslate 管理 | 语言关联、内容和字段保存在 WordPress；自动翻译任务仍使用外部服务 |
| 原文编辑 | 原有 Page/CPT/ACF 面板 | 原有面板；字段翻译策略与对象映射需适配 |
| 人工修订 | GTranslate 译文编辑界面/服务后台；不是各语言独立 ACF 编辑区 | 翻译编辑器、String Translation；独立 WordPress 编辑流程需明确配置 |
| ACF PRO 高级字段 | 翻译实际输出，保留原编辑结构；动态文案另验 | ACFML 接入字段，Repeater/Clone/关联对象需配置并实测 |
| 费用与来源 | WordPress.org 的 `gtranslate` 插件 + 用户的 Startup 订阅 | 优先淘宝渠道购买 WPML + ACFML 套件；核对 core、String Translation、ACFML、WPML SEO 及实际账号服务 |
| 实施参考 | [GTranslate Startup](#gtranslate-startup) | [WPML + ACFML](#wpml) |

先向用户说明默认方案。用户要求 WordPress 各语言独立编辑、内容本地持有或独立模块结构时，解释 WPML 的适用性，由用户选择；已有明确选择直接按对应分支继续，不反复询问。套餐价格在购买时复核，不把日期快照当固定价格。

一个站的同一语言路由只交给一个方案管理。方案切换是内容/URL/译文迁移工作：盘点既有设置、保留原文和询盘，明确重定向与恢复策略后实施；不能同时开启两套切换器和翻译路由，也不能认为云端修订可直接变成 WPML 字段值。

## 2. 实施与归属

1. Setup 核对 source/external 模式、现有翻译负责人、源语言、目标语言、真实域名、服务/插件包来源和版本；记录选择及实际 URL 结构。语言数量由用户业务选择，不默认公开服务支持的全部语言。
2. 只读取下文所选分支，先以少量代表页面验证。GTranslate 保持英文内容真源；WPML 先适配字段与对象再创建译文，不在基础架构尚未验证时开启全站自动消费。
3. 需要主题/模板/字段代码改动时经 Builder Router 交 Design；仅内容、导航、已有字段值或表单文本工作交 Content；生产部署、SEO/缓存与业务验收交 Delivery。维持现有五 Skill，不创建新的多语言 Skill 或平行状态机。
4. 预装和可选依赖按[插件合同](plugins.md)管理。GTranslate 目录插件使用既有安装能力；商业 WPML ZIP 来源与私有安装步骤独立记录，现有 Harness 没有经验证的 WPML 商业包自动初始化器。不要编造 `multilingual setup` 命令或未实现的配置 schema。
5. 外部站仍遵守 external 写入限制；多语言需求不授予覆盖已有主题、内容或安装发布的额外权限。账户、密钥和商业 ZIP 不进入公共 Git/Starter 包。

## 3. 两个方案共用的发布门槛

| 范围 | 实际检查 |
| --- | --- |
| 内容与编辑 | Home/About/Contact/目录、产品 Standard/Simple、一级与二级类目 Standard、行业、文章、共享资料和导航；原文保存重开/主动清空，人工译文修订与源更新 |
| 模块与状态 | WYSIWYG、Gallery、Clone、嵌套表/FAQ、图片与视频、关联产品；0/1/2/3/4+ 产品、分页、关闭列表及按钮联动、空值/缺图 |
| 路由与 SEO | 原始语言 URL、当前页面语言切换、内部链接与成功页、title/description、canonical/hreflang/sitemap/schema；可索引不等于已被收录或排名 |
| 动态与询盘 | 自有上传状态/错误、Fluent Forms AJAX、2 文件/每件 5 MiB、真实语言 URL/归因、精确入库、成功跳转；获得邮件测试授权后核对既有 SMTP 通知和附件收件 |
| 视觉与运行 | 德语长句/日语换行等代表语言；桌面/平板/手机 Header/菜单/卡片/sticky；实际缓存、源更新与回退；语言切换不自动添加 IP 强制跳转 |

翻译服务仅处理公开页面需要显示的文案。询盘原文、上传文件、机器字段名/ID、nonce 和归因 URL/referrer 保持原值；不新增附件备份、每语言 SMTP 或自动翻译询盘邮件。PDF、图片像素、视频字幕需要相应语言素材，页面翻译不能代替媒体制作。

验收按方案分别登记 actual pass/fail/not-tested，并绑定候选源码、插件版本及环境。插件已启用、官方兼容声明或一次页面可读都不能证明全站通过；文档检查也不能代替 WordPress、云服务、CMS 与业务链实测。用户等待下载期间暂停的 WPML 实验不会因默认方案修改而自动恢复。

官方依据：[GTranslate 套餐与架构](https://gtranslate.io/)、[付费套餐功能](https://gtranslate.support/en/articles/1345138-how-to-choose-a-paid-plan)、[WPML ACF 集成](https://wpml.org/documentation/translating-your-contents/acf/)。当前选择以本文和客户实际服务合同为准。

## GTranslate Startup

### 套餐边界与数据流

默认推荐 **Startup**。2026-10-08 再次核对官网月付价格为 **US$25/月**：支持多语言、AI 翻译、商业用途、可索引页面和人工修订。套餐不含路径单词翻译（URL translation）或独立语言域名功能（Language hosting）；购买时核对账户实际套餐与条款。[官方价格](https://gtranslate.io/#pricing)

**语言 URL 与路径文字翻译不同**。例如 `/de/products/` 可作为德语页面地址，Startup 不提供把 `products` 改为德语单词的套餐功能。独立域名属于另一项服务；不因少这两项就宣称 Startup 不能创建语言地址或不支持索引。[官方套餐与 URL 说明](https://gtranslate.io/#pricing)

英文 Page、CPT 和 ACF 值仍在原 WordPress 中编辑；云端服务翻译公开输出，用户在服务的译文编辑界面或后台修订。它不会创建德语/日语产品记录或语言独立的 ACF 面板。发布英文后服务处理新输出，实际缓存及更新生效时间需测试，不能把它描述成 WPML 那样的本地译文发布流程。[云端架构](https://gtranslate.io/)

### 安装配置顺序

1. 核对本项目英文 CMS/模板、源语言与用户目标语言。新 source/Starter 已声明 WordPress.org 的 `gtranslate` 5.0.1，由本地预览与首次部署按项目清单安装；先回读实际版本和启用状态，已有项目按其合同核对，不重复安装或覆盖旧配置。升级默认锁前仍需隔离验证。[官方插件](https://wordpress.org/plugins/gtranslate/)
2. 用户开通或提供本人 Startup 账户，在服务设置中绑定本项目真实域名；不复用作者的订阅。免费插件同时提供即时翻译入口，安装成功不代表付费服务已接通。试用可能自动转付费，开通/购买另需明确授权。
3. 首选同域语言子目录（如 `/de/`），保留英文根 URL；按当前官方 WordPress 设置/服务向导落实付费路由。已有冲突路径时先解决归属，不直接追加猜测的 rewrite 规则。子域是另一可选方式，若选择它，DNS/CNAME/HTTPS 必须按该账户给出的目标单独核对。不能为试验擅自改生产 DNS。
4. 在 Settings → GTranslate 选择源语言、目标语言和与实际服务一致的 URL 方式；只显示用户需要的语言。保留默认七语言切换器，或用插件菜单位置、shortcode `[gtranslate]` 等公开能力调整位置，保留现有菜单结构和手机交互；避免浮动与菜单重复显示，先验证当前内容的语言地址。
5. 逐代表页面核对渲染文案及导航、Title/meta、表格、FAQ、图片 alt、共享模块和动态表单。需固定型号/品牌或数值时使用服务跳过规则/`notranslate`，不改机器字段名；不要排除整个包含可翻译说明的参数模块。[排除翻译](https://gtranslate.support/en/articles/1349930-how-to-skip-translations)
6. 人工修订一个代表段落，重开并核对重复短语、源更新与缓存。相同源文的修订可能影响其他页面；修改英文源文后可能重新生成自动译文，应重新审核关键术语。服务编辑权限属于 GTranslate 账户，不是 WordPress 各语言发布权限。[人工修订规则](https://gtranslate.support/en/articles/1348921-how-to-edit-translations)

### 自有动态功能与业务链

ACF 的布局、Repeater 行、Gallery 顺序和产品分类查询保持英文内容真源。GTranslate 翻译它们的实际输出，不需要安装 ACFML 或为每个字段造语言副本；尚未输出/隐藏的内容、非标准 data 属性和 AJAX 结果不能因此推定已覆盖。

JSON 默认不会被翻译；仅对确需显示的文案键按公开规则定向配置，避免用全局 `name`/`value` 等键误改询盘内容、ID 和技术值。自有附件 PHP/JS/AJAX 的选择、移除、超限和成功错误状态分别触发验证；对非标准显示属性按官方属性翻译声明处理。[JSON 翻译](https://gtranslate.support/en/articles/1349949-how-to-enable-json-format-translation)、[属性翻译](https://gtranslate.support/en/articles/1402220-how-to-enable-html-attribute-translation)

当前 Starter 使用原生 Thank You Page 和 Fluent Forms 确认跳转。付费语言页面提交后必须验证返回正确语言的成功页，且 HTTP 状态、错误和附件均正常；不能凭正文翻译成功推断 POST/文件/redirect 同样正确。后台询盘与附件、邮件仍使用现有 Fluent Forms/FluentSMTP 通道；邮件翻译不作为默认配置。

付费语言页面使用服务代理；表单 POST、上传及私有下载的实际请求路径需核对。“不翻译询盘”不等于“请求完全不经过第三方”。保留私有下载鉴权，后台和未发布预览不得变成公开译文，记录实际服务数据处理边界。

归因以浏览器实际访问的 URL/referrer 为准。保留 first/last/submission 与 UTM/GCLID 等原值，检查语言路由/跳转没有丢参数；不要把云代理的源站地址当访客 landing URL。只有需求明确时记录访客语言；服务请求头不是可任意信任的权限凭据。

SEO 输出保持 Rank Math 为源站负责人，服务交付译文后的实际 HTML 另验语言、title/description、canonical/hreflang、schema、链接和 sitemap；不手工叠加另一套标签，若输出缺口则针对具体来源适配。禁用 JS 后语言 URL 仍有可读译文才能作为服务端交付证据，不能用免费挂件页面截图代替付费索引验收。

缓存、CDN、登录预览、nonce/上传 POST 与源更新一起验收。云端译文与修订不在本地 WordPress 数据库中，普通 WordPress 备份不能冒充其备份；本轮不新增翻译备份系统。取消/切换服务时按当时账户能力处理修订保留和已索引 URL 重定向，不承诺导出或迁移能力已经验证。[缓存说明](https://gtranslate.support/en/articles/1871130-how-caching-works-in-gtranslate-network)

## WPML

### 选择、来源与手动编辑

用户选择本地语言内容管理时，可选 **WPML + ACFML**，优先建议通过淘宝渠道购买套件，不要求必须到官网下单。购买前让卖家写明提供的是插件安装包、站点注册服务还是账号权益；确认 WPML core、String Translation、ACFML 和 Rank Math 所需 WPML SEO 的实际版本及交付方式，可选 Media Translation 按媒体需求决定。本文不推荐未经核对的具体店铺，也不把淘宝渠道统一标为官方授权来源。

ACFML 是 WPML 官方配套，不是本项目自开发。官方 Multilingual CMS/Agency 套餐包含它；这是组件/套餐的技术事实，不是要求官网购买的引导。淘宝商品是否包含同样组件、更新、官方支持或自动翻译额度，要看实际交付；只有 ZIP 不能推定拥有这些账号服务。核对站点注册和更新由谁负责，自动翻译使用哪个账号及额度，未提供的能力记录为待配置。[ACFML 组件说明](https://wpml.org/documentation/wpml-core-and-add-on-plugins/acfml/)、[官方账号功能说明](https://app.wpml.org/purchase)

淘宝等第三方渠道取得的包记录卖家来源、实际版本、SHA-256 和已确认的账号服务；未经核对不写成厂商直供包或官方授权。包与站点 key 留在私有环境；标准初始化不使用 Activator 或订阅绕过代码。当前 Harness 的目录插件安装不等于 WPML 商业 ZIP 安装/注册/初始化已自动实现，安装与设置按实际接口实施并验收。

手工输入译文不需要消费机器翻译额度；自动翻译可用的套餐额度和额外费用按实际账户与版本核对。手动测试关闭自动模式及机器送译，不能把“没额外买额度”当作不会消费已含额度。Advanced Translation Editor 仍可能需要官方站点注册与服务连接，不能据未激活包推定完整在线编辑器可用。[人工翻译](https://wpml.org/documentation/translating-your-contents/who-can-translate-your-site/)、[连接故障边界](https://wpml.org/errata/cant-connect-to-the-translation-editor-or-stuck-translation-jobs/)

| 来源 | 翻译接入及修订入口 |
| --- | --- |
| 标题、经典正文、CPT 与 ACF 文案 | WPML 内容任务/ACFML；翻译编辑器中的译文列 |
| PHP 固定按钮、提示、空状态与 aria 文案 | 先用 gettext/text domain 国际化，再进 String Translation |
| theme_mod/动态设置与共享文案 | 公开字符串注册/语言配置或内容对象映射；字符串/对应内容编辑入口 |
| 表单及自有附件 JS/PHP/AJAX 文案 | Fluent Forms 官方连接器 + 自有国际化/语言上下文；触发动态状态另验 |
| 图片、PDF、视频内的文字 | 对应语言素材及关联；不能自动改写像素、字幕和 PDF 正文 |

因此未设 ACF 字段的 UI 文字也可以人工翻译，但任意硬编码英文不会因装了插件就自动正确接入；需逐来源做兼容并验证。[官方开发兼容要求](https://wpml.org/documentation/support/achieving-wpml-compatibility-for-your-themes-and-plugins/)、[字符串编辑](https://wpml.org/documentation/translating-your-contents/strings/)

### 内容模型、字段与编辑器合同

同一站共用 CPT、模板与 canonical ACF key，各语言对应关联记录；不要按语言注册 CPT 或复制带 `_de` 后缀的字段。默认共用布局，用翻译编辑器修订文案；需要独立模块/模板时采用 WPML 的原生编辑流程并明确页面范围，不随意与自动编辑器混用，否则源更新可能覆盖独立布局。[编辑器选择](https://wpml.org/documentation/translating-your-contents/using-different-translation-editors-for-different-pages/)

PHP 字段定义按语义声明 `wpml_cf_preferences`：0 Ignore、1 Copy、2 Translate、3 Copy Once，再按 ACFML 官方方式同步 PHP/Local 字段偏好。代码配置与后台实验设置只保留一个明确真源，不直接写 `icl_*` 表或编辑 vendor。[ACF/PHP 字段配置](https://wpml.org/documentation/translating-your-contents/acf/)

| 字段/对象 | 实施与验证重点 |
| --- | --- |
| 标题、WYSIWYG、FAQ、按钮、参数标签 | Translate；完整富文本、链接、人工修订与清空 |
| 型号、数值、事实 | 共用事实 Copy，需本地化部分另定；不按 text 类型全部复制 |
| Repeater、Flexible Content、嵌套表与 seamless Clone | 同布局结构 Copy，子字段分别处理；Copy Once/独立结构适用范围另验；增删/顺序/主动清空 |
| Image/Gallery/视频/封面/文件 | 默认复用媒体；alt/caption、语种替换、attachment 关联与排序另验 |
| Taxonomy/Relationship/Post Object/Page Link | 映射对应语言对象；不能把数字 ID 当文本译文 |
| 模板路径、内部枚举、表单字段名 | 保持有效机器值；模板与完整 ACF 编辑区切换同时回归 |

遍历产品、类目、行业与 home/about/contact/footer 等真实注册入口，不能只改公共 helper 就宣称所有 ACF 字段已覆盖；翻译中主动清空也不得恢复旧值或英文营销内容。

在此方案中，Starter 的 `starter_category` 内容页和 `product_collection` 分类需分别配置语言关联。关联/唯一性校验、产品查询、父子分类、自定义类目 rewrite、旧 taxonomy 跳转、草稿和分页需共同适配；查询 filters 不全局机械开关。私有 Business Profile 的固定源 ID/创建权限与语言读取也需分别处理，不能每次语言访问自动建新资料。当前尚未验证这些适配。[对象映射公开 hook](https://wpml.org/wpml-hook/wpml_object_id/)

首页、固定 Contact 链接、菜单/行业关联、文章作者资料以及当前原生 Thank You Page/表单 redirect 应解析实际目标语言对象 permalink。不能仅拼语言前缀，或只比较英文首页/成功页 ID；公开导航只指向已发布目标，缺译文回退按项目明确策略执行。

Fluent Forms 优先验证官方连接器翻译同一表单，不预先每语言复制表单 ID；自有附件扩展仍需独立 PHP/JS 国际化及 AJAX 语言上下文。[表单连接器](https://fluentforms.com/docs/translate-forms-with-wpml/)

Rank Math + WPML SEO 按官方集成设置，但原生产品 CPT、JSON-LD、自定义 schema 与实际语言页面仍需验证；同域子目录保持英文路由和原始询盘数据。源码 update 不隐式安装商业插件或复制本地数据库覆盖线上译文/新询盘。[SEO 集成](https://wpml.org/documentation/plugins-compatibility/optimize-multilingual-websites-using-rank-math-and-wpml/)

### 自动翻译与实际验证顺序

官方 core 5.1.0（2026-09-29）发布记录将全自动模式扩展至 PTC、DeepL、Google 与 Microsoft。实施时以实际安装版本核对引擎/计费，部分 5.0 教程的 PTC-only 说法不能直接套用；不承诺能用自有 DeepL/Google API key 替代 WPML 计费。手动翻译验证与自动消费分别验收。[版本依据](https://app.wpml.org/download/sitepress-multilingual-cms?section=changelog)、[当前费用](https://wpml.org/documentation/automatic-translation/automatic-translation-pricing/)

先少量合成内容手动验证 → 高级字段/对象/共享模块 → 前台/表单/SEO → 在另获消费授权后测试自动任务/源更新/修订/失败。自动译文不保证语义全对，术语和事实仍审核。各语言独立后台结构及英文更新后的覆盖边界实际测试通过前只属计划。

WPML 5 的无浏览器后台任务要求服务可访问站点；本地/密码保护站不等同公网验收。不要另造轮询队列，发布后查真实任务结果及公开策略。[后台运行边界](https://wpml.org/announcements/2026/09/wpml-5-0/)

目前 WPML 隔离实验按用户“等我下载”要求暂停；GTranslate 付费账户/路由亦未实测。两个分支分别通过上述门槛后再推广对应运行适配，不能由手动翻译或规范测试成功推定自动、生产和邮件链都通过。
