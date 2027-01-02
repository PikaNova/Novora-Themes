# Novora Themes

Novora 教室看板模板的公开 SDK、官方示例与投稿目录。模板开发者可以在这里了解运行协议、创建模板、预览效果、校验成品包并提交上架 PR。

## 开始开发

需要 Node.js 22 或更高版本、npm 10 或更高版本，以及现代 Chromium 浏览器。

```bash
npm install
npm run create-template -- example.morning 1.0.0
npm run validate:template -- public/templates/example.morning/1.0.0
npm run harness
```

打开 `http://127.0.0.1:5173/template-harness.html`，在“本地模板”中选择刚创建的模板。也可以通过查询参数直接打开：

```text
http://127.0.0.1:5173/template-harness.html?template=example.morning&version=1.0.0
```

脚手架从教室时序 `1.0.2` 复制模板，并更新清单身份字段。使用 `example.morning` 这类自有 ID，避免与官方模板冲突。Harness 会扫描 `public/templates/<id>/<version>/manifest.json`，提供考试阶段、离线与未校时状态、分辨率预设和重新加载入口。

## 模板包要求

- 模板是自包含的静态 HTML/CSS/JavaScript，根目录包含 `manifest.json`。
- 入口、样式、脚本、图片和字体都放在包内，使用相对路径；不依赖远程字体、远程脚本或额外 iframe。
- `id` 和 `version` 与目录及投稿记录一致。版本使用语义化版本，不使用 `latest`；已发布版本不可覆盖。
- 学校离线加载器当前要求已打包的 JavaScript，不重写跨文件 ES module 导入图。发布前应在宿主应用中检查离线运行。
- 1920 × 1080 是发布基线。720p、1440p、UHD 4K 与 DCI 4K 是可选增强能力。
- SDK 和官方示例采用 MIT 许可证；投稿时声明模板许可证。

## 宿主与模板协议

宿主向 iframe 发送 `host.connect`，模板从中取得专用 `MessagePort`。

| 方向        | 消息                 | 用途                                                      |
| ----------- | -------------------- | --------------------------------------------------------- |
| 宿主 → 模板 | `host.snapshot`      | 下发经过校验的考试数据和展示状态。                        |
| 宿主 → 模板 | `host.ping`          | 请求心跳。                                                |
| 宿主 → 模板 | `host.dispose`       | 结束会话。                                                |
| 宿主 → 模板 | `host.action_result` | 返回模板请求动作的执行结果。                              |
| 模板 → 宿主 | `template.ready`     | 完成握手。                                                |
| 模板 → 宿主 | `template.pong`      | 回应心跳。                                                |
| 模板 → 宿主 | `template.action`    | 请求契约允许的动作；当前 Runtime 统一返回 `not_allowed`。 |

模板负责渲染，宿主控制时间计算、品牌、公告、系统控件、权限与副作用。消息类型和校验规则见 `src/shared/templateContracts.ts`；可运行实现见 `public/templates/phase-zero/1.0.2`。

## 预览与检查

```bash
npm run typecheck
npm run marketplace:validate
npm test
npm run format:check
```

`npm test` 包含契约、Runtime、模板导入、安装和官方包测试，并启动本地 Harness 冒烟检查。浏览器预览还应检查：

- 空场、候考、考试中、已结束、离线和未校时状态。
- 1920 × 1080 无溢出、遮挡或异常留白。
- 握手、心跳、快照更新和失败后重新加载。
- 在实际宿主中的安装、运行与离线重载。

不要提交凭据、学校数据或测试生成物。

## 打包并投稿

在自己的公开仓库开发模板，将构建完成的目录打包：

```bash
npm run package:template -- /path/to/my-theme/dist artifacts/my-theme-1.0.0.novora-template.json
```

将成品附件上传到自己仓库的固定版本 GitHub Release，再向本仓库的 `catalog/index.json` 提交元数据 PR。社区模板不向本仓库上传源码或成品包。具体字段、校验步骤和更新规则见 [模板投稿指南](docs/MARKETPLACE-PUBLISHING.md)。

Actions 会真实运行成品附件并生成市场三场景截图，见[自动运行检查与截图](docs/RUNTIME-PREVIEWS.md)。普通下架与安全撤销的区别、通知字段和恢复流程见[安全撤销与恢复](docs/RELEASE-SAFETY.md)。

合并后需等待自动发布和公共目录更新，网站与学校端才会看到新版本。开发者应保留已上架的 Release 附件，不替换同版本内容。

## 目录导航

| 路径                                | 内容                                                     |
| ----------------------------------- | -------------------------------------------------------- |
| `public/templates/`                 | 官方版本化示例，也是脚手架的参考实现。                   |
| `src/shared/`                       | 消息、清单、分辨率和模板包契约。                         |
| `src/templates/`                    | Runtime、MessagePort 会话及 Harness。                    |
| `src/services/`                     | 模板校验、打包和安装工具。                               |
| `src/pages/TemplatePreviewPage.tsx` | React 预览适配示例。                                     |
| `scripts/`                          | 创建、校验、打包和目录发布工具。                         |
| `tests/`                            | SDK、模板包及发布契约测试。                              |
| `catalog/index.json`                | 模板和固定版本的投稿元数据。                             |
| `website/`                          | 公开模板目录网站，见 [网站开发说明](website/README.md)。 |

## 避免大屏被自动翻译

模板入口的初始 HTML 应包含：

```html
<html lang="zh-CN" translate="no" class="notranslate">
  <head>
    <meta name="google" content="notranslate" />
  </head>
</html>
```

iframe 内是独立文档，不能依赖宿主页面的声明。新模板从教室时序 `1.0.2` 开始，保留这些属性和元信息。
