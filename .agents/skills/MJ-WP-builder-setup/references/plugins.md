# 新站插件基线与初始化

适用于本方案的新建 B2B 询盘站。不兼容旧插件，不迁移历史插件数据。插件能力与环境服务分开，避免同一能力安装多个插件。

## 必装基线

历史 Block Starter 的机器清单为随包 [plugin-profile.json](../../MJ-WP-builder/assets/plugin-profile.json)，仓库来源为 `config/wordpress-plugins.json` 的 `required`。当前 Classic Starter 与自定义 source 项目以 `project.json.requiredPlugins`、`pluginVersions` 和 `acfPro` 为安装合同。新项目的 WordPress.org 版本锁来自该清单的 `classicStarter.wordpressOrgVersions`，随项目复制；ACF PRO 使用项目配置中的固定 ZIP、版本与 SHA-256。旧项目没有版本锁时仍按原合同安装，升级前应补齐并核对实际版本。不能把旧 Block Starter 的 `required` 版本当作当前 Classic Starter 版本。

| 插件 | 职责 | 必须完成的配置/检查 |
| --- | --- | --- |
| ACF PRO 用户指定默认包 | 结构化字段、Gallery/Repeater、后台编辑 | 新站默认安装该包，不要求用户另行输入激活码；业务字段在真实 WordPress 中保存并读回，前台正确 |
| Fluent Forms Free | 询盘字段、验证、记录与通知 | 创建本项目表单；必填/成功提示/通知收件人；绑定表单 ID；校验产品上下文；实际提交、入库与邮件收件 |
| FluentSMTP Free | 企业邮箱发件、发送日志和故障排查 | 随 Fluent Forms 预装；`email-setup` 连接 Hostinger 企业邮箱，核对日志、表单通知和真实收件 |
| Rank Math Free | 唯一 SEO 输出负责人 | 账户连接可跳过；CPT/分类、索引、sitemap、schema 按[SEO 验收](../../MJ-WP-builder-delivery/references/seo-acceptance.md)配置；实际 HTML 唯一输出 |
| LiteSpeed Cache（官方） | 页面缓存、浏览器缓存与资源优化 | 新 source/Starter 固定安装启用 `litespeed-cache` 7.9.2；首次默认与主机条件按[分层配置](#litespeed-cache)执行；保留已有设置，实际缓存/优化与业务功能分别验收 |
| Classic Editor | 博客及普通长文章正文 | 安装启用；固定布局页按 ACF 编辑规范，不强行显示原生正文 |
| Site Kit by Google | Google Search Console / Analytics 接入入口 | 新 source/Starter 默认安装启用；客户本人授权 Google 账户并选择资产。未连接时仅验收插件版本与状态，不记为已接入统计或已完成询盘转化追踪 |
| Tidio（官方免费安装插件） | 全站即时聊天与 Tidio Inbox 接待 | 新 source/Starter 默认安装启用 `tidio-live-chat`；按[账号接入](#tidio-live-chat)引导注册/登录并选择自己的 Project，随后配置电脑/手机显示与接待方式；安装、账号绑定、双向试聊分别验收 |
| GTranslate（官方免费安装插件） | 即时翻译及多语言服务 | 新 source/Starter 默认安装启用 `gtranslate`，首次激活前初始化页头下拉切换器（Starter 手机端在展开菜单中）：英文原文，简体中文、英文、德语、法语、日语、意大利语、西班牙语七项。本地与远端共用 `harness/lib/gtranslate.mjs`；仅选项不存在时写入并回读，已保存/主动关闭/付费配置完整保留。后台 Settings → GTranslate 可修改。默认不开付费路由、浏览器语言强跳或邮件翻译；商业使用按[多语言规范](multilingual.md)升级 Startup 并验收 |
| 项目业务插件 | CPT、分类、字段定义、询盘规则 | 依赖先安装；模型注册、编辑与回显、询盘校验。Classic Starter 的项目插件位于客户项目 `plugin/`；客户按 Brief 改模型 |

Fluent Forms、FluentSMTP 与 Rank Math 默认使用免费版。新 source 项目默认安装用户指定的 ACF PRO 包。只有用户明确要求安装 ACF 官方最新稳定版时，才用用户从 ACF 账户取得的 ZIP 执行 `acf pro use --zip <file>` 切换并部署替换；之后由用户在 WordPress 后台激活所选官方包。主题独立安装与验收，不计入插件数量。

Site Kit 的 Google 账户授权与资产连接是独立步骤，不复制作者或其他项目的 Google 标识。测试预览保持未连接状态；客户站连接前核对已有标签及隐私要求。Fluent Forms 询盘成功事件仍需单独设计和验证，不能因 Site Kit 已启用就宣称询盘转化追踪已完成。安装流程见 [Google 官方说明](https://sitekit.withgoogle.com/documentation/getting-started/install/)。

<a id="tidio-live-chat"></a>
## Tidio：默认预装与账号接入

新 source/Starter 按项目合同安装官方 `tidio-live-chat` 8.0.1；由现有本地安装及远端 SSH/WP-CLI 流程执行，不需要用户下载、上传插件或复制聊天脚本。仅本地批量激活对 Tidio 使用 WordPress 原生 silent 参数，避免 8.0.1 激活后的跳转退出打断后续插件；其他插件正常执行激活 hook，已有绑定和设置不改。升级版本须重新核对该 hook。已有客户项目沿用原合同，不因公共默认更新自动改装、重置账号或重建站点。

1. **主动连接**：临时域名站可体验后，Codex 打开该站 WordPress 后台的 Tidio 入口，说明「插件已准备好，连接你的 Tidio 账号即可」。按[官方安装指引](https://help.tidio.com/hc/en-us/articles/5379807094684-Install-Tidio-on-WordPress)注册或登录；若已在官网注册，按[已有账号指引](https://help.tidio.com/hc/en-us/articles/5390940669084-Log-in-to-an-existing-Account-WordPress)登录并选择同一客户的 Project。正常接入通过官方插件授权，不默认让用户粘贴邮件链接、Public Key 或 JavaScript，不另造账户 SDK。
2. **本人确认后自动接续**：密码、邮箱验证、验证码及本人账号授权由用户完成；其余可用页面操作由 Codex 通过 Computer Use 接续，完成设置、保存并回读。已有多个 Project 时，按[项目切换指引](https://help.tidio.com/hc/en-us/articles/5444671465756-Manage-multiple-projects)打开项目列表（当前为左下角头像），选择本站对应项目，核对本站插件绑定与面板当前 Project 一致，不能沿用面板默认打开的其他项目。不清除账号数据来重复绑定，不复制作者或其他客户的配置。无法访问所需界面时只交待精确当前一步，用户完成后接续；账号待连接不阻断临时站体验，也不称聊天已可用。
3. **基础配置**：沿用本站品牌和语言配置颜色、位置与欢迎语；按[官方组件设置](https://help.tidio.com/hc/en-us/articles/5398825058588-Customize-your-chat-widget)开启桌面、手机显示，默认无页面隐藏规则，离线仍保留可用的留言入口。确认接待时段、电脑/手机接待和必要提醒，沿用本站已确定的隐私/同意要求。复用已确认资料，不把整套技术设置交给用户。检查 Pre-chat Survey 是否要求邮箱或订阅并阻断首次发送，按客户已确认的采集/同意选择处理，只询问缺失的必要决定，不默认关闭问卷。欢迎 Flow、AI 建议和试用提示如实说明，不当作人工回复或已购买服务的证据。
4. **全站与接续**：官方插件通过全局 WordPress hook 加载，保留主题 `wp_head()` / `wp_footer()`，不逐页植入或同时添加手工脚本。已连接则复用；临时域名换自有域名时沿用同一 Project，核对 Trusted domains 和页面 URL 显示规则对新域名的影响，只调整必要规则，不自动放宽全部域名。[Preferences 的 URL](https://help.tidio.com/hc/en-us/articles/5444671465756-Manage-multiple-projects)用于项目名称及 Tidio 邮件页脚，更名可选，用户选择保留时不增加改名操作；交 Delivery 在新域名复核。正常 scoped code update 不修改 Tidio options 或聊天记录。
5. **验收与交接**：经 Router 交 Delivery 的[即时聊天验收](../../MJ-WP-builder-delivery/references/release-verification.md#tidio-live-chat)，分别记录预装、账号连接、实际显示和双向消息。只凭非空 Public Key、脚本或安装成功不能证明账号授权与真实 Inbox 可用；认证 token 和带授权参数的回调链接仅留必要的私有记录，不进文档或 Git。

插件可免费安装，账号套餐和额度以接入时官方实际服务为准，不承诺无限免费，不自动购买 Lyro、Flows 或订阅。本项只接网站即时聊天，不启用 Ticketing/邮件营销，也不替换 Fluent Forms、FluentSMTP 或 Hostinger Mail。用户稍后开通时记录「已预装、账号待连接」，继续原建站任务。

## 本地预览同样必须齐全

交给用户的 Starter 预览按项目清单安装、启用并回读每个必装插件的版本和状态。使用 [Starter 本地启动](starter-project.md#完整本地预览)。通用实验站或少插件的单项测试不能当成完整预览；FluentSMTP 已启用不等于企业邮箱、通知收件人和送达已配置。

更新新站默认清单不会自动补齐已运行的旧预览实例。交付时分别核对默认合同、当前本地实例及部署目标；已有实例缺少必装项时，只安装缺失插件并通过 WordPress 正常启用，保留现有内容、其他插件和环境配置，不为补插件重新建站或执行 seed。

## 按环境落实的能力

- **邮件投递**：新 Starter 预装 FluentSMTP，用 `email-setup` 一次配置企业邮箱发件人和用户指定的询盘收件邮箱，并开启 Fluent Forms 管理员通知；已有站切换时先识别原通道，不叠加发信实现。From、Reply-To、真实收件人、失败处理和送达实测必须明确。密钥留私有环境。
- **防垃圾**：公开表单前确定表单原生保护及必要的边缘限流；挑战验证按项目配置。实际测试正常访客与拒绝路径，不把“插件有该功能”写成已启用。
- **备份恢复**：数据库与 uploads 必须有备份及恢复证据，优先主机/部署设施；缺能力才加插件。
- **缓存/图片优化**：新 Classic source/Starter 预装官方 LiteSpeed Cache，按[首次值与按站配置](#litespeed-cache)初始化；既有项目沿用原合同。主机/CDN、图片与整页缓存按实际性能诊断选择，避免叠加。登录、预览、表单 nonce/POST 与更新失效分别回归，不能把插件 active 当作提速验收。
- **多语言**：GTranslate 官方目录插件已纳入新 source/Starter 预装合同；新站默认由官方 Wrapper CSS Selector 挂载到主题 `.site-language-slot`，提供免费即时切换；关闭浮动位置以避免重复。Starter 和 custom source 参考主题带此插槽，定制页头时应保留或明确迁移它；UI 按 Design 的[导航规范](../../MJ-WP-builder-design/references/navigation.md#语言切换器)验收，不能将免费模式当作多语言 SEO。升级时按[双方案规范](multilingual.md)选择一个负责人，默认推荐 **GTranslate Startup**（同一插件 + 用户付费服务）；用户需要 WordPress 各语言内容管理时，可选 **WPML + ACFML**，购买引导优先建议淘宝渠道，核对所含组件及账号/更新/自动翻译服务的实际交付。WPML 不默认安装；不同时开启两套语言路由。目录插件安装、付费账户/域名配置和多语言业务验收分别记录。
- **GTranslate 5.0.1 已知上游问题**（2026-10-08）：官方已确认回调错误；本项目另有首次选择早于翻译库加载完成的实测失败。安装完整、已启用不等于首次翻译通过，但该现象也不能直接判作 WordPress 安装损坏。保留官方插件，将其记为已知限制，按[多语言规范中的定位与处理边界](multilingual.md#gtranslate-501-known-issue)说明影响；不为此增加重装流程、厂商源码修改或自有翻译加载器。
- 不默认添加 Elementor、第三方编辑器、WooCommerce、第二个 SEO/表单插件或批量功能合集。

本地 SMTP 捕获 MU 插件、收件检查 MU 插件及 Mailpit 仅用于测试；Mailpit 本身不是 WordPress 插件。它们不能进入客户发布包，也不能当作生产投递/反垃圾已经验收。

## Harness 执行顺序

在 discover 阶段确认新站、PHP/WordPress、路径和权限，进入 model 前完成依赖引导；沿用现有里程碑，不另造一套状态机。

1. **读取清单**：来源、版本、免费/项目插件、职责；明确可选能力的实现与环境。
2. **安装**：ACF PRO 用项目默认包；新项目的目录插件按 `pluginVersions` 固定版本安装，项目业务插件用本地受管源码。默认包只在站点缺少 ACF PRO 时安装，不覆盖已装 PRO。若用户明确选了官方 ZIP，允许替换较旧远端版本并拒绝降级较新版本。
3. **验证再激活**：记录所有必装插件的实际版本与状态；ACF PRO 对照项目固定包的版本与哈希。发现额外 active 插件先定位，不自行删未知插件。
4. **配置**：ACF/业务模型 → 本项目询盘表单和通知 → Rank Math → 环境服务。安装成功不能直接记为配置成功。
5. **验收**：版本/状态、字段与模型、真实表单/通知、SEO 输出；公开前另验邮件、防垃圾、恢复与性能。证据不含凭据或私有询盘。
6. **记录**：记录实际来源、版本、配置入口和验收结果。后续维护只改需要的项，不重新执行一次性内容 seed，不做旧插件兼容。

<a id="litespeed-cache"></a>
## LiteSpeed Cache：默认预装与分层配置

新 source/Classic Starter 通过既有本地及 SSH/WP-CLI 安装合同预装 WordPress.org 官方 **7.9.2**，不随包复制厂商源码或安装另一套缓存器。`harness/lib/litespeed.mjs` 在安装前核对既有 `litespeed.conf.*` 或旧版配置；仅首次无设置时，在激活后用官方 `litespeed_save_conf` 保存并逐值回读。已有设置、主动关闭及旧站合同保留；再次 setup/update 不重置。初始化失败不记为配置完成，不清空既有配置重试。

- **首次基础值**：Browser Cache、HTML Minify 和 DNS Prefetch Control 开启；整页缓存、CSS/JS Minify、Load Google Fonts Asynchronously 初始关闭。登录用户、评论者、REST 和登录页缓存也关闭，Force Cache/Force Public 规则为空。配置不存在才通过官方保存 hook 初始化并严格回读；读取旧配置失败必须停止，不能当作首次安装。保留任何已有设置，包括主动关闭、空值和旧版设置；初始化失败可能已有部分写入，先核对实际状态，不自动重放覆盖。
- **公开整页缓存**：Codex 在本站部署检查时根据主机能力、实际表单/附件及缓存响应决定是否开启，不要求用户补技术提示词。Starter 附件上传的安全令牌在 HTML 中且有有效期；官方默认普通页与首页缓存均可达七天，不能把审核站无 HIT 的短测当作公开缓存兼容证据。需要开启时检查所有适用页面 TTL 与本站实际 nonce 窗口，采用原生页面排除或经验证的配置，并核对实际命中、CMS 更新、有效提交与附件行为；仅缩短普通页 TTL 不代表首页也已覆盖。未验证该路径则保持 OFF，不新造刷新器、缓存层或以放宽权限解决。
- **按站点判断**：Guest Mode/Guest Optimization、CSS/JS Combine 及两个 Combine External and Inline 子项、UCSS/CSS Async、JS Deferred/Delayed、Object Cache 和 Crawler 初始关闭。CSS/JS Minify 也只在本站相关页面及正常代码更新验证后选择开启；三站试验未证明普遍首屏收益，生成资源曾出现更新时可用性缺口，不推广为必开项或增加通用 404 重试。Google 字体异步仅在实际使用该来源时评估，不声称优化了自托管字体。Deferred 可能改变归因或表单初始化时机；确需开启时核对实际依赖和原生排除，验证首次进入、跨页、实际表单字段及提交行为。发现交互或样式回归只恢复对应设置，不重建网站。
- **对象缓存**：首次公网准备时沿用 [Hostinger 账户识别](hostinger-account.md#account-and-target-setup)，以 hosting user、准确 domain 和安装 directory 唯一确认安装；`--domain` 是包含匹配，不能直接取首条，`software` 取安装的 `id`。先用当前官方 `hostinger wordpress object-cache show-memcached-status <username> <software>` 读状态；`inactive` 或一次连接失败不直接证明套餐不支持。在本站已有部署/性能配置授权、套餐确提供且无明确保持关闭偏好时，由 Codex 用现有官方 `hostinger wordpress object-cache toggle-memcached <username> <software> --enabled` 接续开通，再分别回读主机状态、LiteSpeed 原生设置、连接与 drop-in 归属，不假设主机开关会自动配好插件。只有扩展、套餐名称或开关为 ON 不算可用；不猜服务凭据或覆盖另一组件的 drop-in，不跨站清空共享对象缓存。无可用服务保持关闭并说明实际状态。
- **审核与私有页面**：Starter 保留 `blog_public=0` 的 private/no-store，并设置原生 `DONOTCACHEPAGE`，让 LiteSpeed 最终不缓存审核 HTML，同时允许其正常资源优化路径。不要提前用 `litespeed_control_set_nocache` 来实现这一点，它也会跳过资源优化。已有常量被其他组件定义为 false 时先查明归属，不能宣称隔离已通过。授权草稿、登录、询盘提交与私有附件仍分别按原生权限/不缓存规则验收；noindex 本身不是访问权限。正式开放索引走 Delivery 原有发布流程，不能为性能测试临时打开索引或 Force Public。
- **服务与维护**：不自动关联 QUIC.cloud/CDN、购买额度、开启后台爬虫或删除图片备份。Crawler 仅在主机允许、站点地图真实可读且确有预热需要时设置；不因截图填了 sitemap 就开启。现有另一缓存插件先核对，不叠加安装。配置入口为 WordPress 后台 LiteSpeed Cache；使用官方设置/CLI，不直接更新选项冒充规则和运行配置已同步。原生保存可能自动清理其缓存并调整 WP_CACHE，保留实际副作用和回读，不因输出含清理提示而重放未知写入。

配置后交 Delivery 的[部署后检查](../../MJ-WP-builder-delivery/references/release-verification.md#post-deploy-browser-pagespeed)：读回实际优化资源/响应头及复访行为，核对 CMS 保存后的内容、菜单和全局资料即时更新；配置或代码更新后的相关缓存按实际层清理。检查表单初始化/归因、图库/筛选、授权预览及附件的匿名拒绝和已授权 no-store，不能只看插件 active 或 PageSpeed 分数。审核模式预计没有 HTML cache hit；缓存开关、主机支持、资源优化和真实用户指标是不同结果。

官方依据：[插件目录](https://wordpress.org/plugins/litespeed-cache/)、[配置与对象缓存](https://docs.litespeedtech.com/lscache/lscwp/cache/)、[Hostinger 对象缓存](https://www.hostinger.com/support/6099689-how-to-manage-object-cache-for-wordpress-websites-at-hostinger/)、[资源优化与依赖](https://docs.litespeedtech.com/lscache/lscwp/pageopt/)。旧教程可作操作参考，当前键、依赖和行为以固定版本实际源码及 WordPress 回读为准。

## 当前可执行范围

Classic Starter 的生产安装由 `project.json.requiredPlugins`、`pluginVersions`、`acfPro` 与 `MJ-WP-builder.mjs setup|deploy` 执行；`config/wordpress-plugins.json` 同时保留历史 Block Starter 清单和 Classic Starter 的版本基线。Classic 基线为 Rank Math 1.0.279、Fluent Forms 6.2.14、FluentSMTP 2.4.1、Classic Editor 1.7.0、Site Kit 1.188.0、GTranslate 5.0.1、Tidio 8.0.1、LiteSpeed Cache 7.9.2。ACF 默认使用用户指定包；仅在用户明确要求官方最新稳定版时，`acf pro use` 才切换来源，部署可替换较旧版本并拒绝降级，官方包由用户在站点后台激活。额外 active 插件须先盘点，不能静默删除。

自有插件完整性由项目 manifest 校验；第三方来源和版本记录不等于文件签名验证。官方目录插件可用 WP-CLI verify-checksums 核验；厂商包按厂商来源及项目保存的包哈希管理，不假设厂商包均适用 WordPress.org 校验库。

官方依据：[WP-CLI 固定版本安装](https://developer.wordpress.org/cli/commands/plugin/install/)、[目录插件校验](https://developer.wordpress.org/cli/commands/plugin/verify-checksums/)、[ACF 官方安装](https://www.advancedcustomfields.com/resources/installation/)、[ACF 版本下载](https://www.advancedcustomfields.com/downloads/)。

## 已上线站点的版本漂移

日常源码更新的预检可能发现插件实际版本与客户 `pluginVersions` 不同。保留失败诊断，先核对是否已经写入及当前 operation/lock；不能仅凭上次 `update-state.json` 的 verified 判断本次成功。版本门禁继续保留，处理步骤属于该客户的依赖维护，不改变公共新站默认锁。

1. 只读盘点目标插件版本/状态、当前自动更新状态和可获得的日志。WordPress 支持[逐插件自动更新](https://wordpress.org/documentation/article/plugins-themes-auto-updates/)；当前关闭或缺少日志不能证明过去的更新来源。来源未确认就保留未知，不把校验成功说成已找到更新者。
2. 官方目录插件用 `wp plugin verify-checksums <slug> --version=<实际版本>` 核对文件；厂商包按来源/包哈希合同核对。校验和证明对应版本的文件完整性，不能代替配置、字段/API、前台或业务兼容验收。
3. 在既有维护授权范围内，按实际变更核对所依赖的能力、原配置及数据保护后，决定是否接受该客户的新依赖基线。记录原锁、实际本地/线上版本、校验和结果与范围，再有针对性地更新客户合同；不删版本锁或自动把所有期望值改成目标值。需要安装/升级时单独计划本地依赖和目标变更，不在原代码更新中隐式升级、降级或重装。
4. 本地与线上版本不同须分别记录实际版本和验收结果，保留未覆盖项；本地尚未对齐时不宣称两边是同一依赖环境。确认失败操作结果和锁释放后，重新执行原范围的代码更新；有已提交/未知写入的操作按原 operation 恢复，不能重放整站部署或种子。

## 官方固定包下载失败的恢复

远端“包过小”或下载中断不表示该版本不存在，也不表示插件没有安装。先保存原失败回执，再只读盘点目标插件的实际版本、状态和项目归属；若已安装正确版本，仅完成仍缺的启用或验证，不重复安装。

`setup`、`provision` 和 `deploy` 共用的受管目录插件安装现在会在明确“response too small to be a package / Package too small”、项目有固定版本且写入结果明确时，自动尝试一次同版本官方 ZIP 路径：先盘点目标；缺失才由本机取得官方包，检查 ZIP 完整性、安全目录和主文件版本，上传唯一私有临时文件并核对 SHA256，再原生安装、读回版本、完成 WordPress.org checksums 和既有激活步骤。GTranslate 仍先初始化再激活。这个恢复发生在同一次命令内，不需要人工重跑整站部署；其他错误沿原诊断停止，不泛化成自动重试。

原失败、官方 URL、HTTP/声明及实际接收字节、包 SHA、安装阶段和结果保存在客户项目 `.wordpress-builder/dependency-recovery/` 私有回执。未知安装或安装后未完成校验的回执在后续命令中先核对；仍缺失/不明就停止，已正确安装才验证并接续，不能重装或换 pin 绕过。只清理已确认本次拥有的临时 ZIP；未知结果保留命名路径供核对。恢复不使用镜像、关闭 TLS、最新版替代或 `--force`，不清空共享 WP-CLI 缓存。

本地预览的目录插件准备遇到下载/响应体中断时，Harness错误包含插件`slug@固定版本`、官方包URL、已取得的HTTP状态/声明长度及原错误code/cause。声明长度不是已接收字节数，也不是完整性证明。准备失败不会写新的插件就绪回执或把截断响应交给安装器；保留原失败后沿原项目重新准备，仍须完成真实WordPress的版本/启用回读。本地中断与远端“包过小”没有相同响应证据时分别记录，不能仅凭重试成功认定同因或已根治。

对自动恢复未覆盖的下载错误，或需人工核对的失败，若确认插件缺失且本机可以取得同版本官方包：

1. 按项目 `pluginVersions` 从 WordPress.org 对应版本页取得 `https://downloads.wordpress.org/plugin/<slug>.<version>.zip`。验证 HTTP 成功、ZIP 完整性和插件主文件版本，记录来源、字节数及 SHA256。哈希仅用于本次传输一致性，不能冒称厂商签名。
2. 通过已有 SSH 上传到本项目的私有临时路径，回读远端 SHA256 与本机一致，再使用原生 `wp plugin install <remote-zip>` 安装；已安装版本不得默认 `--force` 覆盖。不新增镜像、取消 TLS 检查、换最新版或跳过项目 pin。
3. 回读实际插件版本，执行 `wp plugin verify-checksums <slug> --version=<pinned-version>`（仅目录插件），再按原有流程启用及验证业务链。校验服务本身不可用时保留未验收状态，不能称为校验通过。已有原生后台上传入口也可用，但须完成相同来源、版本与实际安装回读。

   **GTranslate 首次恢复顺序**：安装 `gtranslate` ZIP 时不加 `--activate`，返回既有插件安装流程，由 `harness/lib/gtranslate.mjs` 在首次激活前完成初始化，再启用并回读。已有 `GTranslate` 设置（包括主动关闭和付费配置）完整保留，不因包恢复而删除或重置。

4. 上传、安装或启用超时后先读取实际目标，确认已应用部分，再处理剩余动作；禁止自动重放未知写入。删除的仅是本次已核对的临时包，不清空共享 WP-CLI 缓存或其他项目文件。所需依赖恢复后从既有受管项目继续部署，不重新创建站点、数据库或内容。

2026-10-03 Hostinger 新测试目标的 Fluent Forms 6.2.14 通过同版本官方 ZIP 与原生后台恢复；本地包完整性/实际版本启用已回读，远端下载失败原因未确认。这是已发生的恢复案例，不是所有主机下载失败的根因结论，亦不是目录 checksum 或整个部署链已经验收的声明。

## Hostinger 环境接入

当前公网目标见 [Hostinger 部署规范](hostinger-account.md)。Hostinger 官方 CLI 属于开发及运维工具，不属于 WordPress 必装插件；本 Harness 不安装或推荐 WordPress/Hostinger MCP，也不默认添加 Hostinger AI 插件。缓存、邮件与安全服务按实际套餐核对，避免重复安装。主机预装插件先盘点并明确处置，不自行删除未知插件。
