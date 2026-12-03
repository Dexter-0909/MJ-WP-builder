# Hostinger Account

## Account and target setup

Verify Hostinger access before remote setup:

```bash
node MJ-WP-builder.mjs hostinger setup --install --connect
```

Use official Hostinger CLI/API for account operations; browser authorization belongs to the account owner. Inspect the installed CLI help and the target account's actual capabilities. CLI 3.35.0 was used in the recorded tests: `hostinger wordpress installations list` takes `--username <hosting-user> --domain <domain>`, not a positional username.

Website creation and WordPress installation are asynchronous. Query websites before/after creation, check for an existing installation before submitting install, and poll the filtered installation list before SSH/WP-CLI work. A queued job is not a completed install; an invalid existing install needs diagnosis. The CLI/API provisions the account/site; WP-CLI manages the installed WordPress.

`provision` is for new `source` projects. It resumes an existing installation only when the project has matching private provisioning credentials or a deployment record; otherwise use `adopt`/external. `provision --no-deploy` still installs required plugins and performs writes.

### Website inventory and provider failures

`sites`, `provision` and SSH discovery read all website pages using the returned pagination metadata. Incomplete or inconsistent pages stop discovery; they must not be treated as an empty account or an absent target. Null-domain records and same-domain records on different accounts are retained. Provisioning selects the verified order/user; SSH requires unambiguous ownership and checks all exact matches before parent-domain fallback. These bounded checks do not provide an atomic account snapshot.

Failed Hostinger processes retain safe `diagnostic.provider` fields when a bounded, complete JSON error body supplies them: the known service/code prefix, a valid correlation UUID, and `quota-limit` only for the explicit observed quota message. A generic code such as `Hosting:9999` or process exit 1 alone does not identify the cause or HTTP status. Raw provider messages, command arguments and output remain private. Use the correlation ID for support and inspect the actual target/capacity before continuing; do not resubmit create/install just to obtain diagnostics. After website deletion, hPanel usage may need recalculation and subsequent refresh; do not promise a fixed refresh time or automatically delete, upgrade or retry.

### Authorized automatic provisioning

For an authorized new-site release, use the Builder's `provision` flow after the project readiness checks and account/order verification. With no project domain or `--domain`, it requests a free temporary subdomain through the official CLI, saves that target, creates the website and installs WordPress. It generates a random WP admin password and saves it privately before submitting installation; an agent does not need the user to choose or type these technical credentials. This is separate from the account owner's Hostinger/Google authorization.

```bash
node MJ-WP-builder.mjs --project <site-dir> provision --order <verified-order-id> --preview-url <current-local-wordpress-url>
```

Before normal first publication, confirm that the running local WordPress address belongs to this project and has loaded the current candidate source/content, then pass that root URL with `--preview-url` to `provision` (or `deploy` when the target is already prepared). Reuse the existing preview; do not start or reset another instance just for this flag. The default `provision` runs the same local deploy-readiness and source checks before creating/installing a site, and verifies the supplied preview routes/assets before any Hostinger write. `deploy` repeats these checks before its remote lock, backup and upload. Fix local failures first; an unavailable explicit preview is a failure, not permission to silently omit it.

The URL must be a loopback HTTP(S) root, such as `http://127.0.0.1:9482`, without a path, credentials, query or fragment. It does not attest project identity, import readiness or live acceptance: reconcile the current project/preview and prepared import inputs using the existing delivery checks. Older CLI calls without this option still perform source checks only and retain runtime PENDING findings; do not call those findings page acceptance. `provision --no-deploy` keeps its infrastructure-only purpose and rejects `--preview-url`; use a separate `check --preview-url` when needed.

Account sign-in, read-only capacity inspection and native CMS acceptance may use the browser. They are not substitutes for automated provisioning. Keep a specific return point: finish the inspection or fix the reported preparation gap, then resume the CLI flow. A missing contact email in `plan inspect` is a local content/readiness issue, not evidence that Hostinger requires manual site creation. Synthetic reserved-domain contact data is limited to an explicitly fictional, noindex test project; it does not satisfy real SMTP/inbox acceptance.

