# Starter design contract — 2.21

The Starter is a working, industry-neutral manufacturer website example. Its default design demonstrates a coherent product catalogue and editable pages. Clients may replace the appearance from their reference websites or approved mockups; preserve working content and inquiry bindings.

## Language switcher

The official GTranslate dropdown mounts once into `.site-language-slot`; its saved settings remain the source of languages and translation behavior. The header provides a decorative globe, current language and inset chevron, with a native select and visible keyboard focus. Desktop places it next to the navigation/quote action; mobile places the same control in the open menu’s Language row. It is hidden when its slot is empty. New installations use this position with floating placement off; theme updates do not overwrite existing plugin settings. See Setup’s multilingual contract for installation and upstream limitations.

## Default information architecture

Navigation: **Home · Products · Industry · About us · Blog · Contact**, with a quotation action to Contact. Products uses three native menu levels: Products → product family → child category. Desktop family hover opens a flyout beside it; mobile uses nested disclosure. Category links and parent links remain editable in Appearance → Menus. New menu initialization follows taxonomy parent relationships; theme updates preserve the saved menu. Industry links to the existing industry-solutions archive; published solutions can be native menu children. Buyer articles are ordinary Blog posts with categories. A category-specific buying guide belongs below that category's products.

| Page | Default structure |
| --- | --- |
| Home | Introduction and image → product ranges → company introduction → inquiry; featured products are optional and off by default |
| Products | Introduction → product ranges → product list with pagination |
| Product category | Range introduction/image → clickable product cards → editable image/text modules → continuous buying guide, optional table/FAQ → inquiry |
| Product | Gallery and summary → services → attributes/packaging/lead time → shared factory photo and facts → full description → FAQs; inquiry alongside details on desktop, after details on mobile; related products last |
| About | Featured photograph → page title → company introduction → reorderable image/text modules → optional company photo wall → optional FAQs |
| Contact | Left: one full rich text editor and editable FAQ rows. Right: the shared 360px inquiry form, sticky 16px below the header; short screens and mobile scroll normally. Empty text/FAQ hides its wrapper. |
| Blog | Article categories and list; individual articles use the Classic Editor |
| Thank you | Centered editable confirmation title/body/links; no breadcrumb or title divider; native Page bound by saved ID |

Industry solutions are a default content capability: retain their admin menu, navigation-builder selection, ACF fields and templates. Populate and link public industry pages using the client's actual applications; an empty demo does not disable the module. Projects may explicitly disable its UI with `starter_enable_industry`. Knowledge/Guides is not a default module: its admin and navigation-builder menus stay hidden even when old records exist, unless explicitly enabled with `starter_enable_guide`. Existing records and routes remain available. Do not delete old records to simplify a new design. Legacy fields remain stored; the default category and home layouts hide fields they no longer render. Do not switch an existing content-rich page to the simplified layout without mapping useful material into the guide or company introduction.

## Visual system

This section describes the shipped example. Read the relevant page contract when reusing its implementation; client projects choose composition, card/button treatment, media ratios, module order and responsive behavior from their own approved direction. Preserve or deliberately update the corresponding data, editor and inquiry bindings together.

The theme's `style.css` is the single token source. Customizer values feed these defaults:

FAQ and service disclosures use the shared `.faq-item` presentation: compact 8px CSS chevron with a 1.5px stroke (down when closed, up when open), native `details`/`summary` click and keyboard behavior. Product, category, Home, About, Contact and other pages reuse this indicator; page-specific spacing must not reintroduce plus/minus icons. Plain title-only rows have no indicator. The main stylesheet cache key uses its file modification time, so scoped style updates appear on the original URL after refresh.

| Role | Default |
| --- | --- |
| Primary text / headings | `--brand-primary: #202826` |
| Action / links | `--brand-accent: #215D50` |
| Secondary surfaces | `--brand-surface: #F7F7F7` |
| Paper | White |
| Body | Locally hosted InterVariable, 16px / 1.65 |
| Display | Helvetica Neue with locally hosted InterVariable fallback; restrained weight and tight spacing |
| Container | 1280px maximum; 48px desktop, 32px tablet, 20px phone gutters |
| Section rhythm | 64–104px; continuous long-form copy uses normal paragraph spacing |
| Corners | 3–8px; no decorative pill labels or repeated boxed sections |
| Product inquiry and documents | Neutral text #252525, muted #666, divider #DEDEDE, input border #C7C7C7, pale surface #F7F7F7; white inquiry card and black submit button |

Product lists have proportioned media and unboxed titles/descriptions. Background blocks distinguish the company introduction and final inquiry. Statistics, badges, production steps and factory statements are not inserted automatically into every commercial page. Use truthful material where it serves that page's task.

## Image contract

