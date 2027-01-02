# Novora 模板市场网站

本目录是可独立部署的静态站点，无账号、审核数据库或学校安装逻辑。与学校端读取同一份作者端公开目录。

标签页、页头与 Apple 主屏幕图标沿用工作区 `Novora-Icon-Pack` 品牌素材；图标随网站一起部署，无需请求外部图标服务。

## Docker Compose 部署（自有服务器）

服务器需已安装 Docker Engine 和 Compose 插件。将整个 `website/` 文件夹上传到服务器即可，不需要仓库其他目录、Node.js 或数据库。

先修改 `config.json` 的 `catalogUrl` 为作者端公开接口，默认值为 `https://author.novorahub.top/api/template-marketplace`。这是公开地址，不要在文件里放 Token 或其他凭据。作者端必须允许只读 CORS。

进入上传后的目录启动：

```bash
cd website
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -I http://127.0.0.1:5190/
curl http://127.0.0.1:5190/config.json
```

默认只监听服务器的 `127.0.0.1:5190`。在宝塔、1Panel 或已有 Nginx 中，把网站域名反向代理到 `http://127.0.0.1:5190`，并在反向代理配置 HTTPS。如果反向代理也在容器内，它的 `127.0.0.1` 不是宿主机；应让两者加入同一 Docker 网络，通过 `website:80` 访问。仅在确实需要直接对外开放端口时，使用：

```bash
BIND_ADDRESS=0.0.0.0 PORT=8080 docker compose up -d --build
```

也可以在本目录创建 `.env` 固定端口设置，后续执行 Compose 时会自动读取：

```dotenv
BIND_ADDRESS=127.0.0.1
PORT=5190
```

若域名使用 Cloudflare 代理，SSL/TLS 模式使用“完全（严格）”，源站反向代理需有有效证书；不要对 HTML、`config.json`、`site.js`、`site.css` 配置强制长期缓存。默认 Nginx 配置会要求浏览器重新验证文件，避免更新后仍读取旧清单地址或旧脚本。

### 更新、排错与停止

替换本目录中的网站文件后重新构建并启动；该命令也会重新绑定编辑器可能替换过的 `config.json` 文件：

```bash
docker compose up -d --build --force-recreate
docker compose exec website nginx -t
docker compose logs --tail=100 website
```

更新 Nginx 基础镜像时使用 `docker compose build --pull`，再执行 `docker compose up -d`。停止网站使用 `docker compose down`。

容器只包含网页、样式、脚本、截图及公开配置，不对外提供 Compose 文件和部署说明。`config.json` 以只读文件挂载；服务不代理作者接口，也不保存学校端数据。网站健康检查只检查静态服务，不能代表作者端清单可用。部署后还需打开网站，确认可以读取已发布模板；作者端没有完成正式快照发布时，启动网站不会自动生成模板清单。

## 其他静态托管

Vercel Root Directory 选择 `website`，无需 Build Command。其他静态托管只需上传 `index.html`、`site.css`、`site.js`、`config.json`、`favicon.svg`、`favicon.ico`、`apple-touch-icon.png` 和 `assets/`，不上传部署文件。路由使用 hash，无需 SPA 重写。

站点不保存凭证、不实时查询 GitHub；投稿按钮跳到公开仓库。

## 本地预览

在仓库根运行 `node scripts/serve-marketplace-website.mjs`，访问终端给出的地址。仅本地联调可通过 `MARKETPLACE_PREVIEW_CATALOG_URL` 覆盖接口。

官方模板截图来自仓库内固定版本的实际浏览器渲染，图片只展示效果，不在网站运行第三方代码。社区模板优先使用其 manifest 中的预览图。