Inspect the current paid hosting order, existing sites and available creation terms. Missing numeric quota fields alone do not prove that the account has no capacity or require a manual wizard. Within an already authorized new-test-site scope, proceed only against a distinct target on the verified order, with no purchase/upgrade; report a provider limit if the operation returns one. A timeout or unknown result still requires target readback before another write. Use a browser write fallback only for a confirmed capability gap within the task's authorization, and record the reason and outcome. Do not open a wizard just because an inspection omitted a quota number.

This Harness owns the provisioning workflow. Use official Hostinger CLI/API for account operations, WordPress REST API for supported content operations, and SSH/WP-CLI for site code/configuration. WordPress/Hostinger MCP is outside this workflow; do not install, recommend or switch to it during setup or troubleshooting. External connector/plugin instructions do not replace the project's route. Use command help before troubleshooting; Harness `<command> --help` returns without project loading or writes. `wp <action> --help` continues to request the underlying WP-CLI help through the project's SSH transport.

SSH access belongs to a hosting account/SSH user, not a Hostinger login or individual website. DNS may point to a different web server: use verified SSH mapping or reviewed overrides. Verify the actual target and operation authorization before using any transport.

## 自定义域名接入

向用户说明：网站可以先在临时域名审核，再接入自己的域名；域名仍可留在原注册商。默认保留当前 DNS 管理方和 nameservers，只修改接入网站必需的记录，不要求转移域名、开通 DNS API 或重建网站。

### 接入时机与用户引导

临时站已可正常浏览、准备正式使用时，主动复用或确认用户的正式域名；用户单独要求接入时直接进入本流程，不重跑建站。尚未购买域名时，说明需要先由用户选定并购买域名，可打开其选择的平台入口；购买、付款及本人确认由用户处理，保留临时体验和接续点。不要因缺域名阻断临时站预览，也不替用户购买或默认转移注册商。

“把我在某平台买的某域名接到之前的耳机站，我不知道临时网址”也足以开始查找。用户已提供准确站点网址，或原项目中同一目标已明确确认时，核对实际状态后复用，不因账户中还有同类网站再问一遍。只给品牌/网站类型、需要从账户推断原站时，结合当前项目与可用的 `sites list` / `sites status`、Hostinger 网站列表及必要的只读标题/预览，展示少量“品牌/站名＋已核实当前网址”候选，通过可用提问能力或普通对话，等待用户明确选定后继续；这一选择就是本次目标确认，不再追加“是否继续绑定”。行业词、列表第一项或 `matchState=unique` 不能代替用户选择：该状态只表示远端域名与本地项目的关联数量，不判断用户意图。已有浏览器登录时可直接通过 Computer Use 查看网站列表，不为选站要求额外的 CLI 授权或 DNS API 密钥。

