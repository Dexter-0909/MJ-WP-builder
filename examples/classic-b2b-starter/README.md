# B2B WordPress Starter Template

供 Codex 快速启动外贸 B2B WordPress 网站的**可运行技术 example**：示范插件安装、询盘提交与邮件通知、内容模型、ACF 字段和后台编辑的接法。默认客户站根据参考网站或用户选定的 AI 页面设计图重新构建外观；现有 CSS、字体、布局和模板变体用于演示，不要求客户沿用。

> 本目录是行业中性 Starter。`init --from-starter` 不启用 seed，也不复制产品、认证或产能声明。挖掘机和精密零件是两套独立的本地演示：`--showroom excavator` 或 `--showroom precision-components`。演示项目不能执行远端命令；图片和事实均为示意，不能当成客户素材发布。

默认 `content/` 只包含空的内容结构与媒体映射；行业示例由显式 showroom 提供。

挖掘机 showroom 会导入示例 Logo 并绑定到 WordPress 原生 Site Identity。客户初始内容可用 `site_identity.logo_key` 指定自己媒体清单中的图片 key：省略不更改 Logo，空字符串显式清除；不写死其他环境的媒体 ID。后台 Appearance → Customize → Site Identity 可更换 Logo。已有站维护只更新该设置，不重新导入全站内容。

