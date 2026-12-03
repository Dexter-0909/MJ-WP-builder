# 页面编辑入口与 ACF 模块设计

状态：本仓库 Classic Starter 的当前编辑契约；版本以主题和业务插件 header 为准。具体客户站仍须在真实 WordPress 后台保存、重开和前台验收。

## 从客户设计到可编辑页面

Starter 是技术 example。客户参考网站或选定的 AI 设计图决定新站外观，下面的编辑规范适用于重做后的页面；现有样式与布局无需沿用。

先把客户页面逐块列成“前台模块、内容来源、后台入口、字段类型、空值处理”。例如产品页的照片对应 Gallery，参数对应 Repeater，说明对应命名 WYSIWYG，报价按钮连接实际 Fluent Forms。设计图中的文字必须成为可编辑内容，按钮和画廊必须成为真实交互；模型定义放业务插件，布局与 CSS 放主题。

后台按用户任务安排 Tabs；只显示当前内容类型/模板使用的字段。给 Repeater 行显示可辨认的标题、使用“添加参数/添加步骤”等按钮名，标签写清单位和图片用途。原生主编辑器用于博客、独立指南和普通长文章；固定布局页面的完整图文也在相应 ACF Tab 中编辑。工厂步骤、能力、类目选型等使用 Repeater，旧文本字段保持注册以兼容读取，不再显示重复编辑框。

## 先区分两种看起来相似的编辑器

