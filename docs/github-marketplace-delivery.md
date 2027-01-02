# 模板市场交付链路

更新：2027-01-02。

## 开发者拥有成品，官方拥有审核目录

```text
开发者仓库构建 → 自己的 GitHub Release（成品包）
                         ↓ 元数据 PR
官方 catalog/index.json → verify → 维护者合并
                         ↓
无密钥校验附件 → 签名 v2 目录 → 官方 marketplace Release
                         ↓
作者端验签 → 下载/复用各版本 → 校验缓存 → 原子切换清单
                         ↓
学校端 / 独立模板网站（仍访问作者端）
```

社区投稿不上传模板源码或成品到官方仓库。官方不 clone 或执行开发者构建脚本，不把社区附件重新打包或转存到官方 Release。官方自有示例可继续保存在本仓库，发布时作为独立附件提供。

## 对外兼容不变

- 学校继续读取作者端顶层 `marketplaceVersion/templates`，并从 `/template-packages/<id>/<version>/` 下载已验签的文件列表。
- 每版本签名结构保持兼容；附件下载信息位于已签名的 `artifact.download`，不增加学校签名算法未覆盖的顶层字段。
- 作者端兼容 v1 内嵌包快照；v2 只归档原始签名目录，包内容保存在持久目录 `packages/`。
- 新目录全部包准备好后才切换 `current.json`；失败保留上版。已缓存且摘要一致的版本无需访问开发者仓库；新增作者服务或未缓存版本仍需原附件可用。
- 下架只停止列出，保留旧包 URL 和学校已有安装，不破坏考试中的展示。

## 发布顺序

1. **先部署支持 v1/v2 的作者端**，保留原持久卷和公钥，检查旧目录可正常读取。
2. 合并官方仓库的 v2 发布改动，配置既有 `marketplace` Environment 与签名 Secret；main 必须通过 verify。
3. 确认公开 `marketplace-<SHA>` Release 有签名 `marketplace.json`；官方示例独立附件齐全。
4. 作者端同步成功，确认清单 SHA 和模板资源均可读，再检查网站和学校安装。学校安装协议未改变，本轮不要求新增学校配置。当前学校代码已内置信任官方发布公钥；只有自建签名者或轮换公钥才需设置 `VITE_TEMPLATE_MARKETPLACE_TRUSTED_KEYS` 并重新构建。
5. 香港反代继续同时转发清单和资源路径，保留 CORS、安全头、MIME 与固定版本缓存语义；在真实学校网络检查一次安装与断网运行。

开发者投稿格式见 [MARKETPLACE-PUBLISHING.md](MARKETPLACE-PUBLISHING.md)，作者端部署见其 `docs/GITHUB-MARKETPLACE.md`。

## 本地重现签名到学校安装

先编译作者端 `npm run build:server`。学校端使用已编译、与当前安装器源码一致的 `.test-check` 产物；如尚无产物，运行既有测试编译与准备脚本。然后在本仓库：

```bash
npm run tools:build
node scripts/check-marketplace-delivery.mjs <author-root> <school-root>
```

联调仅使用临时密钥和目录，将官方独立附件模拟为 Release 下载，实际经过作者端持久化、HTTP 分发、学校验签、目录摘要验证、安装、激活与索引恢复。社区附件校验、离线复用及失败不切换由定向测试覆盖。此联调不代替远程 Actions、真实 Release 权限与校园网络验收，也不重测学校的完整浏览器离线渲染。
