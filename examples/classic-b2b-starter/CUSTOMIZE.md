# Customization Guide

本指南把技术示例变成客户站。顺序：客户资料与参考网站/选定设计图 → 页面模块与编辑字段 → 客户模板和样式 → 图片/内容 → 表单/邮件 → SEO → 验收。Starter 外观可重做；复用默认插件和已验证的内容/询盘接法。

先在客户项目的设计文档中用一张表记录“模块 → 内容来源 → 后台入口 → 字段类型”，具体见 [编辑规范](docs/EDITOR-OWNERSHIP.md)。AI 首页图确定排版和视觉方向后，需实现真正可编辑的文字、图片、按钮和表单，并补齐手机与其他页面；不要将整张设计图铺成网页。

## 1. 品牌 token

以下变量是当前示例主题的接法，客户设计可替换字体、版式和组件外观；保留这些变量时应使其继续生效。当前 `theme/style.css` 声明了三个品牌变量：

```css
:root {
  --brand-primary: #202826;
  --brand-accent: #215D50;
  --brand-surface: #F2F4F3;
}
```

三项品牌变量已经接入语义颜色，并可在 Appearance → Customize → Brand colors 调整。修改后仍需逐页检查对比度、硬编码残余和真实内容。

| Token | 当前职责 |
| --- | --- |
| `--brand-primary` | 标题、导航文字、footer、深色面 |
| `--brand-accent` | 主按钮、链接、active state、focus |
| `--brand-surface` | 浅色 section、空状态和组件背景 |

检查正文对比度至少 4.5:1，控件和焦点状态按 WCAG 2.2 核对。完整现状见 `DESIGN.md`。

## 2. 站点身份和全局信息

| 内容 | 后台位置 |
| --- | --- |
| Site title / tagline | Settings → General |
| 联系邮箱、电话、工作时间 | Appearance → Customize → Contact & Brand Info |
| Topbar/footer 文案 | Appearance → Customize |
| Homepage stats/CTA | Home page ACF 或 Customizer，以后台字段 owner 为准 |
| 工厂 facts/certifications | Business Profile → 唯一 Business profile 记录的 Factory profile 字段 |
| Archive intro、404、response promise | Business Profile → 同一记录的 Site copy 字段 |
| Contact intro/checklist/form note | Contact page content |

项目改造时应把这些内容交给可验证的后台 owner；当前仍有硬编码默认文案，需逐项核查。

## 3. 页面与模板

默认使用 Home corporate、Product standard、Category standard 一套连贯模板。以下其他布局用于已有项目兼容或明确的定制需要：

| 内容 | 模板选择方式 |
| --- | --- |
| Home | Home page 的 ACF `home_template`：corporate / product-led / conversion / industrial |
| Product detail | 原生 Page Template：Standard（默认）/ Simple；每套模板一个完整 ACF 内容区 |
| Product category | Product Category Pages：仅 Standard 默认模板及一套完整内容编辑区，右侧关联分类 |
| About / Contact / Landing / Case study / Factory capability / Resource center / Catalogue | WP Admin → Page Attributes / Template |

模板只决定版式；文案和字段仍在 CMS。修改共享模板会影响使用它的内容。

## 4. 内容模型

| 数据 | 后台入口 |
| --- | --- |
| Products | Products → Products |
| Product category pages（丰富类目内容） | Product Category Pages；原生发布、预览和模板选择 |
| Product categories（产品归属与父子层级） | Products → Product Categories |
| Industries（可选） | 已有内容或明确启用时显示 Industry |
| Guides（历史兼容） | 已有内容时显示 Guides；新站选型文章放 Posts / Blog |
| Blog / News | Posts |
| Pages | Pages |
| Factory profile | Business Profile → Business profile 记录；上线前验证保存回显 |
| Site copy | Business Profile → Business profile 记录；上线前验证保存回显 |
| Contact content | Contact page ACF |
| Product details / About story | 对应产品或 About 页面中的 ACF 富文本字段；旧正文在新字段尚未保存时预载；保存空值后不回退 |

产品参数和 FAQ 当前使用 Repeater 子字段，产品图片使用 Gallery，固定产品说明使用 WYSIWYG。旧文本行仅作回退。工厂与类目的部分示例字段仍为分隔符文本行；客户项目新增或改造这些模块时优先使用 Repeater（名称/值/单位、步骤/说明）与 File/Link，并按 [编辑规范](docs/EDITOR-OWNERSHIP.md)处理旧值，不要求用户学习分隔符语法。

改内容模型后必须跑：

```bash
node /path/to/MJ-WP-builder.mjs --project . cms-audit
node /path/to/MJ-WP-builder.mjs --project . audit-fields
```

## 5. 媒体

Starter 发行包默认零媒体；客户项目可用 `media.sources` 引入有授权的图片，空 `media-map.json` 不会阻止首次导入。当前产品/类目组件保留明确的图片占位，首页缺图时使用内容布局；客户外观可重新设计这些状态。图片 alt、来源、页面加载和视觉仍需在真实 WordPress 验收。

正式图片路径：

1. 产品/指南/页面：WP Admin → 对应内容 → Featured image。
2. 产品 gallery：Product 的 ACF Gallery；旧单图 slots 仅为历史值回退。
3. 长篇图文图片：在该模块的 ACF 富文本或文章经典编辑器中使用 Media Library；产品画廊通过 Gallery 管理，不把画廊塞进富文本。
4. 站点图标：Appearance → Customize 或替换 `theme/assets/favicon.svg`。

