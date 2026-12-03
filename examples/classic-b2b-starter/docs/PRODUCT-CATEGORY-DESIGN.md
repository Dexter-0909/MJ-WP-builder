# 产品类目页 Standard 合同

状态：已实现；本地真实 WordPress 验收与用户视觉认可分别记录。该方案是可修改的 Starter example，客户设计不受此布局限制。

布局草图保存在仓库阶段记录中；Starter 分发保持零媒体，客户站使用自己的素材。

## 产品总目录入口

`/products/` 由原生产品归档控制，首屏直接显示 Product families / Choose a product range 与原生类目卡片，不再输出重复的 Product catalogue 横幅、面包屑或独立分割线。首屏标题承担 H1，类目卡片为 H2，All products 为 H2、产品卡片为 H3；没有类目时 All products 承担 H1、产品卡片为 H2。归档简介复用 Business Profile 的 product_archive_description，保存空值时不填回默认说明。

类目卡片的图片、说明和 Explore range 均可整卡点击。卡片内容列伸展，链接在同行齐底，保留完整说明而非固定高度裁切。category_card_image 是原生可选 Image 附件 ID，用于目录及其它类目卡片的方形封面；未选择时按后台声明使用 category_hero_image。类目首屏横图与卡片封面独立，不改上传原图。

All products 使用原生主查询、产品属性和详情链接，宽桌面最多四列，901–1199px 最多三列、641–900px 最多两列、≤640px 一列；总数为1/2/3时分别收为单横卡/两列/三列，分页依据 found_posts 保持密度。参数复用产品卡片的两条完整关键参数。`scripts/test-product-catalogue.mjs` 为现有本地目录只读验收，覆盖五种宽度、同行链接对齐、单一H1及连续标题层级、真实跳转与可用分页；没有分页的站点需将分页标注为未覆盖。

## 页面顺序

1. 左侧类目标题、简介与行动按钮，右侧可选 3:2 横图，按槽位比例制作图片。无图时文字占满，不保留图片框。
2. 可选真实产品查询、卡片及分页；不输出面包屑或 Product ranges 切换条。整张产品卡片通过标题链接覆盖，保留键盘焦点；不重复当前类目标签或 View product/箭头。最多两条完整参数采用左右对齐行，窄屏单列卡片，数据来自产品。
3. 产品列表下方可重复媒体＋文字模块；每行选择图片或上传视频，左右/交替布局通用。产品特点、应用、公司规模或厂房都只是可编辑示例。
4. Guide / Attributes / FAQ 短导航及对应完整分区；桌面右侧共享真实询盘表单，手机在全部正文后展示。

图文模块和指南只显示在第一页，后续分页继续显示产品及询盘入口。不在后续分页重复长正文。

内容页内的产品查询独立于 Core 的单篇查询。列表开启时，超出实际已发布产品页数的请求返回真正 404（空分类第一页仍有效）；有效后续页使用自身 canonical 和带页码的 Rank Math 标题，保留用户显式设置的 canonical。关闭列表仍沿用可逆 302 回第一页。索引开关、SEO 输出与页面可访问性分别验收，不能用 noindex 页面缺少 canonical 推断索引状态下的输出。

## ACF 编辑合同

类目内容由 `starter_category` CPT 承载，`product_collection` 继续管理产品分类与父子层级。右侧 Represented product category 选择此页代表的分类（不是父级），一分类一个内容页；页面标题可以与分类名不同。原生 Publish、Draft、Preview Changes、Revisions 保留。当前仅提供打磨后的 Standard 默认布局，由 `single-starter_category.php` 调用 Standard part；Catalogue、Conversion、Editorial 的 PHP 入口、布局及编辑组已删除。无可选模板时 Core 不显示 Page Template 控件，唯一完整内容组以 `post_type == starter_category` 匹配，不依赖缺失的模板控件。未来确有新增设计时，再创建真实 PHP 模板及互斥完整字段组。后台不再显示 category_template 选择器，也不在 taxonomy 表单里维护页面内容。

字段定义在 plugin/includes/category-fields.php；Canonical library 不显示，唯一 Standard 组用 seamless Clone（无name前缀）复用适用定义，媒体类型条件保留。Standard 五Tab不变。新增模板可以自建完整schema，不自动继承当前模板字段。

Standard 的一个 Category content 编辑区包含 Introduction、Media & text modules、Buying guide、Attributes & FAQ、Inquiry。

| 字段 | 类型与行为 |
| --- | --- |
| category_intro / category_hero_image | 简介 / 可选图片；明确清空不回退旧简介 |
| category_show_products | true/false，Introduction 内原生开关；未保存默认开启，保存关闭省略列表、分页及 Browse products；其他编辑内容保留 |
| category_content_sections | Repeater，最多 20 行，原生增加、删除、拖动排序 |
| title | 模块标题 |
| content_source | 自定义内容或共享 Business Profile 的工厂介绍 |
| media_type / image / video / video_poster | 图片或视频选择；Image / File / 可选封面均用附件 ID；视频允许 mp4/webm/ogv，原生媒体库上传或选择 |
| body | 完整 WYSIWYG，含媒体 |
| image_position | 自动交替、媒体在左或右；以有效显示行的顺序交替 |
| link | 可选 ACF Link |
| category_long_description | 完整展开的富文本选型指南，支持图片及视频 |
| category_spec_items / category_faq_items | 完整名称＋值 / 问题＋回答才显示 |
| category_attribute_tables | 具名表格 Repeater，最多 12 张；每张 title + rows，支持原生新增/删除/排序 |
| rows.label / value / unit | 每张最多 60 行；名称和值完整才显示，单位可选，0 是有效值 |