WordPress 页面或文章上方的**主编辑器**保存到该记录的 `post_content`。模板调用 `the_content()` 时才显示它；如果模板没有调用，后台填了正文也可能完全不出现在前台。它适合博客、指南、案例研究或确实需要自由安排标题、段落、表格和图文的长篇正文。[WordPress `the_content()`](https://developer.wordpress.org/reference/functions/the_content/)。

ACF 的 **WYSIWYG 富文本字段**也有类似的可视化编辑工具，但保存到一个有名字的独立字段；同一页面可有多个，每个对应确定的模块。可选 Basic/Full 工具栏、可视化/文本模式及媒体按钮；`get_field()` 取得的内容经过 ACF 自己的 `acf_the_content` 格式化，不应再套一遍 `the_content` 过滤器。[ACF WYSIWYG](https://www.advancedcustomfields.com/resources/wysiwyg-editor/)、[PHP 字段设置](https://www.advancedcustomfields.com/resources/register-fields-via-php/)。WYSIWYG 本身并非 PRO 独有；PRO 的优势主要在 Gallery、Repeater、Flexible Content、Clone、Options Pages 和 ACF Blocks。

## 每个可见模块只指定一个编辑入口

| 内容形态 | 默认编辑入口 | 当前 Starter 示例 |
| --- | --- | --- |
| 页面或文章标题、摘要、封面图 | WordPress 原生标题、Excerpt、Featured image | 产品标题、产品摘要、博客文章封面 |
| 页面或 CPT 的整页模板 | WordPress 原生 Page Template | 产品 Standard / Simple；客户自定义类目模板 |
| 几句话、按钮、开关、数量或模块选项 | ACF Text、Textarea、Link/URL、True/False、Number、Select | 首页首屏、CTA、显示哪些栏目 |
| 固定位置且要排版的一段内容 | ACF WYSIWYG，按该模块命名 | 产品详情说明、About 公司介绍 |
| 多张产品照片 | ACF Gallery | 产品详情图片画廊 |
| 可增减的同类条目 | ACF Repeater，限制行数 | 产品参数和 FAQ |
| 同一页面类型确实需要更换、重排不同模块 | 有限布局的 ACF Flexible Content | 定制落地页的候选方案；当前通用模板未开放无限自由拼装 |
| 跨页面复用的一组字段 | ACF Clone 或代码字段组；迁移前决定字段名 | 后续可复用 CTA；当前不改已有 meta 名称 |
| 全站共享的企业资料 | 单一全局记录或 ACF Options Page，避免双来源 | 当前 Business Profile 是唯一记录 |
| 自由编排的长篇叙述 | WordPress 主编辑器 `post_content` | 博客、独立指南、叙事案例和通用长文 |
| 询盘表单本体及通知 | Fluent Forms；模板负责摆放 | Contact 页 RFQ |

“ACF 多用一些”不是目标。选择依据是编辑任务、内容形态和前台位置。小段落不必为此使用整页主编辑器；长篇自由文章也不必拆成很多 WYSIWYG 字段。

整页模板对应的完整 ACF 字段组按当前模板互斥显示，切换不清除其他模板的已保存值。具体见[类目 ACF 编辑合同](PRODUCT-CATEGORY-DESIGN.md#acf-编辑合同)和[产品后台模板联动](PRODUCT-DETAIL-DESIGN.md#后台模板联动)。

新建或调整客户模板时，用页面角色与用途命名，如“一级类目页｜系列总览”“二级类目页｜产品选型”；跨层级适用时说明推荐用途。下拉项、编辑区与列表名称应能对应，改显示名保留模板路径和字段存储。完整约定见[模板命名与用途](https://github.com/jackzhang1314/wordpress-build-skill/blob/main/.agents/skills/MJ-WP-builder-design/references/page-template-acf.md#模板命名与用途)；已安装项目按其 AGENTS.md 定位同一 Design reference。

## 后台界面：Tab、Group 与可增减模块

- **Tab** 只把后续字段放进一个可切换的标签页，不保存业务数据。首页、产品、类目、联系页，以及工厂资料和落地页按编辑任务分组。标签数量保持可理解；一个只有一两个字段的小组无需硬加标签。[ACF Tab](https://www.advancedcustomfields.com/resources/tab/)。
- **Group** 同时整理界面与数据，会改变子字段的存储/读取名称。已有字段不为视觉整齐直接改成 Group，否则旧值可能读不到。[ACF Group](https://www.advancedcustomfields.com/resources/group/)。
- **Repeater** 用于同构列表，如多行规格、FAQ、步骤；应限制行数，条目很多时按实际支持情况开启分页。[ACF Repeater](https://www.advancedcustomfields.com/resources/repeater/)。
- **Flexible Content** 用于少数已设计和测试的不同模块类型，可调整顺序；每种布局都需前台模板、空值处理和后台验收。不能把它变成无约束的页面编辑器。[ACF Flexible Content](https://www.advancedcustomfields.com/resources/flexible-content/)。
- **Clone** 用于复用稳定字段定义；是否前缀字段名会影响保存和读取，旧站迁移前必须核对。[ACF Clone](https://www.advancedcustomfields.com/resources/clone/)。

产品证书编辑入口为 Certificates & documents Tab：Repeater 的 name/description 为名称与适用说明，badge 为可选 Image，document 为可选 File（PDF/JPG/PNG/WebP）。两者用途独立；字段允许不上传标识，原件可用时前台提供查看入口。未上传原件不自动生成证明或“已认证”状态，清空后隐藏整个证书模块。

首屏参数在独立 **Overview** Tab：`product_quick_specs` 的名称＋值/单位行可改名、增删、拖动排序，最多12行，建议3–6项。参数可以因产品而不同；不预设行业必填属性，前台按顺序显示全部完整行。CTA 文案也放在 Overview。完整技术表仍在 Attributes。原有字段 key/name 保持不变，迁移不会复制一份参数真源。

## 现有页面的归属

| 页面 | 正文与模块归属 |
| --- | --- |
| 首页 | 标题为原生页面标题；Hero、栏目开关/标题、CTA 由 ACF 管理。当前 `front-page.php` 不输出主编辑器正文，不能指导用户把首页介绍写进主编辑器。 |
| 产品详情 | 标题、摘要、封面为原生字段；Gallery、参数、FAQ、CTA 为 ACF；产品说明优先 ACF WYSIWYG `product_details_body`。旧字段尚未保存时，在该编辑框预载原 `post_content`；保存后以新值为准，清空不会复活旧正文。 |
| 产品类目页 | `starter_category` 内容对象：原生标题、发布/草稿/预览；当前仅 Standard 默认模板和一套完整 Category content组，无额外模板时 Core 省略选择器，完整指南在Buying guide Tab。右侧Product classification关联`product_collection`，分类只管理层级/产品关系。 |
| About | `page-templates/about.php`绑定一个完整About content组，四Tab为公司介绍、图文模块、公司照片、FAQ。首图在主标题上方，无重复ABOUT标签；标题和公司介绍同宽左对齐；`about_story`尚未保存才预载旧正文，主动清空后隐藏；图文模块自由增删排序及左右切换，Gallery批量照片与排序，完整QA才显示FAQs。固定工厂能力与尾CTA不在此模板输出；已有公共资料与旧CTA值保留。 |
| Contact | 页面内容由 ACF 字段组织；新页面的模板自动放置 Fluent Forms。旧页面如果主编辑器已有表单短代码，继续按原正文显示，避免表单重复。 |
| 博客、指南、案例、通用长文页面 | 主编辑器承载自由排版正文；结构化附加信息才使用 ACF。 |

## 当前模板的具体字段映射

字段定义在 `plugin/starter-model.php`，读取集中在 `theme/inc/page-data.php`。以下 WYSIWYG 均为 Full 工具栏、Visual/Text、媒体按钮；原生标题、摘要、特色图继续复用，不再复制为第二套 ACF。

| 页面 / 模块 | 字段 name（key） | 类型、返回与入口 | 空值 / 渲染 |
| --- | --- | --- | --- |
| 首页首屏 | `home_overline` / `home_description` | Text / Textarea，Hero Tab；主图用页面 Featured image | 描述为空不显示；`homepage_data` → home layouts / hero |
| 首页产品范围 | `show_applications` / `applications_title`，可选 `show_featured_products` / `featured_products_*` | 开关/标题/数量，Product ranges Tab | 产品类目自动查询；精选产品默认关闭 |
| 首页公司模块 | `home_company_title` / `home_company_body` / `home_company_image` / `home_company_link` | Text / Full WYSIWYG / Image ID / Link array，Company introduction Tab | body 为空则省略模块；图片和链接单独可选，seed 的 `company_image_key` 解析到 Image ID |
| 首页 CTA | `home_cta_title` / `home_cta_text` / `home_cta_button` | Text / Textarea / Text，CTA Tab | 为空使用共享或通用标签，目标为 Contact |
| 产品图库 | `product_gallery`（`field_p_gallery`） | Gallery，array，Gallery Tab | 特色图在前，去重；原图查看、缩略图/图注切换；均无图时显示简洁占位 |
| 产品首屏参数、CTA | `product_quick_specs` / `product_cta_label`（`field_p_quick_specs_rows` / `field_p_cta_label`） | 名称＋值/单位 Repeater（最多12行）/ Text，Overview Tab | 完整行按保存顺序全部输出，推荐3–6项；空行不渲染，清空不读旧值 |
| 产品完整参数 | `product_specifications`（`field_p_specifications`） | Repeater；标签/值字符串，Attributes Tab | 空行不渲染；清空后不读旧文本 |
| 产品服务 | `product_services`（`field_p_services`） | Repeater title / Full WYSIWYG content，Services Tab | 富文本安全格式化；标题独立显示或展开详情 |
| 属性及包装 | `product_attribute_tables` / `product_packaging_tables` | 两级 Repeater：title，rows(label/value/unit)，Attributes Tab | 有名称和值的行才显示，空表隐藏；上限 12 表 × 60 行 |
| 交期 | `product_lead_times` | Repeater quantity/time，Attributes Tab | 完整行转为横向数量/交期表，局部滚动 |
| 工厂模块 | `product_show_factory`；共用 `factory_card_image` / `factory_company_name` / `factory_logo` / `factory_location` / `factory_card_link` 与现有简介/数据 | 产品 true_false 默认开启；资料在 Business Profile | 配图占满阅读栏、资料在下；白底无外框；单产品关闭不删除共用资料；整模块无有效资料隐藏 |
| 产品 FAQ | `product_faq_items`（`field_p_faq_items`） | Repeater：`faq_question` / `faq_answer`，FAQ Tab | 空时不显示 FAQ |
| 产品详情 | `product_details_body`（`field_p_details_body`）及 `product_details_title` | WYSIWYG / Text，Description Tab | `module_body` → 四种 product layouts；正文空时整块不显示 |
| 产品关联 | `related_products`（`field_p_related`） | Post Object multiple，ID 数组，Related products Tab | 为空自动查询推荐，排除当前产品 |
| 类目首屏 | `category_intro`、`category_hero_image` | Textarea / Image array，Introduction Tab | 仅尚未保存简介时回退原生分类描述；明确清空保留为空，缺图不输出图片列 |
| 类目图文区 | `category_content_sections` | Repeater，最多 20 行；title、content_source、image ID、Full WYSIWYG body、image_position、Link；Image & text modules Tab | Standard 内容页原生增删排序；自动交替只计有效行；无图文字占满；共享工厂引用 Business Profile；清空不留区域 |
| 类目事实 / 参数 / FAQ | `category_fact_items` / `category_spec_items` / `category_faq_items`（对应 `field_tc_*_items`） | Repeater；前两者 label/value，FAQ question/answer | 替代旧分隔文本，保存空值不回退 |
| 类目卖点 / 选型 / 场景 / 流程 | `category_feature_items` / `category_selection_items` / `category_use_case_items` / `category_process_items` | Repeater label/value，相应主题 Tab | 仅保留旧数据定义以兼容读取；已删除旧类目布局，Standard 完整组不包含这些入口且不渲染独立区块 |
| 类目购买指南 | `category_long_description`（`field_tc_long_description`）、`category_guide_title` | WYSIWYG / Text，Buying guide Tab | Standard 中位于产品列表之后；第 2 页起不重复指南 |
| About | `about_story`（`field_about_story`） | WYSIWYG，Company introduction | 旧正文预载，已保存空值不回退；公司介绍显示在首图和主标题下方 |
| About 图文模块 | `about_content_sections`（`field_about_content_sections`） | Repeater：title/Image ID/Full WYSIWYG/image_position/Link；Media & text modules Tab | 标题加有效图片或正文才显示；过滤空行后自动交替；可原生新增/删除/拖动排序，文字模块无图时全宽 |
| About 公司照片 | `about_gallery`（`field_about_gallery`），`about_gallery_title`/`about_gallery_intro` | 原生Gallery array，Company gallery Tab | 保留既有键，批量选图与拖动排序；有效附件才生成照片墙、标题、可选介绍；媒体alt/图注来自媒体库，5/6张采用大小图组合、其他数量自然网格，手机两列、单张限宽；原图链接及键盘/触控查看；清空整块隐藏 |
| About FAQ | `about_faq_items`（`field_about_faq_items`），`about_faq_title` | Repeater question/answer，FAQ Tab | 完整QA才显示共享折叠组件，默认标题FAQs；标题只在有效QA存在时使用，最后一条删除整块隐藏 |
| 工厂共享事实 / 能力 / 流程 | `factory_stat_items` / `factory_capability_items` / `factory_process_items` | Repeater label/value；事实第一列是数值、第二列为说明；Business Profile | 明确选用的模块/模板引用同一份；Home Company evidence可选择显示共用数据；About/产品/类目不自动插入证明条 |
| 企业认证与标准 | `factory_certification_items` | Business Profile → Evidence & markets；Repeater label/value（名称、可选备注），原生新增、删除、排序 | 旧 `factory_certifications` 首次编辑前只读回显，含只有名称的条目；保存后以新行值为准，主动清空不回退旧值；旧字段保留给读取和显式 seed 转换 |
| 工厂专页补充详情 | `factory_body`（`field_factory_body`） | WYSIWYG，Factory page details | 旧正文预载，空时隐藏详情 |
| 落地页 | `landing_feature_items`、`landing_body`（`field_landing_feature_items` / `field_landing_body`） | Repeater / WYSIWYG，Features / Page details Tab | 空模块不渲染；Hero/CTA 保留命名短字段 |
| 行业方案补充正文 | `industry_body`（`field_i_body`） | Full WYSIWYG，Applications Tab | 旧正文预载，主动清空不复活；各图文行的 body 为独立 Full WYSIWYG |
| Contact | `contact_intro` / `contact_body` / `contact_faq_items` / `form_title` / `form_note` | 一个完整内容组：Introduction / Content / FAQ / Form；Full WYSIWYG + 问题/答案 Repeater | 左侧富文本和可增删排序 FAQ，右侧共用询盘表单；空内容隐藏。旧清单/流程仅在新富文本未保存时预载，主动清空不回退；旧字段保留在停用组，含自定义表单的旧正文保留原表单入口且不重复 |
| Catalogue | 原生标题/摘要、共享介绍、实际产品查询 | 自动目录页，无主正文编辑框 | 模板不读 `post_content`，不提示用户填写无效正文 |
| Resource center | 原生标题/摘要；保存此模板并重开后显示原生摘要；`resource_intro`（`field_resource_intro`）Full WYSIWYG，Resource center content 组 | 介绍显示在页头下方；Post/Guide 分别查询已发表内容，各取六条 | 无主正文编辑框；摘要只读明确保存的 `post_excerpt`，摘要和介绍清空均不复活旧 `post_content`。Rank Math 自动 SEO/分享描述也只取原生摘要；适用的手填 SEO/分享描述及 Twitter 继承 Facebook 的设置仍优先。原生 Blog/Guide 归档承担完整分页 |
| 博客 / 独立指南 / 普通长文 / 叙事案例 | `post_content` | 原生经典编辑器 | 模板实际调用 `the_content()` |

不为没有对应前台模块的字段创建空标签。全站公共邮箱、电话、地址、工作时间在 Business Profile → Business contact details（`contact_email/phone/address/hours`，key 为 `field_profile_contact_*`）；生产能力也由同一私有记录管理。品牌/显示设置留在 Customizer，Contact 页面正文、询盘收件人和 SMTP 各有自己的入口，不复制一套值到每个页面。

联系 metadata 尚未保存时，前台与后台首次预载同一活动主题的旧 theme_mod；普通保存建立 Profile 值，主动清空后前台隐藏且重开仍为空。getter 不创建 Profile 或写升级标记；新字段不沿用旧 Profile 迁移标记。Profile/ACF 联系编辑组可用时，旧 Customizer 联系控件收起，旧数据保留且不双写；组不可用时，仅尚未保存到 Profile 的旧控件保留，已保存资料继续由 Profile 管理并需恢复其编辑依赖。换主题身份前核对已知旧值并保存，回退代码须继续读取 Profile；不要以陈旧 theme_mod 覆盖客户新资料。

## 迁移与验收门槛

### About 与 Contact 的示例呈现

About 的图文模块在无媒体但正文有效时占满文字栏，自动交替只计算有效行；照片墙以原生 Gallery 的有效附件及顺序为准，图库为空时连同标题/简介一起隐藏。5/6 张照片采用大小图组合，其他数量自然排列；这属于当前示例，客户可以更换构图。原图链接、单图/多图、键盘/触控查看和关闭后焦点均需实际验证。场地、生产或团队照片必须符合其内容角色，本地 AI 演示不构成客户企业证明。

Contact 示例左侧为完整正文及 FAQ，右侧复用同一个产品询盘组件；手机将表单排在说明之前。桌面定位根据实际页头计算，短屏与内容区末端须能访问全部字段和发送按钮。旧清单/流程只在新正文未保存时预载；退役字段保留存储。原正文有自定义表单时保留该 ID 与编辑入口，不重复插入默认表单。客户可改变顺序和布局，同时保留这些保存与业务绑定。

### 共用保存与迁移检查

1. 新项目导入支持 Repeater 数组，并将旧文本行转换为新字段；写入使用 field key。`deploy --skip-content` 不重导内容、不删除旧正文或旧 meta。
2. 产品、About、工厂、行业和落地页旧正文预载进新的命名富文本；旧 Gallery 和重复列表预载到相应字段。新值尚未保存才读取旧值，保存空值后保持为空。旧字段保持注册与存储，但隐藏重复的后台入口。
3. ACF 可用且替代字段已注册时隐藏固定页面主编辑器。原 Contact 正文含短代码或文案时继续显示并保留其入口；确认迁移前不删除。更换 Page Template 后保存并重开，使后台与实际模板同步。
4. 使用真实 WordPress 编辑、保存、重开；验证富文本、图注、链接、受支持视频、图库切换、Repeater 增减与清空、旧值兼容、手机导航和分页。任意 iframe HTML 不属于承诺支持的嵌入方式；使用媒体按钮或 WordPress 支持的视频入口。
5. Google 接收的是服务端 HTML，编辑器存储位置本身没有 SEO 加成。WordPress 原生搜索并不自动检索所有 ACF 字段；当前搜索主要依赖标题/摘要/正文，客户确需按 ACF 独有内容检索时单独实现并验收。Rank Math 的内容分析分数不能代替页面可抓取性检查。
6. 可重复的本地验收使用仓库 `scripts/test-starter-editing.mjs` 与 `scripts/fixtures/starter-editing.php`，只在隔离 loopback WordPress 安装 fixture。fixture 不随 Starter 分发，不能用于客户站。

### 已确认版本的经典编辑器首次保存

Starter 的 `plugin/includes/classic-submit.php` / `assets/js/classic-submit.js` 仅在 Rank Math **1.0.279 / 1.0.280** 的 `rank-math-editor` 实际加载 `classic.js`、且处于原生 post 编辑屏幕时启用。该上游脚本可能在原生 submit 尚未结束时，从已兑现 Promise 中调用 `requestSubmit()`；同表单重入被浏览器忽略，表现为首次 Update 没有保存请求。

本地适配仅将首次 Publish/Update/Save Draft 提交延后到下一任务，再调用原生 `requestSubmit(原提交按钮)`。HTML/ACF 校验、Rank Math metadata 保存及 WordPress 原生保存链继续执行；Preview、其他表单/按钮、区块编辑器和未确认的插件版本不进入此适配。它没有重试、自动二次点击、`form.submit()` 或全局原型改写。更新上游版本后重新验收单击保存、校验失败/纠正、SEO 与 Preview；不要自动扩大版本列表。

验收使用真实鼠标输入，并核对每次合法保存仅一个原生保存请求及重开后的实际值。`test-starter-editing.mjs` 的保存入口使用 CDP 原生输入；页面脚本内 `.click()` 的调用栈可能掩盖此时序问题。已发生的无请求失败与后续修复证据分别保留在仓库本阶段记录；既有客户项目需按自己的受控代码更新流程采用适配，不由 Harness 自动修改线上插件。

产品详情完整布局与实际编辑入口见[产品详情方案](PRODUCT-DETAIL-DESIGN.md)。Standard 与 Simple 复用同一阅读/询盘组件；Standard 工厂位于描述之前、相关产品最后，Simple 仅保留首屏与 Description。

行业详情使用 Overview / Applications / Equipment / Planning / FAQ & inquiry 五个原生 ACF Tab；可排序图文行选择 Image / Video 后显示对应媒体字段，参数表和 FAQ 只输出完整行。完整字段与显隐合同见[行业详情设计](INDUSTRY-DETAIL-DESIGN.md)。布局固定、条目可增减，不引入无限页面拼装编辑器。
