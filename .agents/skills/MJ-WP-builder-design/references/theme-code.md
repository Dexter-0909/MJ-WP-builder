# 当前主题代码工程规范

主题/模板代码任务按本页执行。先确定项目模式和路由实际使用的渲染系统；固定页面的模块、ACF 字段及后台验收由 [页面模板与 ACF](page-template-acf.md) 负责，不重复维护第二份字段规范。

## Classic PHP：当前 Starter 的默认实现

- 主题负责布局、样式、可访问性和内容输出；业务插件负责 CPT、taxonomy、字段定义。客户数据不硬编码到主题。
- 当前 Starter 的四项公共联系方式由现有私有 Business Profile 保存，主题 `get_setting` 仅对 contact_email/phone/address/hours 转接插件 helper；品牌和显示设置仍属于主题。旧值只在新 metadata 缺失时兼容，已存空值不回退。更换 stylesheet 身份前核对并保存已确认的旧资料，新的主题仍须实现消费者；不是任意换主题即可自动显示。字段与编辑规范由 Content 的 [ACF](../../MJ-WP-builder-content/references/acf.md) 维护。
- 使用 `get_header()` / `get_footer()` 和已有 component/partial。共享文档壳输出 `wp_head()`、`wp_body_open()`、`wp_footer()`、语言属性与 skip link；不要让每个页面重复整份壳。
- `front-page.php`、single、taxonomy、Page Template 按真实 WordPress 路由验证，不能只凭文件名推定模板生效。页面模板分配与字段 location 同时检查。
- 原生标题/摘要/特色图复用；固定模块和完整产品图文使用命名 ACF。主编辑器只用于模板确实输出的独立文章正文；ACF-only Page Template 标记 `Template Content Source: ACF`。
- 数据在 controller 读取，模板消费规范化结果。第一次程序化写入及兼容字段预载使用 field key；返回 ID/array/string 与 renderer 一致，旧字段未保存与主动清空要区别处理。
- 产品详情及原生预览的 PHP 与页面 JS 跟随当前经 WordPress 解析和授权的内容对象及其预览取值，不从仅含已发布记录的目录反查草稿而丢失配置或图库交互。公开目录、关联和报价保持原可见范围；预览所需数据只供当前已授权对象，不放宽全站查询或公开 API。[`is_preview()`](https://developer.wordpress.org/reference/functions/is_preview/) 或 URL 参数只表示预览状态，不能替代对象授权和原生预览校验。
- 按输出上下文转义文本、URL、属性。WYSIWYG 使用 ACF 格式化前的 HTML 安全读取，不重复 `the_content`，不在已生成的可信媒体输出外再次过滤掉所需标签。具体方式见 ACF playbook。
- 内部链接使用实际页面/CPT/taxonomy 关系和 WordPress URL helper；`get_term_link()` 的错误要处理。缺图展示明确占位，首屏媒体与其他图片的加载方式分开。
- 修改固定链接、CPT rewrite 或链接 filter 时，按 Delivery 的[自定义网址与 Rank Math 联验](../../MJ-WP-builder-delivery/references/seo-acceptance.md#自定义网址规则与-rank-math-联验)核对实际插件调用和受影响输出；交付记录分别标注预览隔离检查与正式网站地图验收。

## Block/FSE 或混合站：只按实际 owner 修改

- 先 `project inspect --route-set core` 或精确 routes，查看选中的模板、部件和 `source: theme|custom`。数据库 custom 模板可能是用户的有效设计，不能发现后直接删除。
- 模板和部件优先使用已有 scoped `block-template plan/apply`。导航按实际绑定处理；不把未引用的 `wp_navigation` 当成正在使用的导航。
- 不为让 PHP 生效而批量删除 `.html`，不把某次实验的优先级推断套到整个模板层级。需要改变渲染系统时先明确具体 URL、源文件归属、数据保留和验收范围。
- Block Theme 中的 PHP fallback/自定义壳按实际需求判断；“禁止 get_header/get_footer”不是 Classic 或混合项目的通用规则。
- 外部站点不通过 deploy 覆盖未知主题。原第三方编辑器页面继续由原编辑器管理，新受管页面走独立 Builder 内容层。

## 共用的前台与交付检查

1. 核对用户实际访问的域名/端口、活动主题和模板、运行代码来源及所用内容库。提交源码或生成包不代表该运行实例已更新；先验证原始 URL 的实际内容和模板，错跳首页不算成功。用户反馈不一致时先查加载身份、字段值、资源版本和缓存，保留原数据，不重置运行库或未知草稿。
2. 一页一个主 H1；图片、字体、CSS/JS 实际可读；HTML 内容可抓取。
3. 测量当前测试 tab 的实际 innerWidth、最终 computed style 和模块尺寸，确认断点与 token 真正生效；桌面/手机无明显溢出；导航键盘操作、焦点和图库切换正确；空模块不留下死锚点。
4. 后台修改、保存、重开与前台显示一致；博客保留经典正文，固定页面没有无用途的正文框。
5. 数据备份与授权沿用项目规范，按 Delivery 更新部署；源码变化用 `update --scope theme|plugin|code` 保留运营内容。
6. Playground、模拟测试、真实主机分别记录版本及边界，不互相替代。