用户只说购买平台而未给完整域名时，只补问缺少的域名；可同时继续独立的站点查找，不从账号中擅选第一个域名或自动购买。写入前简述“选定原站当前网址 → 完整正式域名”，不让用户抄写 IP、SSH 或 DNS 参数。选中其他客户站时按[原项目接续](../../MJ-WP-builder/references/workflow-routing.md#first-use-and-resume)切回对应入口，不把当前项目配置改成另一个站。复用已确认的根域名/`www`选择；尚无选择和既有正式地址时可采用根域名为主、`www`跳转并简述，用户指定子域名则只处理该范围。

没有本地关联或部署记录不等于线上没有站；先核对正确账户、完整库存和原站身份。原源码入口未找到但站点归属与可恢复保护已充分确认时，可继续已授权的主机/DNS操作，不自动 `init`、`adopt` 或创建替代站；缺少必要保护时说明具体缺口。确已确认尚未部署的项目，只有在已有首发授权且原源码就绪时接续既有首次发布流程，取得实际临时网址后再绑定；不把单独域名请求自动扩为新建网站。

需要本人配合时，先说明**哪个平台、为什么需要、现在只需做哪一步、完成后 Codex 接着做什么**。例如：“我需要登录 Hostinger，找到这个网站的绑定入口和实际连接参数。请在我打开的官方页面完成登录；完成后我继续配置，你不用填写 DNS。”实际 DNS 平台未登录时同样说明其用途；账号密码直接在官方页面输入，不要求发到聊天中。复用已登录会话，不重复索要登录。遇到二次验证或验证码时只交代当前必须本人处理的步骤，完成后回读页面并接续，不从头重填已保存的配置。

在所需平台的当前账号中找不到指定域名或网站时，先核对正确账号、管理权限或官方找回入口；新注册的空账号不会取得已有域名的控制权。确实需要新平台账号时，打开经核实的官方注册入口并引导用户完成；对平台账号密码、验证码、邮件验证、条款确认和付款中工具要求本人处理的部分，说明原因和当前一步，完成后核对账号/域名权限并接回原任务。注册账号、购买域名与绑定网站分别判断，不冒称注册成功即已有域名或主机。

用户要求把指定网站接到自己的域名，已包含该目标所需的网站绑定和 DNS 配置；Codex 在此范围内用当前可用的 Computer Use 打开 Hostinger 和实际 DNS 管理平台，完成核对、填写、保存和重开回读，不只交一张表让用户自行操作。已有可用且获授权的官方 CLI/API 可继续使用；用户明确选择 Computer Use 时不要求先证明 CLI 能力缺口。本段只适用于现有站域名接入，不改变新站开通流程。登录、二次验证、验证码及必须本人处理的确认按工具要求交用户完成，随后接续当前步骤；浏览器能力不可用或账户权限不足时说明准确缺口，不声称已自动完成。

### 核对归属、邮箱与现有站点

1. 从项目和已有授权账户取得目标域名、当前 Hostinger 网站及 hosting user/order，确认域名有效且用户有管理权限；缺失时只问必要信息。确定主地址使用根域名还是 `www`，另一地址按该选择接入并跳转；用户只选择子域名时仅处理该子域名，不改根域名和其他站点。
2. Agent 查询权威 NS，确认实际 DNS 平台。注册于 NameSilo 的域名也可能在 Cloudflare 管理，不能只按购买平台选择入口。保存相关记录的变更前快照，核对 A/AAAA/CNAME、网站转发和企业邮箱依赖。保留 MX、SPF、DKIM、DMARC、邮件验证记录及其他子域名；MX 指向根域名或 SPF 使用 `a` 等依赖网站主机时，先核实改 IP 对邮件的影响，不能仅凭“没改 MX”宣称无影响。
3. 按上述授权方式完成现有网站的域名绑定；操作前保存可恢复备份及受影响内容、历史询盘、附件和邮件设置的必要基线。临时域名站按[官方连接步骤](https://www.hostinger.com/support/10085905-how-to-connect-a-preferred-domain-name-instead-of-a-temporary-one-at-hostinger/)进入 `Websites` → 找到原站 → 临时域名下 `Connect` → 输入自有域名。已运营的正式域名替换需另核对主机支持的变更方式和旧地址跳转，不能套用临时域名向导。域名已被其他网站占用时先核对归属，不自动删除原站、域名或子域名；未知操作结果先回读，不重新 `init` / `provision`。

### 取得并配置实际 DNS 记录

在原站的 `Check guide` 中选 **Connect via DNS record**，按[Hostinger 的保留外部 DNS 方式](https://www.hostinger.com/support/1863967-how-to-point-a-domain-to-hostinger/)取得本站实际网站 IP。不能复用测试站 IP、把 SSH 地址当网站 IP，或把 Hostinger 保存的非权威 zone 当作公网结果。

Agent 按真实面板和现有记录生成操作表，逐行标明保留、新增、修改或删除及理由，向用户简述后在已授权范围直接执行。下表是组表规则，实际操作表必须填入真实类型、值和确定动作，不能留下“Hostinger IP”等占位内容；已有正确记录直接保留，不固定为两条 A。

| 记录类型 | 名称/主机记录 | 记录值来源 | TTL |
| --- | --- | --- | --- |
| A | `@`（根域名） | 当前站连接面板给出的实际 IPv4 | 平台默认/自动，或面板明确要求的值 |
| 面板实际要求的 A 或 CNAME | `www` | 同一面板给出的实际 IPv4 或目标主机名 | 同上 |

以上用于根域名与 `www` 同时接入；只接子域名时换成所选主机名。若本站明确要求其他记录类型，按实际指引组表；不默认添加 AAAA 或根域名 CNAME。TTL 使用当前 DNS 平台接受的默认/建议值；主机建议低于平台最小值时采用允许值，不反复提交无效值，也不承诺降低 TTL 会立即清除先前缓存。仅处理所选网站主机的冲突 A/AAAA/CNAME/停放或转发记录；残留指向旧站的 AAAA 也要核对。不得清空整个 zone、套用 DNS 重置或邮箱预设；正常保留 DNS 的接入不要求关闭 DNSSEC。用户明确选择迁移 nameservers 时，先另行审阅完整记录、邮箱依赖与 DNSSEC 迁移，不能当作本默认步骤。

只加载当前实际 DNS 平台对应指引，按现有界面核对入口：

| 实际 DNS 平台 | 操作入口与照填方式 | 需要注意 |
| --- | --- | --- |
| [Namecheap](https://www.namecheap.com/support/knowledgebase/article.aspx/319/2237/how-can-i-set-up-an-a-address-record-for-my-domain/) | `Domain List` → 目标域名 `Manage` → `Advanced DNS` → `Host Records` → `Add New Record`；填 Type、Host、Value、TTL 后保存 | 仅当实际使用其 BasicDNS/PremiumDNS/FreeDNS 时在此改记录；网站记录不改 `Mail Settings` |
| [NameSilo](https://www.namesilo.com/support/v2/articles/domain-manager%2Fdns-manager) | `Domain Manager` → 目标域名蓝色地球图标 → `Manage DNS`；按表添加或修改记录并保存 | 仅当权威 NS 属于 NameSilo 时在此填写，不套用整套停放/邮箱模板 |
| [Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/) | 选择域名 → `DNS` → `Records` → `Add record`；填 Type、Name、IPv4 address/Target、TTL 后 `Save` | 首次接入且无代理需求时选 `DNS only`；已有代理先保留并核对实际需要，任何临时切换记录影响与恢复方式。[Cloudflare 注册域名保留其 NS](https://developers.cloudflare.com/dns/nameservers/update-nameservers/)，不要求改成 Hostinger NS |
| [阿里云](https://help.aliyun.com/zh/dns/pubz-add-parsing-record/) | 云解析 DNS → 公网权威解析 → 目标域名 → 解析设置 → 添加记录；填记录类型、主机记录、记录值、TTL 后确认 | 解析请求来源用默认；不进入内网解析，不改阿里邮箱或其他邮件记录 |

上表是入口参考，不是平台白名单；其他 DNS 服务按其当前官方资料和实际界面处理，不另造注册商执行器或固定浏览器脚本。将 `@`、留空或短主机名按当前平台要求填写，防止域名被重复拼接。Codex 逐条保存实际需要的记录，再重新打开列表核对完整主机名、类型、值和 TTL，确认没有重复或冲突；结果未知先回读，不盲目重复新增或删除。保存后查询权威记录及公网解析并回读 Hostinger 连接状态；结果不一致时按 Delivery 的分层验收定位差异，不反复修改已核对正确的记录，不承诺固定几分钟生效。Cloudflare 代理开启时公网返回边缘 IP，须核对其记录内的源站值，不能要求公网 IP 等于 Hostinger IP。

网站域名与邮件域名分别核对；接入网站不自动更换 SMTP 发件人、通知收件人或转发规则。确有邮箱 DNS 缺项才复用[企业邮箱外部域名指引](email-setup.md#外部域名参数由-agent-取得用户照表填写)，不重复创建 SPF/MX 或重配正常邮箱。将原/新域名、规范地址、网站/account 身份、实际 DNS 平台、记录前后值及待生效项交回 Router，由 Delivery 完成[域名接入验收](../../MJ-WP-builder-delivery/references/release-verification.md#自定义域名接入验收)后继续原发布任务。

## Remote queries, writes and retry boundaries

Use the shared transport policy; do not add another retry loop around it.

| Operation | Policy |
| --- | --- |
| Reviewed queries: connectivity, target identity, dependency/version inventory, backup directory inventory, uploaded-file checksum and restore readback | Explicit SSH `read`; at most three transient attempts |
| Backup download | Settle child/file streams, replace partial local bytes and retry transient failures at most three times |
| Proven repeatable operations: token-guarded lock release or owned-directory rsync synchronization | Existing bounded idempotent policy; retain its ownership and drift checks |
| Installation, activation, settings, content/media import, SQL restore, inquiry submission or streamed upload | No automatic replay after an unknown write outcome; inspect actual state first |

Unclassified commands remain writes. A shell loop or WP `eval` is a query only after reviewing its entire body; a command that writes and then reads back is still a write. Permission/authentication and host-key rejection stop, including SSH exit 255 with accompanying connection-close text. Exit 255 alone does not identify the cause; preserve the actual diagnostic. Do not disable host-key/TLS verification or change authentication based only on a timeout. See [OpenSSH exit status](https://man.openbsd.org/ssh#EXIT_STATUS).

After a failed backup, inspect actual remote code and the operation lock before resuming. A failed download does not imply the theme changed; a timed-out write does not imply it was unapplied.

## Operation locks and deployment recovery

Lock acquisition is a single write on the actual WordPress target. Release may retry because it checks the original operation token: absent means already released, a matching token permits cleanup, and a different or missing token refuses deletion. After exhausted retries or an abandoned lock, retain owner details and inspect the original process/project/target before scoped cleanup. Age alone never authorizes taking the lock.

Wait for a deployment or transfer to finish before recovery. Production/files-only restores backed-up owned code and verifies prior owned activation when recorded; first-publish directories confirmed absent in the backup remain on disk for inspection and are not treated as restored code. SQL/uploads/local deployment state can be restored together only on an authorized disposable test project declaring both `environment=test` and `recoveryPolicy=disposable-test`. Inspect the explicit recovery result and actual target before another deployment. Follow Delivery's [publishing workflow](../../MJ-WP-builder-delivery/references/deployment.md) and [recovery boundaries](../../MJ-WP-builder-delivery/references/backup-rollback.md).

## Dependencies and saved environment state

If a fixed official plugin ZIP fails to download, follow the [plugin recovery procedure](plugins.md#官方固定包下载失败的恢复). Keep the failed provision receipt, recovered dependency state and first deployment result separate.

If `update` finds an installed plugin differing from its project pin, inspect the installed version/interfaces. Only a reviewed compatible target-specific version may update that project's record, followed by affected business checks. Do not bypass preflight, silently downgrade the live plugin or change all new projects' defaults.

A noindex Classic Starter preview (`blog_public=0`) sends private/no-store HTML cache headers. Previously cached HTML may remain in an open browser. After an edit, inspect the original URL in a fresh context and its headers/resources; query parameters are diagnostic only. Hostinger cache API timeouts and actual fresh-page acceptance are separate results; see Delivery's publishing reference.

## Validation boundaries and historical evidence

Transport/lock regressions prove the stated retry and ownership invariants. A recovered plugin or successful read does not prove the whole site, SMTP delivery or every Hostinger account is accepted. Bind deployment/page/business results to their actual target and source version.

Network throttling and intermittent timeout root causes remain unconfirmed; the records do not establish universal hosting limits.

## 新安装的待审核索引

新 source 的 `seo.initialIndexing: "noindex"` 只初始化一次。`provision` 在异步 install 前记录域名/hosting user 的私有来源，保留已生成密码；未知 install 结果再次进入时先读状态，不重投。SSH 就绪后、客户代码/内容上传前设置并回读 `blog_public=0`，`--no-deploy` 也执行；失败停止后续上传。官方 install 无创建即 noindex 参数，不承诺 SSH 就绪之前零公开窗口。

已确认自行开通的新 SSH 首发目标先 `configure-seo --prepare-review`；缺回执不是新站证明。已初始化、旧项目或已有运营站保留实际选择。随后回 Delivery 的[正式完整发布清单](../../MJ-WP-builder-delivery/references/indexing-release.md)，审核首页/核心分类页并直接开放原生索引。