共享工厂模式从 Business Profile 读取图片、公司名、位置、简介、事实与链接，不复制全局事实到类目字段。可用自定义模式编写厂房或公司规模等专属模块。

有效媒体模块需要标题以及真实图片、有效视频或有效正文；标题、按钮或空段落本身不构成内容。视频使用原生控件、行内播放与 metadata 预加载，不自动播放，16:9框内完整保留画面。封面可空。切换类型保留另一种已保存附件；明确选择空/无效视频不回退图片，只有正文时占满一列。旧行没有 media_type 时继续显示原图片。共享工厂和当前媒体都无有效内容时整行省略。空 Repeater 不输出区域、分割线或留白。清空后的字段不从旧字段恢复。自动交替只计算有效行。

参数区沿用产品详情页的字段定义工厂、行归一化和表格组件；不完整行与空表格省略。Guide 标签固定简短，正文保留独立完整 guide_title。只显示有实际内容的导航目标；手机表单位于全部 Guide/Attributes/FAQ 后。

## 产品查询与数量布局

编辑产品时用原生 product_collection 关系选择类目，类目内容页使用独立 WordPress 产品查询加载已发布产品（主查询保持内容页身份与预览）；未迁移归档仍使用原主查询；父类目包含子类目。不另外维护 ACF 产品清单或复制卡片参数。关闭列表的单型号类目仍可使用完整图文、指南、表格与询盘。

宽桌面（>=1200px）1 个产品使用横卡、2 个两列、3 个三列、4 个及以上最多四列；901–1199px 最多三列，641–900px 最多两列，<=640px 一列且横卡恢复纵向。列数根据查询的产品总数计算，分页末页的一张卡片仍保持全类目的密度。关闭列表后的旧分页 URL 以可逆 302 转向该类目第一页，避免空白第二页；重新开启后正常分页。

本地 WordPress 7.1.2 / PHP 8.3.32、Starter 2.21.3 实际验证 0/1/2/3/4/13 产品、1440/1024/768/390/320px、原生分页和开关保存重开，共 52 项。该方案是可修改的默认实现，客户主题按参考设计和卡片实际宽度重新验收。测试脚本为 `scripts/test-category-product-list.mjs`，必须在归属明确的 loopback WordPress 安装对应 fixture；结束清理自有 QA 数据及 helper。

## 验收

实际 WordPress：后台新增/保存/重开/排序/删除与清空，图文媒体、共享资料、部分空行；第一页/后续分页及父子类目、零产品；桌面与手机无横向溢出，且左右图模块在窄屏均占满单列，不挤成零宽文字；登录/匿名及管理条滚走后的页头定位；单个及多个指南导航与表单对齐，长表单采用页面滚动；共享产品详情行为回归。表单复用已有 Fluent Forms 合同，外部邮件投递需单独证据。

### 导入回归

复杂 Repeater 以子字段名/键的结构化数组交给 ACF，不能按前两个子字段转换成旧名称＋值行。保留 image/body/position/link 及嵌套行，空数组应清空。`scripts/test-product-category.mjs` 可通过 `EDITOR_TEST_SEED_HELPER_DIR=<独立本地 WP 的 mu-plugins 目录>` 提取实际 seed 函数执行此回归；需先安装归属明确的 `scripts/fixtures/product-category.php` helper，测试结束删除临时函数 helper 和自有 QA 数据，不调用全站 seed。

### 移动回归

`CATEGORY_RESPONSIVE_TEST_URL=http://127.0.0.1:<port>/product-category/<slug>/ node scripts/test-category-responsive.mjs` 对已填充、包含右图模块的本地 example 做只读检查。覆盖匿名/登录的 12 个宽度、模块实际宽度、导航目标与页头偏移；截图仍需人工核对。WordPress 管理条 <=600px 随页面滚走，601–782px 固定高 46px，更宽固定高 32px，具体客户主题按实际安装版本核对。

### 媒体模块回归

Starter 2.21.4 将 Image & text 扩展为 Media & text，保留 Repeater/name/key/原左右位置字段，既有图片模块无需数据库迁移。共享工厂内容保持 Business Profile 事实来源，模块可另选本地视频；共享来源没有资料时不回退隐藏的自定义正文/图片。

`scripts/test-category-media.mjs` 配合自有 loopback fixture 和可播放 MP4 样本验收原生上传、类型条件、保存重开/互切保值、图片与两侧视频混排、无效附件/无封面/纯文字、实际播放、手机及清空。测试样本与自有媒体/类目验收后清理，不能把合成测试视频填进客户示例当作工厂证据。

