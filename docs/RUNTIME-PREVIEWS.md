# 自动运行检查与市场截图

模板投稿后，Actions 会读取元数据指定的成品附件，用真实浏览器运行，不重新构建开发者源码。候考、考试中、已结束各生成一张 1920×1080 预览；只有全部运行检查通过，才继续发布。

## 模板需要满足什么

- 保持 MessagePort ready、有效心跳及 snapshot 消费正常。
- 正确呈现候考、考试中、已结束、空场、离线和未校时六种状态。
- 当前自动检查读取实际可见 DOM 中的时钟和科目，确认不是静态占位页；时钟可拆成多个文本 span。空场不能残留上一场科目。纯 Canvas 绘字的模板需要提供可读取的核心信息输出，再参与这项自动发布检查。
- 入口、脚本、图片和字体均使用附件内相对资源；包内字体支持 CORS。不要请求外部接口、WebSocket 或 WebRTC。
- 1920×1080 下不溢出，无空白画面、脚本异常或缺失资源，支持 reduced motion。

浏览器在沙箱中运行。CI 的模板运行进程没有外网，只有用于本地模板资源的回环通信；也没有发布密钥。不要依赖网络加载字体或其他资源。

## 在哪里看结果

PR 的 `verify` 检查运行故障回归和当前候选。合并后，发布流程依次经过 `prepare → runtime → publish`；模板运行失败会阻断整个候选。

Actions 的 `template-runtime-evidence` 附件保留 7 天，包含逐版本结果、三场景截图和可取得的失败截图。根据错误修复自己的成品附件后，使用新版本再次投稿，不覆盖已登记版本。

市场正式截图长期随公开目录提供，不使用会过期的 Actions 附件 URL。它们绑定模板 ID、版本和原包摘要，不改写 manifest、原模板包或安装文件列表。网站和新版学校端使用考试中截图作为封面，并可切换三个场景；交互预览仍单独保留。

## 本地运行

在本 SDK 工作目录安装依赖及浏览器后：

```bash
npm ci --ignore-scripts
npx playwright install chromium
npm run test:runtime
npm run marketplace:build -- <完整40位本仓库提交号>
npm run marketplace:preview
```

Windows 已有 Chrome 时，可设置 `PLAYWRIGHT_CHANNEL=chrome` 做本地功能验证；仅运行自己信任的模板。Linux CI 使用 Playwright 配套 Chromium、中文字体及进程级网络隔离入口，不使用该 channel。

产物在 `artifacts/template-previews/`。`marketplace-candidate.json` 是待运行目录，`runtime-packages.json` 是仅供 CI 使用的实际包数据；通过后生成 `marketplace-verified.json`。正式 v2 目录仍使用开发者 Release 附件，不收录社区模板成品包。不要将测试生成物或内部交付报告提交到公开仓库。

自动检查用于发现运行失败、核心值未更新和明显显示问题；投稿前仍需人工检查视觉效果、在实际宿主中的安装和离线运行。
