# 内容模型、字段绑定与 CSV

公开内容类型和私有共享资料分别处理。当前 Starter 的公共邮箱、电话、地址、工作时间复用已有 Business Profile，不为每个页面复制值或新建公司对象；具体字段、旧值预载、主动清空和存量兼容见 [ACF](acf.md)。Profile 保持非公开、REST 关闭，按实际权限使用原生后台或 scoped WP-CLI；不能为了方便导入而扩大公开写入面。品牌显示设置、询盘通知、SMTP 与文章作者资料各自保留其 owner。

复用站点实际公开 CPT。`content-type --type <实际类型>` 读取 `/wp/v2/types` 声明及集合 OPTIONS，核对类型身份、公开路由和 POST 能力；已有记录用 `content-type --type <实际类型> --id <目的站ID>` 读取该记录的 OPTIONS。`read-content` 和更新计划自动使用记录级 schema，避免把其他模板的字段混入，也避免遗漏单页专属字段。每个请求字段按实际写入 schema 单独校验。结构化 ACF 页面可以不启用主正文 `editor`，不要为了通过工具检查而添加模板不消费的编辑框；提供 `blocks` 时必须有显式可写的 `content`，新建仍需可写的 title/slug。不能用它管理插件、用户或内部 wp_* 类型。ACF 字段组需要显式开放 REST；没有 schema 的字段拒绝写入。测试站用的 Octopus 插件只是一种已有模型示例，不是客户站必装组件。

