# Starter Project

New sites default to `init --from-starter`, including fully custom visual designs and field models. Keep generic init for an explicit user choice or a documented technical constraint. Existing owned projects continue in place; do not initialize again for redesign or maintenance.

## Initialize the selected workspace

Before requirements/design work, Codex verifies or prepares a directory dedicated to the new site, following the [planning entry](project-agents.md#before-source-initialization). Keep it outside the shared Harness and other website roots; sibling customer directories can share one installation. Reuse the user's actual workspace without adding another project-name folder inside it. Save the brief, mockups and selection there. After selection, use the same directory:

```bash
node /absolute/path/to/MJ-WP-builder/MJ-WP-builder.mjs init <project-name> --into /absolute/path/to/site-workspace --from-starter
```

`--into` selects that exact directory, which may already contain planning documents, assets, Git and `.codex` configuration. Both Starter and custom init preserve existing files, Git history/branch and the explicitly linked current summary; AGENTS receives its managed project segment and `.gitignore` gains the project privacy patterns. They add missing source files after checking the candidate. Codex then updates the existing summary with the actual initialized source and next task; init does not rewrite its planning status or establish website acceptance.

Ordinary documents/data under `content/` and `scripts/`, including Git-tracked planning files, do not by themselves establish an existing website. They remain in place when they do not conflict with the files required by this initialization. Executable source in those folders still requires reconciliation; a required candidate source/data path already present or retained in Git's index/HEAD rejects before publication. The refusal identifies the actual relative file, rather than rejecting these two folder names. Keep the original file and inspect the project; do not overwrite it or silently skip required source. Other reserved code roots and explicit website/runtime markers retain their existing protection.

Source/code roots, a prior managed website entry, WordPress configuration or runtime/deployment records block fresh initialization even when `project.json` is absent. A tracked source deletion also remains existing-project evidence. Harness/source-template overlap and nested website roots are rejected using real paths, including aliases. Conflicting file types or document symlinks reject before publication; a planning document changed during preparation is preserved and initialization stops. Inspect the original project instead of deleting files or bypassing the refusal. If file writing is interrupted after publication starts, inspect the actual created files and preserve the original documents before any retry; the operation is not an all-files transaction.

For a new directory that has no planning files yet, the original form still creates a child under the selected parent:

```bash
node MJ-WP-builder.mjs init <project-name> --root ../projects --from-starter
```

`--root` and `--into` are exclusive. Without `--into`, an existing target directory is still rejected. Initialization prepares customer source and its entry; it does not register a Codex sidebar project or start WordPress.

Starter projects use `sourceProfile: starter`. Reuse its plugin, form, media and CMS wiring, then let Design implement the client's visual direction. Colors, fonts and layout examples are replaceable; changing models/routes/components requires updating their bindings and checks together. A visual redesign alone does not require a custom profile.

New clients start with disabled seed and a draft `site-plan.json`. Gather verified business facts and actual product data before enabling import. Run `plan inspect` for missing facts and `plan sync` to derive routes. See the [V2 Starter workflow](../../MJ-WP-builder/references/starter-v2-workflow.md).

`init --from-starter --showroom excavator` creates a local demonstration only; all remote commands are blocked. The packaged Starter stays industry neutral.

For custom source projects, use `sourceProfile: custom`; do not force Starter templates or components. Both `init` and `init --from-starter` copy the same theme-independent attribution module into the owned business plugin and declare `inquiryAttribution` as required. They copy `docs/INQUIRY-ATTRIBUTION.md` with the project build/acceptance steps. The generic path does not copy Starter content models or visual templates for this feature.

For every new inquiry site, hand off through Router to Content’s [forms contract](../../MJ-WP-builder-content/references/forms.md): inventory all inquiry forms/routes, verify actual activation and scope, choose retention/internal hosts/consent, and have Delivery run exact per-form attribution/DB/admin/inbox acceptance. Creating the source files alone is not proof that the production script or mail chain works.

Plugin baseline, version pins and official-package recovery belong to the [Setup plugin contract](plugins.md). Content's [content model](../../MJ-WP-builder-content/references/content-model.md) owns CPT/taxonomy/record planning.

New source projects use the user-specified ACF PRO package at `vendor/acf-pro.zip` by default; ordinary setup does not ask the user to enter an activation key. Keep using it unless the user explicitly asks for the latest official ACF stable release. In that case, stage the official ZIP obtained from the user's ACF account with `acf pro use --zip <absolute-zip-path>`, deploy it to replace an older remote version, and have the user activate it in the WordPress admin. The deployment refuses to downgrade a newer remote package. Package behavior and feature-test scope are in `examples/classic-b2b-starter/vendor/README.md`; never copy account credentials into the shared Starter or Skill distribution.

## 完整本地预览

在 Harness 仓库运行 `node scripts/lab.mjs --project <客户项目目录> --port 9473`。它读取该项目的 `requiredPlugins`、`pluginVersions`、`acfPro`，安装并启用全部规定插件，挂载项目 theme/plugin，启动只监听 loopback 的持久化 WordPress Playground。状态存放在项目忽略目录 `.wordpress-builder/local/`。缺版本锁、版本不符、安装或激活失败时启动失败；实际版本与启用回读写入 `artifacts/plugins-ready.json`。不要仅依据 project.json 或静态 check 声称站点插件已齐全。首次安装 Rank Math 后复用线上 SEO 初始化：跳过可选账户连接、启用项目公开内容的 SEO 编辑面板与 ACF 集成。已完成配置的站点重启不覆盖管理员设置。

不带 `--project` 的 `npm run lab` 是工具的最小测试 fixture，不是完整 Starter 预览，不能作为客户交付。局部编辑测试环境也必须在交给用户之前补齐插件并回读。

本地启动不会自动 seed、覆盖已有内容或同步后台数据库到远端。首次发布前核对本地后台新增/修改的页面、ACF、媒体、菜单和插件设置，明确哪些已回写项目内容文件、哪些还需迁移；未核对不得承诺所见即上线。线上仍按同一清单安装/启用，并独立配置域名、SEO 与邮件。Playground 验证插件/CMS，不代表 Hostinger/PHP/MySQL/SMTP 环境等价；邮件单独记录未配置、已配置、实际收件状态，测试邮件捕获不能当成真实送达。

### 新站链接设置与已有预览保留

新 `init`/`init --from-starter` 项目明确写入 `project.json.permalinkStructure`，默认 `/%postname%/`。需要日期等其他 WordPress 格式时，由 Agent 在第一次本地启动前依据文章规划选择。全新本地预览与首次/full publish 复用同一原生核心配置和严格回读；本地实际值记录在 `artifacts/core-options.json` 与 `environment.json`。这不是要求客户手动配置技术字段。

已有本地安装重启不重置核心选项，改项目文件也不会自动改已有网址。缺少该字段的历史项目保留已保存的链接格式；首次发布前先核对源 WordPress 的真实文章 URL、目标设置与已登记地址，再明确补入一致的选择。已有站点的格式变更需要单独的旧地址/跳转计划，不能为了通过校验而删除旧地址或直接重置数据库。普通线上 `update` 保留 permalink 配置。Plain/query 或无尾斜杠的 native URL 仍受各个消费工具已说明的限制，不应伪造成静态 slug URL。初次启动在配置完成前失败时，保留状态并核查实际选项；重新启动不是重新初始化的授权。

端口已监听或首页返回200不代表本次初始化步骤全部完成。开始 REST 内容操作前，等待本次启动写出的最终 `environment.json`，再读取对应 `connection.json` 并只读确认目标 REST 返回预期状态；已有预览须核对回执已在本次启动更新，不能仅依赖旧文件存在。启动中的短暂跳转先记录并查证；不要放宽内容写入的重定向保护或重复未知写入。

客户内容准备后，在项目 `project.json` 明确启用 `seed.enabled`，由 Agent 选择空端口并运行：

```bash
node scripts/lab.mjs --project <客户项目目录> --port <空端口> --with-content
```

此公开本地入口直接使用项目配置的媒体源与 seed 脚本，通过原生 WordPress API 导入附件、内容、ACF、关联及首次导航，不要求远端 SSH。本地映射/导入状态只存 `.wordpress-builder/local/artifacts/local-media-map.json` 和 `local-content-state.json`；远端 `content/media-map.json`、`.seed-state.json` 保持独立，部署按远端ID重新解析。失败可能已经写入部分记录，须检查保存状态和数据库，再显式重导；不自动清库或重放。

后续普通重启不带 `--with-content`，保留编辑器修改。已经尝试过导入时，只有明确要覆盖本地编辑才带 `--with-content --replace-content`；已有成功导航默认保留，重建另带 `--with-nav`。失败的首次导入恢复仍会建立首次导航。先停止自己拥有的该项目预览进程再重启，不能同时写同一持久化数据库。媒体源文件按文件名stem引用，重复key拒绝；本地仅导入当前允许的图片/PDF/MP4，具体媒体渲染与上传能力仍需实际验收。

本地默认请求 WordPress6.9 分支（允许6.9.x安全修订）/PHP8.3，同时写入Blueprint的 `preferredVersions`，站内实际版本回读到 `artifacts/environment.json`。可用 `--wp <版本> --php <版本>` 指定；明确指定WordPress三段版本时要求完全一致，`latest`不锁版本但仍回读。不一致时拒绝启动成功，也不自动降级已有核心。旧预览实际核心若不同，保留其数据，按实际版本显式选择或为新版本建立独立项目。需要认证REST读回时，使用 `node scripts/lab-wp.mjs --project <客户项目目录> <现有REST客户端命令>`；它读取该项目忽略目录内连接，只允许loopback，不是远端WP-CLI或部署工具，不输出应用密码。

大表单（尤其嵌套 Repeater/Gallery）需核对 PHP 接收上限，不能把界面控件数量等同于实际提交变量数。本地默认在 PHP 首次请求前设置 `max_input_vars=5000`；可由 Agent 在启动命令加 `--max-input-vars <1000至100000的整数>`，按实际表单调整。`environment.json.phpIni.max_input_vars` 严格回读实际值，不一致则启动失败。保存验收仍须使用原生“更新”，确认保存完成、重开值保留，并比较其他 ACF、媒体与关联值；配置成功不能代替业务验收。

不要用 `ini_set` 或运行中的 MU 插件修改 ini 文件修复这一启动限制；停掉自己拥有的预览，再使用同一项目和原数据库重启，不带 `--with-content`。标准入口使用固定版本 Playground 的公开启动与 Blueprint API，单个 PHP 实例处理本地请求，初始化全部完成后才监听 loopback；不提供并发性能保证。此配置只影响本地预览，Hostinger 实际上限独立回读，不自动修改生产环境。

自定义 init 的参考主题/业务插件最低版本应与默认本地运行环境相容；客户增加新 API 时，再依据实际接口选择所需最低版本，并同步本地/部署环境。激活错误中的 `plugin_wp_incompatible`、`plugin_php_incompatible` 或依赖错误码属于 WordPress 原生要求检查：核对头部声明、实际 API 与当前环境，修正真实不一致；不得跳过检查，也不得为了过关自动重装核心或清空已有数据库。失败后没有本次 Ready 回执，不能继续内容写入。

从独立客户目录调用本地客户端时，使用 Harness 的绝对路径加 `--project <客户目录>`；客户端按自身来源定位配套构建产物，不从客户当前目录选择同名脚本。未传 `--project` 的历史最小 fixture 连接仍相对当前目录，不把它当客户站入口。保持 loopback 与 source 检查；这个 helper 不连接公网、配置 SSH 或部署代码。
