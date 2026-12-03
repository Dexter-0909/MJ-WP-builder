# 正式完整发布与原生索引开关

适用于受管 source 新站首次正式发布，以及已由用户在后台开放、仍需补验收的站点。索引操作由 Delivery 负责；内容修改回 Content，主题输出修复回 Design，连接问题暂交 Setup 后返回。本流程不新建 Skill 或 SEO 插件。

## 必须完成的清单

“部署完成”和“正式完整发布”分别记录。公网待审核时必须明确告知用户索引未开放；取得或复用正式发布授权后，Agent 审查**首页和用户选定的几个核心分类页**，在已有授权内直接开放并验证。不要结束在“以后记得打开”。其他产品详情、文章无需全部完成；未就绪的单页继续草稿或 Rank Math noindex。询盘、视觉和 CMS 使用已有独立验收，不由索引检查替代。

1. 从项目实际页面选首页 `/` 和所有核心分类路径。分类可由已有 Page、CPT 或 taxonomy 实现，不为清单新增模型。
2. 查看原始 URL 的实际正文、图片和完整 `<title>`；内容真实、有买家价值，无示例占位/虚构企业事实；标题准确、与正文一致。不以 SEO 插件分数替代阅读，也不要求所有关键词优化完毕。 企业事实复用内容负责人已确认的资料或批次审校记录，并按[内容事实责任](../../MJ-WP-builder-content/references/search-quality.md#codex-生成与批量建页)核对正文及相关元数据；未确认的参数、认证或承诺先删去或保留草稿，不把 Agent 自查填写成用户已确认。
3. 新 source 项目有 `docs/release-checklist.json` 和 `docs/RELEASE-CHECKLIST.md`。Agent 填实际域名、核心路径、完整 SEO 标题、每页至少一段已审核心正文 `contentMarkers`；按真实阅读填写 `contentReviewed` / `seoTitleReviewed`，已有正式发布授权才设置 `approvedForRelease: true`。旧 source 项目可按 Starter 的 `config/release-checklist.example.json` 创建同样清单。不得为命令通过虚填。
4. 运行窄操作：

```bash
node <builder-repo>/MJ-WP-builder.mjs --project <site-dir> configure-seo --release docs/release-checklist.json
```

未指定清单文件时默认读取 `docs/release-checklist.json`。此操作持有现有目标锁，先核对目标 WordPress 身份及核心标题/正文，再只修改原生 `blog_public`；清 WordPress/主机缓存，验证原始核心 URL 的 HTTP 200、一个主标题、实际 robots/googlebot meta、X-Robots-Tag、canonical、robots.txt 和 Rank Math 实际 sitemap index/子地图中的核心 URL。其他空内容类型不要求一个固定子地图；XML 自身的 noindex 头不代表其内页面 noindex。公开验证不允许以当前 noindex 降级为“预览通过”。

5. 回读原生选项为 1、核心响应和实际网站地图通过后，保留私有 release 回执，明确告诉用户已开放搜索收录。`status` 显示实际开关和本地合同是否有相符回执。回执记录过去的核验，不能替代后来内容/设置变化后的定向检查；Google 是否收录单独用 Search Console 观察，不承诺已收录。

## 原生开关与单页策略

唯一全站开关是 **WordPress 后台 → 设置 → 阅读 → 搜索引擎可见性**。勾选“建议搜索引擎不索引本站”表示关闭索引；**取消勾选并保存**才是允许索引。对应 `blog_public=0/1`。

不能直接操作时，给用户上述精确路径/方向和保存动作，随后读取实际选项与核心响应。无法确认前保持“正式发布待完成”。用户已在后台开放时，release 命令直接核验并记录，不先关闭再开放。

原生允许索引不会取消 Rank Math 单页/类型 noindex。任何适用的 meta/响应头 noindex（包括 none）仍生效；感谢页按指定 Page ID 继续 noindex 并排除于 sitemap。保留主题正常 `wp_head()` 与 Rank Math 元数据职责，不在主题、插件 activation 或普通配置中硬编码全站 noindex，也不批量改写单页 SEO 数据。

## 新站初始策略与保留

新 Starter/custom source 声明 `seo.initialIndexing: "noindex"`，只表达首次意图，不是持续覆盖后台选择。`provision` 在异步安装前保存私有新安装身份，SSH 可操作后、客户代码/内容上传前设置并回读 0；`--no-deploy` 同样执行。Hostinger install 没有创建即 noindex 参数，因此不承诺开通到 SSH 就绪之间绝无公开窗口。noindex 不是访问控制。

确认自行开通且确实为新站的直接 SSH 首发目标，在首次发布授权内先运行 `configure-seo --prepare-review`。缺少本地初始化回执不能证明远端新站；既有运营站不重新运行此步骤。旧项目缺少初始策略时保留原值。首次初始化成功后，重复 deploy、update、普通内容维护和插件重新激活保留用户后来的原生选择；本地预览首次已有 noindex 初始化也不在每次启动时覆盖选择。

## 失败与未知结果

标题/正文与清单不符时不开放。原先为 0、本次开放后验证失败时，只尝试恢复该原生选项并回读；原本已为 1 的站不自动关闭。不恢复 SQL、不重新部署/导入内容、不重置 Rank Math。原生后台写入不受 Harness 锁约束；该锁和期望值检查不是所有外部写者的事务隔离，未知/冲突结果必须先读取实际状态再修复，不宣称恢复成功。

初始化/异步安装响应丢失时先核对原目标和私有回执，不重放未知安装或生成密码覆盖已存凭据。保留失败回执和恢复结果；修复实际问题后接续完整清单。

依据：[WordPress Reading](https://wordpress.org/documentation/article/settings-reading-screen/)、[Google noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)、[robots meta 与响应头](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)、[Rank Math noindex 排查](https://rankmath.com/kb/error-submitted-url-marked-noindex/)。