## 从旧分类内容迁移

现有站先备份指定 term meta、媒体引用、产品关系、SEO与路由，再经管理员 WP-CLI 显式运行 `wp eval-file scripts/migrate-category-pages.php <term-id> ... --user=<administrator>`。迁移保留旧term数据，拷贝category及rank_math元数据到新内容页，设置关联及原生模板后发布以保留既有公开路由；重复执行返回已有页，不覆盖已编辑内容；仅当三个历史模板路径已不在当前主题为该内容对象提供的有效模板清单中时，才先存档至 `_starter_retired_category_template`，再归一为 default。客户仍在使用的有效同名模板及其他路径不改。已有同slug却关联别处时拒绝迁移。普通插件加载不扫描迁移数据库。初次 seed 为输入的分类创建缺失页；显式内容导入将 输入的 ACF 和图片写入内容页，忽略旧 category_template 输入，使用 Standard 默认模板，普通代码更新不导入内容。迁移命令仍不覆盖已有页面；日常编辑直接写内容页。

公开路由继续 `/product-category/<page-slug>/`；term link指向关联已发布页，未迁移归档只读兼容。迁移页改草稿后，旧term查询不能显示历史内容；旧taxonomy查询301到同一页。页面名可编辑，改变slug时需项目范围的旧URL重定向。列表关闭的page/2/可逆302到第一页；产品查询含子分类，后续页省略重复图文/指南。Rank Math将starter_category作为页面收录和SEO编辑来源，product_collection不再同时输出sitemap；部署新类型后用项目限定configure-seo命令配置，不能重置全局设置。旧SEO变量和实际canonical/sitemap须逐站验证。

历史term验收证明旧实现；新模型使用 `scripts/test-category-content.mjs` 与唯一loopback fixture，失败、回归、旧数据保留和未覆盖范围分别记录。

## 阅读侧栏长表单

Standard 的购买指南与产品详情复用同一滚动控制器。长表单在桌面向下滚动到底部停靠，向上回到目录分割线，反向连续移动；不使用内部滚动条。实际目录/页头/管理条高度参与计算，原生 sticky 限制阅读区域底部。无指南的独立表单及手机为普通文档流。详见 Design 的阅读侧栏滚动合同；页面模型、字段和分类关系与此交互独立。

## 原生类目管理入口

Products → Categories 管理任意层级；新增一级选择无父级，行操作 Add child category 预选当前父级。新增分类后，可直接从该行 Create content draft，自动绑定真实分类并打开原生编辑器；已有页面使用 Edit content。路径列显示祖先链，内容列显示状态与真实模板；Products (direct) 是直接产品数量，前台查询包含后代。

该页表单开头说明结构、内容、产品与菜单的分工，Parent Category 使用产品目录语境；右上原生 Help → Managing this catalogue 提供新增、预览、发布、移动及恢复步骤。产品、类目页、行业页、共享资料、页面/文章、媒体和菜单各有对应的原生帮助，不新增管理界面。分类表仅调整自身桌面列宽，保留 Screen Options 与窄屏 Show more details。只有结构、没有独立内容页的分类继续使用原分类归档；公开回退同时清除 Core 由 CPT 展开的同名查询条件，不能留下查询缺失内容页的条件导致 404。已有草稿或回收站关联仍阻断旧内容回退。

分类结构保存即时生效，内容 Save Draft 单独保存。创建动作不发布、不重置已有标题/字段/模板；回收站和重复映射需先处理原对象。创建入口和分类关联写入各使用原生 option 唯一键串行处理，正常及 PHP shutdown 释放；未知进程中断留下的锁不自动抢占，先核对该分类/草稿和执行结果。

分类关联在 WordPress metadata 写入边界核对所有状态的已有内容页；原生 Save Draft、ACF 和 metadata API 均不能把第二页绑定到已占用的分类。拒绝时保留正文和原关联，后台明确提示，metadata 调用返回失败；导入在发布前读回关联。旧冲突不自动合并或删除，解除关联需明确操作。原生分类选择器仍可编辑，空/零值仅在编辑器读入时归一为空，修订与未保存预览照常使用；不拦截绕过 WordPress API 的直接 SQL。

Starter 初始 seed 在写内容前检查父先子后、重复分类、产品分类引用与支持状态；publish/draft/pending/private 显式生效，定时发布在原生编辑器设置。显式非公开导入不先发布，已有原生模板分配保留；日常维护不重新运行全站 seed。显式旧 term 迁移保持独立，不在插件激活或普通更新时自动执行。

初始导航仅加入已发布关联内容或尚未迁移的原分类归档；有草稿、私有、定时、回收站或冲突关联时省略该节点，其已发布后代提升到最近保留的菜单祖先（否则在 Products 下）。这只改变生成菜单的层级，不改变分类父级，也不发布被省略的内容。后续编辑/撤稿不自动重建用户菜单，按授权范围核对和维护实际链接。