- The distributable Starter contains no industry photographs. Explicit local showrooms provide illustration media; clients supply approved product/factory photographs.
- Product galleries, product cards and category tiles use a 1:1 media area with naturally square source photographs. Verify both the loaded image dimensions and the frame; a square CSS frame alone is insufficient. Product photographs use `object-fit: contain`, including thumbnails; never cut off a machine/part to fill the box. Category landing heroes use 3:2 landscape media; article, application and factory media use their own layout ratios.
- Main gallery has a consistent frame, small scrollable thumbnails, an optional caption and a screen-reader count. The enlarged viewer also displays its count. Clicking the image opens its original resolution in a native dialog; previous/next, arrow keys, Escape and focus restoration work. With JavaScript unavailable the image link still works.
- Missing product/category media keeps the layout intact with a simple image icon and “Image not available”. No drafting grids, crosshairs, numeric dimensions or simulated product silhouettes. Image size guidance belongs in CMS field instructions.
- A homepage with no approved hero photograph uses a text introduction. It does not display a large decorative missing-image panel.
- Inline article media, video and tables remain constrained to the content width. Alternative text and captions come from the media library.

## Editing and verification

See [Editor ownership](docs/EDITOR-OWNERSHIP.md). Corporate Home V2 includes a full-width factory hero, ranges, company/delivery/quality rich modules, a company evidence banner after Quality and before Applications, cooperation, selected articles, and FAQs beside the shared inquiry form; the existing four-layout Home selector remains. See [Home contract](docs/HOME-DESIGN.md). About has one complete editor with Company introduction, Media & text modules, Company gallery and FAQ tabs. Image/text Repeater rows can be added, removed and reordered, with automatic or explicit left/right image placement; the shared category renderer handles both pages. The native Gallery preserves batch selection and saved image order and renders a responsive photo wall with original-image links and a keyboard/touch modal viewer. FAQ appears only for complete question-and-answer pairs. Empty rows, invalid images and the last-item deletion produce no module wrapper or divider. The featured photograph precedes the H1, which aligns with the company-story reading column without a redundant About label. Five/six photos use two larger photos above smaller photos; other counts form a natural grid, with compact two-column layouts on phones and a bounded single image. About omits fixed manufacturing and tail inquiry blocks; their stored values and shared Business Profile ownership remain intact. Its default question section heading is “FAQs”. Existing story/gallery keys remain stable. Product tabs follow Gallery, Overview, Services, Attributes, Certificates & documents, Factory information, Description, FAQ and Related products. Overview uses freely named specification/value rows and the inquiry CTA label. The product selector offers only Standard (native default) and Simple. Both share the hero and `parts/product-reading.php` inquiry composition. Standard keeps shared factory before the Full WYSIWYG description, then FAQ and related products. Simple renders only the hero, complete Description and the same right-hand inquiry (below Description on mobile); optional extra modules are omitted without deleting their data. A valid Simple Description keeps its single navigation link/divider and the shared inquiry alignment; an empty Description generates neither navigation nor an empty divider. See [Product detail design](docs/PRODUCT-DETAIL-DESIGN.md). Category pages use a dedicated native content type, one complete editor per PHP template, and a classification association in the sidebar. Category Standard tabs are Introduction, Media & text modules, Buying guide, Attributes & FAQ and Inquiry. Reorderable media/text modules follow the optional product listing; each row selects an image or uploaded video with an optional cover, sharing left/right placement and mobile stacking; the expanded guide shares the product inquiry geometry. See [Category design contract](docs/PRODUCT-CATEGORY-DESIGN.md).

Keep core content server-rendered. The frontend and backend order must agree. Do not expand a small reference site into a field-type showcase or unrestricted Flexible Content builder. Check real WordPress desktop and mobile output, real save/reopen, empty content, image switching, modal focus, menu navigation, form validation and entry persistence. Existing mail transport tests do not prove a redesigned form is still working; local form tests do not prove remote SMTP delivery.

The inquiry thank-you page keeps native title/body ownership. Its confirmation layout uses the saved positive Page ID rather than a slug guess; ordinary generic pages retain their own headings and breadcrumbs. Verify centered title, body and links without the title divider on actual desktop and phone viewports. A successful inquiry/email test does not establish visual acceptance. Within prose, prefer ordinary editable links; styled controls require checking inherited text/background colors in the actual page.

Product partials must not call `get_footer()`; the outer renderer owns the footer and scripts once. Related post helpers must set and restore the current WordPress post before rendering a card. These are functional requirements, not visual preferences.

## 产品模板选择

产品整页设计统一使用 WordPress 原生 Template 下拉框，默认由 `single-starter_product.php` 渲染。特殊产品可指定已有 Custom Template；ACF 仅编辑图片、参数、详情等内容，不再提供 Product layout。Harness 使用现有 `template assign` 命令分配模板。旧 `product_template` 值在 Starter 主题加载后迁移为 `_wp_page_template`，已有明确原生选择优先，旧值归档为 `_starter_legacy_product_template`。特殊目标文件缺失时保留旧值待处理，不声称迁移完成；部署需配套完整主题。该产品迁移历史不包含首页；当前丰富类目页已独立迁移为 starter_category 内容类型及原生模板，详见类目合同。

