# 模板网站开发说明

`website/` 是无需构建的静态目录网站，使用 HTML、CSS 和 JavaScript，提供模板浏览、搜索、分类、详情、版本选择与投稿指南。

## 本地预览

在仓库根目录运行：

```bash
node scripts/serve-marketplace-website.mjs
```

访问终端输出的地址。修改 `index.html`、`site.css` 或 `site.js` 后刷新页面即可。只在本地使用 `MARKETPLACE_PREVIEW_CATALOG_URL` 覆盖预览接口。

## 公开目录接口

`config.json` 中的 `catalogUrl` 是公开只读目录接口，`repository` 是投稿仓库地址。不要填入 Token 或其他凭据。

网站读取模板目录和包内 `manifest.json`，只显示已发布版本。接口须允许跨域读取；目录服务不可用时应显示重试入口，不能用空列表冒充读取成功。

网站优先读取所选版本 `artifact.preview` 的真实运行截图：列表显示考试中，详情可切换候考、考试中和已结束。图片加载失败显示提示，不替换成其他版本；旧目录继续使用 manifest 预览和 `assets/` 既有官方图。网站仅展示截图，不运行第三方模板代码。

## 修改后检查

- 桌面与 390px 手机视口中无横向溢出。
- 搜索、分类空状态、详情、版本选择与投稿链接正常。
- 目录失败时可重试，页面没有暴露凭据。
- 页头图标、SVG/ICO 标签页图标及 Apple 主屏幕图标正常加载。

路由使用 hash。网站文件可静态托管，已有 Docker 和 Nginx 配置随目录保留。
