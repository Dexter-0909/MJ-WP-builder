# 图片和 PDF

`upload-media --plan media.json --task <原任务目录>` 使用文件内容哈希持久化操作；同一任务重复相同请求复用媒体ID。请求结果未知不重发，已知ID回读失败只继续回读。

```json
{
  "file": "/absolute/path/product-photo.png",
  "title": "资料中的产品名称",
  "alt": "准确说明画面中的产品和可见特征",
  "caption": "需要时提供来源或说明"
}
```

支持PNG/JPEG/WebP/PDF，文件非空且不超过10MiB，扩展名与签名匹配。只上传当前任务明确提供或生成的素材；不要批量扫描用户目录找图。保留真实来源，不编造照片中的认证、性能或产线归属。

成功返回id、url、mime及metadataMatches；这是媒体库证据，不证明页面字段已经选中该附件。图片用`{"type":"image","mediaId":123,"alt":"描述"}`加入页面计划。PDF使用返回的真实url作为下载按钮链接。上传前确认账号拥有upload_files。

ACF Image/Gallery/File 按目的站实际字段合同填写返回的 ID/完整列表，不复制另一站的数字 ID；换序、移除或清空后回读字段，再查实际加载图片或 PDF 链接。清空选择不删除媒体；附件 parent、独立特色图和其他引用按 [ACF 保存合同](acf.md#关联字段的实际保存合同)核对。

原生后台文件选择器也按单次操作验收：选择后先等待上传结束，核对新增附件 ID、文件和数量，再绑定页面或进行下一次选择。文件选择器被接受或浏览器等待超时不能证明上传结果；先读回媒体库，避免重复选择产生副本。发现重复附件先核对其引用，不以永久删除作为默认测试清理。上述 REST 操作的任务去重不覆盖浏览器文件选择器或另一任务目录。

页面预览还必须检查图片加载、显示比例、手机端布局及alt。上传本身不分配特色图；REST 内容计划支持 `featuredMedia`（目的站实际 ID，0 清除），见[内容模型](content-model.md)。当前未提供既有媒体元数据改写；更改同文件的元数据会拒绝复用旧上传操作，不能换task目录绕过造成重复媒体。后续应按已有ID开发独立更新接口。

站点 Logo 同样需要“上传 + 绑定”：复用 WordPress Site Identity，不用普通页头图片或工厂 Logo 字段替代。已有站只更新目标站的原生 Logo 设置，并核对前台实际图片与后台回显，不重放整站 seed。新 Starter 的显式初始内容可用 `site_identity.logo_key` 通过目标站 media map 绑定；省略保留，空字符串显式清除，缺失 key 或非图片拒绝。挖掘机 showroom 提供演示 Logo，行业中立 Starter 与客户站仍按自己的品牌配置。

## 产品配图与真实比例

产品图比例按项目设计合同准备。当前 Classic Starter 的产品主图库、产品卡片和分类产品图使用 1:1：交付前同时检查附件原始 width/height、实际加载图片 naturalWidth/naturalHeight 和页面框比例。只把 CSS 框设成方形不能证明素材是方形；4:3 原图在方框内 contain 会形成上下空带。不要拉伸图片，也不要裁掉铲斗、履带或整机来填框；需要时换用完整构图的方形素材，生成/编辑背景后肉眼核对连续性和主体。

配图逐产品核对机型、颜色和可见部件；图库细节不能跨颜色/配置错配。替换前备份 attachment ID、特色图、Gallery、分类图和正文引用，保留原附件，避免重放整份 seed 覆盖其他资料。AI 图保留演示来源，不当作制造商实拍或性能证明；来源可记录在媒体描述和项目素材记录中，前台 caption 只放页面需要的图片说明，不自动添加每张图重复的开发提示。用户要求移除演示图注时清空对应媒体 caption，不禁用其他图片的正常图注绑定。工厂、应用场景与文章图依据各自版式使用合适比例，不机械统一成方形。

已有本地路由可用 `GALLERY_REQUIRE_SQUARE=1 GALLERY_TEST_URL=<loopback-product-url> npm run test:product-gallery:lab` 验证实际加载主图与放大原图均为方形；该开关只针对已有方形素材合同，不强制其他客户项目采用相同比例。

官方接口：[WordPress Media REST API](https://developer.wordpress.org/rest-api/reference/media/)。PDF字段与图片字段同属媒体接口，但实际站点允许的MIME类型、上传限制与权限仍以响应为准。

## 空媒体 Starter 不变量

Starter 模板若定位为“占位图/空白画布”，必须同时满足三层不变量：项目 `media.sources` 为空、`content/media-map.json` 为空、种子数据没有 `image_key`/`image_alt` 或 uploads URL。部署后还要确认远端媒体库没有残留附件；历史 seed 留下的 hero/product 图不会因为源码置空而自动消失。

占位媒体只表达缺少图片的状态，不在客户可见页面显示开发尺寸、网格或模拟产品；尺寸/比例提示放后台字段说明（当前产品图为 1:1）。经明确授权的本地 showroom 素材保留在项目运行目录，不放进空媒体 Starter 分发。分发模板重新出现照片或二进制资产时，视为 Starter 回归。