原生支持项与 REST 字段关系依据：[类型响应](https://developer.wordpress.org/reference/classes/wp_rest_post_types_controller/prepare_item_for_response/)、[文章字段 schema](https://developer.wordpress.org/reference/classes/wp_rest_posts_controller/get_item_schema/)。实际目的站 OPTIONS 和字段权限是写入合同；支持项数量、经典或区块编辑器外观不能代替它。

ACF 的选择字段 schema 可能包含非标准拼写 `int`，包括未填写的嵌套子字段。REST helper 仅将该类型名规范为 JSON Schema 的 `integer`，递归保留 enum、required、min/maxItems 与数值边界；现有字段权限检查继续执行，不转换用户值或容许其他未知类型。遇到转换错误先保存实际 OPTIONS 与未提交的计划，核对公开接口；不得通过删掉整个模块、关闭字段校验或硬编码 Starter 字段名来过关。依据：[ACF select schema](https://github.com/AdvancedCustomFields/acf/blob/master/includes/fields/class-acf-field-select.php)、[WordPress schema validation](https://developer.wordpress.org/reference/functions/rest_validate_value_from_schema/)。原生保存、回读和编辑器仍需分别验证。

### 实际记录与新建上下文

每页的字段可以不同，不固定 Starter 名称、嵌套层数或模板。ACF 的集合 OPTIONS 可能包含多个字段组；它不是尚未创建记录的适用字段证明。对于依赖 template/post ID/动态 location 的新内容，先核对目的站原生定义与拟使用模板。必要时按现有记录创建流程建立草稿、分配合法模板，再使用具体 ID 发现字段并维护内容；或者使用经过该项目验证的 scoped native adapter。不得先向集合中所有字段写入，再把缺值的成功响应当作完成。

新建基础草稿时，可省略 schema 中可选的整个 `acf`/`meta` 对象。它内部的必填子字段只有在提交该对象时才生效；父对象本身必填时仍必须提供。不要为了创建草稿填入其他模板的占位内容。分配模板后重新读取具体记录的字段，按该上下文填写并验收当前模板必填项；能保存草稿不代表已达到发布条件。依据：[WordPress required properties](https://developer.wordpress.org/rest-api/extending-the-rest-api/schema/#required-properties)。

这个 helper 的 JSON 输入尚不支持同时分配 template/分类/作者；这些操作走各自已有入口。切换模板后重新读记录并生成计划，不能把旧模板的计划应用到新模板。旧版集合级更新计划在新版本执行前会因 schema 不同而拒绝，重新读当前值后规划；已响应任务仍按原 journal 核对原 ID，不能删除任务重建。

REST 的字段/schema/filter 与 CMS 条件显示可能不同。缺失字段应查 field group REST 设置、实装字段类型接口和 `acf/rest/get_fields`，不能为了上传自动扩大公开范围。`rawComplete` 表示保留该 schema 暴露的可维护字段数据，不代表取得全部私有 meta、隐藏模板字段或全站快照；保护这些值还需原生库存/项目检查。

### 关联字段与受影响对象

关联 ID 必须属于目的站的实际对象。整数/数组 schema 不证明对象存在、类型正确或允许关联；写前核对实际字段定义、对象身份与任务权限。不能仅凭部分字段类型能拒绝坏 ID，推断 Taxonomy 或第三方字段也会拒绝。

ACF [Taxonomy Save Terms](https://www.advancedcustomfields.com/resources/taxonomy/) 会同时更新原生分类关系，双向关联和 File 保存也可能改变其他记录或附件 parent。先列出这些预期变化，并在受限项目 adapter 中验证完整 ACF 值、原生 term 关系、反向记录及附件元数据；不得放宽通用读回，把任何额外变化都当作成功。当前 JSON helper 不接受原生 taxonomy 参数，不能单独完成带 `save_terms` 的完整维护合同，应走经过项目验证的 native/scoped 路径。遇到 POST 成功后读回拒绝时，保存原响应并核对已发生的变化，不换任务重复发送。

## 单条内容

```json
{
  "type": "oct_product",
  "title": "基于资料的产品名称",
  "slug": "verified-product-slug",
  "acf": {"oct_material": "资料确认的材质"},
  "blocks": [
    {"type":"heading","text":"Material","level":2},
    {"type":"meta","key":"oct_material","fallback":"Material pending"}
  ]
}
```

`content-plan --plan 文件 --task 目录` 返回 planId/patch；核对后 `content-apply --id planId --task 同目录`。新内容必须提供 title/slug，默认且仅创建 draft；已存在 slug 不自动覆盖。发布前完成实际草稿与原生编辑器检查。

修改先 `read-content --type oct_product --id 123` 获取 version，然后输入 `{"type":"oct_product","id":123,"expectedVersion":"实际version","acf":{"oct_material":"新材质"}}`。省略 blocks 保留原文，包括工具不认识的区块。提供 blocks 将完整替换正文；不要用不完整区块数组做局部修改。发布用同一流程，仅设 `status:"publish"`，会保留正文。已有发布授权无需重复询问。

可选字段：title、slug、status(draft/publish)、excerpt、featuredMedia（实际图片 ID；0 清除）、meta、acf，以及下文已有记录的 `clearAcf`。未提供字段保持；特色图参数已实现，尚需独立视觉验收。不能同时通过 meta/acf 写同名字段。保护字段、schema 未声明字段、只读字段和直接提供的 null 删除均拒绝；显式 `clearAcf` 仅限已确认的可空 ACF 集合。空文本是明确值，不自动跳过。

### 草稿保存日期

WordPress 会在保存未排期的 draft/pending/auto-draft 时刷新日期；REST 会将数据库的零 GMT 日期转成可显示的值，不能仅凭 REST 时间推断是否已排期。Builder 对这些未发布状态的保存与明确的首次发布，核对 GET 日期与已保存 POST 响应一致且为有效日期；保留原始值及版本检查，不强行写入旧日期。已发布、future、private 记录的日期仍严格保持，POST 后又变化也拒绝。此 helper 不提供排期或日期编辑入口，需要时走原生编辑器/受限 adapter。依据：[原生保存](https://developer.wordpress.org/reference/functions/wp_update_post/)、[REST 日期输出](https://developer.wordpress.org/reference/classes/wp_rest_posts_controller/prepare_item_for_response/)。

### ACF 空列表与中断回读

清空 REST 开放的 ACF 列表时，先核对真实字段 schema：接受空数组的字段可提供 `[]`；`minItems: 1` 等约束不能自动去掉。Builder 读取时显式请求 `acf_format=light`，不继承站点的 standard 默认输出。该格式可能将空列表读为 `null`；Builder 仅在显式写入该 ACF 字段，且读/写 schema 均声明 `array`/`null` 时认可这一对应，也递归检查 Group/Repeater/明确 layout 的子字段。对象键集合、非空值及数组顺序必须一致；缺 schema 的子路径、无法唯一确定的分支均不猜测转换。普通 meta、空文本、缺失字段及未请求变动的字段仍严格核对。原始返回值和版本保留，不能把任意 `null` 当成功或跳过清空验证。复杂字段仍需实际目的站 schema、原生编辑器和前台显隐验收。

如果已有记录的**顶层 ACF 集合**不接受 `[]`，但当前记录的读/写 schema 都明确包含 `array` 与 `null`、字段可写且非必填，可使用明确的清空操作：`{"type":"实际类型","id":123,"expectedVersion":"当前version","clearAcf":["实际字段名"]}`。工具将该字段编译成 ACF 的 `null` 删除值，保留正常写入的最小项数校验；不能新建时清空、重复列名，或同时通过 acf/meta 给同一字段赋值。计划会显示确切的 `acf: {字段: null}`，沿用原 version、完整读回和 journal。缺失/false/空字符串等读回不自动当作 null；结果不符合时保存响应、查证，不能重发。依据：[ACF null 删除语义](https://www.advancedcustomfields.com/resources/wp-rest-api-integration/#post-request)。

`clearAcf` 不删除引用的产品、文章或附件，不是通用 meta/标量/嵌套路径删除器。先按[关联字段保存合同](acf.md#关联字段的实际保存合同)确认实际字段类型和副作用；Taxonomy Save Terms、双向关系、业务过滤器或第三方字段仍走已有受限 adapter，不能仅凭 nullable schema 判断全部保存行为。对已核实字段，验收其原生清空状态、目标对象保留，以及前台自动相关项/模块显隐等实际行为。

JSON 更新的最小替换单位是提供的字段值。修改一个 Group/Repeater/Flexible Content 时先读取它的完整值，合并用户指定变化，明确保留子字段与行顺序，再提交完整该字段；工具不自动猜深层合并或行身份。遇到后端 sanitize/格式/业务副作用导致差异，保留响应与实际值查证，不放宽成任意近似相等。

如果 POST 已返回且 journal 为 `responded`，回读失败不等于创建失败：保留原任务目录与 planId，再次 `content-apply` 核验原记录，不会重新 POST。`submitted` 且结果未知时先检查目标记录，不能删除 journal 或换任务重建。当前值被后续人工编辑改变时仍按版本检查拒绝覆盖；成功回执也不代替前台与 CMS 验收。

**ACF 图片字段实测语义（image 类型，`return_format: url`）**：REST GET 返回原始附件 ID（不是 URL）；REST 写入校验要求整数附件 ID，传 URL 字符串会被 `rest_invalid_param` 拒绝；`get_field()` 前台与 `acf/field` Block Bindings 渲染层自动按 return_format 转 URL。模板需要控制尺寸时取原始 ID 后用 `wp_get_attachment_image_url()`。关系/重复器等复杂类型仍需先单独确认读写转换。

元数据绑定要求目标类型真实注册非下划线开头的 REST string meta，ACF 字段存在本身不保证符合此条件。生成 core/paragraph + core/post-meta binding，fallback 只是缺值文字。验证时只改字段，比较正文哈希不变，并从匿名前台确认新值。若前台仍显示 fallback，检查 WordPress 绑定支持、字段注册和模板上下文；不能称为动态展示已完成。

`{"type":"catalog","postType":"实际公开类型","perPage":9}` 生成原生 Query Loop，可在标准页面中使用。必须核对实际产品链接、草稿不公开、手机布局和原生区块有效性。内容类型公开不等于主题已有合适的产品详情模板。先看真实详情页；若出现文章作者行、“更多文章”或其他不适配内容，用 `templates` 找实际 header/footer ID，再用 `single-template-plan/single-template-apply` 创建或更新 `single-<type>` 专用模板，并匿名复查前台。它会立即影响该类型全部默认详情页，不能用成通用文章/页面模板适配器。

## CSV 草稿导入

```json
{
  "file":"products.csv",
  "type":"oct_product",
  "keyColumn":"SKU",
  "titleColumn":"Name",
  "excerptColumn":"Summary",
  "fields":[{"column":"Material","group":"acf","key":"oct_material"}],
  "blocks":[{"type":"meta","key":"oct_material","fallback":"Material pending"}]
}
```

用 `import-plan` 核对全批记录后 `import-apply`。CSV 最多 1 MiB、20 条，支持 BOM、逗号引号与单元格内换行。所有单元格保持字符串，不猜测数字、日期或 JSON；数值字段需另行明确转换流程。稳定键会去除前后空格，必须唯一，前导零保留；默认 slug 来自内容类型及稳定键摘要，可用 slugColumn 明确指定。表头、键及目的 slug 不得重复。

计划固定源文件绝对路径、字节哈希、字段映射及每条草稿。修改源文件后不能应用旧计划。重复 apply 复用已保存 ID；跨任务遇到相同 slug 会拒绝覆盖。首次开始需校验全批；执行中仍逐条重新检查 schema、远端 slug 和回执。失败即停，已完成条目保留，没有自动回滚或删除；同一目录和 planId 继续，不能清空日志重跑。后续人工改稿会被识别，避免用旧导入覆盖。批量更新现有产品尚未提供，应逐条 read-content 和显式更新计划。

官方依据：[ACF REST](https://www.advancedcustomfields.com/resources/wp-rest-api-integration/)、[原生 Block Bindings](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-bindings/)。执行以当前站点实际结果为准。
