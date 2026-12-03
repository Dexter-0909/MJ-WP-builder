# 企业邮箱与询盘邮件

目标是：**官网公开可实际收信的 Hostinger 企业邮箱，客户来信可转发到用户指定的私人邮箱；网站也通过 Hostinger 发送询盘通知到该收件箱。** 默认围绕同一 Hostinger 邮件服务完成这些设置，按实际容量选择免费试用或付费升级。

## 给非技术用户的解释与最短流程

先核对已有设置，只请用户确认实际缺少的业务选择：使用哪个已有发件邮箱（如有），以及希望在哪个邮箱看到询盘。网站域名和发件邮箱域名可以不同；已有合适且获准使用的邮箱可复用，不为每个网站强制新建邮箱或购买域名。

按用户能理解的顺序解释：

1. **企业邮箱承担对外联系和网站发件。** 官网公开的地址须能实际接收客户邮件；用户可在指定的 Gmail 等私人邮箱查看转发来信和网站询盘通知。转发来信与网站通知分别配置、验收。
2. **已有可用邮箱就复用。** Agent 先检查现有配置和凭据授权，避免重复创建、改密码和重配 DNS。Hostinger 登录不能读出已有邮箱的明文密码；只有确实没有可复用凭据时，才请用户安全提供邮箱密码或应用密码。
3. **需要新邮箱时由 Agent 处理能自动完成的部分。** 已有 active、已绑定企业域名且有空余名额的 Hostinger Mail 订单，可由 Agent 创建邮箱、生成并私下保存密码、取得 SMTP 参数；用户不用去后台手动创建，也不用把 Agent 刚生成的密码再抄填一次。首次领取试用、开通订单与绑定域名另查实际能力；不能承诺仅登录 Hostinger 就完成所有首次开通。
4. **配置前先看发信量够不够。** 免费试用和付费邮箱都有发送上限。询盘通知、访客自动回复及同邮箱的其他发信都要算进去；多个网站共用一个发件邮箱时合计计算。Agent 核对实际套餐，并按下方[容量说明](#发送额度先算邮件量再选择套餐)向用户解释是否够用。
5. **DNS 是让其他邮件系统认识这个发件域名。** 外部平台管理 DNS 时，Agent 给出已审阅的参数表与填写位置，用户照表保存，Agent 查询验证。SMTP 主机、端口和邮箱密码由 Agent 配置到网站，**不填进 DNS**。已正确配置的域名不重复填写，不默认要求开通 DNS API。
6. **确认转发并分别验收收件。** 引导用户在私人邮箱点击 Hostinger 转发验证链接，然后用 `--check` 回读激活状态。再检查网站独立测试信、同一条合成询盘的通知，以及从外部发到企业邮箱的转发邮件。正常收件、垃圾邮件、未查到分别记录；收到垃圾邮件只能证明到达，尚未通过正常收件验收。解析正确或 SMTP 返回成功均不能替代这一项。

给客户的引导只围绕实际缺少的步骤：先确认官网企业邮箱和统一收询盘的私人邮箱；Agent 处理订单检查、可复用邮箱、必要的新建与网站配置。需要本人登录 Hostinger、首次领取/绑定域名、填写外部 DNS 或点击转发验证链接时，逐项给出准确入口和已整理的信息，不把整套后台操作一次性转交用户。已有授权不反复确认，生成密码不让用户再抄填。

回报分开写“网站通知已配置”“转发等待确认/已激活”“网站通知实际收件”“企业邮箱来信实际转发”。例如转发尚待确认时，说明已设置的通知收件地址、请用户在哪里点击验证，以及确认后由 Agent 继续检查什么；不能笼统说“邮箱已全部配置完成”。用户用私人地址直接回复会显示私人发件身份；如需以企业地址回复，再单独配置对应发件身份。

开始面向用户写步骤前，先实际核对现有订单、套餐、目标邮箱和公网记录。跨账户复用的结论要附适用边界；不要只查帮助页便声称所有新账户全自动。

### 用户还没有企业邮箱时，按当前环节带着做

先只收集实际缺少的信息：想使用的企业域名、希望公开的邮箱名称，以及接收询盘的私人邮箱。用户不知道域名在哪管理时，Agent 先查询；不能识别或缺少账户业务信息时再询问。不要让用户先理解 MX、SPF 等术语，或自己找邮件参数。

1. **本人登录与授权。** 没有 Hostinger 账号时给出[官方登录/注册入口](https://hpanel.hostinger.com/)，协助其完成本人注册、登录及 CLI 授权。Agent 随即核对已有主机/邮箱权益，避免让用户重复购买。
2. **仅首次服务未开通时引导领取和绑定域名。** 按[当前官方开通说明](https://www.hostinger.com/support/1583217-how-to-create-and-manage-mailboxes-for-hostinger-email/)核对实际界面：进入 `Emails`；符合试用条件时选择 `Start Free` 或 `Claim free email`，选中/填写要用于邮箱的域名，再点 `Confirm`。已有待设置的付费邮件订单使用对应的 `Setup`。这些是按实际状态选择的分支，不让用户全部执行；没有可用权益时先说明所需套餐及费用，由用户决定。按钮变化时现查当前帮助或已授权页面，不猜入口。
3. **服务就绪后由 Agent 创建地址。** CLI 回读对应域名的 active 邮件订单及名额后，使用现有 `email-setup --create-mailbox` 创建所选地址并复用生成密码；向用户报告实际地址。若首次向导先要求连接/验证域名，先完成下方 DNS 环节，再回到创建地址；若已创建该地址则直接复用，不再创建一遍。不把首次领取/域名绑定写成已实现的 CLI 自动注册。
4. **域名连接和验收继续由 Agent 负责。** 按下方 DNS 指引取得参数、带用户保存缺失记录、查询生效；随后完成网站通知、来信转发确认和实际收件，用户不用自己摸索 SMTP 设置。

面向非技术用户，每次只给当前环节的一到三步，写清“打开哪个链接 → 点击哪个按钮 → 填什么 → 保存后看到什么”。需要用户操作时等其完成该环节再继续，已授权且工具能完成的部分直接执行；不把所有平台教程、CLI 参数或内部诊断一次性发给用户。遇到不同界面，先按当前页面核对，必要时请用户描述所在页面或提供不含凭据的截图。

### 官网公开邮箱：领取条件与来信转发

仅注册 Hostinger 账号不会自动获得免费企业邮箱。[当前试用条件](https://www.hostinger.com/support/how-the-hostinger-mail-trial-works/)要求有效且符合条件的主机套餐及自有注册域名；随主机提供的试用通常为一年，并非永久免费。邮箱域名无须已经有运行中的网站。特定域名购买附带的 30 天试用另按实际权益核对，试用结束后的续费安排及费用由用户决定。

区分两条使用同一服务商的业务路线：

- **客户直接来信**：客户 → 官网公开的 Hostinger 企业邮箱 → 自动转发 → 用户指定的私人邮箱。
- **网站表单询盘**：表单入库 → FluentSMTP 通过 Hostinger 发出通知 → 用户指定的私人邮箱。当前通知可直接发到私人邮箱，无须为使用企业邮箱而额外经过来信转发。

Hostinger [支持外部转发](https://www.hostinger.com/support/1583221-how-to-set-up-a-forwarder-for-hostinger-email/)。`email-setup` 检查已有规则并创建缺失的企业邮箱 → `--notify-to` 转发；新规则明确保留企业邮箱副本，已有规则沿用原选择，不擅自修改其他转发目标。目标邮箱须完成验证后才启用。创建后显示“等待确认”，用户在目标邮箱点击验证链接后，Agent 用 `--check` 只读回读；不重复发送确认邮件。没有完成激活和实际来信验收时，不能报告官网公开邮箱的业务路线已完成。

转发目标数量和每天转发的邮件封数分别核对。下表的 5 / 20 / 50 是每个邮箱可设置的 Hostinger 后台转发目标数量；Webmail 创建的转发器当前为每邮箱 4 个，另按该界面规则核对。免费试用的未列参数沿用 Business Starter，故当前公开规则对应后台 5 个、Webmail 4 个；旧套餐或已有订单可能不同，以实际订单为准。转发到一个私人邮箱只需一个对应目标。

**当前官方公开文档没有明确单列自动转发的每日封数，也未明确说明它如何计入邮箱出站额度。** 下表收发上限不能直接作为已验证的每日自动转发额度；没有专门列出不代表无限转发。接收额度、空间、完整邮件大小及最终收件方限制仍须核对，不能把接收和发送额度相加，或未经核实假定每封转发在同一计数器扣两次。服务商未明确的计数与超额行为保留待核实，不通过灌满真实邮箱额度来猜测。

Hostinger [提示部分转发邮件可能受安全校验影响](https://www.hostinger.com/support/email-forwarding-known-limitations-and-alternatives/)。在已授权的发送和收件范围内，使用唯一标记从外部发送到公开企业邮箱，再核对私人收件箱的匹配邮件、实际标签和头信息；网站直发测试信不能替代。保留副本的选择需考虑企业邮箱空间；若用户还要求在私人邮箱操作时以企业地址回信，须另行配置并验证发件身份，不能把收信转发当成已配置企业地址回复。

转发验收使用**独立于最终收件账号的外部发件人**。从收件 Gmail 发到企业邮箱、再转回同一个 Gmail，可能不显示新的收件副本；Gmail 的已发送记录不能证明转发到达。没有另一个已授权发件邮箱时，请用户发送一封唯一标记的外部来信，无须提供该邮箱密码。参见[自发自收测试限制说明](https://support.dnsimple.com/articles/email-forwarding-not-working-gmail/)。开启留副本时，分别只读核对企业邮箱原信与最终 Gmail 的 Message-ID、From/To/Reply-To、正文和附件，并检查同一标记的邮件数量；正常收件、垃圾邮件及仅有已发送记录分别报告。认证通过但进入垃圾箱时保留实际结果，未查证的原因继续标为未知，不自动移动邮件或创建过滤规则。

向用户区分实际发件身份：**网站表单通知由企业邮箱发出；公开邮箱来信转发仍保留客户的原始 From，企业邮箱是中转收件地址。** 因此同一转发规则可以转来不同发件人的邮件，不能以企业邮箱的信誉推定所有来信的正常收件。[Hostinger 转发说明](https://www.hostinger.com/support/email-forwarding-known-limitations-and-alternatives/)明确保留原始发件域。验收报告分别标为“网站表单通知”“公开邮箱来信转发”“临时发件地址辅助测试”，列明实际发件人；随机新建测试邮箱不能代替真实独立外部来信，也不能把其垃圾邮件判定泛化成转发配置故障。

垃圾邮件排查先记录 Gmail 顶部的判定提示、原始 From 和收件端认证结果，再按必要范围用同内容作直发/转发、已有/临时发件地址对照；认证通过、转发到达、正常收件分别判断。只有证据指向具体配置问题才修复；转发前后签名有效、真实外部来信正常且同一临时地址直发也进垃圾箱时，保留该发件身份的异常，不盲改企业邮箱 DNS、重建转发或添加全局放行过滤器。[Google 转发建议](https://support.google.com/mail/answer/175365?hl=en)及[垃圾邮件提示说明](https://support.google.com/mail/answer/1366858?hl=en)提供后续处理依据；人工纠正误判后必须以新邮件验证，移出的旧邮件不算新的正常投递证明。

### 套餐与数量：逐订单核对，不写死账号额度

使用官方 CLI 的 `mail orders list`、`mail orders plan <order-id>` 与 `mail mailboxes list <order-id>` 读取订单、套餐限制和完整分页的已有邮箱。分别核对订单状态、席位、域名级额度、实际邮箱数量、有效期、单邮箱空间、收发速率、附件及收件人数。不能把套餐通用上限减去已有数量就称为本账户可免费新增的数量；字段含义冲突或额度不明时，核对 hPanel 的 Mailboxes / View limits，而不试买或扩容。

[当前官方限额](https://www.hostinger.com/support/4625828-parameters-and-limits-of-hostinger-email/)与[套餐版本说明](https://www.hostinger.com/support/10717644-new-web-and-cloud-hosting-limits-at-hostinger/)区分已购买席位、旧套餐、试用与 Unlimited。Unlimited 也有单邮箱空间、发信量、消息大小及有效期限制，不等于永久免费或无限发送。核对自动续费状态与试用到期安排；费用决定由用户作出。

### 发送额度：先算邮件量，再选择套餐

向非技术用户直接说明：**网站通过企业邮箱发送询盘通知到 Gmail 等收件箱，每封通知会占用发信额度；付费升级提高额度，仍有上限。** 这条网站 SMTP 路线与企业邮箱另设的转发规则分开核对，不能套用转发器数量作为询盘发送额度。

以下为 2026-10-11 查到的[官方套餐限额](https://www.hostinger.com/support/4625828-parameters-and-limits-of-hostinger-email/)，用于解释差异；每次配置以目标订单和 hPanel 实际值为准，不根据名称猜旧套餐或其他邮件产品的额度：

| Hostinger Mail 套餐 | 每个邮箱存储 | 每个邮箱接收 / 发送上限（分别按滚动 24 小时） | 后台转发目标数量 |
| --- | --- | --- | --- |
| 随符合条件主机提供的 1 年免费试用 | 1 GB | 各 100 封 | 5 |
| Business Starter 付费版 | 5 GB | 各 1,000 封 | 5 |
| Business Standard 付费版 | 20 GB | 各 3,000 封 | 20 |
| Business Premium 付费版 | 50 GB | 各 3,000 封 | 50 |

特定域名购买附带的 30 天试用在当前官方表中为 10 GB / 100 封，不能把所有免费试用都说成 1 GB。发送量按滚动 24 小时计算，不能承诺每天零点清零；接收与发送额度分别计算。邮箱数量 Unlimited 不会提高某个邮箱的发送上限。1 GB 等存储容量是企业邮箱保存邮件的空间，与网站询盘数据库、Gmail 空间和发信速率分开；删掉邮件不会解除发送速率限制。

首次配置、正式上线前或询盘量增长时，Agent 从已有业务信息估算峰值；缺少且会影响套餐选择时，再请用户补充预期询盘量及是否需要访客自动回复：

> 预估高峰 24 小时发信量 = 询盘数 × 每条询盘独立发出的邮件数 + 同一邮箱的其他发信量。

例如 80 条询盘，每条给负责人发一封通知、给访客发一封自动回复，约需 160 封，已经超过 100 封试用上限；只发一封负责人通知也要给密码重置、日常邮件和测试等其他发信留出实际余量。多个网站、表单或邮件客户端共用同一发件邮箱时合计计算。多收件人、抄送与重试的具体计数以服务商实际统计为准，不能仅凭询盘条数或一次测试信推定容量够用。

若现有额度不满足预期，说明缺口及 Hostinger 可选套餐，由用户决定是否升级。Hostinger 的[套餐升级](https://www.hostinger.com/support/5505897-how-to-upgrade-a-hostinger-email-plan/)通常作用于该域名下全部邮箱，不能只升级其中一个并混用免费与付费版；购买邮箱席位、增加存储和提高发信额度分别核对，不自动购买。当前企业邮箱与询盘流程只使用 Hostinger，不推荐或接入其他邮件服务路线。

超额可能使询盘通知暂时发不出去。处理时先查 WordPress → Fluent Forms → Entries 中已成功保存的询盘，再结合 Fluent Forms 通知事件、FluentSMTP Email Logs 和 Hostinger 当前用量定位失败邮件；恢复额度或获准调整服务后，再按匹配日志有控制地补发并核对实际收件，不重新提交原询盘。未查明结果的邮件先对照日志和收件箱，避免重复通知；相关日志/附件需仍在保留期内。[FluentSMTP 官方说明](https://docs.fluentsmtp.com/fluentsmtp-settings)提供日志查看与重发能力，不能由此承诺会自动补发所有失败邮件。

当前 Harness **没有跨网站汇总邮箱实时用量、额度预警或可靠自动补发队列**。这里由 Agent 核对套餐、解释容量并记录缺口；失败主动告警须另行配置，不能把文档引导或一封收件成功写成这些程序能力已经具备。具体超额错误和恢复行为本轮未用真实账户灌满限额测试。

2026-10-11 的有限对照实测已确认：同一已激活订单下，自动创建的新邮箱可登录并发信，但测试信进入 Gmail 垃圾邮件；复用已有邮箱的对照邮件进入正常收件箱，两封认证均通过。该结果支持优先复用并保留垃圾邮件检查，不能推广成任意新邮箱都会进垃圾箱，也不能声称首次开通已测试。

询盘的 landing URL、外部 referrer、UTM/广告点击参数及邮件里的来源字段由 Content 的[表单与归因规范](../../MJ-WP-builder-content/references/forms.md)负责；Fluent Forms 生成通知内容，FluentSMTP 发送到这里配置的收件箱。Classic Starter 2.19 已由业务插件接入 first / last non-direct / submission URL，并保留原生 `source_url`；其他站先检查实际插件和表单。配置邮件路线必须保留归因字段与通知正文，再交 Delivery 核验同一条询盘的实际收件。先核对全部询盘表单及各自通知收件人：`email-setup` 默认共享 RFQ 或 `--form-id` 的设置不代表已配置其他 Contact/campaign 表单。逐表单保留归因正文，不只验证一封直接测试信。

| 邮件里 | 用哪个地址 | 由谁负责 |
| --- | --- | --- |
| 发件人 From | Hostinger 企业邮箱，例如 `notify@company.com` | `MJ-WP-builder-setup` 配置 SMTP |
| 收件人 To | 用户希望看询盘的邮箱，例如 Gmail | Harness 写入询盘表单通知 |
| 回复地址 Reply-To | 访客填写的邮箱 | 表单配置，方便用户直接回复访客 |

## 新建 Starter 网站的设置

1. 先由 Agent 使用已有 Hostinger CLI 授权核对邮箱订单、套餐和已有邮箱，优先复用。`email-setup` 按企业邮箱的域名匹配已激活邮件订单，不混用网站 hosting order；多个匹配时由 Agent 核对 `--mail-order <ID>`。只有缺少权益领取/首次域名绑定且现有公开工具无法完成时，再引导用户到 hPanel → Emails 完成准确的缺失步骤，随后从原任务继续。不要向用户承诺所有套餐均永久免费。
2. 确认发件地址（企业邮箱）和询盘收件地址（用户指定的私人邮箱）。这两个地址可以不同。
3. 对已初始化的 Starter 项目运行：

   ```bash
   node MJ-WP-builder.mjs --project <site-dir> email-setup \
     --mailbox <企业邮箱地址> \
     --notify-to <用户收询盘的邮箱>
   ```

   新站已随 Fluent Forms 预装 FluentSMTP。命令先核对邮件订单、套餐、邮箱和转发规则，再连接 Hostinger SMTP、设置并开启 Starter 询盘通知、发一封独立测试邮件到 `--notify-to`。已有匹配的 Hostinger 凭据会复用；确实缺少时才在终端隐藏输入企业邮箱密码，不要把密码写进命令。密钥只进入受保护的私有记录及远端 `wp-config.php`。改通知设置前会备份站点数据库；SMTP 配置也会保存恢复快照。

   需要新邮箱时，由 Agent 在已有激活订单和已核对名额内加 `--create-mailbox`；命令生成并私下保存密码，自动交给网站配置，不重置已有邮箱密码。缺少订单或名额时报告具体缺口，不购买、不重放开通操作。企业邮箱与网站域名可以不同。

   企业邮箱转发与网站通知使用同一个 `--notify-to`。目标地址待确认时，命令仍可完成网站通知，明确输出待确认状态并退出 `2`；不能据此判定两条收件链路全部完成。请用户在该私人邮箱点击 Hostinger 验证链接，然后只读检查：

   ```bash
   node MJ-WP-builder.mjs --project <site-dir> email-setup \
     --mailbox <企业邮箱地址> --notify-to <用户收询盘的邮箱> --check
   ```

   `--check` 不创建邮箱/规则、不重发验证邮件或独立测试信，不修改 WordPress，也不要求项目 SSH。它只读取 Hostinger 状态，不检查网站通知配置或代替真实收件；JSON 的 `website: not-checked` 和两项 `inboxAcceptance: not-tested` 保留此边界。已激活转发退出 `0`；缺少订单、邮箱、规则或等待激活时退出 `2`。

4. 经 Router 交 Content 将所选企业邮箱同步到该站实际全局联系方式和页面邮件链接，核对所有公开位置及全部询盘表单；`email-setup` 不替客户模型猜字段或自动改网页联系方式。在实际收件箱确认测试邮件确实到达，再交 Delivery 运行 `verify-form prepare`：Starter 先只读检查通知、收件人和 SMTP 并保存私有预期，由 Codex 自主操作浏览器单次提交，再以同一 operation 的 `readback` 核实准确入库，确认对应通知实际到达。另从已授权外部邮箱向官网企业邮箱发一封唯一标记邮件，确认私人邮箱收到转发。可由用户确认，或按 Delivery 的[收件箱只读验收](../../MJ-WP-builder-delivery/references/release-verification.md#收件箱只读验收可选)使用已授权工具核对；前一封测试信通过，不能代替两条业务链路验收。

Hostinger 企业邮箱的 SMTP 用户名是完整邮箱地址，密码是该邮箱的密码，不是 hPanel 登录密码。Hostinger 官方列出 `smtp.hostinger.com:465` 配 SSL；若加密连接有问题，可试 `587` 配 TLS/STARTTLS。以当前 hPanel「Connect apps & devices」显示的设置为准。域名邮件需要按 Hostinger「Connect Domain」给出的 MX、SPF、DKIM 和建议的 DMARC 记录核对；DNS 所在地不一定是 Hostinger。邮箱权益由实际订单决定，不承诺所有套餐免费，也不把已激活订单下的自动创建推广为首次开通全自动。

命令自动创建时先保存私有意图和现有邮箱基线，再使用官方 API 的 HTTPS JSON 请求体提交密码，并用官方 CLI 精确回读；转发通过官方 CLI 创建并回读。未知写入先查询，不重复创建、重发确认或重置已有邮箱密码。意图、生成密码和匹配身份保存在项目忽略目录 `.wordpress-builder/email/`（文件 0600、目录 0700），不进入命令、聊天、Git 或共享日志。失败保留记录供核对，不自动删除邮箱/转发或整库恢复。重新运行完整配置会再次提交独立 SMTP 测试信；只确认转发状态时必须使用 `--check`，未知发信结果先核对日志和收件箱，不盲目重跑。

### 外部域名：参数由 Agent 取得，用户照表填写

用户不需要默认开通 DNS API、生成密钥或截图。Agent 先查询权威 NS，识别真正管理解析的平台；在 NameSilo 买的域名可能由 Cloudflare 管理，不能只按注册商选择后台。

Agent 使用授权 CLI 读取邮箱订单；Hostinger 保存的 DNS 设置如存在且可读则一并参考，并查询实际公网记录。标准 **Hostinger Mail** 的 MX、SPF、DKIM 默认值可直接从[官方完整配置表](https://www.hostinger.com/support/8671319-set-up-a-domain-for-hostinger-email-manually/)取得，无须让用户从后台抄录或截图。先确认实际邮件产品；Titan、自定义 DKIM 或已有其他邮件服务不能直接套用该默认表。Hostinger 保存的 zone 可能不是当前权威 zone，不能把它的返回值当成公网配置已生效。

将实际缺失且已审阅的记录整理为一张可照填表，列出记录类型、主机记录/名称、记录值/目标、优先级（如需要）和 TTL，给出阿里云、Cloudflare、NameSilo 或 Namecheap 对应的 DNS 后台入口。用户登录该平台、按表填写并保存，Agent 随后查询验证。已有正确记录直接复用；已有 SPF、MX 或 DMARC 先审阅冲突与原邮件业务，不让用户盲目覆盖，也不为发送通知强制迁移原收件系统。

只加载用户当前实际使用的平台指引；下表是官方入口导航，操作时现查，不开发各平台 DNS 适配器：

| 实际 DNS 平台 | 告诉用户从哪里进入 | 填写时核对的区别 |
| --- | --- | --- |
| [Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/) | 登录 → 选择目标域名 → `DNS` → `Records` → `Add record` | DKIM 的 CNAME 设为 `DNS only`（灰云）；MX/TXT 本身不提供代理开关。参见[代理说明](https://developers.cloudflare.com/dns/proxy-status/)。 |
| [NameSilo](https://www.namesilo.com/support/v2/articles/domain-manager%2Fdns-manager) | 登录 → `Domain Manager` → 目标域名的蓝色地球图标 → `Manage DNS` | 按类型新增；MX 的优先级字段可能名为 `Distance`。仅在域名实际使用 NameSilo DNS 时于此填写。 |
| [Namecheap](https://www.namecheap.com/support/knowledgebase/article.aspx/322/2237/how-can-i-set-up-mx-records-required-for-mail-service/) | 登录 → `Domain List` → 目标域名 `Manage` → `Advanced DNS` | Hostinger 的 MX 在 `Mail Settings` 选 `Custom MX` 后填写；TXT/CNAME 在 `Host Records` 添加，不能误选 Namecheap 自家邮箱或转发预设。 |
| [阿里云](https://help.aliyun.com/zh/dns/pubz-add-parsing-record/) | 登录 → 云解析 DNS 的公网权威解析 → 目标域名 → 解析设置 → 添加记录 | 按表填写记录类型、主机记录、记录值、MX 优先级；解析请求来源按实际界面选默认。不要进入内网解析或套用阿里邮箱的记录值。 |

带用户填写时：

1. 先说明“域名仍留在原平台，这一步只是让它接收和识别 Hostinger 邮件”；查询确认实际 DNS 管理方后，给该平台的准确链接和当前点击路径。无须为此迁移域名或更换 nameservers。
2. Agent 先按真实产品和已有记录整理完整表，使用该后台的字段名；每个值可直接复制，明确该行是新增、保留还是修改，不能留待用户查找的占位参数。只需 MX 优先级的行填写优先级，TTL 选该平台默认/自动；名称按平台要求给出 `@`、留空或短主机名，防止重复拼接域名。SPF 已存在时先审阅并合并为同一条，不让用户新增第二条 `v=spf1`。
3. 先带用户保存一条，再按相同方法填余下记录；明确保存按钮和实际应有的记录数。没有权限或遇到冲突时只处理当前缺口，不让用户重做已正确的记录，也不清除网站或其他邮件服务设置。
4. 用户保存后由 Agent 查询权威记录与公网解析，逐项核对名称、值和 MX 优先级；若 Hostinger 仍要求验证，指导返回 `Emails → Mailboxes → Domain settings` 检查状态。区分字段填错、尚未生效和 Hostinger 状态待刷新，报告具体哪条待处理，再继续真实收发验收；不能让用户自行判断“DNS 应该好了”。

解释表中各项的目的：MX 决定这个企业邮箱在哪里收信；SPF 允许 Hostinger 代表该域名发信；DKIM 为邮件签名，帮助收件方核实来源；DMARC 规定身份核验失败时如何处理，是推荐策略。标准 Hostinger Mail 通常为两条 MX、一条 SPF 和三条 DKIM CNAME；DMARC 按已有业务策略审阅，不照抄不存在的报告邮箱。记录通常按发件域名配置一次，新增同域名邮箱不用逐邮箱再加一套。

只有确认存在账户特例、公开接口和官方文档不足且已授权浏览器也无法读取时，才具体说明缺哪项，并请求对应邮件设置页信息；不能把“CLI 未暴露某项 hPanel 功能”泛化为“Agent 取不到标准邮件参数”。CLI 授权不等于所有后台功能都开放，但标准配置不应以用户截图作为前置条件。解析生效后继续 SMTP 和实际询盘收件验收。

邮件身份要分别核对：`From` 为已验证的企业邮箱，`To` 为用户指定的询盘收件箱，`Reply-To` 为访客在表单填写的邮箱。SMTP 是发信通道，企业邮箱 Webmail 的 Sent 文件夹不一定记录 WordPress 通过 SMTP 提交的邮件；以 FluentSMTP 日志、服务商出站记录和收件箱共同验收。FluentSMTP 默认保留 14 天发送日志，日志可能含询盘正文，只在 WordPress 后台给有权限的人查看，不导出到公共证据。

## 现有站或自定义表单

现有站可能有多个 Fluent Forms 表单，Harness 不猜哪个表单负责询盘。先确认目标表单 ID，再加 `--form-id <ID>`：

```bash
node MJ-WP-builder.mjs --project <site-dir> email-setup \
  --mailbox <企业邮箱地址> \
  --notify-to <用户收询盘的邮箱> \
  --form-id <RFQ表单ID>
```

此命令只更新指定表单中明确属于管理员/询盘负责人的静态通知，并开启这些通知；不改其他表单，也不改访客自动回复。`builder form install --notify-to <地址>` 是 Builder Core 新建表单时的初始设置；完整配置或修改邮件路线仍使用 `email-setup`。

## 必须讲清的边界

- `email-setup` 只使用 Hostinger Mail，自动核对/复用邮箱、按 `--create-mailbox` 在已激活订单内新建、创建缺失转发并连接网站通知。它不领取首次权益、绑定新邮件订单域名、修改 DNS、替用户点击验证链接或购买升级；只把实际无法自动完成的步骤交给用户，然后继续原任务。默认 Hostinger 465/SSL，显式覆盖仅允许同一服务的 587/TLS。不要把“表单记录保存成功”当成通知已发送或收到。
- FluentSMTP 是默认的唯一发信通道。`email-setup`/`smtp configure` 只会在保存恢复快照后移除已识别的旧 Builder MU SMTP；遇到无法识别的邮件 MU 插件或其他已启用的常见 SMTP 插件会停止，不直接删除。新项目部署前也检查旧 MU 和常见活动 SMTP 插件，避免双重发信实现。旧站尚未迁移时不因新站默认方案自动改变其当前发信配置。
- FluentSMTP 的模拟发信模式必须关闭；`verify-form prepare` 会拒绝模拟模式或缺少主机、端口、加密、认证和凭据的连接。模拟模式可能让测试看似成功却没有向 SMTP 服务商投递。
- FluentSMTP 后台可查看发送日志，默认保留 14 天；日志中的成功表示插件和 SMTP 中继接受了邮件，真实收件箱仍须按下方验收。故障时结合 Fluent Forms 通知事件、FluentSMTP 日志和邮件服务商出站记录排查。
- 每日连接健康检查和失败告警需要区分：FluentSMTP 后台可显示健康状态；要把新故障主动推送到 Telegram、Slack、Discord 或 Pushover，须另行配置对应渠道。未配置时不能声称用户会收到失败提醒。
- 邮箱密码通过隐藏终端提示输入，不会回显在屏幕，也不应写入命令、对话或共享日志。隐藏输入要求交互式终端；若当前执行环境没有终端，应暂停密码输入并改用用户可控制的本地终端。
- `email-setup` 发出的测试信只证明 WordPress 尝试通过 SMTP 发出；用户确认或已授权收件箱工具核对匹配邮件后，才算收到。到达垃圾邮件单列为“已到达、正常收件未通过”；即使 SPF/DKIM/DMARC 均通过，也不能升级为正常收件或承诺后续通知不会进垃圾箱。
- 网站表单提交成功和询盘记录入库不等于邮件送达。提交合成询盘后，必须在目标收件箱确认对应通知到了。
- 对 Fluent Forms 6.2.14，`fluentform_form_meta` 中每条 `notifications` 记录的 `value` 必须是顶层通知对象，并含 `enabled: true`、`sendTo.email`、`subject` 和 `message`。把单条通知包在数组里或只写 `body`，表单仍会入库，但通知不会启动。验收要核对该提交的 `fluentform_logs` 中 `Email sending initiated` 或失败事件；无事件时先检查 feed 结构。再核对邮件服务商出站日志，区分 SMTP 中继接受与最终邮箱收件。此结论基于本轮 Fluent Forms 6.2.14 代码及真实提交回归。

## Skill 分工

- `MJ-WP-builder-setup`：检查并复用已有邮箱，必要时在已授权且已开通的订单下创建邮箱；设置企业邮箱转发和网站通知到同一收件地址，引导目标邮箱确认，并给出外部 DNS 的可照填指引。
- `MJ-WP-builder-content`：维护表单字段、结构和访客回复内容；不负责 SMTP 或通知收件路线。
- `MJ-WP-builder-delivery`：分别确认网站询盘通知、企业邮箱外部来信转发进入用户指定邮箱。

官方参考：[FluentSMTP 连接主机邮箱](https://docs.fluentsmtp.com/any-hosting-email-service-with-fluentsmtp)、[连接和日志设置](https://docs.fluentsmtp.com/fluentsmtp-settings)、[健康检查](https://docs.fluentsmtp.com/connection-health-check)、[Hostinger 邮箱 SMTP](https://support.hostinger.com/en/articles/4305847-set-up-hostinger-email-on-your-applications-and-devices)、[Hostinger 邮箱 DNS](https://support.hostinger.com/en/articles/8650765-set-up-a-domain-for-hostinger-email)、[官方邮箱创建命令](https://github.com/hostinger/api-cli/blob/main/docs/hostinger_mail_mailboxes_create-mailbox.md)、[官方转发命令](https://github.com/hostinger/api-cli/blob/main/docs/hostinger_mail_forwarders_create.md)。

## Configuration recovery

SMTP configuration locks the target and saves the previous wp-config contents, FluentSMTP serialized settings/autoload state and transport status in a private 0600 snapshot. A configuration failure restores those values and known MU transports, with readback; a recovery failure reports the snapshot. Newly installed inactive plugin files may remain. It sends no email by itself. Recipient configuration and email delivery are separate steps, not a cross-operation transaction; preserve each step’s snapshot and inspect partial success before retrying an unknown write result.

## Inquiry attachments handoff

When uploads are enabled, follow Content's [forms contract](../../MJ-WP-builder-content/references/forms.md). Set corporate From, business-selected To and visitor Reply-To; the business notification explicitly opts into stored attachments. Configure persistent private storage outside the actual web root, adequate PHP upload/post limits (5 MiB per file default; 8M/12M server examples) and reliable cleanup cron. Separate attachment backup is optional and requires a project need for recoverable server-side history. Verify sender/recipient/forwarder full MIME size limits; 10 MiB raw default leaves base64 overhead room. Do not expose attachments publicly or send a direct mail test as a substitute for a submitted inquiry with matching attachments. Delivery must inspect final inbox filenames/decoded bytes, and separately record SMTP failure retention/retry.