当前版本：Starter **2.22.46**（配套 Builder **2.39.23**）。产品页无左侧可展示模块时，询盘表单独立显示，保留已有正文与字段。初始内容导入先核对所有新文章的作者，再写站点资料、产品目录及页面；已有文章作者保持，整体导入不承诺事务回滚。Products → Categories 支持任意层级、创建或打开关联内容草稿、路径/状态/模板显示；草稿、回收站和初始导入保留明确状态与已有内容。分类删除或关联清空后，保留内容和字段，原内容页返回404并退出Rank Math站点地图，后台提供重新绑定提示；重新绑定后恢复原网址和地图条目。未单建内容页的父类目继续展示原分类归档；后台原生 Help 说明各CMS任务，企业认证信息支持结构化条目及旧值保留。整页模板使用原生 Page Template；ACF 已标记字段有未保存更改时，切换前提醒，取消保留当前输入。显式旧类目迁移保留当前主题仍有效的客户模板分配。产品图库使用原生响应式图片，切图同步资源属性；新询价产品默认关闭自动产品富摘要，已有项目选择保持。使用与边界见[类目编辑合同](docs/PRODUCT-CATEGORY-DESIGN.md#原生类目管理入口)。

设计与字段流程按 Design Skill 的当前页面任务加载；只有需要检查或复用本例时，再查 [DESIGN](DESIGN.md) 及其中的页面合同。此前 2.22.35 修正默认询盘表单的原生编辑结构、说明 HTML 与字段标识，严格识别未修改的旧预设并保留自定义表单及询盘。此前 2.22.34 的附件脚本依赖修复保留；这些历史修复未改主题布局或内容字段模型。客户项目按实际版本验证受影响页面、编辑和业务链。

当前包含：

| 层 | 能力 |
| --- | --- |
| Theme | Classic PHP theme、中性制造企业目录样式、组件化 partial/component、响应式布局 |
| 路由 | 默认 Home、Products、Product Detail、Product Category、Blog、About、Contact、Thank you；系统路由含 404 |
| 可选模板 | 产品详情 Standard / Simple；产品类目仅 Standard；行业目录与详情模板、独立指南路径 |
| 内容模型 | 核心 `starter_product`、`product_collection`、原生文章；`starter_industry` 提供五分区行业方案编辑（约束、图片/视频图文、精选产品、准备步骤/表格、FAQ 与共享询盘） |
| CMS | ACF PRO Gallery/Repeater、产品规格/FAQ、原生类目内容页发布/预览及完整模板编辑区、工厂档案、Site copy、Contact content、Customizer |
| 编辑器 | Classic Editor 管理博客/指南等长正文；ACF 字段与 WYSIWYG 管理固定模块，Tab 分组编辑；Resource 原生标题/摘要与独立 ACF 富文本介绍，保存后的 Resource 模板显示摘要输入 |
| 表单 | Fluent Forms RFQ、稳定 shortcode `[starter_rfq_form]`；五项填写字段、可选私有附件（2 个、每个 5 MiB；PDF/JPG/PNG）、首次/最近非直接来源、完整 URL 入库与邮件通知 |
| SEO | Rank Math Free、sitemap、按真实内容配置结构化数据；询价产品默认关闭自动 Product 富摘要 |
| 邮件 | FluentSMTP 与表单插件一同预装；`email-setup` 配 Hostinger 企业邮箱、网站通知直达指定收件箱及企业来信转发，逐站配置与验收；密钥留在私有记录及远端 `wp-config.php` |
| 质量核对 | 结构、heading、发行包无产品营销示例媒体（小作者图为明确例外）、ACF/CMS、派生 route 与准确询盘；editor patterns 仅按实际启用能力检查，页面操作与视觉由 Codex 验收 |
| 文档 | `DESIGN.md`、`CUSTOMIZE.md`、`DEPLOY.md`、`docs/` |

Resource 模板独立读取已发表的 Guide 和 Post，每区最多展示 6 条，完整列表由对应归档分页；不复用 Page 主查询。主动清空介绍与原生摘要后，前台和自动 SEO/social 描述保持空，不从保留的旧正文重新生成；手填 SEO/social 描述仍按其各自配置使用。编辑归属见 [EDITOR-OWNERSHIP](docs/EDITOR-OWNERSHIP.md)。

## 预装 LiteSpeed Cache

新站默认安装启用官方 **LiteSpeed Cache 7.9.2**，首次通过原生设置开启浏览器缓存、HTML 压缩和 DNS 预取控制；既有设置保留。整页缓存、CSS/JS 压缩、对象缓存、访客模式、合并、脚本延迟、QUIC.cloud 和爬虫默认关闭，由 Codex 根据本站主机、表单/附件令牌有效期及实际测试配置。审核站保留 noindex/private/no-store，使用 `DONOTCACHEPAGE` 阻止 HTML 缓存；资源优化和页面缓存命中分别验收。安装、配置、主机服务可用和性能改善不是同一结果；详细流程见 [Setup 插件配置](../../.agents/skills/MJ-WP-builder-setup/references/plugins.md#litespeed-cache)。

## 预装翻译插件与可选多语言服务

新项目默认安装并启用 WordPress.org 官方 **GTranslate 5.0.1**。首次安装默认在页头提供带地球图标与小箭头的语言切换器（手机在展开菜单的 Language 一行）：简体中文、英文、德语、法语、日语、意大利语、西班牙语；原文为英文。免费模式即时翻译当前页面，URL 不变，不生成独立语言目录，不作为多语言 SEO。后台 Settings → GTranslate 可调整语言/位置；默认 Wrapper CSS Selector 为 `.site-language-slot`，浮动选择器关闭。更改位置时只保留一个入口，既有站点须单独核对并更新位置设置；后续初始化保留已保存或主动关闭的设置。默认不开付费路由、自动语言强跳或邮件翻译。升级时使用同一插件，开通用户自己的订阅并绑定域名，再完成后台语言/URL 配置；子域方案还需要 DNS 配置，不需改插件代码或另装一个 Pro 插件。[官方配置](https://gtranslate.io/docs/58-gtranslate-tdn-documentation)

**5.0.1 已知限制**：官方确认有回调错误；本项目还实测到翻译库未加载完成时首次选择可能失败，加载后再次选择可成功。保留官方插件，作为上游已知问题记录，待官方修复版本再复验；不将它视为 WordPress 安装损坏，也不修改厂商源码。原文浏览与询盘未观察到受影响，但首次翻译不能记为已通过。详见 Harness 的[多语言定位与处理说明](../../.agents/skills/MJ-WP-builder-setup/references/multilingual.md#gtranslate-501-known-issue)。

官方当前要求商业/创收网站使用翻译服务需适用的付费订阅；免费安装不等于商业翻译服务免费。预装、服务开通和实际翻译验收分别记录。[官方说明](https://wordpress.org/plugins/gtranslate/)

付费升级时，Harness 默认推荐 **GTranslate Startup**：继续用现有英文 Page/CPT/ACF 编辑区，公开页面由付费云端服务翻译，人工修订在 GTranslate 编辑界面或服务后台进行。用户选择目标语言；Startup 提供可索引语言 URL，但不含路径单词翻译或独立语言域名功能。以购买时官网套餐为准。

需要在 WordPress 管理各语言内容对象、字段和独立编辑流程时，可选 **WPML + ACFML**，优先建议淘宝渠道购买。核对 core、String Translation、ACFML、WPML SEO，以及卖家实际提供的注册/更新服务和自动翻译额度；安装包不等于已拥有这些账号服务。内容/字段/模板和字符串仍需兼容适配。WPML 不默认安装，一站只启用一套语言路由；Starter 不附带订阅、WPML 商业包或客户密钥。

按 Harness 的 Setup 多语言参考选择一个方案，再由相应领域完成配置和真实验收。免费切换器由既有插件安装流程初始化；GTranslate 付费代理与 WPML 两个方案均尚未完成此 Starter 的多语言实站业务验收，也没有一键付费服务开通命令。公开前逐语言检查代表模板、高级字段输出、导航、SEO、动态表单/私有附件及 Thank You 跳转；保留既有询盘原文、归因和 SMTP 通道。

## 快速开始

### 1. 从 Harness 初始化

在当前已安装并核验的完整 Harness 用户包目录中继续，复用已有安装。尚未安装时，先按[用户入口](../../README.md)准备完整工具包。确需重新下载时，由 Codex 读取本包[发行清单](../../docs/DISTRIBUTION.json)中的 `releaseBranch`，核对下载分支与来源。

```bash
node MJ-WP-builder.mjs init my-factory-site \
  --root ../projects \
  --from-starter
```

生成的 `my-factory-site` 包含主题、插件、空内容结构、`site-plan.json`、docs 和本地 `project.json`。客户资料审核后才启用 seed。

### 2. 完整本地预览与质量门

在 Harness 仓库运行：

```bash
node scripts/lab.mjs --project ../projects/my-factory-site --port 9473
```

按项目清单安装、启用并核对全部依赖，挂载本项目主题和业务插件。状态保存在项目 `.wordpress-builder/local/`；此入口不会自动导入内容，也不会将本地后台数据库修改自动复制到线上。首次发布须核对内容与配置来源；邮件送达另行验收。

客户内容与媒体准备完成并启用 `seed.enabled` 后，在同一命令加 `--with-content` 执行本地导入，无需远端SSH。本地媒体ID与线上分开保存；普通重启保留后台编辑。已尝试导入的显式覆盖需 `--replace-content`，已有成功菜单重建再加 `--with-nav`。失败保留部分记录及附件，先检查回执再重试。默认请求WordPress6.9分支/PHP8.3，实际版本会回读；已有核心版本不同须保留数据并显式选择 `--wp`。完整操作和边界见 [本地预览合同](../../.agents/skills/MJ-WP-builder-setup/references/starter-project.md)。


```bash
cd ../projects/my-factory-site
node /absolute/path/to/wordpress-build-skill/MJ-WP-builder.mjs --project . check
```

### 3. 客户设计、字段与内容

先读 [`CUSTOMIZE.md`](CUSTOMIZE.md)。常见顺序：

1. 使用客户参考网站或已选定的 AI 首页设计图确定视觉方向；已有明确方向时直接实施。补齐产品、类目及手机布局，保持真实 HTML 与交互。
2. 把每个模块映射到原生内容或 ACF 字段，按 [编辑规范](docs/EDITOR-OWNERSHIP.md)安排后台入口，再实现客户模板和 CSS。
3. 使用初始化生成的 `project.json` 设置 title、domain、content markers；主机连接用 Harness 的 `ssh setup` 向导。
4. 填写 `site-plan.json` 与 `content/site-data.json` 中经过核实的资料、产品与类目。运行 `plan inspect` 和 `plan sync`。
5. 在真实 WordPress 后台编辑代表页面，保存并重开，核对前台输出。改配色只是客户设计中的一项，不代替模板重构。

通过 REST 上传 ACF 内容后，仍需核对原生草稿预览。2.22.26 的业务插件在受管类型的单条 REST 更新后衔接完整 ACF 修订，保留旧历史版本；不在安装或加载时回填旧记录。保存成功但修订失败会返回明确错误，保留同一记录并先对账。适用范围、升级及恢复方式见 [保存与草稿预览合同](../../.agents/skills/MJ-WP-builder-content/references/acf.md#保存回读与草稿预览)。

### 4. 部署与验证

```bash
node /path/to/MJ-WP-builder.mjs --project . doctor
node /path/to/MJ-WP-builder.mjs --project . deploy --with-content
node /path/to/MJ-WP-builder.mjs --project . cms-audit
node /path/to/MJ-WP-builder.mjs --project . audit-fields
node /path/to/MJ-WP-builder.mjs --project . verify
```

Codex 自主使用已有浏览器工具核对原始 URL、实际视觉和后台保存重开；`editor-audit` 仅检查实际启用的 editor patterns。询盘按[项目归因与验收说明](docs/INQUIRY-ATTRIBUTION.md#executable-acceptance)先 prepare 固定私有预期、使用返回字段提交一次，再以同一 operation 只读 readback；页面确认、准确入库、后台及实际收件分别记录。旧裸 `verify-form` 与固定截图命令明确退役报错。

首次部署用 `--with-content`；日常源码更新用 `update --scope theme|plugin|code`（主题/业务插件/两者；由 Agent 选择）。已导入项目若确需重导入，额外传 `--replace-content`，因为重新导入会覆盖 WordPress 后台编辑过的页面和 ACF 值。需要重建菜单时再加 `--with-nav`。日常 update 检查已启用依赖，不做全站配置；失败只恢复选定文件，保留数据库。新模板先更新代码再分配；`template assign <slug> --template default` 可切回原生默认。新增模型按 [模型扩展清单](../../.agents/skills/MJ-WP-builder-content/references/model-extension.md)执行。

## 行业方案示例

显式挖掘机演示包含两个已发布示例：Landscaping and Grounds Work、Utility Trenching and Drainage，以及 `/industries/` 目录和导航入口。后台 Industry 使用原生草稿、发布、预览、标题、摘要与特色图；ACF 管理 Challenge、Solution details 完整富文本、产品选择和 Inquiry。正文可插入表格、图片和视频。选择的产品按保存顺序展示，清空选择隐藏整个推荐模块，不默认列出全部产品。产品卡片按数量和屏幕宽度调整列数。

行业模板存在不代表目录已有内容，首次演示验收需同时检查已发布记录、媒体、目录、详情和导航。通用新客户数据仍不自动填入这些虚构应用示例；根据真实资料创建或替换内容，详见[CMS 内容模型](docs/CMS-CONTENT-MODEL.md)。

## 产品图片与画廊

真实客户项目在 `content/site-data.json` 中给产品指定 `image_key`、`image_alt` 和 `gallery_keys`，给类目指定 `hero_image_key`，给首页指定 `image_key`。对应媒体文件放入 `content/` 下的素材目录并在 `project.json` 的 `media.sources` 声明；先运行 `media`/`deploy --with-media` 形成 `content/media-map.json`，再首次导入内容。主题在产品卡片、类目卡片、详情画廊缺图时显示明确的图片占位框，避免空白崩版；占位框不冒充真实产品照片。至少检查首页、类目、列表和详情页的桌面与手机截图，点击画廊缩略图确认主图切换，并检查大图查看、前后切换、Escape 关闭与焦点返回。演示媒体仅随显式 showroom 进入本地项目。



## 插件基线

目录插件的版本由 `project.json.pluginVersions` 固定；新项目从仓库的 `config/wordpress-plugins.json` 取得基线。目前固定 Rank Math 1.0.279、Fluent Forms 6.2.14、FluentSMTP 2.4.1、Classic Editor 1.7.0、Site Kit 1.188.0、GTranslate 5.0.1、Tidio 8.0.1。安装时对照实际版本，已安装版本不符会停止，不自动覆盖。升级时先在隔离站验证，再更新项目版本锁。

| Plugin | 用途 |
| --- | --- |
| Advanced Custom Fields PRO 6.8.9 | CPT/taxonomy/page 字段；产品 Gallery/Repeater |
| Rank Math Free | SEO、sitemap、rich snippet |
| Fluent Forms Free | RFQ/询盘 |
| FluentSMTP | 使用配置好的企业邮箱发送表单通知；询盘收件人须逐站设置和验收 |
| Classic Editor | Classic PHP template + 长正文编辑体验 |
| Site Kit by Google | 默认安装启用；客户授权后连接 Search Console / Analytics，安装不代表统计或询盘转化追踪已完成 |
| Tidio | 默认安装启用官方插件；客户注册/登录并连接自己的 Project，Codex 接续外观、桌面/手机显示、接待与双向试聊；预装不等于已连接 |
| GTranslate | 默认安装启用官方插件，首次安装显示七语言免费即时切换器；后台 Settings → GTranslate 可调整，商业翻译默认推荐 Startup 订阅及域名/语言配置 |

此外安装客户项目自带的内容模型插件并启用主题。`init` 准备项目和依赖清单，本地预览与首次 provision/deploy 按清单安装并启用插件；复制目录并不等于已配置好邮箱或翻译服务。插件基线不包含额外页面编辑器或旧 MU SMTP。GTranslate 预装之外的可选能力按实际需求选择。

Tidio 接入由 Harness 现有 [Setup](../../.agents/skills/MJ-WP-builder-setup/references/plugins.md#tidio-live-chat)与 [Delivery](../../.agents/skills/MJ-WP-builder-delivery/references/release-verification.md#tidio-live-chat)负责：临时站可体验后主动引导账号连接，用户仅处理必要的本人确认，Codex 接续配置与验收。不需要逐页添加代码；保留主题全局 hook，不同时手工注入脚本。稍后开通可继续体验；换域名沿用同一 Project 并复核，代码更新保留绑定。插件免费安装与账户套餐分开，不自动购买，不替换已有表单或 Hostinger 邮件。

用户指定的 `vendor/acf-pro.zip` 随 Starter 克隆，并在首次部署缺少 PRO 时安装；默认建站流程不要求用户另行输入激活码。默认继续使用该包，不主动提出版本替换。只有用户明确要求安装 ACF 官方最新稳定版时，才用其从 ACF 账户取得的官方 ZIP 执行 `acf pro use --zip <absolute-path>`，部署替换后由用户在 WordPress 后台登录 ACF 账户完成官方激活。当前 `npm run test:acf-pro:lab` 覆盖六类 PRO 能力：嵌套 Repeater 与设置、图库多图顺序和两种返回格式、多布局 Flexible Content 与嵌套 Repeater、Clone Group/前缀与 seamless、Options 主/子页保存回读、ACF Block v3 持久化内容及服务端渲染；运行环境为 WordPress Playground 7.1.2 / PHP 8.5.8。Hostinger clean-site 测试另确认了 Starter 实际 Gallery/Repeater 字段和后台编辑器；仍未穷举所有字段选项、后台交互或全部字段类型。需先启动仓库的 9462 本地实验站；结果写入忽略目录 `.lab/evidence/acf-pro/`。

仅在用户明确要求安装 ACF 官方最新稳定版时，才从 ACF 账户取得官方 ZIP，并在初始化后的**客户项目**中切换来源：

```bash
node /path/to/MJ-WP-builder.mjs --project . acf pro use --zip /absolute/path/to/advanced-custom-fields-pro.zip
```

此命令校验官方包布局、CRC、版本和 SHA-256；通过后副本进入忽略目录 `.wordpress-builder/acf-pro.zip`。`setup`/`deploy` 会替换更旧的远端版本，并拒绝降级更新。替换后由用户在 ACF > Updates 登录账户激活；不把激活凭据写进 Git。更换项目来源可确保后续部署继续使用用户所选官方包。

## 后台编辑地图

| 后台位置 | 可编辑内容 |
| --- | --- |
| Products → 产品 | 标题、摘要、featured image、Gallery、服务折叠、quick specs/full specs、自由属性/包装表格、交期、工厂显示开关、FAQ、完整富文本产品说明、related products、CTA；旧主编辑器正文和旧文本字段保留读取回退 |
| Product Category Pages | 原生发布/草稿/预览/模板；每套模板一个完整 Category content 编辑区，右侧关联产品分类 |
| Products → Product Categories | 分类名称、slug、父子层级；产品归属继续使用该分类 |
| Industries（默认保留，按实际业务添加内容） | 标题、featured image、challenge/outcome、Solution details ACF 富文本 |
| Guides（旧站兼容） | 标题、正文、featured image、阅读时间/作者相关 meta |
| Business Profile → Factory profile | 私有单例记录的工厂配图、公司名/Logo/所在地/详情链接、简介与自由数据行；各产品共用，旧 option 值在后台首次访问时一次性迁移 |
| Business Profile → Site copy | 同一记录中的归档文案、404 和转化文案 |
| Business Profile → Business contact details | 全站公共邮箱、电话、地址、工作时间；Header/Footer 共用，主动清空隐藏对应输出 |
| Contact page content | 简介、RFQ checklist、form title/note、提交后步骤；一个真实询盘表单 |
| About page content | 公司介绍、可增删排序的媒体文字模块、Gallery 照片墙、FAQ；旧正文只在字段尚未保存时预载 |
| Home | Corporate V2：首屏、客户 Logo、类目、公司/交付/质量、应用、合作流程、关联文章、FAQ、共享询盘；旧布局保留，见 [首页合同](docs/HOME-DESIGN.md) |
| Appearance → Customize | Logo/品牌、topbar/footer 等显示设置；旧布局继续读取其扩展设置 |
| Pages | 按模板显示 ACF 模块或经典正文，并选择 WordPress template |

每个模块的编辑入口和旧数据迁移规则见 [页面编辑入口与 ACF 模块设计](docs/EDITOR-OWNERSHIP.md)。

公共联系方式从当前主题的旧 theme_mod 预载到 Profile 编辑器，首次保存后使用 Profile，已存空值不会恢复旧值；读取不创建记录或自动迁移。这四个字段使用稳定的 `field_profile_contact_*` key，私有 Profile 不开放 REST。显式 seed 的 `global_options.contact_*` 为新输入；旧 `theme_mods.contact_*` 输入仅写入 Profile，明确空值优先。只导入部分内容时，不重设未提供的首页/博客页绑定。更换主题身份前先在已知旧来源下保存资料并验证新消费者；任意第三方主题仍需适配，代码回退须保留 Profile 读取。SMTP 发件人、询盘收件人和作者邮箱另行维护。

## 文件地图

```text
theme/
  style.css                    # 设计 token 和全部样式
  inc/components.php           # 通用组件
  inc/page-data.php            # ACF/CPT 数据映射
  inc/template-loader.php      # 可选模板 registry/renderer
  parts/                       # header/footer/card/blog-card/hero
  templates/home/              # 4 类首页 layout
  templates/products/          # Standard / Simple 产品详情
  templates/categories/        # 1 类 Standard 类目 layout
  page-templates/              # WordPress page templates
plugin/starter-model.php       # CPT/taxonomy/ACF 注册
content/site-data.json         # 初始为空的客户内容结构
content/media-map.json         # Starter 默认空
config/editor-block-patterns.json
DESIGN.md                      # 设计系统真源
CUSTOMIZE.md                   # 品牌/内容修改指南
DEPLOY.md                      # 部署和验收清单
```

## 设计原则

`DESIGN.md` 记录当前视觉实现。默认布局采用白底、深灰文字和深绿动作色；产品图片保持完整比例，最终视觉以真实 WordPress 的桌面和手机截图评审。

- `--brand-*` 已接入主语义 token；仍需逐页检查少量硬编码色和颜色对比度。
- 无首页主图时采用文字首屏；产品/类目缺图保留简洁占位提示，有图时验证完整显示、alt 和加载。
- 卡片、fact、spec、blog、resource 是不同语义组件，不要做成完全相同的盒子。
- 博客、独立指南和普通长文章使用经典正文；固定布局页面的图文模块使用 ACF 富文本，参数和同类条目用 Repeater。
- 所有可见业务文案必须有后台编辑 owner。

## 安全边界

- 不提交 `project.json` 里的 SSH secret、SMTP 密码、WP admin 密码。
- SMTP 凭据写目标服务器 `wp-config.php`，仓库只保留占位文档。
- 不把 `.backups/`、`.wordpress-builder/`、`.deploy-state.json`、`.seed-state.json` 提交到 Git。
- 生产部署前必须备份并验证原域名。

## 相关仓库

- Harness 仓库：<https://github.com/jackzhang1314/wordpress-build-skill>
- Starter 历史独立发布仓库（未自动同步当前源码，不作为最新版建站入口）：<https://github.com/jackzhang1314/b2b-wordpress-starter-template>

当前 Starter 与 Harness 在上述 Harness 仓库内共同维护，源码位于 `examples/classic-b2b-starter/`。新客户项目通过该仓库的 `MJ-WP-builder.mjs init --from-starter` 创建；主仓库推送或本地打包不会自动更新历史独立仓库。

## 产品模板选择

产品使用 WordPress 原生 Template 下拉框，ACF 只编辑内容，不再提供重复的 Product layout。Harness 通过现有 `template assign` 分配特殊模板。旧项目的迁移与兼容边界见 [Starter 模板契约](DESIGN.md#产品模板选择)。

### 当前迁移与发行

2.21.1 按类目页用户反馈精简导航和产品卡片，整卡可点击、参数左右对齐，窄屏单列；2.21.0 实现类目 Standard 可重复图文模块、完整指南与共享询盘；类目字段与原生增删排序合同见下节。2.20.0 完善首屏参数的独立 Overview 编辑区、全行输出、证书资料列表和中性产品询盘样式。2.19.1 完善服务端存储策略、默认构建合同及独立验收说明；2.19.0 加入业务插件内的全站询盘归因模块，延续 2.18.0 的产品详情和 2.17.0 的迁移约束，保留主动清空的 Business Profile 值和显式原生 Default 产品模板；迁移边界见 [DESIGN](DESIGN.md#217-数据迁移边界)。当前包清单绑定项目/模型/路由合同和指定工具验收记录；Builder/Starter 版本以包 manifest 为准。例子样式的静态测试属于发行参考测试，客户重设计按真实页面和编辑行为验收。

### 询盘来源归因

业务插件在所有公开页加载第一方脚本，包括没有表单的页面。默认保留 90 天的 first touch、last non-direct touch，以及每次提交页的完整 URL；关联保存浏览器可见 referrer、UTC 时间和捕获状态。保留 UTM、Google/Bing 点击 ID、未知/重复参数及百分号编码；站内跳转和直接返回不会覆盖最近可识别来源。默认用 localStorage，受限时降级至 sessionStorage / 当前页内存。

Fluent Forms 询盘定义获得八个可读归因字段及内部编码通道，通知前验证解码入库，通道本身不进入记录或邮件。默认 `{all_data}` 和自定义通知均包含一次归因信息，FluentSMTP 使用项目既有发件/收件路线。迁移先保存表单备份，不改历史询盘或通知收件人。登录/支付表单排除，其他询盘须核对覆盖范围。

项目复制后先按 [独立归因构建与验收说明](docs/INQUIRY-ATTRIBUTION.md) 建立全表单清单；新项目的 `check` 检查声明源码；归因运行验收由 Codex 采集当前八字段实际值，在 `verify-form prepare` 前存为私有 JSON，单次提交后用同一 operation 的 `readback` 核对。可复用模块、表单范围、存储同意接口、边界和本地验收命令见 [Content 归因规范](../../.agents/skills/MJ-WP-builder-content/references/forms.md)。客户生产站、重定向和指定外部收件箱仍按实际站点验收。

## 产品详情页（2.18）

布局、字段、空状态、手机与交互的当前契约见[产品详情页设计方案](docs/PRODUCT-DETAIL-DESIGN.md)。Standard保留完整详情阅读栏与真实询盘侧栏，工厂配图卡片位于描述之前，相关产品最后；Simple仅保留相同首屏、完整Description与相同询盘侧栏。

产品的 **Certificates & documents** Tab 可增删证书/符合性文件：名称、适用说明、可选标识图与可选 PDF/图片原件。模块位于 Attributes 末尾、公司信息之前；无标识用图片原件缩略图或文档图标，链接打开上传原件。空字段不展示，不预置 CE/产品认证事实。

**Overview** Tab 可修改首屏参数名称和值/单位，自由添加、删除和拖动排序（最多12行，建议3–6），并设置询盘按钮文案；全部完整行在Standard与Simple两种模板中按保存顺序显示。完整技术表放 Attributes。资料模块也可承载真实规格表/手册，按型号、市场和适用范围命名；机械产品资料选择见上述设计方案。证书列表和产品询盘使用简洁黑白灰；错误/成功反馈保留语义颜色。

独立本地验收：向可丢弃 loopback WordPress 的 mu-plugins 安装 `scripts/fixtures/starter-editing.php` 与 `scripts/fixtures/product-detail.php`；先按编辑验收说明准备 starter-editing fixture，再执行 `EDITOR_TEST_URL=http://127.0.0.1:<port> npm run test:product-detail:lab -- --setup`。测试会创建和编辑明确标记的合成产品及共用 Business Profile，只能用于可丢弃测试站，不能在客户站运行。

图库放大查看器另有只读 UI 验收：`GALLERY_TEST_URL=http://127.0.0.1:<port>/<existing-product-route>/ npm run test:product-gallery:lab`。使用现有本地多图产品，检查六类视口、深色全屏蒙版、缩略图、键盘/关闭及背景滚动位置，不写入页面或询盘。

产品详情模板当前收敛为Standard（原生默认）与Simple；Simple只保留首屏、完整Description及相同右侧询盘，窄屏询盘跟随正文。旧命名模板分配迁移与共享字段保存规则见[模板套件](docs/TEMPLATE-SUITE.md)。

## Product category Standard

See [Category design and CMS contract](docs/PRODUCT-CATEGORY-DESIGN.md). The default category provides an optional image hero, optional dynamic products/pagination, reorderable media/text modules and an expanded buying guide with the shared RFQ form. Edit the category’s Media & text modules tab to add/remove/reorder custom sections or use the shared Business Profile factory source. Each row supports an image or uploaded video, an optional video cover and left/right placement; video uses native controls without autoplay. Empty optional content leaves no wrapper. These modules are editable examples and may evolve with a client design.

Explicit seed imports use registered product ACF fields for the complete supplied content. Category/industry media rows resolve `image_key`, `video_key` and `video_poster_key`; product documents resolve `badge_key`/`document_key`, and `gallery_keys` resolves the ordered gallery. Blank keys clear media, missing keys fail, and each destination keeps its own IDs. Existing projects review their owned seed script before applying a Starter update. Field shapes, omission/clearing and native readback checks are maintained in the [Content import contract](../../.agents/skills/MJ-WP-builder-content/references/acf.md#starter-seed-values-and-portable-media).

Native content acceptance: install `scripts/fixtures/category-content.php` as a uniquely named temporary MU helper in an owned loopback lab, then run `EDITOR_TEST_URL=<loopback-url> node scripts/test-category-content.mjs`. It creates and cleans only marked QA records; it does not run a whole-site seed. Remove the helper afterwards.

## 文章作者资料

在“用户 → 编辑用户”维护原生公开姓名与个人说明，新增Article author profile提供头像上传、公开职务及可选LinkedIn/X/Facebook/Instagram/TikTok/YouTube链接。文章沿用原生Author选择，同作者文章自动复用。 后台新建文章默认使用登录账号，后续编辑不自动更换署名；Author面板可在Screen Options中显示。CLI新建博客需显式提供目的站作者登录名：`post push` JSON使用`"author": "existing-login"`，seed的`news.author`使用现有登录名或明确启用的`starter_example`，创建前校验用户及`edit_posts`权限。跨站迁移需映射作者，不能直接复制数字ID；重复seed保留已有作者，历史`post_author=0`需备份后显式修复。正文末的白底细灰框模块不显示查看全部文章；简介为空隐藏整卡，头像/职务/社媒为空只省略对应内容。

首次启用内容模型插件默认创建独立Alex Morgan虚构示例作者，含本地384px小头像、完整简介及example.com示例社媒，便于了解填写方式。该小型头像是用户批准的发行资源例外，产品/公司图片仍不随行业中性包提供。默认profile是后台填写示范，不会强制把新文章作者改成此账号；明确示例news seed可分配它，既有文章作者不覆盖。更新源码不重置资料，主动清空或删除不会复活；发布真实客户站前换成准确的作者资料。头像/身份/介绍都不构成真实专业资质证明。

已有 term 类目内容迁移采用指定对象的增量步骤，见 [类目内容模型合同](docs/PRODUCT-CATEGORY-DESIGN.md#从旧分类内容迁移)。分类关系继续保留；日常编辑进入 Product Category Pages，而不是分类表单。

附件实现、存储配置、通知设置和实际验收见 [询盘附件规范](docs/INQUIRY-ATTACHMENTS.md)。


## 询盘成功后的感谢页

业务插件首次启用时创建 `/thank-you/` 原生 Page，页面标题和正文可在 WordPress 后台编辑，使用默认 `page.php`。新建 shared RFQ 的成功确认使用 Fluent Forms 自带的页面跳转；必填或附件错误不跳转。感谢页 noindex、不加入导航或 sitemap，初始化不覆盖已编辑内容。现存同名页面需明确选择，不能覆盖未知页面；普通源码更新不触发初始化，也不改已有表单确认。

已有 Starter 站须先备份、核对已发布公共 RFQ 清单，再限定插件更新、显式创建/选择感谢页并迁移 shared RFQ 的 confirmation；其他表单设置、邮件收件人和历史询盘保留。迁移函数与边界见[表单合同](../../.agents/skills/MJ-WP-builder-content/references/forms.md#starter-success-destination)，新增实际感谢页原始路径到项目 `livePages` 后完成 CMS、Contact/产品跳转、入库及对应收件验收。自定义 source、独立 Builder Core、external 历史表单不自动套用此迁移。

投放 Google Ads 时，可用感谢页网址作为转化条件，询盘选 Count One，并由 Site Kit 接入客户自己的 Google tag；无需 GTM。One 是每次广告点击最多一次，感谢页总浏览/刷新次数不等于真实询盘数。默认只预装 Site Kit，客户账户、标签和广告转化仍需单独接入验证。

行业详情的可编辑模块、图片/视频选择与空内容规则见[行业详情设计](docs/INDUSTRY-DETAIL-DESIGN.md)。显式 excavator showroom 包含园林与管线开挖两个完整示例；普通客户初始化仍使用空内容合同。

旧产品布局升级首次通过两次定向查询迁移，完成后使用小型版本标记，普通请求不再扫描旧字段。主题加载后的 WordPress metadata API 旧字段导入只迁移对应产品，保留原生模板选择及旧值归档；目标模板缺失或保存失败时保留旧数据供重试。绕过 metadata API 的原始 SQL 导入不触发这些 hook，须在有备份的受管迁移中清除 `starter_product_template_migration_version` 后再验证升级；普通内容更新无需清除。

## 正式完整发布与索引

新项目首次保持原生 noindex 供审核。按[完整发布清单](docs/RELEASE-CHECKLIST.md)审阅首页与用户选定核心分类页的内容/SEO 标题；其他产品/文章无需全部完成。Agent 填 `docs/release-checklist.json`，在已有正式发布授权内直接 `configure-seo --release` 开放 WordPress 原生索引并验证。仅部署成功不能称正式发布完成，必须主动提醒未开放项。手动时：后台设置 → 阅读 → 取消勾选建议搜索引擎不索引本站 → 保存，再回读。后续更新保留选择，感谢页和 Rank Math 单页 noindex 继续生效。允许索引不等于 Google 已收录。