旧示例产品模板路径仅在当前主题不再为该记录提供有效原生模板时归档并回退 Default；客户重新使用同一路径且正确声明产品模板时，原生选择保持不变。有效性以 WordPress 对该内容类型和记录返回的模板列表为准，不能仅凭历史名称或文件存在判断。

## 2.17 数据迁移边界

产品 legacy layout 只有在原生 _wp_page_template 完全未保存时才迁移；已保存的 Default、空值或特殊模板都优先，旧值仍归档到 _starter_legacy_product_template。Business Profile 首次迁移只填不存在的 post meta，已保存的空字符串保留，读回失败不写迁移完成标记。旧 options/归档值保留，不以代码文件恢复宣称撤销数据迁移。隔离 editing fixture 的 migration-contract 覆盖原生 Default 与首次迁移前主动清空；客户原始页面及实际编辑仍须验收。

## 2.18 产品详情

产品图库全部断点使用 1:1 contain；无可见放大按钮或独立计数行，原图查看/键盘/焦点仍可用。左侧服务折叠、可增删的参数/包装表格、交期矩阵、可上传标识和 PDF/图片原件的证书/符合性文件卡片、白底无外框的共用工厂模块（整栏配图、下方资料）、完整描述和 FAQs；右侧复用 Contact 的真实表单，进入详情阅读后才显示，避免首屏露半截。详情导航紧贴页头下沿，不留透明缝。当前产品/类目阅读侧栏通过页面滚动和双向停靠处理高表单，卡片不产生内部滚动；手机按详情→表单→相关产品堆叠。Business Profile 是工厂资料唯一真源，各产品独立关闭；空内容隐藏标题和导航。相关产品删除 Also consider 与每卡 View product，保留卡片/图片/标题点击和 View all。手选推荐允许跨类目、保持顺序，查询前排除自身。详见[完整方案](docs/PRODUCT-DETAIL-DESIGN.md)。

## 2.20 首屏参数与资料细节

Overview 保留原有 Repeater key/name，参数名称和值/单位可自由增删、排序（上限12，建议3–6）；所有原生模板显示全部有效行，无前2/3行截断。首屏保持简洁，标签/值在各断点按两列对齐。证明文件改为白底、灰色分隔的紧凑资料行，标识/文字/链接对齐，窄屏链接移到说明下方。产品询盘的卡片边线、输入边线、焦点和发送按钮使用中性色，错误/成功保留语义反馈。资料按实际型号与市场整理，不固定为所有机械都拥有 CE/EPA/Stage V 或 ISO 产品认证；具体资料建议见产品详情契约。

## 文章作者模块

原生post_author关联User；公开姓名/description原生维护，用户级ACF补头像、公开职务和可选社媒。正文之后、前后文章/相关文章之前放白底细灰边框作者介绍；无阴影或冗余CTA，桌面头像左/文字右，手机头像与姓名同行、介绍及链接下方自然换行。简介为空不留整卡，图片/职务/社媒为空无空位。初次启用的Alex Morgan资料明确为虚构填写示例，小型本地头像为发行例外；初始化幂等，已有作者及用户主动清空保持原值。客户站可按自己的设计重做组件，但保留用户资料归属、真实署名和空值合同。

文章正文、目录、作者初始化与当前侧栏实现见[文章示例合同](docs/BLOG-EDITORIAL-DESIGN.md)。它单独说明文章的滚动行为和 SEO owner，不从产品侧栏或旧文章实现推定当前行为。

### Industry solutions

The native archive displays published solution cards. The single template uses an application introduction beside a 3:2 featured image, followed by editable challenge, rich solution content, planning outcome, selected products and the shared Contact CTA. Phones stack the introduction and media in reading order. Empty challenge/outcome/body and empty product choices omit their modules; selected products retain editor order and exclude drafts or unrelated content types. The explicit excavator showroom has landscaping and utility-trenching examples with editable planning tables. They are illustrations, not verified case studies.

## Industry application detail

The approved local example uses a split 3:2 application hero, constraints, alternating media/text, selected equipment, preparation steps with a planning table, then FAQ beside the shared inquiry form. The editor mirrors these tasks in five ACF tabs, with uploaded video as a real alternative to images. Empty modules and their anchors disappear together. Preserve native title/excerpt/featured image and the existing rich text keys when extending a client design. See [Industry detail design](docs/INDUSTRY-DETAIL-DESIGN.md).

### Neutral section backgrounds

Default section surfaces use the same very pale neutral gray as Home (`#F7F7F7`), with `#EFEFEF` for stronger surfaces. Theme defaults and the Customizer default agree; an explicitly saved client color remains editable. Green is an accent for actions and icons, not the default section backdrop. Industry detail has no section-navigation bar or its divider. Equipment uses unboxed cards on the page; the constraints and preparation steps/table use full-width pale gray bands with aligned inner content containers. Background width is separate from reading width. See [Industry detail design](docs/INDUSTRY-DETAIL-DESIGN.md).
