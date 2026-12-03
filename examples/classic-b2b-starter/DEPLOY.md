# Deployment Guide

本文覆盖 Starter 的 Hostinger 部署、首次内容导入、上线验证和回滚。手动复制文件只作为应急方案；优先使用 Harness。

> 当前 `--from-starter` 创建空内容、禁用 seed 的行业中性客户项目，并附 `site-plan.json`。先补充经过核实的业务事实和内容，再运行 `plan inspect` / `plan sync`。Factory profile 与 Site copy 已在本地 WordPress 后台验证；每个客户站仍需独立验收。

## 前置条件

- Node.js 22+
- Git、rsync、tar、gzip、PHP 语法检查可用
- Hostinger SSH 账号和私钥
- WordPress 6.4+、PHP 8.1+
- 已配置 HTTPS 和 post-name permalink
- 目标域名可访问

## 1. 创建项目

推荐使用 Harness 的 starter 初始化：

```bash
cd /path/to/wordpress-build-skill
npm ci
node MJ-WP-builder.mjs init client-site --root ../projects --from-starter
```

## 2. 本地检查

```bash
cd ../projects/client-site
node /path/to/wordpress-build-skill/MJ-WP-builder.mjs --project . check
```

检查包括结构、heading hierarchy、PHP syntax、ACF 绑定、zero-media、组件契约、editor patterns 和 seed contract。

## 3. 配置目标站点

在 `project.json` 填写真实标题与目标域名。SSH 由向导配置并回读。首次部署前，从 ACF 账户取得官方 ZIP，运行 `acf pro use --zip <absolute-path>` 将它私有接入项目，并在目标站按 ACF 的正常流程激活。

确认：

```bash
node /path/to/MJ-WP-builder.mjs --project . config
node /path/to/MJ-WP-builder.mjs --project . doctor
node /path/to/MJ-WP-builder.mjs --project . plan inspect
node /path/to/MJ-WP-builder.mjs --project . plan sync
node /path/to/MJ-WP-builder.mjs --project . ssh setup
```

## 4. 企业邮箱和询盘通知

Agent 先使用已有 Hostinger 授权核对邮件订单、套餐及邮箱，优先复用。仅在缺少首次权益领取、订单域名绑定或外部 DNS 设置时，引导用户完成对应步骤；已有可用邮箱后运行：

```bash
node /path/to/MJ-WP-builder.mjs --project . email-setup \
  --mailbox <企业邮箱地址> \
  --notify-to <用户收询盘的私人邮箱>
```

需要新邮箱且已核对激活订单、绑定域名和空余名额时，加 `--create-mailbox`；密码自动生成、私下保存并直接接入网站。已有邮箱优先复用获授权凭据，确实缺少时才隐藏输入。密钥只进入受保护的私有记录及目标站 `wp-config.php`，不进入对话、命令参数、共享日志或源码；命令不修改 DNS、不购买或开通新套餐。

Harness 用企业邮箱发信，将 Starter 表单通知直接送到 `--notify-to`，保持企业 From、指定收件人 To 和访客 Reply-To；同时创建缺失的企业邮箱来信转发，新规则保留副本，已有设置沿用。它会发送一封直接测试信。自定义/现有表单还需指定 `--form-id <RFQ表单ID>`。转发尚待确认时，网站通知仍可配置，命令退出 `2` 并报告待确认；请在私人邮箱点击 Hostinger 验证链接后，只读回读：

```bash
node /path/to/MJ-WP-builder.mjs --project . email-setup \
  --mailbox <企业邮箱地址> \
  --notify-to <用户收询盘的私人邮箱> --check
```

`--check` 不修改网站、不创建邮箱或规则，也不重发确认或测试信。转发激活与真实收件分别验收：核对直接测试信，再提交一条合成询盘核对对应通知，并由独立外部邮箱发往官网企业邮箱核对转发。正常收件、垃圾邮件和未查到分别记录；临时发件地址的合成邮件只作辅助结果，不能当成表单通知失败。

## 5. 首次部署

```bash
node /path/to/MJ-WP-builder.mjs --project . deploy --with-content
```

启用 `seed.enabled` 前应完成计划与真实内容审核。流程包括本地 check、远程备份、插件安装/激活、theme/plugin 同步、获准的 content seed、WordPress/Rank Math 配置、缓存清理、路由和数据库验证。

要重建导航时显式加：

```bash
node /path/to/MJ-WP-builder.mjs --project . deploy --with-content --with-nav
```

## 6. 日常源码更新

主题、插件或模板修改：

```bash
node /path/to/MJ-WP-builder.mjs --project . update --scope theme
```

单页正文、文章、导航和模板：

```bash
node /path/to/MJ-WP-builder.mjs --project . edit-page <slug> --file body.html
node /path/to/MJ-WP-builder.mjs --project . post push article.json
node /path/to/MJ-WP-builder.mjs --project . nav add --label Products --url /products/
node /path/to/MJ-WP-builder.mjs --project . template assign about --template page-templates/about.php
```

