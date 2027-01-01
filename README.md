# Novora Themes

`Novora-Themes` 是 Novora 教室看板模板市场的公开开发仓库，供模板作者、审核者和 Novora 宿主端开发者下载版本化契约、官方示例、校验代码、Runtime Harness 与测试套件。

本仓库不是 Novora 主应用。考试数据、校时、权限、品牌、公告、失败回退、CSP、安装界面和部署路由仍由宿主应用负责；本仓库负责模板侧能力和可复用的验证工具。

## 这个仓库能做什么

- 开发可在 Novora 模板 iframe 中运行的静态 HTML/CSS/JavaScript 模板。
- 在提交前校验模板包清单和资源列表。
- 通过独立浏览器 Harness 扫描、选择并运行本地模板目录。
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

Harness 会扫描 `public/templates/<id>/<version>/manifest.json`，在“本地模板”选择器中列出所有清单和入口合法的模板。也可以直接使用查询参数打开指定版本：

```text
http://127.0.0.1:5173/template-harness.html?template=my-template&version=1.0.0
```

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
| `catalog/index.json`                       | 中央模板目录和固定版本发布状态。                  |
| `docs/MARKETPLACE-PUBLISHING.md`           | 作者提交、校验和签名发布流程。                    |
| `public/templates/phase-zero/1.0.1`        | 官方 Phase Zero 示例模板。                        |
| `public/templates/classroom-light/1.0.0`   | 官方 Classroom Light 固定版本模板。               |
| `public/templates/information-dense/1.0.0` | 官方 Information Dense 固定版本模板。             |
| `public/template-harness.html`             | 独立浏览器 Harness 的控制界面和宿主循环。         |
| `src/pages/TemplatePreviewPage.tsx`        | 宿主侧 React 预览适配，作为参考实现保留。         |
| `tests`                                    | 契约、Runtime、快照、导入、安装和官方模板包测试。 |
| `.github/workflows/verify.yml`             | 类型检查、测试和格式检查的 CI。                   |

## 模板作者流程

1. 创建模板骨架：`npm run create-template -- classroom-light 1.0.0`。命令会从官方 Phase Zero 示例复制出 `public/templates/classroom-light/1.0.0`，并更新清单身份字段。
2. 模板包必须自包含。HTML、CSS、JavaScript、JSON、图片和字体资源都要放在该模板目录内，并使用包内相对路径。
3. 更新 `manifest.json`。`id` 和 `version` 是模板身份字段；每次修改都要使用新的版本目录，不要在已发布版本上原地覆盖，也不要使用 `latest`。
4. 先运行目录校验：`npm run validate:template -- public/templates/classroom-light/1.0.0`。入口文件必须是 HTML 文档，入口和声明的预览图片都不能使用远程 URL。
5. 启动 `npm run harness`，在“本地模板”选择器中打开自己的模板；也可以使用上面的查询参数直达指定版本。检查 1920 × 1080 铺满视口、比例预览、各考试阶段、离线/未校时状态和模板重新加载。
6. 提交前运行 `npm run typecheck`、`npm test` 和 `npm run format:check`。官方模板包测试会按照与第三方模板相同的规则检查所有已签入模板。
7. 提交 Pull Request 时，附上模板包、相关定向测试、模板校验结果和实际执行过的命令。

## 模板作者完成清单

- [ ] `manifest.json` 通过 `npm run validate:template -- <path>`。
- [ ] `id`、版本和目录一致；版本未覆盖已有发布目录。
- [ ] 入口、样式、脚本和资源全部位于模板包内，没有远程 URL、远程字体或 iframe。
- [ ] 模板能发送 `template.ready`、回应 `host.ping` 并处理 `host.snapshot`。
- [ ] 1920 × 1080 下无横向或纵向溢出；需要时再检查 720p、1440p 和 4K 预设。
- [ ] 已检查空场、候考、考试中、已结束、离线和未校时状态。
- [ ] 已在 Harness 中确认模板加载失败时能看到宿主错误状态并可重新加载。
- [ ] 已执行 `npm run typecheck`、`npm test` 和 `npm run format:check`。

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

## 发布协作模式

模板作者维护自己的模板仓库；`PikaNova/Novora-Themes` 提供版本化契约、Runtime、官方示例、作者工具和测试流程。作者完成本地开发后，向本仓库提交模板概述文件 Pull Request，包含作者仓库、固定版本或提交引用、预览信息、兼容性和许可证。Novora 作者审核并合并后，中央目录才可被看板获取。

看板不会直接跟随作者仓库的任意分支或 `latest`，也不会把未审核的开发预览提供给学校设备。正式接入仍需经过包校验、完整性/签名验证、兼容性检查、本地安装和故障回退。学校只负责选择、安装、配置和下发已批准版本，不承担市场审核。

整体路线、阶段状态和已完成记录见主应用方案文档 `Novora-development/documents/novora-classroom-template-marketplace-plan.md`；本仓库的本地开发记录见工作区 `版本更新记录/2.8.5/novora-themes/`。

开发者流程的阶段进度和独立测试报告见 docs/author-workflow-progress.md 与 docs/author-workflow-test-report.md。

中央目录提交前运行 `npm run marketplace:validate`；签名发布流程见 `docs/MARKETPLACE-PUBLISHING.md`。

## 自动翻译与大屏稳定性

教室大屏的科目、状态和倒计时不应由浏览器自动翻译。新模板入口应在初始 HTML 的 `<html>` 上声明 `lang="zh-CN" translate="no" class="notranslate"`；iframe 内部是独立文档，不能依赖宿主页面的声明。初始 `<head>` 同时包含 `<meta name="google" content="notranslate" />`。

已提供兼容更新：教室时序 `1.0.2`、教室明亮 `1.0.1`、信息密度 `1.0.1`。旧版本目录保持不变，新建模板从教室时序 `1.0.2` 复制。已固定旧版本的学校应明确选择更新，宿主不会偷偷更换版本。

这些源包的中央市场发布仍遵循 `docs/MARKETPLACE-PUBLISHING.md`：先提交源码，再用实际不可变提交号更新目录、校验和签名；不要为未提交的源码填写历史提交号或覆盖已发布包。
