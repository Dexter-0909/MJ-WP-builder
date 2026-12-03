# MJ-WP-builder Fork 说明

## 本包是什么

本目录是 **MJ-WP-builder 分发工作副本**：在授课老师明确授权「可以改造后再分发」的前提下，以原包为基线做最小合规改造，能力一条不少。

- 上游基线：`wordpress-builder-user-2.39.23-r17-a1c5ee5d5f4f96693459a48f49da74ce5e1fe9ed.zip`
- 上游产品：WordPress Builder 用户版 2.39.23 / 分发修订 17
- 本产品：显示名与目录名 `MJ-WP-builder`，版本 `2.39.23-mj.1`，fork 修订 1
- 原包只读基线保持不变。

本 fork **不是原创作品**。原作者的代码、文档、商标与第三方声明不因 fork 转移所有权；包内保留 `THIRD_PARTY_NOTICES.md`、WordPress 官方 vendor skills 的 GPL LICENSE、MIT notice 与字体 OFL 许可文本。不得把本包宣称为完全自研产品。

此前从零精简的 0.4.0/r6 自研包仍保留在工作区，仅作为 Free/PRO 双轨实现参考，不再是分发主线。

## 品牌改造范围

只改显示名与包名：

- 产品显示名、压缩包名、根入口：`MJ-WP-builder` / `MJ-WP-builder.mjs`
- 技能目录：`MJ-WP-builder`、`MJ-WP-builder-content`、`MJ-WP-builder-design`、`MJ-WP-builder-delivery`、`MJ-WP-builder-setup`
- npm 包名：`mj-wp-builder`
- **不改动** WordPress 运行时标识（插件目录、post meta marker、CPT slug、`.wordpress-builder*` 路径、CSS 类名），避免破坏既有站点数据与兼容性。

其余能力保持上游原样：5 个完整技能、28 个场景契约、`harness/lib` 全部模块、41 个随包测试文件（348 项用例）、Classic/Block Starter、showrooms 与 Hostinger 工作流。逐项判定见工作区的 `FORK-CAPABILITY-MATRIX.md`。

## ACF PRO

产品所有者于 2026-12-02 确认已取得 **ACF 官方书面商业捆绑授权**，因此按既定 B 路线保留全部 ACF PRO 能力：

- `examples/classic-b2b-starter/vendor/acf-pro.zip` 随包提供，v6.8.9，9,726,571 字节，sha256 `6dc25d3fe1b12b546bb64dd1ee8587f8da6293157dc7551634701fdc222c2725`。
- Setup 与首次部署在 ACF PRO 缺失时安装它；Repeater / Gallery / Flexible Content / Clone / Options Pages 全部保留。
- 工具不收集、不嵌入任何 ACF 激活码。
- **授权原件与往来记录未随包嵌入**；应由产品所有者单独归档备查。每位使用者仍须遵守适用于自身用途的 ACF 许可条款。详见 `examples/classic-b2b-starter/vendor/README.md`。

## 已补齐与已验证（2026-12-03）

| 项目 | 结果 |
|---|---|
| 字体许可 | Classic Starter `InterVariable.woff2` 的 `OFL.md` 已补齐；Block Starter 原有 OFL 文本保留 |
| 学员指令卡 | `docs/LEARNER-CARDS.md`（8 张分步卡 + 只读诊断卡）已补齐，README 已引用 |
| 依赖安装 / typecheck / lint / build | 通过 |
| 完整随包回归 | 348 项，345 pass / 0 fail / 3 skipped（3 项为原包自带的 `requires rsync in the test shell` 平台条件跳过） |
| `verify:release` | typecheck、lint、build、test、package:starter 全 PASS |
| 技能安装回归 / CLI 输出回归 | 8/8、11/11 通过 |

Windows 平台适配只改测试 fixture 的等价执行方式（`git check-ignore -z --stdin`、以本地文件系统模拟 `rsync -a --delete`），**未放宽任何生产 schema 或校验逻辑**；生产命令面向 Linux 目标主机，保持上游原样。

唯一改动的产品文件是根目录别名 `harness.mjs`：上游为指向 `harness/cli.mjs` 的符号链接，Windows 解压 ZIP 时常被还原成普通文本文件而使该入口失效，因此改为功能等价的实体兼容模块（仍导出 `main`，仅直接执行时启动 CLI）。`cli-output.test.mjs` 11/11 通过，`MJ-WP-builder.mjs`、`harness/cli.mjs`、`harness.mjs` 三个入口行为一致。

## 仍未执行 / 边界

- **真实 WordPress 代表页与询盘验收（线上阶段 5）未执行**：本地与回归通过不等于线上已部署或已验收。
- ACF 官方授权原件未随包归档，需产品所有者单独留存。
- 插件与 WordPress 版本为上游基线（2026-09/10 测试基线），不是「最新 / 安全」状态声明；正式发布前须重新核验。
- 账户登录、主机、域名、企业邮箱、其他商业插件由使用者自备自购。
- 本包不携带 Git 历史、客户数据、凭据或作者运行时状态。

上述线上验收完成前，不得宣称「已上线」或「已完成客户站验收」。
