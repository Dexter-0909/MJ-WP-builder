# Component Contracts

Every component must define:

1. purpose and user action;
2. template/part owner;
3. CSS class contract;
4. data source and editability;
5. empty, populated and mobile states;
6. heading hierarchy;
7. focus/keyboard behavior;
8. verification evidence.

Do not duplicate a semantic component in a page template. Move repeated markup to a component, include or pattern.

Choose component placement and CSS names for the client implementation. Starter's exact class/directory check is a distribution check, not proof of duplicated markup in an arbitrary customer template. Review actual repeated consumers and affected pages when reorganizing components.

## Shared FAQ and disclosure presentation

When a design uses FAQ or service disclosures, reuse their semantics and behavior across the affected pages. Choose the indicator and spacing from the client's design; keep decoration separate from the accessible name, the question row operable, long labels readable and focus visible. Native `details`/`summary` can provide the keyboard behavior. A title without an answer is a plain row, not an empty expandable panel. Verify actual click, Enter/Space, long questions and open/closed states at desktop and mobile widths. Starter's current renderer and chevron dimensions are documented in [Starter DESIGN](../../../../examples/classic-b2b-starter/DESIGN.md#visual-system); read them when reusing that implementation.

## 阅读栏与询盘侧栏的滚动合同

只有选定设计采用阅读侧栏时才应用本节；普通文档流或页尾询盘不需要吸顶控制器。先明确正常、长表单和窄屏三种行为，以及与目录/页头的对齐关系。所有字段和提交按钮都要可达，不能因限高、嵌套滚动或固定定位被遮住。设计要求长表单持续停靠时，可采用双向停靠：向下随页面移动到底部停靠，向上连续移动到顶部停靠，改变方向不跳到另一端；设计选择短屏恢复普通页面滚动时，同样验证完整可达性。

基于实际页头、管理条、目录及表单高度计算偏移；保留原生 sticky 的包含块边界，表单到阅读区域末尾应释放，不遮挡后续内容或页脚。响应式、表单尺寸变化和无指南/独立表单场景分别恢复自身合同，不能沿用上次的桌面位移。页面正常流仍要在禁用 JS 时提供可访问的表单。

验收受影响的实际原始路由：匿名及登录管理条、可容纳与短窗口、向下→小幅反向→向上、区域末端、移动断点，以及所有字段/提交按钮可访问。记录实际尺寸与选择的对齐关系，不以 position:sticky 存在或 HTTP 200 代替交互通过。Starter 的双向控制器、导航分割线对齐和版本验收见[产品示例合同](../../../../examples/classic-b2b-starter/docs/PRODUCT-DETAIL-DESIGN.md)与[类目示例合同](../../../../examples/classic-b2b-starter/docs/PRODUCT-CATEGORY-DESIGN.md)。

## 可选 CMS 模块的显隐合同

本合同适用于新建或重新设计的受管页面，包括 Starter 派生主题和完全自定义的 source 项目。Starter 提供实现示例；客户页面自行确定模块、字段、名称和布局，并遵守以下内容与显示关系。

1. **先定义有效内容。** 在页面字段映射中写明每个模块的必需内容、可选字段及来源。默认标题、模块开关开启、Repeater 新增了空行，都不能单独证明模块有内容。短文本去掉空白后判定；富文本只有空段落、换行或空白实体时为空，有有效图片/视频/嵌入时可有内容；参数的数值 `0` 不误判为空，媒体使用有效附件/来源。
2. **先过滤行，再决定模块。** 表格至少一行具备合同要求的名称和值；QA 至少一条具备合同要求的问答。若设计允许只有标题的服务说明，明确作为普通文字项显示，不生成没有答案的折叠框。部分空行剔除，有一条有效项就显示模块，最后一条删除后整块隐藏。
3. **空模块不生成 HTML 外壳。** 服务端不输出该模块的标题、section/card、边框、分隔线、占位留白及专属按钮；不靠 CSS 隐藏、空默认文案或前端脚本掩盖。组合模块仅显示有内容的子组件，所有子组件为空时父模块隐藏。
   页面正文型模块同样执行此判断，不只检查 Repeater。模板若直接输出 ACF 富文本，用同一个有效内容判定决定外壳是否渲染；仅 `trim(HTML)` 无法识别 `<p> </p>`、`&nbsp;` 和空换行。Starter 的 About 故事与共享模块复用 `has_rich_content`，回归须同时保留有效媒体和已声明的旧值回退语义。
4. **导航依据实际渲染结果生成。** 模块隐藏时移除对应目录/Tab/锚点入口；其余标签、目标和焦点保持一致。FAQ 与描述等共用父入口时，根据实际保留的子内容与项目命名合同决定入口，不输出悬空链接。模块消失后的网格、sticky 和间距仍须正确。
5. **主动清空具有明确语义。** 新字段未保存时才按已声明的迁移合同回退旧值；已保存空值不能复活旧正文、旧列表或示例内容。共用企业资料来自实际全局 owner，单页无本地值不等于共用来源也为空。
6. **必需组件有独立合同。** 产品身份、导航、询盘入口等若是页面任务必需内容，缺失时应报告交付缺口；可见的缺图提示或加载/错误状态也须在项目合同中明确。不得把必需组件的失败静默隐藏后宣称验收通过。

Design 负责字段→有效内容→渲染→导航映射；Content 按 [ACF 规范](../../MJ-WP-builder-content/references/acf.md)维护保存/删除语义；Delivery 按 [交付验收](../../MJ-WP-builder-delivery/references/release-verification.md)验证空→一条→部分空→清空后的实际页面。此合同不授权改写 external 站点的历史第三方编辑器页面。