每个正式图片填写 alt text。不要把真实照片提交进 Starter 源码。

## 6. 表单

Contact 新页面由模板自动放置询盘表单；旧页面如果正文中已有稳定 shortcode，继续按旧正文渲染且不会重复显示：

```text
[starter_rfq_form]
```

修改字段在 WP Admin → Fluent Forms。样式由主题控制；全站归因由业务插件负责，不能只在 Contact 模板加入追踪。先按 [询盘归因构建与验收](docs/INQUIRY-ATTRIBUTION.md)登记所有询盘表单/路由/实际输入名及收件人，保留 PHP/JS、全站 WordPress head/footer hooks、八个 hidden 字段和内部通道，并配置项目的 retention/internal hosts/consent。表单通知发送依赖 SMTP。逐表单验证：

```bash
node /path/to/MJ-WP-builder.mjs --project . verify-form prepare --route <route> --form-id <actual-id> --fields '<exact-fields-json>' --attribution-file <private-eight-field-json>
# Codex 使用返回的带 marker 字段，按实际页面提交一次。
node /path/to/MJ-WP-builder.mjs --project . verify-form readback --operation <operation-uuid>
```

Codex 自主选择浏览器工具检查入口、表单和实际确认；prepare之前从当前表单采集已绑定的八个归因字符串，存入私有JSON纯对象，排除内部wb_attribution_payload。新项目声明 `inquiryAttribution.required: true` 时必须提供该预期；prepare只固定私有意图，readback只核对准确DB/归因。页面观察失败仍核对同一operation，不能自动重提。单次通过只覆盖所选路由/表单；分别检查页面确认、同件后台记录及目标收件箱通知的来源字段和完整链接。真实收件箱收到匹配通知才算邮件链路通过，旧裸调用/自动浏览器流程不再执行。

## 7. 邮件

使用 Hostinger 企业邮箱发件，将网站询盘通知直接送到用户指定的私人邮箱（例如 Gmail）；客户直接发往官网企业邮箱的来信，再由 Hostinger 转发到同一私人邮箱。Agent 先核对订单和现有邮箱，优先复用，再运行：

```bash
node /path/to/MJ-WP-builder.mjs --project . email-setup \
  --mailbox <企业邮箱地址> \
  --notify-to <用户收询盘的邮箱>
```

需要新邮箱且已有激活、绑定域名并有空余名额的邮件订单时，加 `--create-mailbox`；Agent 自动生成、私下保存密码并接入网站。已有邮箱优先复用获授权凭据，确实缺少时才隐藏输入，不写入命令、聊天或源码。命令不领取首次权益、绑定新邮件订单域名或修改 DNS；只引导用户完成实际缺少的步骤。

命令设置 SMTP、开启 Starter 询盘通知、创建缺失的来信转发，并向私人邮箱发送直接测试信。转发须在私人邮箱点击 Hostinger 验证链接，然后用相同地址加 `--check` 只读回读，不重复发信。最后分别确认真实表单通知和独立外部来信转发正常收件；临时发件地址的合成邮件只作辅助结果。完整配置与验收见 [部署说明](DEPLOY.md#4-企业邮箱和询盘通知)。

## 8. SEO

1. 使用 Harness 配置 Rank Math 基础选项；不以连接 Rank Math 账户为建站前提。
2. 检查 `/sitemap_index.xml`。
3. 每个产品/指南设置 SEO title、description、focus keyword。
4. Product 使用 Rank Math product snippet；guide/article 使用 article snippet。
5. 上线前移除 noindex，确认 canonical 指向正式域名。

## 9. 改造时一起核对的技术接点

| 内容 | 原因 |
| --- | --- |
| CPT slug `starter_product` / `starter_category` / `starter_industry` / `starter_guide` | 模板文件名、queries、seed 和验证依赖 |
| `Starter\Theme` / `Starter\Model` 命名空间 | 组件和函数引用 |
| 类目内容 adapter 与分类关联 | 内容页是 rich ACF owner；qualified term ID 只用于未迁移归档 |
| `[starter_rfq_form]` shortcode | 解耦 Fluent Forms form ID |
| `main.shell` 与现有导航/面包屑选择器 | 当前 CSS 和部分静态检查依赖；替换结构时一起调整，不能当作必须沿用的客户外观 |
| heading 层级、skip link、键盘操作 | 新设计也需要验证的可访问性行为 |
| `content/media-map.json` schema | seed/media 流程依赖 |

这些是工作依赖，不代表禁止客户定制。如果确实要重命名 CPT，必须同时修改模板文件名、plugin 注册、seed、project content counts 和测试。纯外观重做无需变更 `sourceProfile: starter`；只有实际更换项目技术合同才考虑 custom，不用切换 profile 绕过失败检查。

## 10. 修改后的验收

```bash
node /path/to/MJ-WP-builder.mjs --project . check
node /path/to/MJ-WP-builder.mjs --project . cms-audit
node /path/to/MJ-WP-builder.mjs --project . audit-fields
node /path/to/MJ-WP-builder.mjs --project . verify
```

视觉、响应式、交互和原生后台保存重开由 Codex 按本次页面自主检查、取景与对照；`editor-audit` 只用于实际启用的 editor patterns，不是四种 Classic 页面编辑的通用门槛。固定截图命令已退役，不以图片文件存在代替视觉通过。

本地全量测试在 Harness 仓库根目录运行：

```bash
npm run typecheck
npm run lint
npm test
```
