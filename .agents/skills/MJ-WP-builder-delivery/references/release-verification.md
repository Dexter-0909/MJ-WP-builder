# 当前 MJ-WP-builder 交付验收

类目管理或模型改动时，按 [Content 的多级类目合同](../../MJ-WP-builder-content/references/content-maintenance.md#multilevel-category-content) 在实际 WordPress 覆盖新增一级/下级、换父级后的内容与模板保留、后代产品与分页、草稿/私有/定时/回收站及旧归档公开隔离。通用审计的库存完整性、关联业务、原生保存预览和公开页面分别记录，不能用一个 PASS 互相替代。

按受影响业务边界分别核对原生 Save Draft/发布的关联冲突、已保存内容预览与带未保存字段的 Preview Changes；预览不得修改公开原值。新增或切换模板时同时核对分类身份和原字段保留。分页至少覆盖有效后续页、越界及空列表，按实际索引状态检查 canonical/标题；涉及初始菜单生成时检查草稿父级下的公开后代链接，不自动发布父级。使用该项目声明的模型、模板和编辑方式，不要求所有客户实现相同字段或多套模板。

本页只描述当前 `MJ-WP-builder.mjs` 的交付路径。显式 Block 任务使用当前 Router 与对应模块，不沿用旧实验命令。

## 先确定项目类型与事实

- 新站 Starter：`mode: source`、`sourceProfile: starter`。先完成客户 `site-plan.json`、真实内容与素材审核；准备阶段可运行 `plan inspect` 定位缺口。审核完成后显式启用 `seed.enabled`，再运行 `plan inspect`/`plan sync` 检查完整首发输入。启用只声明允许导入，不会自动写入 WordPress；实际导入按 Setup 的本地预览步骤执行。演示 Showroom 只在本地使用。
- 自定义源码站：`mode: source`、`sourceProfile: custom`。按该项目自己的结构与路由验收，不强加 Starter 的字段、页面或文案。
- 已受管且已上线的 source 站：继续使用原客户项目和源码，按本次变更走内容维护或 scoped `update`；上线不改变 `mode`，不重新 `adopt`。先核对线上目标、实际模板/字段和较新的后台编辑。
- 未受管、源码归属不明的既有线上站：先 `adopt` 为 `mode: external`，运行 `project inspect` 辨认 Classic/FSE/第三方编辑器的路由归属；使用精确的内容、导航、模板操作。不得用 `deploy` 覆盖未知主题或插件。

## 本地与远端顺序

1. 新机器先运行 `node scripts/harness-doctor.mjs`；已获初始化授权时用 `--setup`。需要 Hostinger 时再加 `--deploy --connect`。先确认官方 CLI 的账户、hosting order、域名和网站归属。
2. 新站按 `init --from-starter` → 客户资料及 `plan inspect`/`plan sync` → 本地 `check` 与真实 WordPress 页面/后台验证 → `provision` 的顺序推进。未受管的既有站走 `adopt`；已受管且已上线的 source 站沿用原项目进入本次维护流程。两者均不重新 `provision`。自定义 source 使用自己的项目契约；先按 Router 的[场景路由](../../MJ-WP-builder/references/workflow-routing.md)区分内容维护、代码更新和新增模型。
3. `provision` 使用 Hostinger CLI 创建网站并等待其出现在列表，再提交异步 WordPress 安装并等待安装列表出现；随后建立 SSH/WP-CLI 连接，执行首次部署。`--no-deploy` 仍会安装所需插件；它不是零写入选项。
4. source 日常代码更新走 `update --scope theme|plugin|code`：local check、目标与已启用依赖核对、完整备份、选定源码同步、必要路由/缓存刷新、受影响路由验收。首次/full deploy 才协调安装插件和全站配置。全新模型定义更新后另行填写值并验证；已有保存内容的字段变化先按[兼容过渡](../../MJ-WP-builder-design/references/page-template-acf.md#live-redesign-and-saved-content)确定代码/转换顺序并核对代表原页面。重导内容必须显式 `--replace-content`，导航重建需另行指定。失败时 update 只恢复选定文件，不整库回退。
5. external 站点的单项更新用对应 plan/apply 或精确命令，保留操作前快照、持久化回读和实际路由证据；不要把 WP-CLI passthrough 误认为只读接口。

Hostinger CLI 管网站、账户及缓存；远端 WP-CLI 管 WordPress 安装后的插件、主题、选项和数据库操作；内容维护按 Content 的[实际能力选择适配器](../../MJ-WP-builder-content/references/content-maintenance.md#choose-the-adapter-by-actual-capability)，复用已有认证且完整覆盖本次操作的 REST 或 scoped WP-CLI/原生调用，不要求为统一渠道新增接口。本 Harness 不使用 WordPress/Hostinger MCP，不将其作为交付或故障恢复选项。对新版本主机工具，以当前官方帮助和目标账户只读检查为准。

## 临时域名体验与用户交接

新站已有公网部署授权、主机可用且满足项目准备要求时，先按 Setup 的[Hostinger 流程](../../MJ-WP-builder-setup/references/hostinger-account.md)部署到临时域名供用户体验；已有确认且可用的正式地址直接复用。自定义域名和企业邮箱尚未配置不阻断临时体验。先核对实际页面/资源和后台操作，提供真实可用的访问链接与安全登录方式，保留待审核不索引；询盘入库、邮件触发和实际收件按证据分别说明，未接通的邮件不宣称已可用，不绕过 `verify-form prepare` 的既有前置校验。

用户体验后，在已有完整发布授权范围主动引导同一站点接入自有域名和企业邮箱，再接续本页域名、收件与索引验收；仅要求体验时按体验范围交付。复用已确认的配置和选择，接域名不重新建站，阶段切换不增加重复批准。

交接复用客户现有交付记录，按实际阶段用普通语言集中说明：

- **体验阶段先给**：访问网址、后台入口及安全取得账号的方式、已验证的可体验范围、尚未完成项及下一步。后台凭据可用现有 `credentials show` 取得；密码通过获准的安全方式交给所有者，不写进交付文档或 Git。
- **正式交付补齐**：本站新增产品/改图片/发文章等实际编辑路径，后台询盘记录位置、公开企业邮箱和指定收件箱的已验收路线；Tidio 的实际 Project、Inbox 接待入口、已选设备提醒和试聊状态。需要企业地址回复时，按 Setup 的[邮件说明](../../MJ-WP-builder-setup/references/email-setup.md)另行配置和验证发件身份。
- **后续维护交待**：域名、主机、邮箱归属及已核实的到期安排；原源码项目位置、实际备份位置与覆盖范围，尤其私有询盘附件是否包含。未知项写明，不虚构自动备份、额度预警或长期代管。

首次交付、重要改版/发布或未完成任务交接时，按 Setup 的[客户摘要与迁移交接](../../MJ-WP-builder-setup/references/project-agents.md#current-summary-and-portable-handoff)更新 AGENTS 所指的一份当前摘要，链接实际验收、设计/字段决定及未完成操作。换机时核对实际配置和必要回执是否在交接资料中；不要把 Git 克隆、摘要文字或旧截图当作当前线上验收。

后台负责维护约定内容，整页布局调整继续在原源码项目实施。后续局部更新只说明本次变化和操作，不重做整套交接或索要重复确认；交付说明不等于用户已实际掌握后台。

<a id="tidio-live-chat"></a>
## Tidio 即时聊天验收

新 source/Starter 默认预装官方插件；安装、账号绑定、全站显示、真实消息分别记录。账号未连接或用户选择稍后开通时，主动按 Setup 的[连接流程](../../MJ-WP-builder-setup/references/plugins.md#tidio-live-chat)引导并保留待办，继续临时域名体验，不把插件 active 或非空 Public Key 当作业务通过。

1. **身份与设置**：核对实际 WordPress 站点、Tidio 客户账号/Project、接待时段、电脑/手机显示、离线留言和必要提醒；复用已有选择，不清空绑定。检查是否有页面隐藏规则、重复手工脚本或隐私/同意要求，按已确定范围处理。
2. **全站代表页**：在实际首页、类目、产品、文章与联系页的原始 URL 检查全局脚本仅一份、桌面/手机聊天入口可见，打开/关闭正常，不遮挡导航、询盘按钮或附件操作。未使用的页面家族准确记不适用；不要为了此项创建新内容或逐页注入脚本。
3. **双向试聊**：在已有测试授权范围，用唯一标记从访客窗口发送 → 正确 Project 的 Inbox 收到 → 客服回复 → 同一访客窗口收到。先核对当前 Project，再按[实际会话状态](https://help.tidio.com/hc/en-us/articles/6105231808796-The-Inbox-a-powerful-interface-for-managing-your-conversations)查找 Live conversations：未分配在 Unassigned，分配给当前客服后在 My open，已结束在 Solved；界面名称和位置以实际页面为准。仅消息发送回执、气泡或截图不能代替两端实际消息；不自动给无关访客发信或购买服务。
4. **接待提醒**：在正确 Project 和用户选择且已授权的接待设备上，由 Codex 通过可用 Computer Use 核对通知选项、浏览器及系统权限，并使用[官方测试通知](https://help.tidio.com/hc/en-us/articles/5422972527260-Allow-notifications-in-your-browser)（当前为 Send a test notification）确认实际提醒。必须本人允许时只交待当前确认一步，完成后自动接续。分别记录「产品选项」「浏览器/系统权限」「实际提醒」；只勾选选项不算通过，实际提醒未确认时记待验证。手机推送只在用户选择且已授权的设备上实测，未测写明。
5. **维护与换域名**：scoped code update 后保留现有账号和设置；临时域名换自有域名时沿用同一 Project，按 Setup 的[换域名说明](../../MJ-WP-builder-setup/references/plugins.md#tidio-live-chat)核对 Trusted domains、页面 URL 显示规则，并在新域名做受影响检查和获准试聊。Preferences URL 更名可选，用户选择保留时沿用；不以保留旧名称代替新域名验收，不重建账号或站点。Tidio 会话主要留在其服务端，与 WordPress 询盘数据库及 Hostinger 邮件路线分别保护。
6. **交接**：Codex 通过可用 Computer Use 打开正确 Project 的 Inbox 并核对当前会话位置，集中给用户实际入口、项目识别与切换方法、会话所在位置、电脑/手机接待方式、提醒和试聊的已验收状态及剩余一步，不只给通用首页链接。配置缺失交回 Setup 后接续；没有账号授权或真实两端消息证据就记待完成，不用技术检查替代。

## 自定义域名接入验收

正式完整上线前，Agent 主动从项目资料和用户指示确认最终使用的域名；没有明确选择时，主动询问用户是否已有自有域名、要接入哪个域名，或是否选择继续使用临时地址。已确认的信息直接复用，不让用户重复提醒；系统自动生成临时域名不等于用户选择它作为正式地址。本地预览和临时域名体验不为此停工。

交付包含自有域名时，先完成 Setup 的[现有站绑定与 DNS 指引](../../MJ-WP-builder-setup/references/hostinger-account.md#自定义域名接入)，再在所选正式域名上验收。用户明确保留临时地址时记录选择，按该地址完成适用的上线验收；临时地址已通过的结果不自动算新域名通过。

单独域名接入只完成绑定、DNS、HTTPS及受影响页面、CMS和数据保护核对；按实际影响复用已有业务证据，新域名尚未实测的提交/收件明确记录。它不自动启动全面发布、开放索引、重新部署、PageSpeed、试聊或新增邮件测试。原任务是完整发布时，继续原本已授权的适用验收。

1. **站点与网址一致**：先只读确认原站仍是同一 hosting user、WordPress 安装及数据库；核对新绑定、实际 webroot/SSH 映射，再按真实结果同步项目 `domain`、相关连接配置与最终规范地址，不按域名字符串猜路径或从 Cloudflare 边缘 IP 推断 SSH 主机。旧域名回执保留为历史，新域名另记验收。核对 WordPress `home` / `siteurl` 与实际站点结构、内链/媒体/菜单和 canonical，不能仅改 `project.json` 就宣布迁移完成。主机已完成的更新不重复执行；确有残留 URL 时先备份并审阅定向修改，必要的 [WP-CLI search-replace](https://developer.wordpress.org/cli/commands/search-replace/)先 `--dry-run`，限制目标表/列、保留 GUID、询盘历史/归因及邮件设置，不做整库 SQL 字符替换或本地数据库覆盖。
2. **DNS 与邮箱保护**：核对实际权威 NS、所选主机 A/AAAA/CNAME 和 Hostinger 绑定；Cloudflare 代理模式核对记录中的源站而非边缘 IP。对照 Setup 快照确认邮箱记录与依赖保持正确，SMTP 身份、收件人及转发未被意外修改。有差异先查明影响，不能用“页面打开了”代替邮箱保护。
3. **HTTPS 与跳转**：按[Hostinger SSL 指引](https://www.hostinger.com/support/1583258-how-to-install-lifetime-ssl-at-hostinger/)核对实际证书已签发、生效且覆盖接入的主机名；不能把自动安装说明当作结果。检查 HTTP → HTTPS、根域名/`www` → 选定主地址，保留页面路径和必要查询参数，无循环、错误站点或混合内容。已有代理时分别核对边缘与源站 HTTPS，不关闭证书校验来通过。旧域名如约定保留跳转则单独核验，不承诺临时域名永久可用。
4. **真实页面与后台**：用新域名原始 URL 检查首页、代表性产品/分类/文章及询盘入口，覆盖实际页面家族；检查导航、CTA、CSS/JS/图片/下载、桌面/手机显示及后台登录和受影响记录保存重开。按现有页面验收复用证据，不重跑无关建站步骤。核对 canonical/sitemap 使用预期正式主机；站点仍待审核时保留 noindex，域名接入不自动开放索引。
5. **询盘与收件**：在已有测试发信授权范围，从新域名完成一条带唯一标记的代表性询盘，核对同件入库、后台回显、实际提交 URL/归因和指定收件箱通知；启用附件时按本页既有规则核对对应附件。不同表单/通知实现按受影响范围分别验收，不重发旧询盘。企业邮箱来信转发结果单独记录；邮箱域名/记录/路线变化或从未验收时补独立来信收件，未受影响的已验收路线保留原证据。权限不足或收件不可查时明确未测及所缺动作，不能以 SMTP 成功或表单跳转代替送达。

**主机自动修改也要核对。** 绑定前后按原记录身份对照必要业务基线；当前站点网址的正常更新与历史询盘原始来源分别处理。主机自动换域名也可能改写历史 URL，不能因操作由主机完成就省略检查。附件允许随站点移动存储路径，但归属、文件字节和授权访问须保持正确。发现受保护历史值被改写时，先确认原值、当前值及影响范围，再审阅精确且有条件的修复，保留期间新增询盘和其他用户修改；不要求全库哈希恒定，不整库回退，不重发旧询盘。

**访问失败先定位层次。** 分别记录平台保存、权威 DNS、独立解析或网络、源站 TLS 与普通浏览器原始 URL 的结果。指定 IP 且校验证书的诊断成功只证明源站可达，不能代替用户实际解析路径通过；一个解析器或首页成功也不代表根域名、`www` 及其他所选地址都通过。结果不一致时记录实际返回地址和证据，再区分记录错误、DNS 节点/缓存差异、主机绑定、证书与客户端连接问题，不能从一次报错直接断言“浏览器缓存”。临时诊断不默认修改共享浏览器、系统 DNS 或 VPN；确需调整时遵守既有授权要求，记录原值并恢复回读，不关闭证书校验或绕过安全警告。

权威记录、独立正常 DNS 路径的原始 URL 浏览器访问及所选域名跳转均已通过，且证据确认剩余差异只是某客户端仍解析旧地址时，可分别交付“域名接入完成”和“该客户端待解析更新”。保留该客户端未通过的结果，不宣称所有客户端通过；用户独立确认手机正常访问可作为用户提供的证据，不冒称 Agent 亲自完成手机测试。有限复查后记录接续点，不把域名任务无限延长为电脑网络排障，不重复配置已正确保存的 DNS。

向用户先说清已完成的目标、实际可用地址和还受影响的范围；需要其配合时说明原因和当前一步，避免用一串诊断术语代替结论。在项目验收记录分别写明域名绑定、DNS、HTTPS、页面/CMS、询盘入库、通知收件与邮箱保护的真实结果和剩余项。权威配置或正常访问核心链路未通过时，不能报告域名接入完成；确需修复则回对应 owner，只复验受影响项。全部适用项通过后，仅在已有完整正式发布授权内继续[索引发布清单](indexing-release.md)；域名专办任务及已运营网站保留原索引选择。

## 本地预览交付门槛

`check` 是源码检查。PHP helper、include、动态标签或条件分支组成的标题输出不能由逐文件字面扫描证明：`heading-hierarchy` 返回 `pass: null / requires-rendered-verification`，源码总体允许继续但列出 `runtimeRequirements`，控制台显示 PENDING。明确的字面跳级仍失败；不通过改写客户 helper、加 helper 白名单或关闭标题检查绕过。必须在加载当前候选代码的真实 WordPress 上核对受影响的完整路由，记录候选源码、实例和路径；旧线上截图不能替代新本地候选。既有 deploy/update/verify 的实际页面检查仍要求一个 H1、无跳级以及可读资源，静态 PENDING 不能计为页面验收 PASS。

首次发布前，Codex 核对当前项目、本地预览进程及已加载的候选源码/内容，执行 `check --preview-url <当前本地 WordPress 根地址>`；正常首发的 `provision`/`deploy` 同样带上该地址。复用已有页面/资源核验器，不启动浏览器替代框架。JSON 的 `preview` 记录实际地址与逐路由结果，`runtimeRequirements` 仍描述源码分析的待运行验证项。预览明确失败或不可达时先处理本地问题；不能去掉参数绕过失败。URL 本身不能证明项目身份，本地通过也不能替代实际上传内容和线上原始 URL、CMS/业务验收。

新建或重设计页面按 Design 的[设计到实现核对](../../MJ-WP-builder-design/references/page-template-acf.md#设计到实现的核对)提交选定参考、实际WordPress页面截图和主要差异结论，覆盖代表页及不同页面家族。没有对照记NOT_TESTED，存在未处理的主要版式/素材偏差记FAIL。生成设计图、页面可访问、无溢出或换了主题色，都不能单独把视觉项置为PASS。业务测试可独立继续；设计未落实时不能把整站写成已按设计交付，待Design修正后复验受影响页面。

将实际 WordPress 插件列表逐项对照项目 requiredPlugins/pluginVersions/acfPro：必装插件须存在、启用且版本一致，项目业务插件与主题也须启用。局部测试通过、清单写对或未来部署会安装都不能替代此检查。Rank Math 还必须实际打开页面、产品、博客和产品分类后台，确认标题/摘要编辑器可用，并验证保存、重开及前台 meta 输出；active 状态不能替代首次配置与编辑面板验收。私有配置记录无需 SEO 面板。记录本地数据库修改是否已进入首次发布内容来源；插件准备、内容迁移和邮件送达分别验收。

询盘或发信插件的现场版本改变后，旧版的收件证据仍是历史结果，不能直接算作新版业务通过。先核对实际版本、来源和项目清单，再在已有授权的测试收件范围内补一条唯一标记的代表询盘，核对准确入库、启用的附件/归因和对应收件；保留旧询盘与设置。官方包校验通过不代替此项业务验证，不为对齐旧证据而擅自降级或重配整站，也不无差别重跑所有页面的同一共享表单。存在不同表单、通知或提交实现时分别覆盖。

## 发布门槛

- 官网公开企业邮箱并要求转发到私人邮箱时，按 Setup 的[来信转发说明](../../MJ-WP-builder-setup/references/email-setup.md#官网公开邮箱领取条件与来信转发)单独验收：核对官网实际显示的企业邮箱及邮件链接与选定源邮箱一致；先用 `email-setup --mailbox <企业邮箱> --notify-to <私人邮箱> --check` 回读目标确认与激活，再在已授权范围从外部发一封唯一标记邮件并核对最终私人收件箱的内容、标签和路线证据。表单通知与企业邮箱转发须指向同一用户指定地址，并分别记录实际收件；只读状态通过或表单 SMTP 直发成功均不能代替此项。转发规则数量、收发速率、空间和到期安排分别记录，自动转发每日计数未获服务商明确说明时保留待核实。
- `verify` 的 `database` 字段仅表示声明的内容数量检查，不是完整数据库、ACF 或关系验收。按 `status` 区分 `not-configured` / `passed` / `failed`，核对 `configuredChecks`、`executedChecks`、`wpQueries` 及每项对象。未配置可选项时兼容布尔 `pass=true` 只表示不阻断整体命令，不能写成“数据库已验收”；项目必需对象须实际配置并检查。
- `contentCounts[].expected` 始终是最低数量；缺省只证明数量可有效读回。WP-CLI 标准输出仅接受首尾空白包围的十进制非负安全整数，真实零有效；空值、诊断文本混入、负数、小数及超出安全整数范围均以未知数量失败，不能截取最后一行或用零补缺。标准错误由 SSH 单独捕获；不将原始诊断复制进公开报告。只读传输的既有重试保留，格式错误不重试。
- 空媒体合同是额外一项检查，要求 Harness 管理的附件数恰好为零，允许客户自行上传；本地管理清单为空时 `wpQueries=0`，只证明该清单，没有远端附件全库检查。需要远端附件列表时，列头与每个 ID 必须有效，异常输出不能冒充空列表。`wpQueries` 统计验证 helper 发起的 WP-CLI 调用（包含其自身重试），不代表底层 SSH 内部尝试次数。
- 对计划中的每类页面检查原始 HTTPS 地址：状态码、H1、内容、导航、CTA、图片/脚本/CSS 实际加载及手机/桌面画面。原始地址必须直接通过；带参数 URL 仅供缓存诊断。
- Codex 按项目实际路由清单与本次变更选择页面、视口、动作和截图范围，检查顶部、中部、底部及受影响状态；使用已有浏览器能力，不绑定固定截图命令、统一页面家族或尺寸。`verify` 核对最终地址，允许尾斜杠规范化，但跳到首页、其他主机或不同查询参数视为失败；项目 base URL 应填写最终规范域名。
- 长页按实际内容滚动查看并按需分段取证，核对 FAQ、询盘、懒加载素材和当前交互。文件存在、DOM 元素存在或工具返回 PASS 均不代表真实可见或视觉通过；遗漏图片或 sticky 表单时区分页面观察与成图结果，不为补图重放保存或询盘。固定 `screenshot` / `verify --screenshots` 已退役并明确报错，历史配置和回执不转成新验收。
- 做截图对照或响应式验收时，确认目标页面的实际视口、DPR/缩放、滚动位置与成图取景；工具设置回执不能代替生效状态，尺寸或裁切不符的图只作诊断。懒加载图需核对实际来源与可见画面，`complete` 和非零 `naturalWidth` 也可能对应 SVG 占位；必要时滚动到该区检查真实素材，不为补截图重放内容保存或询盘提交。
- 产品模板验收：后台只有原生 Template 入口，没有 ACF Product layout；默认和特殊模板实际生效，保存重开一致。旧 ACF 布局迁移后不覆盖已有原生选择，用户再选 Default 后不得被旧值重新切回。隔离 WordPress 可运行 `scripts/fixtures/native-product-templates.php` 的 `starter_test_native_product_templates()` 验证迁移和 Core 解析。
- 默认 Starter 后台应保留 Products、Industry、Business Profile 与原生文章/页面；未明确启用的 Guides 不显示菜单或导航选择入口，即使数据库已有旧记录/草稿。验收时同时检查旧记录保留及显式启用能恢复入口。
- 产品与分类页检查图片、画廊、参数、分类关系和页面导航；后台保存/刷新后字段值与前台输出一致；固定布局页面按 Tabs 找到完整富文本、图库和列表，旧值预载后保存及主动清空分别验收。博客/独立文章保留原生正文。没有真实素材时，明确展示占位，不把演示图片当企业证据。
- 询盘检查真实表单呈现、单次浏览器提交、准确新记录，以及通知和真实收件的实际状态；按下节 prepare/readback 合同执行。`deploy` 不检查 SMTP。Starter 的 prepare 先只读拒绝无效通知、占位收件人、缺失 FluentSMTP 连接或冲突的旧 MU 发信插件，再保存私有预期；readback 只读匹配本次 marker 与 watermark 之后的准确记录。并发其他记录、总数增加、页面成功提示或DB PASS均不能代替后台和对应真实收件，未测项保留 `not-tested`。
- 若企业邮箱、SMTP 或表单收件人尚未配置，交给 `MJ-WP-builder-setup` 完成邮件路线设置，再回到本 Skill 继续验收；不要将“已告知用户缺少配置”当成交付完成。实际收件箱验证不可用时明确记录 `not-tested`，不得声称邮件已送达。
- 首次上线或邮件业务量、路线变化时，按 Setup 的[发送额度说明](../../MJ-WP-builder-setup/references/email-setup.md#发送额度先算邮件量再选择套餐)核对实际套餐、滚动 24 小时发送上限、存储和峰值邮件量；询盘通知、访客自动回复及同邮箱其他站点/客户端合计。容量不符或未核对单独登记，不能用单封测试信成功宣布业务邮件容量已满足。发生超额时核对已入库询盘及失败日志，有控制地补发匹配邮件，不重新提交询盘；当前 Harness 不自动汇总实时用量、预警或保证自动补发。
- 询盘归因接入后，按 Content 的[表单与归因规范](../../MJ-WP-builder-content/references/forms.md)检查 first / last non-direct / submission URL、referrer、时间及降级状态。Codex 自主完成本次入口与跨页旅程，在单次提交前采集实际表单已绑定的八个 string 值，以私有 `--attribution-file` 交 prepare 保存；readback 对准确新entry逐值比较。按实际表单/通知/提交实现保留覆盖清单，编码/重复参数、来源变更与存储降级按变更范围验证。普通 `source_url` 或未提供八字段预期不能冒充归因通过。本地maintainer矩阵的模拟广告入口和loopback SMTP不代替客户站与指定邮箱验收。
- SEO 检查 canonical、robots/noindex、sitemap、内链、结构化数据真实性与页面独立价值。遵循 [SEO 验收](seo-acceptance.md) 与 [搜索质量](../../MJ-WP-builder-content/references/search-quality.md)。
- 明显横向溢出、主 CTA 404、必需表单缺失、后台编辑不回显、资源不可读、错误模板归属和伪造企业证明属于失败；修复后重新验收受影响链路。


<a id="post-deploy-browser-pagespeed"></a>
## 部署后浏览器与官方 PageSpeed 自检

首次公网部署（包括临时审核地址）、正式域名上的完整网站发布，以及明显改版或影响性能的资源/配置变更后，Delivery 主动完成本节，不等用户另行提醒。单独接入域名按上节核对受影响访问，未改变资源/性能配置时可复用原证据，不自动新开测速轮次。先给用户已可用的体验链接，并继续独立的 CMS/询盘验收；PageSpeed 等待不阻断这些工作。日常局部维护只检查受影响页面和行为。

已安装 LiteSpeed Cache 时，主动盘点其已保存设置和主机状态，按 Setup 的[原生缓存配置流程](../../MJ-WP-builder-setup/references/plugins.md#litespeed-cache)经 Router 接续本站已授权的配置，再回本节验证实际资源、缓存响应及受影响业务。保留已有选择和审核/私有页面保护；插件 active、设置 ON 或主机状态单独都不能代替实际效果，也不将基础配置的整页缓存 OFF 当作永久策略。只读审查保持只读，不因检测结果自动扩大配置授权。

1. **选择真实页面**：从当前已发布路由和实际模板选首页、产品总目录（如独立存在）、代表类目、产品详情、文章及其他重要页面。PageSpeed 覆盖不同布局、资源或性能结构，不因一级/二级名称机械重复同一模板；不同类目层级的导航、归类等业务行为仍按实际影响检查。无该页面家族记不适用，不为测试新增页面。记录原始公共 URL、当前部署候选及相关内容/资源/配置状态；不向第三方检测提交后台、私有预览或带令牌的链接。
2. **实际浏览器检查**：用当前可用 Computer Use 打开网站，在桌面和手机视图检查主要内容、图片/懒加载、导航、表格、图库、CTA 及该页实际功能，按内容滚动观察，保留必要画面和问题。PageSpeed 不能替代实际交互、设计对照或原生后台保存重开。涉及真实询盘提交时仍走下节 prepare → 单次提交 → readback/实际收件，不为性能检查重复发信。
3. **官方手机与电脑检测**：通过 Computer Use 打开 [PageSpeed Insights](https://pagespeed.web.dev/)，输入上述原始 URL，分别查看手机、桌面结果和具体诊断。核对报告最终地址与页面画面/内容，不能把主机检查页、登录页或错误页当网站结果。保留报告链接、检测时间、设备、主要指标和实际问题；工具或 Google 服务不可用时记 NOT TESTED/BLOCKED，继续可做工作，不冒充网站 FAIL 或已完整验收。
4. **按证据定位**：区分性能、无障碍、最佳做法与具体 SEO 项，结合 LCP、CLS、阻塞时间及资源诊断定位主图、字体、布局、主题/插件或主机因素。单次分数波动不证明根因；无 CrUX 数据就不声称真实用户 Core Web Vitals 通过，有数据则区分页面与全站来源范围。按用户影响和可复现问题确定本轮修复范围，不设所有页面满分门槛，不对同一未改版本反复刷分。
5. **修复后返回验收**：通过 Router 交 Design 修主题/布局/资源、Content 修内容/字段、Setup 修已授权的主机配置，再回 Delivery。使用既有备份、范围更新和线上数据保护，不能为追分机械延迟全部脚本、删除必要设计/表单或覆盖数据库。本站定制问题留本站；确有跨项目证据才另评估公共 Harness/Starter 变更。
6. **受影响复测与收口**：在原 URL、相同设备类型复测已修改的页面，并核对受影响的菜单、图库、表单、布局和后台绑定等行为；共享资源影响多个模板时覆盖这些代表模板。旧报告仅在目标、代码、相关内容、资源及关键配置均未发生相关变化时复用，不在每次无关保存后重跑整站。将基线、修复、复测结果及保留问题合入客户现有验收记录/当前摘要；必要复验通过后停止扩测，未解决项如实保留，不将轮次结束当整体 PASS。

**默认性能目标与停止条件**：用户未另定目标时，本轮每个代表页的 PageSpeed **Performance 手机端和电脑端均 ≥90 分**即达到速度目标，结束该页的分数优化；不以100分或消除全部优化建议为验收条件。实际浏览发现的图片不显示、资源404、明显布局错乱、表单失效等问题仍按页面/业务验收修复，不因速度达标而忽略。

低于目标时，只针对有证据、在授权范围内可修复的问题做小范围优化；未另约定范围时，同一部署或改版任务默认最多两轮性能修复及对应复测，修复触发的自检仍计入同一任务。达标、找不到明确可修复原因、或继续需要大范围改版时提前停止。没有实际改动不重复测速；不得为达到90分无限调整。记录当前分数、已尝试修复和遗留问题，继续其他独立验收；未达标如实保留，不记为性能通过，也不自动扩大到重构、替换框架或削减必要功能。

**审核阶段的 SEO 分数**：先核对当前预期索引策略。明确保留的审核 `noindex`、感谢页等不索引页面触发的索引 audit 属于预期状态，不列为故障或待修项，不为提高分数开放索引，也不主动围绕低 SEO 总分展开解释；用户询问时再说明。缺失描述、HTTP 错误、坏内链等独立问题仍按实际输出判断，不能全部归因于 `noindex`。正式发布页面误留索引限制仍按[索引发布流程](indexing-release.md)处理，并保留既有审核/正式发布状态交接。

官方依据：[PSI 的实验室/真实用户数据与分数波动](https://developers.google.com/speed/docs/insights/v5/about)、[Lighthouse 索引限制检查](https://developer.chrome.com/docs/lighthouse/seo/is-crawlable)。索引与抓取的区别沿用 [SEO 工程规范](seo-acceptance.md#url索引与内容层级)。

<a id="询盘准备单次提交与只读核对"></a>
## 询盘准备、单次提交与只读核对

1. Codex 核对实际目标、原始表单 URL、form ID、原生 input 名称、已授权测试字段和确认设置，使用当前可用浏览器工具自主访问与观察。确认可为原生消息、页面跳转、带参数转发或条件分支；按网站实际语义验收，不为迎合探针关闭合法配置。默认严格归因路径先从当前表单采集八个已绑定 string 值，存为本项目私有 JSON 纯对象；不包含内部传输字段 `wb_attribution_payload`，不编造期望 URL/referrer/时间。
2. **在唯一一次浏览器提交之前**运行：

   ```bash
   node MJ-WP-builder.mjs --project <site-dir> verify-form prepare \
     --route <actual-route> --form-id <actual-id> --fields '<exact-fields-json>' \
     --attribution-file <private-eight-field-json>
   ```

   `--fields` 使用该 Fluent Forms 表单实际入库字段结构，可含普通 JSON 标量、姓名对象和多选数组；嵌套键、数组顺序与值类型精确比较，字符串仅归一化换行。默认给 `message` 文本或 `email` 邮件加唯一标记；字段名不同时，用 `--marker-field <已有顶层文本字段>` 或 `--marker-email-field <已有顶层邮件字段>`，二者互斥。不为核验改客户字段名或表单模型。现有自有 `inquiry_attachments` 模块使用私有 `--attachments-file` 固定已上传文件的 token、名称、MIME、字节数和 SHA256，核对保存后同件附件绑定及实际文件；格式与步骤见 [Content 询盘规范](../../MJ-WP-builder-content/references/forms.md)。不将 token 与保存后的下载链接直接作字符串比较。该适配器不支持的表单由 Codex 使用现有 WP-CLI/原生 API 固定提交前标记、水位与预期，再只读核对同一记录，不能冒称 helper 已覆盖。

   未声明且未检查归因的项目可省略 `--attribution-file`，不得因此声称已验归因。prepare 只读 WordPress、检查通知/SMTP等原生合同，并在本项目私有证据中持久化 operationId、operationMarker、返回的准确 `fields`、目标/表单、计数水位与八字段预期；保存的 `confirmation` 是供 Codex 检查的原生设置语义，不是网页已确认成功。文本输出给 operation 与文件位置；显式 `--json` 可取得完整准备数据，包含私有字段，不复制到公开报告/Git。prepare pass 仅表示预检与意图保存，不表示已提交。
3. Codex 从准备数据读取返回的带 marker `fields`，用所选浏览器工具填入并**提交一次**，按当前页面观察确认。不要只填原始 `--fields` 而遗漏 marker，也不要另建一份意图来重试不确定的点击。
4. 对该 operation 只读核对：

   ```bash
   node MJ-WP-builder.mjs --project <site-dir> verify-form readback --operation <operation-uuid>
   ```

   即使浏览器超时、确认丢失或显示失败，也先核对同一 operation。readback 按保存的目标/表单、marker、水位与准确字段寻找新entry，并比较已声明的八字段预期；缺失、重复、漂移或读错不能当成功，未知结果不证明未写入，不自动重新提交。它不导航、点击或发邮件。
5. 分别记录网页确认、准确DB/归因、后台同件回显和对应真实通知收件；readback pass 仅覆盖DB/归因技术核对，browser/inbox仍为 `not-tested`，须由实际证据补齐。SMTP成功、直接测试信和别的询盘不能代替同件通知。保留项目/候选、operationId、准确entry ID与私有证据位置；不公开原始询盘或预期PII。

### 工具受限时保留明确的部分验收

在已授权的询盘测试中，若当前工具确实无法读取八字段原值，可在提交前使用 `--attribution-unavailable "具体工具限制"` 代替 `--attribution-file`；两者互斥。先说明本次只能核对同件业务记录，归因保持未验证。默认严格路径、项目必验声明和原表单权限不变；明确不匹配、数据无效或已提交后检查失败不属于这个入口，不能新建受限 operation 重投来绕过。

受限 readback 准确匹配同一记录，且八字段结构完整、未发现明确归因错误时，返回 `status: partial`、`entryPass: true`、`pass: false`，归因为 `not-verified`，CLI 退出码为 2。字段缺失、类型无效或模块明确记录 `invalid_payload` / `invalid_url` 属于已知归因失败，不能说成工具未验；业务匹配结果仍单独保留。真实字段/附件不匹配同样失败（1）；严格匹配才通过（0）。合法的 consent / unavailable 降级状态不因此自动判错。prepare 的 0 仍只表示意图保存。后台回显、网页确认和同件真实收件继续独立验证，不能用数据库读出的值反填提交前预期。

旧裸 `verify-form` 和旧自动浏览器参数不静默兼容；使用新子命令。`editor-audit` 仅验证实际启用的 editor patterns；Classic/ACF 后台需原生保存重开与字段/前台回读，不把该工具作为通用编辑审计。

后台询盘或附件的验收先核对当前可见内容中的唯一标记、记录 ID 和附件归属，再截图或下载。SPA 地址/条目序号改变时仍可能显示旧记录，URL 不能代替同件内容核对；发现不一致先重新读取实际记录，不重发询盘来获取新证据。

证据写在项目私有或专门验收目录，标明项目、HEAD、实际 WordPress/插件版本、检查时间、URL、截图和结果。凭据、完整询盘、数据库与敏感日志不得进公共 Git。一次本地通过不等于真实 Hostinger 生产站通过。

### 多访问归因验收

Codex 使用当前可用浏览器工具核对实际主文档与抵达 URL，按页面状态等待 DOM、归因模块和目标字段就绪；不把旧页面观察当成当前状态。提交前先固定 prepare 意图，页面观察失败或超时后用同一 operation 只读核对准确记录和收件，不自动重投。浏览器操作、等待和截图取景由当前任务决定，不绑定某个 CDP 方法或固定生命周期策略。

严格路径的单次 prepare/readback 只核对所选 operation 的准确八字段入库，不自行执行或证明 campaign→内部页的浏览器旅程。需要审计 first/last 时，先独立定义语义预期，再由 Codex 观察代表旅程与实际字段，最后在提交前将实际八字段保存给 prepare：direct→内部页、真实外部 referral→内部页、campaign A→direct 回访、A→B、初始 direct→external；按已发现风险追加存储失败。不要为每个逻辑边界发邮件，损坏/过期/晚渲染/consent/JS 缺失可用 unit 或不提交的浏览器/服务端探针覆盖。

每个独立访客使用自有新浏览器上下文。外部来源用受控独立 origin 的实际链接或公开来源点击，记录浏览器 `document.referrer` 和可取得的网络观察；不得把 CDP 指定 referrer 当真实 Google/知乎来源。真实 `rel="noreferrer"` 应为空，既有 last 可保留；未知源不可伪造。记录 visit 时间区间，首次时间应落在区间内，内部/direct 后保持不变，新可观察来源只更新 last。站内普通 CTA 参数/重复 campaign 不更新 last；新 campaign 标识即使同源也按现有合同更新，单独记录边界。

验证网站接到广告参数后的归因逻辑，可以用合成 UTM/click ID 入口，不要求购买或真实点击广告；平台如何生成参数、真实跳转链和转化回传是另一个验证范围。按目标用户的浏览器补测并记录引擎、版本、实际运行环境和资产 hash；Playwright WebKit 不等于系统 Safari，手机 viewport/设备参数模拟不等于真实手机或 App 内浏览器，也不证明长期隐私策略下的留存。已有实际入库/收件证据时，可用不提交的兼容性探针检查跨页六值、隐藏字段和解码 payload，或在模块 capture listener 完成后截断 submit 事件；阻断写请求并核对没有新询盘/通知，不能把这种探针当作新增数据库或邮件验收。等待实际 URL、归因 API 和目标表单字段就绪，不用固定 sleep 或无关第三方资源加载来判断归因是否成功；超时保留证据并区分导航/测试等待失败与字段断言失败。

对每条实际提交比较预期→浏览器→隐藏字段/解码 payload→精确唯一新 DB entry→该 entry 的后台回显→匹配 SMTP 日志→指定邮箱正文。提交结果超时或读回失败时，先按标记核对是否已写入，禁止盲目重发。归因代码用自有阶段目录更新时，保留实际 live 插件目录的可读权限；私有证据目录的0700不能随 rsync -a 应用到公共插件根目录。更新后复验原始页面与实际 PHP/JS/相关插件资产 URL，失败保留证据并按文件恢复，不能只核对内容 hash。明确 JS/存储降级、所测浏览器及版本、候选源码/远端文件 hash；同毫秒并发写、Safari/ITP、SPA、跨域表单、跨设备和真实 90/365 天留存未测则写 `not-tested`。

## 收件箱只读验收（可选）

用户授权后，可用已连接的 Gmail/邮箱工具或本机 `gws` 查询测试通知；没有连接时仍由用户确认。它是 Agent 的验收能力，不加入网站插件、部署必装依赖或默认后台监控，也不替换企业 SMTP。

排查送达差异时，可只读核对已匹配通知的业务 From、访客 Reply-To 与 `Authentication-Results` 中 SPF/DKIM/DMARC 结果；通过只证明所查通知的认证结果。SMTP `sent`、收件箱查询未命中或访客测试域名的相关性，都不能单独确定丢失原因。发件端退信/服务器追踪不可用时记录诊断边界，保留原标记和日志，不为猜测原因修改 SMTP 设置或重发旧询盘。

1. 先核对已安装工具及当前授权。`gws auth status` 没有凭据时，可用 `gws auth login --scopes https://www.googleapis.com/auth/gmail.readonly`；CLI 还请求基础身份 scopes。登录、权限确认和未验证应用安全提示按当前工具规则由用户确认/接管，不申请 Gmail 写入或其他 Workspace 服务权限。用 `gws gmail users getProfile --params '{"userId":"me"}'` 确认实际收件账号。
2. 目标外部邮箱验收使用用户授权、已知可接收的测试邮箱作为合成访客 email/Reply-To；loopback fixture 的 `.test` 地址只用于本地收件。若 SMTP sent 而精确 Gmail 查询未命中，先保留失败和等待边界，再以有效测试邮箱做只改该字段的必要对照；没有邮件服务端证据时不把差异断言为拦截原因。不要改 SMTP/收件人或盲目重发来掩盖测试数据问题。
3. 从本次 `verify-form` 回执/实际记录获取唯一 operation 标记，限定查询该标记，例如 `gws gmail users messages list --params '{"userId":"me","q":"in:anywhere \"<unique-test-marker>\"","maxResults":5}'`。只读相关测试邮件，不遍历私人收件箱；Inbox、Spam 等实际标签分别记录。命中 Spam 只能记录“已到达、正常收件未通过”，不能因认证通过或查到邮件就报告正常收件验收通过；实际原因尚不清楚时保留未知，不擅自移出垃圾箱、加白名单或改 SMTP。企业邮箱转发另用独立于最终 Gmail 的外部发件人；不能把该 Gmail 自发邮件的 Sent 副本计作转发收件。开启留副本时同时检查企业邮箱原信和最终收件，按 Message-ID、内容及唯一标记核对路线与重复数量。
4. 读取匹配邮件 `users messages get` 的 `format: full`，核对标记、接收时间、发件身份、通知内容及 first/last/submission 归因。附件从 MIME parts 取得 attachmentId，通过 `users messages attachments get` 读取并 base64url 解码，逐件比较文件名、MIME、大小和 SHA-256；网页附件链接和 SMTP 发送日志不能代替实际附件字节。连接器不支持 PDF 原件时，可按 [Gmail Message.raw 合同](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages)只读获取同一匹配 message ID 的 `format: raw`，base64url 解码后用标准 MIME 解析器取得附件原件；无需新权限或重投询盘。正文比较按实际通知标签定位，不假设固定横排表格或 HTML 层级。
5. 保存脱敏验收摘要到项目私有目录，完整正文/附件和授权凭据不得进 Git。记录工具/版本、匹配记录、查询范围、通过项与未覆盖项；实际收件证明最终邮箱到达，独立转发规则仍需对应头信息/路线证据。不要修改 `verify-form` 原始 not-tested 回执来冒充其内置自动验收。

附件提交的输入 token 会按存储合同转换为入库的受保护下载链接数组。`verify-form prepare --fields` 保存的普通字段精确比较不验证这种转换；不要把上传 token 字符串直接当作入库字段期望值。出现浏览器确认成功而通用比较未匹配时，先按 operation 标记只读查同一记录，不重新提交。保留原始回执，另行核对普通字段、附件记录与该条询盘的关联、归因，以及最终收件 MIME 原件的文件名、类型、大小和哈希。附件页面预先访问也会建立首访记录，需按已有全新浏览器要求安排测试顺序；不得通过清理用户浏览器数据来伪造首访。

邮件案例先标明“网站表单通知”或“公开邮箱来信转发”，并记录实际原始 From；转发后的 From 通常仍是客户，企业邮箱是中转地址。临时新地址的合成邮件另列辅助结果，不能写成网站表单通知失败。出现 Spam 时保留 Gmail 顶部判定提示，按 Setup 的[排查方法](../../MJ-WP-builder-setup/references/email-setup.md)做必要对照；认证结果读取最终收件端的 Authentication-Results，ARC 中记录的上一跳 SPF 不能替代最终 SPF。相同正文的直发/转发对照应同时记录发件地址，不能只按服务商或域名认定同一发件身份。

权限保存在 CLI 自有加密存储，不导出 token。出现旧 token cache 解密 warning 时先检查实际 API 结果；请求成功且后续不再报错时记录恢复，不自动 logout、删除缓存或重建 OAuth 配置。新机器独立验证。[项目认证说明](https://github.com/googleworkspace/cli#authentication)明确说明 gws 并非 Google 官方支持产品。

## CMS 模块显隐验收（Starter 与自定义设计通用）

按 Design 的 [组件显隐合同](../../MJ-WP-builder-design/references/component-contracts.md)读取项目实际字段/模块映射。新建或重设计的受管页面均执行；样式、模块名和渲染系统不影响这项内容合同。检查实际服务端HTML、可见页面及目录/Tab/锚点，空模块不得仅被CSS遮住。

| 测试输入 | 应验收的前台结果 |
| --- | --- |
| 字段未填写、Repeater零条或仅空行 | 可选模块及其标题、外壳、分隔线、专属CTA和导航入口均不输出；无固定空位 |
| 保存一条有效记录并重开后台 | 仅该模块及实际子组件出现；导航有真实目标；移动端与桌面均正确 |
| 有效行与空/不完整行混合 | 按项目必需子字段过滤；不生成空QA、空表格或空子标题；合法数值0仍显示 |
| 删除最后一条或清空富文本并保存重开 | 模块与导航同步消失；不复活旧正文/列表；空段落与空白字符不撑出模块 |
| 组合模块仅一个子项有内容 | 只显示有效子项；父模块和入口依据实际输出，其他子项不留框 |
| 全局资料/必需组件/明确缺图状态 | 按项目独立合同验证；缺失必需询盘组件等应报告失败，不能靠隐藏通过 |

使用项目自有可丢弃测试记录或已授权、先备份的字段；不为验收清空客户在用产品，不重放示例seed。每种受影响模板至少覆盖上述状态，检查显隐后的网格、sticky、间距及键盘目标。记录实际字段、URL、保存重开与HTML/截图证据。现有 `check`、`cms-audit`、`audit-fields` 和 `verify` 不会自动遍历任意客户字段的上述状态；缺少这项实站证据时标记 not-tested，不能从命令PASS或Starter专项通过推定已验收。

## 备份与恢复的准确边界

`backup` 保存远端主题、插件、上传图片、MU 插件及 SQL gzip。生产默认 files-only；只有项目明确为 environment=test / recoveryPolicy=disposable-test 的可丢弃测试站才允许整库 rollback。生产 deploy 失败只尝试恢复受管代码，并报告配置、依赖、媒体和数据的剩余修复范围；首次发布可能没有对应旧目录，不能称为完全恢复。详见[备份与回滚](backup-rollback.md)。

`verify` 和 `verify-form prepare/readback` 写各自范围的私有摘要及历史记录到 `.wordpress-builder/evidence/`：域名、时间、本地代码/内容/检查合同指纹、路由、结果和本次表单 operationId/entryId。`status` 与 `sites status` 汇总现有记录和最近 update；本地合同改变标为 requires-reverification。matches-local-contract 不证明远端后来没有编辑；近期任务仍需实际回读。视觉、CMS 和 inbox 额外验收默认 not-recorded，记录到项目验收文档并注明人工或已授权工具来源，不由机器 pass 自动升级。

Builder 2.38.55 起，`verify` 新回执的 `checks.contentCounts` 保存上述覆盖状态、数量和逐项结果；旧的 `checks.database` 布尔保留兼容。`status` 的 `contentCounts` 为本次只读检查，`evidence.verification` 为历史回执，不能混用时间与来源。旧回执没有覆盖元数据时保持原样、显示未记录，不根据旧布尔值或当前配置补造过去的检查。

同源 CSS/脚本/图片检查要求真实 MIME、非空内容和成功状态，HTML fallback 不能当资源成功；外部 CDN 资源标 not-tested，需要浏览器补验。截图仍用于图片解码和布局检查。

媒体原件保留可在源文件/媒体库存储处比对精确哈希。公网图片可能输出 WordPress 尺寸变体或经过优化器重编码；先核对实际 URL、尺寸、MIME、可解码内容及画面，不用公网字节哈希不同单独判定原件丢失或擅改构图。需要验证无损重编码时可另比对解码像素；有损优化仍需按该项目的视觉质量要求验收。记录实际观察，未核对优化器配置时不能把原因推断写成已确认。私有询盘附件/下载原件的精确字节验收仍按各自合同执行。

静态PHP标题检查可能看不到组件函数输出。遇到跳级失败，先核对实际服务端HTML和组件实现；只有明确的受管组件及字面选项合同可用于静态展开，未知函数/动态级别不得按猜测补标题或直接跳过门禁。即使静态检查通过，真实页面的H1数量与标题顺序仍需单独验证。

用户工具发行核验使用 `npm run verify:release`，依次完成类型检查、lint、构建、随包回归和 Starter 打包；测试范围以[发行清单](../../../../docs/DISTRIBUTION.json)的 `testScope` 为准，不代表完整 main 回归。作者的完整研发回归留在固定来源 main。将版本、固定 main 来源、源码哈希及每步实际结果记录到本次验收资料。Starter manifest 关联 Builder/模型/项目/路由合同和指定验收记录；记录明确为工具验收，不能替代客户站验收。

业务保护快照、浏览器布局测量与命令日志使用不同文件名，明确环境/操作与采集阶段。原始响应单独保存，不被格式化结果或后一次采集覆盖；解析和比较前核对实际结构、目标与版本。采集脚本失败先保留失败输出并修正读取/命名，不能据此重放已经完成的业务操作。

配置保护在写前保存逐个 option 名称、长度与哈希，原值仅在必要的私有快照/备份中保留；不要只保存宽泛 LIKE 查询的汇总哈希。SMTP/Site Kit 的真实设置与插件健康报告、transient/缓存状态分列，后者也记录差异，不能凭名称一概忽略。汇总变化先只读分解并查实际插件源码；旧备份只有在其重建汇总精确匹配本次基线时才能用于解释差异。缺少可比较原值时保留未查明，不恢复未知配置、不宣称全部设置相同，也不为消除差异触发邮件或 Google 测试。

做新的更新保护实验前，记录保护对象和可能同时写入的编辑器、任务及访客；只停用自己拥有的实验写入者，不为测试暂停客户业务。保存能定位差异的有序行摘要，必要原值留私有目录，不要求日常更新都导出整库。原生编辑保存的富文本序列化与代码更新前后的原始数据保护分开判定：保留原 FAIL，逐项解释格式或编辑锁变化，不能宽泛删除 HTML 空白或排除 `_edit_lock` 让结果通过。

## 手机裁切检查

`overflow-x: hidden` 可以让 document scrollWidth 等于 viewport，同时遮住过宽的网格子项。因此不能仅用 scrollWidth 通过判断手机布局。检查截图中的标题、按钮、图片和表格是否完整，并核对主要子项的 bounding rect；长 CMS 标题也应换行。Classic 单列网格用 `minmax(0,1fr)` 避免内容的最小宽度撑开列。该做法在 Starter 2.16.0 的 390px 首页长标题实测；具体页面仍须验收。

## 产品详情专项回归（2.18）

可丢弃 loopback WordPress 安装 `scripts/fixtures/starter-editing.php` 及 `scripts/fixtures/product-detail.php` 后，通过 `EDITOR_TEST_URL=... npm run test:product-detail:lab -- --setup` 执行真实字段保存重开、嵌套表格、全局工厂资料/图片及单产品开关、当前 Standard 默认与 Simple 原生模板（2.18 阶段的四种布局是历史验证）、图库键盘/焦点与手机滑动后点击、五个断点、短屏表单通过页面滚动到达发送按钮、带管理条的实际边框对齐、原生来源 URL 入库及通知模板解析、预设升级保留自定义表单和历史询盘、证书标识与 PDF/图片原件独立保存重开、缺标识/缺原件和空状态、公司/描述分隔线、MP4 播放、YouTube oEmbed 与唯一询盘入库检查。该流程修改合成产品和共享 Business Profile，仅可用于明确可丢弃环境；与其他会写同一共享资料的 CMS 回归串行执行，不能并发互相覆盖。其他项目应使用自己的原始路由与数据备份。YouTube 嵌入生成、第三方播放器可达性、实际邮箱送达与用户视觉认可分别记录，不由前一个结果代替后一个。

产品放大查看器可用 `GALLERY_TEST_URL=http://127.0.0.1:<port>/<existing-product-route>/ npm run test:product-gallery:lab` 对现有本地多图产品执行只读 UI 验收，无需安装 fixture，也不保存 CMS 数据。覆盖六类视口、透明全屏蒙版、缩略图布局/选中态、键盘焦点/切换、三种关闭方式及背景滚动位置；不同项目使用自己的真实路径。CMS 编辑验收仍使用前述可丢弃 fixture。

实际产品描述还需验证已保存的图文视频内容：后台重开保留标题、列表、图片/说明及独立一行的 YouTube URL；原始前台路由图片可读、媒体不超出阅读栏，桌面及手机分隔线可见。oEmbed 成功只证明嵌入生成；若要报告 YouTube 实际播放，需记录播放器 currentTime 推进、videoWidth > 0、无媒体错误，保留来源和其他型号参考边界。

证书附件验收要检查原件响应的内容类型和可读性；PDF 与图片分别打开，不仅检查媒体库 ID 或链接存在。证书卡片为空时隐藏；只有证明资料也应保留所属导航。测试样例需显著标识为合成文件，不植入未经证实的企业或产品认证。

### 内部网格与管理条回归

无横向溢出仍可能存在零宽文字列：桌面右图规则的 specificity 可覆盖手机重置，挤出隐式列。对左图/右图/自动交替等变体核对主要子项宽度、上下顺序及截图，而不只 document scrollWidth。登录和匿名分别检查页头初始/深滚动位置；管理条滚走后不能仍保留它的偏移。此问题在 Starter 2.21.2 / WordPress 7.1.2 的类目页复现并修复，客户主题与安装版本另验。

## Attachment acceptance when enabled

Use Content's [forms contract](../../MJ-WP-builder-content/references/forms.md) and the project's `docs/INQUIRY-ATTACHMENTS.md`. Apply the scope to the actual change:

- **Every new site or first attachment setup:** inspect native form save/reopen and mobile UI; submit marked permitted files once and compare the same entry, authorized download and matching real inbox MIME bytes/hash. Confirm private storage, per-form access, PHP limits and cleanup cron on this host. Also cover the optional no-file path. Shared code tests do not replace this site's permissions, paths or actual inbox receipt.
- **Changes to upload validation, permissions, caching, retention or mail delivery:** add the affected negative/control cases below and recheck the changed business path. Unchanged logic may reuse evidence from the same module version.
- **Shared module development or a relevant upstream change:** run the complete bounded negative matrix on owned synthetic fixtures: server size boundary, forged/disallowed MIME, maximum count, wrong form/session, nonce/replay, anonymous download, per-form manager permission, SMTP failure preservation, expiry/cleanup and single/bulk entry deletion. Do not run the whole development matrix on every customer site or repeatedly submit/delete production records for coverage.

Do not make a separate attachment backup a default release gate; test it only when the project explicitly requires that capability. Record local transport vs external corporate SMTP/forwarding separately; source gates, successful AJAX and mail logs alone cannot prove attached inbox receipt. Never deploy the loopback fixture or copy private evidence into a release. For server rejection tests, bypass the browser's validation using the same real form, session and current nonce. An oversized or forged upload must be rejected by the upload endpoint; three otherwise valid tokens must be rejected by the form's submission validator. The uploader accepts individual files, so a third pending file can exist before the form rejects the count. Compare the exact new entry/notification counts and protected old records, and distinguish pending upload files from submitted inquiries. Expected rejection is a negative-test pass, not a successful inquiry. Submission-level attachment errors must also be visibly rendered beside the picker with a native alert; an error appended inside a hidden input is a UI failure even when the server correctly rejects it. Keep the token input within Fluent Forms' standard `ff-el-input--content` container, and reuse its native renderer. Remove only the test's own unclaimed tokens through the supported control, or record their normal expiry; never purge the private store. Use one permitted file as a positive control so an expired nonce, disconnected SMTP or broken endpoint cannot produce a false limit-test pass. Reuse an existing marked inbox message for attachment-byte verification when available; parsed text, filename and MIME size alone do not establish byte identity.

Read the actual response body and field error before attributing a rejection to infrastructure. Fluent Forms 6.2.14 can return HTTP 423 for its `validation_errors` result; the status alone does not prove Hostinger blocked the request before application validation. Verify the attachment-specific error, visible native alert and absence of a new entry/notification separately.

## Live acceptance findings must remain visible

An owned Hostinger Starter 2.22.7 deployment on 2026-10-02 passed original routes/resources and a real two-file inquiry, but did not pass all automated acceptance. `cms-audit` / `audit-fields` reported template/clone fields, retained legacy values and unsupported generic expectations. Classify each finding against the installed model and actual editor; do not delete historical values or enable unnecessary editor features solely to make a generic audit green. A working representative editor is not proof that every finding is harmless. Keep the raw private report and separate its result from route acceptance.

The same target's WordPress 301 redirect changed a URL containing two identical query keys to a URL containing only the last value, before the attribution script ran. Reproduce with a redirect-disabled HTTP read, record `Location` / `X-Redirect-By`, then compare the browser URL and stored attribution. Strict `verify-form` correctly failed at its entry stage; do not disable attribution or weaken URL comparison to hide this failure. Starter 2.22.8 preserves raw queries through Core's same-host serialization-only redirect; path normalization and intentional routing-variable changes remain. The target passed a fresh browser → exact entry regression after updating, while inbox receipt remains separate. CMS audits now share installed ACF locations and distinguish blocking defects from visible review notes; the real Clone-key import defect was also fixed, and confirmed obsolete duplicates were removed after backup without replacing canonical edited values. These results apply to the inspected target/version, not all WordPress hosts or every historical field.


### Starter 感谢页与 URL 转化

按受管询盘清单验证已发布的公共 shared RFQ，排除 draft/test helper。新 Starter 的感谢页是原生 Page，使用默认模板和后台正文；已有站通过授权的显式迁移修改确认设置，普通 `update --scope plugin` 不触发 activation、不自动创建页面或改表单确认。将真实感谢页原始路径加入项目 `livePages`。检查 Page 编辑保存后重新打开与前台回显、主动清空正文不被初始化复活、同源固定目标、noindex、sitemap 排除及无导航入口。直接访问、刷新、后退均不应新增询盘或发通知；noindex 不是访问控制。

`verify-form prepare` 按所选 Fluent Forms ID 保存实际确认设置，供 Codex 按网站语义检查。Codex 核对同页提示属于本次实例，或核对实际 customPage/customUrl、条件分支、参数转发和最终目的地；合法确认不因旧探针不支持而被要求关闭。意外外域、错误目的地或观察未知按实际结果记录；DB入库成功不能覆盖页面确认失败。官方确认类型见[Fluent Forms 文档](https://fluentforms.com/docs/setup-form-submission-confirmation-message-in-fluent-forms/)。

提交前用 prepare 固定表单身份、准确字段与实际归因预期；Codex 自主操作浏览器，只提交一次并在本次有界范围观察实际确认。若点击回执丢失、页面观察失败或超时，仍用本次 operation 标记只读核对准确的新记录，分别报告 browserStatus、databaseStatus 与 inbox。已入库不能把浏览器失败改成通过；readback error/not-found 也不能证明未写入，先检查同件记录与收件，禁止自动重投。私有摘要保留尝试状态和 ID，不保存完整表单/页面或错误原文；收件依然独立为 `not-tested`。

先检查 required/attachment 错误不会跳转，再从代表性询盘路径用唯一标记提交，逐项核对准确新记录、全部八个归因字段、跳转前原提交 URL、后台回显及对应真实邮件。页面跳转和 HTTP 200 不证明 SMTP 或收件成功；共享实现的修复按受影响路径补验，不无差别重发全站询盘。

Google Ads 可用感谢页 URL 作为网站转化，需客户自己的 Google tag；Site Kit 可放置 Ads 标签，无需强制 GTM。询盘用 Count One（每次广告点击最多一次），不能把感谢页总浏览/刷新次数称为真实询盘数。网站/插件验收、客户标签接入和 Ads 转化验证分别登记；没有实际账户和标签验证时明确未接通，不创建未授权的广告资产。规则来源见 Content 的[感谢页合同](../../MJ-WP-builder-content/references/forms.md#starter-success-destination)。

## 正式完整发布：索引清单必须闭环

按[原生索引开放清单](indexing-release.md)审阅首页和用户选定核心分类页的内容/SEO 标题，其他产品/文章无需全部完成。已有正式发布授权时 Agent 直接运行 `configure-seo --release` 并回读/验证；只能手动时给出设置 → 阅读 → 取消勾选建议不索引 → 保存，随后核对实际选项和核心响应。`deploy` / 预览 `verify` 通过而仍 noindex，只能报告已部署待审核，必须主动提醒并保留未完成项。业务/视觉/CMS/收件结果和 Google 实际收录独立记录。
