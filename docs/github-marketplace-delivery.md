# GitHub 模板市场：本地交付与上线清单

日期：2027-01-01。本文件记录实现与验收证据；提交与远端推送状态以 Git 历史及工作区版本更新记录为准，推送不代表生产部署或验收完成。

## 现在这条链路如何工作

```text
作者自己的 GitHub 仓库 + 固定完整 SHA
  → 向 PikaNova/Novora-Themes 的 catalog/index.json 提交 PR
  → GitHub 或作者端审核、合并
  → Actions 校验、构建完整包、签名并发布不可变 Release
  → 作者端定期同步到持久目录，包完整后才切换公开清单
  → 学校端和独立模板网站读取同一份作者端公开清单
```

GitHub 保存投稿、审核和发布事实。作者端既是维护者的审核入口，也是学校读取的持久分发副本。服务器临时不可用不阻止 GitHub 投稿、合并或发布；学校读取清单不实时访问 GitHub 或数据库。服务器整机故障仍会影响新清单与新包下载，不能把这一方案理解成源站高可用集群。

独立网站位于 `../website/`，负责发现模板、搜索、分类、详情、版本与投稿指南；不维护另一套账号、审核库或学校安装逻辑。

## 修改位置

- `Novora-Themes`：目录、固定提交采集器、版本不可变检查、构建/签名流水线及独立网站。
- `Novora-telemetry/exam-board-telemetry-author`：GitHub PR 审核接口/页面、快照验证与持久化、公共目录及固定包服务。
- `Novora-development/novora-main-latest`：公开清单兼容读取、完整资源下载与摘要验证、实际 manifest 入口、下架处理与缓存模板隔离。
- 工作区根 README：增加网站位置索引。

原作者端数据库管理 API 保留给未启用 GitHub 模式的旧部署。启用新模式后，数据库手工发布不是公开目录的依据。

## 已获得的本地证据

- SDK 全部 33 项测试及 Harness 冒烟检查通过；固定提交采集使用临时本地 Git 仓库映射验证，不执行第三方模板构建脚本。
- 跨三个项目实际运行：构建 → 每版本与完整快照签名 → 持久化 → 无数据库 HTTP 分发 → 学校验签/摘要验证 → 三个官方包安装、激活与索引恢复。
- 作者端定向检查覆盖错误签名、不可覆盖旧版本、同步离线保留、清单切换、Release 附件下载不带 GitHub Token、全部下架仍保留旧包 URL，以及过期 PR SHA / 检查不全 / GitHub 合并失败的拒绝行为。
- 网站已实际检查桌面及 390px 手机视口、搜索、分类空状态、详情和版本选择；作者端审核页使用模拟 GitHub 数据检查，不是真实远程 PR 操作。
- Chromium 实测作者端跨域模板能完成 MessagePort 握手；直接打开模板时读取临时 localStorage 标记被 SecurityError 拒绝。
- Chromium 使用实际学校安装器、Cache Storage 和 Service Worker 安装教室时序：脚本/样式渲染、快照时钟更新正常；浏览器切至离线后重新加载仍完成握手；直接打开缓存入口不能读取学校域临时 localStorage 标记。
- 缓存模板响应在导航前内嵌 HTML 引用及 CSS 依赖，再通过 HTTP sandbox 隔离。学校宿主只有先确认新版 Service Worker 的隔离响应，才允许该缓存导航。旧缓存也经过同一处理；不修改原签名包字节。

### 验证边界与现有失败

- 主应用旧 `templateMarketplace.test.ts` 有两项存量断言仍绑定旧目录数量/默认版本：期待 3 项但现有目录为 6 项，期待 phase-zero 1.0.1 但默认为 1.0.2。本次没有把现有模板版本或测试期望改回旧值；该文件其余 5 项通过。
- 当前浏览器离线实测使用现有官方静态脚本包；缓存响应内嵌器尚未实现跨文件 ES module 导入图的离线重写。社区模板应提交已打包的 JavaScript 产物，并在合并前实际检查学校端离线运行；元数据校验不能替代这一运行验收。
- 未执行真实 GitHub 审核/Actions/Release 发布、生产反向代理、CF 缓存规则和大陆学校网络验收。
- 本地签名联调只使用临时测试密钥，不能用这份样例快照替代生产发布。

## 维护者的上线顺序

1. 将这三个项目的候选改动按各自仓库审查、提交、推送并部署；代码推送与生产部署分别确认。
2. 在 Themes 仓库创建 `marketplace` Environment，限制 main，配置 Ed25519 PKCS#8 PEM 的 `MARKETPLACE_SIGNING_KEY` Secret；main 开启 PR 审核和必需的 `verify` 检查。维护者审核工作流、发布工具与目录变更。
3. 让 `Publish marketplace` 生成一次正式 `marketplace-<40位SHA>` Release，确认附件 `marketplace.json` 完整且公开。
4. 在作者服务设置仓库、对应公钥、专用 GitHub Token 和持久目录。Compose 的 author 是唯一自动同步写入者；不要再启用第二个共享目录写入进程。
5. 香港反向代理同时转发 `/api/template-marketplace` 与 `/template-packages/`，保留 CORS、MIME、安全头与固定版本缓存语义。首次同步成功后，确认作者端显示的公开 SHA 与 Release 一致。
6. 学校构建前设置 `VITE_TEMPLATE_MARKETPLACE_TRUSTED_KEYS` 为对应发布公钥（SPKI DER base64，多个用逗号分隔；未配置会拒绝远程模板），然后发布学校前端及新版 Service Worker，在真实学校网络执行一次预览、安装、启用、刷新、断网重载与恢复。旧 Service Worker 未提供隔离响应时，缓存模板会拒绝启动而不是开放同源权限。
7. 把 `website/` 独立静态部署，配置 `config.json` 指向同一作者接口；检查网站与学校看到的清单版本一致。

详细环境变量、Token 权限、备份与恢复见作者端 `docs/GITHUB-MARKETPLACE.md`；投稿与发布见 [MARKETPLACE-PUBLISHING.md](MARKETPLACE-PUBLISHING.md)；网站部署见 [website/README.md](../website/README.md)。

## 重现最关键的联调

先在作者端执行 `npm run build:server`；在学校主应用执行 `npx tsc -p tsconfig.test.json` 和 `node scripts/prepare-test-output.cjs`。然后在本仓库执行：

```bash
npm run tools:build
node scripts/check-marketplace-delivery.mjs ../Novora-telemetry/exam-board-telemetry-author ../Novora-development/novora-main-latest
```

加 `--serve` 会保留本地样例分发服务，固定监听 `127.0.0.1:5191`。该脚本的学校缓存适配为内存模拟；真实 Chromium 缓存/离线证据单列于上文，不混为同一次检查。
