# Novora Themes

`Novora-Themes` 是 Novora 教室看板模板市场的公开开发仓库，供模板作者、审核者和 Novora 宿主端开发者下载版本化契约、官方示例、校验代码、Runtime Harness 与测试套件。

本仓库不是 Novora 主应用。考试数据、校时、权限、品牌、公告、失败回退、CSP、安装界面和部署路由仍由宿主应用负责；本仓库负责模板侧能力和可复用的验证工具。

## 这个仓库能做什么

- 开发可在 Novora 模板 iframe 中运行的静态 HTML/CSS/JavaScript 模板。
- 在提交前校验模板包清单和资源列表。
- 通过独立浏览器 Harness 运行官方 Phase Zero 模板。
- 用定向测试验证 MessagePort 握手、心跳、快照下发、缓存安装和版本回滚。
- 以官方模板为起点创建新的看板设计。
- 在预览中选择常见显示分辨率；1920 × 1080 是发布基线，4K 是可选增强能力。

## 环境要求

- Node.js 22 或更高版本，Node 24 也可使用。
- npm 10 或更高版本。
- 用于查看视觉 Harness 的现代 Chromium 浏览器。

## 快速开始

```bash
npm install
npm run typecheck
npm test
npm run format:check
```

启动独立 Harness：

```bash
npm run harness
```

然后打开 `http://127.0.0.1:5173/template-harness.html`。

`npm test` 还会在随机本地端口启动一次 Harness，检查 Harness 页面、模板入口、JavaScript MIME 类型和沙箱 CSP。Harness 会加载仓库内的 Phase Zero 模板，并执行与 Novora 宿主相同的宿主/模板协议。它用于开发验证，不能替代宿主应用中的最终视觉验收。

## 目录结构

| 路径                                       | 用途                                              |
| ------------------------------------------ | ------------------------------------------------- |
| `src/shared/templateContracts.ts`          | 模板清单、消息信封、快照类型与校验规则。          |
| `src/shared/templateDisplayResolutions.ts` | 模板显示分辨率基线、可选能力与预览缩放。          |
| `src/templates/templateRuntime.ts`         | 宿主侧 MessagePort 会话、心跳和生命周期处理。     |
| `src/templates/TemplateFrame.tsx`          | 预览适配使用的沙箱 iframe 宿主组件。              |
| `src/templates/templateSnapshot.ts`        | 共用快照构造和时长格式化。                        |
| `src/templates/templateHarness.ts`         | 独立 Runtime Harness 的 TypeScript 源文件。       |
| `src/services/templateImport.ts`           | 模板包元数据校验及大小、路径、文件类型限制。      |
| `src/services/templateInstallations.ts`    | Cache Storage 安装、索引更新和版本回滚。          |
| `src/utils/templateInstallations.ts`       | 纯函数形式的安装索引规则。                        |
| `public/templates/phase-zero/1.0.1`        | 官方 Phase Zero 示例模板。                        |
| `public/template-harness.html`             | 独立浏览器 Harness 的控制界面和宿主循环。         |
| `src/pages/TemplatePreviewPage.tsx`        | 宿主侧 React 预览适配，作为参考实现保留。         |
| `tests`                                    | 契约、Runtime、快照、导入、安装和官方模板包测试。 |
| `.github/workflows/verify.yml`             | 类型检查、测试和格式检查的 CI。                   |

## 模板作者流程

1. 将 `public/templates/phase-zero/1.0.1` 复制到新的模板 id 和语义化版本目录，例如 `public/templates/classroom-light/1.1.0`。
2. 模板包必须自包含。HTML、CSS、JavaScript、JSON、图片和字体资源都要放在该模板目录内，并使用包内相对路径。
3. 更新 `manifest.json`。`id` 和 `version` 是模板身份字段；每次修改都要使用新的版本目录，不要在已发布版本上原地覆盖，也不要使用 `latest`。
4. 入口文件必须是 HTML 文档。入口和声明的预览图片都不能使用远程 URL。
5. 运行 `npm test`、`npm run typecheck` 和浏览器 Harness。官方模板包测试会按照与第三方模板相同的规则检查所有已签入模板。
6. 提交 Pull Request 时，附上模板包、相关定向测试以及你实际执行过的命令。

## 宿主/模板协议

宿主向 iframe 窗口发送 `host.connect` 后，模板文档会获得一个专用 `MessagePort`。宿主可以发送：

- `host.snapshot`：经过校验的考试数据和宿主展示状态。
- `host.ping`：心跳请求。
- `host.dispose`：结束会话。
- `host.action_result`：模板请求动作的执行结果。

模板只能发送：

- `template.ready`：完成握手。
- `template.pong`：回应心跳。
- `template.action`：请求契约中列出的动作。当前 Runtime 会统一返回 `not_allowed`；后续开放宿主动作必须显式修改授权逻辑。

品牌、公告、系统控件、权限、时间计算和所有副作用都由宿主控制。模板只负责渲染考试看板，并可根据宿主状态调整布局。

## 测试与发布规则

- `npm run typecheck`：检查公开源码和测试契约。
- `npm test`：编译测试依赖，运行全部测试，并执行 Harness 冒烟测试。
- `npm run format:check`：检查文档、源码和配置格式。
- CI 会在每次 push 和 Pull Request 时执行同一组命令。
- 模板版本不可变，已发布版本只能新增目录，不能原地修改。
- 官方模板与第三方模板使用相同的包校验规则。
- 每个模板必须在 1920 × 1080 下正常呈现；1280 × 720、2560 × 1440、3840 × 2160 和 4096 × 2160 属于可选增强，不作为发布门槛。
- 不要提交凭据、学校数据、测试生成物或仅属于宿主应用的代码。

## 当前状态

仓库已经包含恢复后的 Phase Zero 实现，可用于模板作者接入和开发验证。模板是否在真实教室中启用仍由 Novora 宿主决定；本仓库检查通过不代表已经完成宿主集成或最终视觉验收。