Agent 根据修改范围选择 theme/plugin/code；普通样式更新只更新主题。update 检查现有依赖、备份、同步所选目录、刷新必要缓存和路由并验证 livePages；不重复初始化或导入内容。失败仅恢复所选文件，不整库回退。新增模型与字段值按 [模型扩展](../../.agents/skills/MJ-WP-builder-content/references/model-extension.md) 分步验证。

## 7. 上线验收

```bash
node /path/to/MJ-WP-builder.mjs --project . cms-audit
node /path/to/MJ-WP-builder.mjs --project . audit-fields
node /path/to/MJ-WP-builder.mjs --project . verify
```

Codex 使用当前可用浏览器工具检查实际页面、后台和视觉；`editor-audit` 仅适用实际启用的 editor patterns。询盘先按[项目验收流程](docs/INQUIRY-ATTRIBUTION.md#executable-acceptance) prepare 持久化私有预期，使用返回的带 marker 字段提交一次，再以同一 operation 只读 readback。页面确认、准确入库、后台和对应真实收件分别记录，页面观察失败不自动重提。旧裸 `verify-form`、固定截图命令均已退役报错。

实际检查：

- [ ] 首页、产品、类目、行业、指南、About、Contact 均可访问。
- [ ] 每个路由只有一个 H1，没有跳级 heading。
- [ ] 产品规格、FAQ、类目内容、工厂信息均可在后台编辑。
- [ ] 新产品的 Product details ACF 富文本、Gallery、参数和 FAQ 在后台可保存、重开并在前台显示；旧产品的主编辑器正文回退仍可读。
- [ ] Contact 渲染 Fluent Forms，测试提交入库。
- [ ] SMTP 测试信、匹配的表单通知和独立外部来信转发均在指定邮箱核实，正常收件与垃圾邮件分别记录。
- [ ] `/sitemap_index.xml` 可访问，包含产品/指南/页面。
- [ ] 390/768/1440 无横向溢出，导航和表单可操作。
- [ ] 每张正式图片有 alt；无占位图残留在已上线内容中。
- [ ] 后台密码已轮换，凭据交付给站点所有者。
- [ ] 生产部署备份 ID 已记录。

## 8. 回滚

```bash
node /path/to/MJ-WP-builder.mjs --project . rollback <backup-id>
```

`rollback` 完整快照恢复仅允许实际可丢弃且获授权的测试站，并要求 `environment=test` 和 `recoveryPolicy=disposable-test` 双声明。默认 production/files-only 不允许完整 SQL 回滚；`update` 失败只恢复选定代码，`deploy` 失败按策略恢复自有代码，内容和配置需要按已记录旧值定点恢复。重要内容操作前后保留数据库备份；当前 Harness 默认备份不含公开根目录之外的询盘附件；默认询盘流程不要求另做附件备份，仅在项目明确需要恢复服务器附件历史时增加。详见 [备份与恢复边界](../../.agents/skills/MJ-WP-builder-delivery/references/backup-rollback.md)。

## 9. 交付

```bash
node /path/to/MJ-WP-builder.mjs --project . credentials show
```

输出后台地址、账号、邮箱和当前密码，交给站点所有者。上线后建议立即由用户修改密码或运行 `credentials rotate` 后再交付新凭据。


## 全站询盘归因发布门槛

按 [项目归因构建与验收](docs/INQUIRY-ATTRIBUTION.md)保留业务插件 module/JS、WordPress 公共页 hooks 和 `project.json.inquiryAttribution`。首次发布或插件/code 更新后，核验无表单的入口页及全部询盘表单/路由；Codex 自主检查入口与跨页旅程、采集当前表单八个实际归因字符串，传入 `verify-form prepare --route <route> --form-id <id> --fields <JSON> --attribution-file <private-file>`；使用返回字段提交一次，再运行 `verify-form readback --operation <UUID>` 精确核对同一新entry。准备通过不是已提交，readback通过只覆盖DB/归因；即使页面观察失败也先核对同一operation，不自动重提。检查同一条后台记录和目标收件箱完整链接。`update --scope theme` 不会上传业务插件的新归因代码；首次引入/修订模块选择 plugin/code 并备份，文件回滚不自动撤销表单迁移。SMTP 日志或一次默认 RFQ 成功不能代表全部表单/真实收件通过。

## 正式完整发布与索引

新项目首次保持原生 noindex 供审核。按[完整发布清单](docs/RELEASE-CHECKLIST.md)审阅首页与用户选定核心分类页的内容/SEO 标题；其他产品/文章无需全部完成。Agent 填 `docs/release-checklist.json`，在已有正式发布授权内直接 `configure-seo --release` 开放 WordPress 原生索引并验证。仅部署成功不能称正式发布完成，必须主动提醒未开放项。手动时：后台设置 → 阅读 → 取消勾选建议搜索引擎不索引本站 → 保存，再回读。后续更新保留选择，感谢页和 Rank Math 单页 noindex 继续生效。允许索引不等于 Google 已收录。
