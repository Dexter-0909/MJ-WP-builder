# 运行与验收脚本

客户建站和维护从 [Router](../.agents/skills/MJ-WP-builder/SKILL.md) 进入。

- `harness-doctor.mjs`：只读检查；安装授权内使用 `--setup` 安装锁定依赖、构建并注册五个完整 Skill。
- `lab.mjs --project <site-dir> --port <free-port>`：客户独立本地 WordPress 预览；`lab-wp.mjs` 操作该预览。
- `build.mjs`、`package-starter.mjs`：构建 CLI 和打包 Starter。
- `test-*.mjs` 与 `fixtures/`：按需使用的合成验收工具。先阅读目标、依赖与写入范围，仅限获授权的独立测试环境；不把全部脚本当作客户必经流程。`local-content.php` 和 `local-plugins.php` 也是本地运行依赖，不能删除。
- `reference-site.mjs` 与 `build-block-starter.mjs`：仅显式要求对应参考/Block 工作流时使用。

首次发布、日常更新和恢复使用根 `MJ-WP-builder.mjs`。不复用作者指针、数据库或凭据；脚本存在不授予外部写入权限。

## 检查和维护工具

以下工具及其依赖随包保留，按实际目标选用，不是新站必须逐个运行的步骤。

| 工具 | 用途与适用范围 |
|---|---|
| `hostinger/check-assets.mjs` | 只读检查页面图片、脚本和样式的状态与内容类型，含 srcset。 |
| `hostinger/check-preview.mjs` | 只读检查原始 HTTPS 地址、内容标识和审核缓存响应。 |
| `hostinger/preflight.mjs` | 验证显式目标；只有传 `--connect` 才读远端 WordPress、目录和 noindex 状态。 |
| `hostinger/rest-session.mjs` | 原生后台登录和 REST nonce 会话 helper；凭据只来自对应项目。 |
| `hostinger/theme-baseline.mjs` | 读取并比较远端主题/插件文本文件基线；插件模式沿用旧 site-model 合同。 |
| `hostinger/remote-preflight.mjs` | 旧 b2b-equipment Block 主题的文件变化与数据库模板覆盖冲突检查。 |
| `hostinger/incremental-deploy.mjs` | 旧 b2b-equipment/site-model 专项增量上传、备份和回读；有外部写入，不能用于默认 Classic 更新。 |
| `hostinger/remote-resolve.mjs` | 同一旧 Block 合同的模板覆盖备份、重置与恢复；有数据库写入，先核对目标与授权。 |
| `hostinger/remote-resolve-check.mjs` | 对上述专项恢复创建、恢复并清理合成覆盖；仅授权测试环境，不能当只读检查。 |
| `wordpress-ready.mjs` | 校验本地 WordPress 就绪证据、实际 PHP/WP 版本与 REST 状态。 |
| `verify-release.mjs` | 运行随包工具回归与构建打包检查；支持 ZIP 无 `.git`，不声称覆盖完整 main 测试。 |

Block 专项工具依赖 `examples/b2b-block-starter/scripts/release/` 中的五个纯模块和 `update-preflight.mjs`。后者 `--snapshot` 可读取显式主题目录；其远端覆盖检查分支沿用旧本地 Docker/9491 合同，本包不创建该作者演示环境。纯模块可用于文件基线、差异和备份校验；不要把旧环境约定应用到新 Classic 客户。
