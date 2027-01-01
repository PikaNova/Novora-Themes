# Novora 模板市场网站

本目录是可独立部署的静态站点，无账号、审核数据库或学校安装逻辑。与学校端读取同一份作者端公开目录。

## 部署

将本目录部署到独立网站。Vercel Root Directory 选择 `website`，无需 Build Command。其他静态托管直接上传本目录，路由使用 hash，无需 SPA 重写。

修改 `config.json` 的 `catalogUrl` 为作者端公开接口（默认 `https://author.novorahub.top/api/template-marketplace`）。作者端必须允许只读 CORS。站点不保存凭证、不实时查询 GitHub；投稿按钮跳到公开仓库。

本地预览：在仓库根运行 `node scripts/serve-marketplace-website.mjs`，访问终端给出的地址。仅本地联调可通过 `MARKETPLACE_PREVIEW_CATALOG_URL` 覆盖接口。

官方模板截图来自仓库内固定版本的实际浏览器渲染，图片只展示效果，不在网站运行第三方代码。社区模板优先使用其 manifest 中的预览图。
