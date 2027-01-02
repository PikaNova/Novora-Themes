# 用开发者 Release + 元数据 PR 发布模板

更新：2027-01-02。**模板成品发布在开发者自己的 GitHub Release，官方仓库只接收社区模板的目录元数据。** GitHub PR 是审核与上架记录；作者端保留审核界面，并负责校验、缓存和向学校分发。

## 1. 在自己的仓库准备模板

模板必须是自包含的静态产物，根目录有 `manifest.json`，入口和预览资源均在包内。先完成自己项目的构建，不要提交需要服务器代为执行的构建脚本。学校当前离线加载器面向已打包 JavaScript，尚不重写跨文件 ES module 导入图；投稿前应在学校宿主检查实际离线运行。

在本 SDK 工作目录执行（路径可指向你自己项目的产物）：

```bash
npm run validate:template -- /path/to/my-theme/dist
npm run package:template -- /path/to/my-theme/dist artifacts/my-theme-1.0.0.novora-template.json
```

打包命令会打印附件的 `name`、`size`（字节数）、`sha256`。包是数据格式 JSON，包含 `packageVersion: 1` 和 `{path, base64}` 文件列表，不是源码归档。限制：最多 256 文件、单文件 10 MiB、解码合计 50 MiB、JSON 附件 72 MiB；禁止链接、越界路径和不支持的文件类型。

将源码提交到自己的公开仓库，记录真实的完整 40 位 commit SHA；在该仓库创建固定版本 Release（例如 `v1.0.0`），将生成的 `.novora-template.json` **作为附件上传**。不要使用 GitHub 自动生成的 Source code ZIP，也不要只上传散文件或把附件上传到官方仓库。先公开 Release，再提交投稿 PR。

## 2. 官方仓库只提交目录元数据

修改 `catalog/index.json`，首次登记的版本状态为 `submitted`：

```json
{
  "id": "example.morning",
  "name": "晨光",
  "description": "适合明亮教室的简洁看板。",
  "publisher": {
    "id": "example",
    "name": "Example",
    "repository": "https://github.com/example/morning"
  },
  "license": "MIT",
  "versions": [
    {
      "version": "1.0.0",
      "status": "submitted",
      "templateApiVersion": 1,
      "manifestPath": "manifest.json",
      "sourceRepository": "https://github.com/example/morning",
      "sourceRef": "0123456789abcdef0123456789abcdef01234567",
      "releaseAsset": {
        "tag": "v1.0.0",
        "name": "my-theme-1.0.0.novora-template.json",
        "size": 12345,
        "sha256": "替换为打包命令输出的64位小写十六进制摘要"
      }
    }
  ]
}
```

示例中的 SHA、size 和摘要均须替换。`manifestPath` 是**附件内部**的根清单路径，不是源码仓库里的构建目录。附件下载地址由 `sourceRepository + releaseAsset.tag + releaseAsset.name` 推导，必须属于同一个公开 GitHub 仓库。`sourceRef` 记录源码来源；流水线校验成品附件，不重新构建源码来证明二者一致，维护者仍应检查来源与实际效果。

```bash
npm run marketplace:validate
npm run typecheck
npm test
npm run format:check
```

提交 PR 并附 1920×1080 效果图与检查结果。维护者可在 GitHub 或作者端审核；合并本身即批准发布，不需要再修改为 `approved`。相同模板 ID+版本的源码引用、清单路径、API、Release Tag、附件名、大小及摘要均不可修改；任何内容变更必须递增版本。替换开发者附件不会静默更新已发布模板，而会导致校验失败。

## 3. 合并后自动发布签名目录

`.github/workflows/publish-marketplace.yml` 仅在 main Push 或手动运行时工作：

1. **prepare（无发布密钥）**：检查不可变版本，按元数据下载开发者附件；校验附件大小和 SHA-256、资源路径、文件类型、manifest 身份、API、许可证及目录摘要。不 clone 外部源码，不安装依赖，不执行开发者脚本。
2. **publish（marketplace 环境）**：确认候选提交与发布提交相同，为每个版本和目录整体签名。发布 `bundleVersion: 2` 的 `marketplace.json`，只含目录和下载描述，**不含社区模板包字节**。
3. 创建 `marketplace-<完整提交号>` 的 draft Release，上传签名目录，全部成功后才公开；已公开的同提交 Release 不覆盖。官方自有示例仍保留在官方仓库，并以独立包附件发布；这是官方模板兼容路径，不用于接收社区源码。
4. 作者端验签，复用本地已校验的固定版本缓存；新包从各开发者 Release 下载，校验并持久化。所有需要的包成功后才原子切换公开清单。任何一个下载或校验失败都会保留上一版清单。
5. 学校与独立网站继续读取作者端，学校从作者端固定资源地址安装，不直接访问开发者 GitHub。合并完成不等于已对学校生效，应查看 Actions 和作者端同步状态。

投稿状态保留在源码目录中，不自动回写发布状态或签名，避免机器人二次提交。

## 首次启用及升级顺序

- **先部署支持 v2 的作者端，再启用官方仓库的 v2 发布流程。** 作者端继续支持旧 v1 内嵌包快照，已有缓存和学校安装入口不变。不要在升级时删除持久卷。
- 在官方仓库创建 `marketplace` Environment，部署分支只允许 main；设置 Ed25519 PKCS#8 PEM `MARKETPLACE_SIGNING_KEY` Secret。私钥不提供给开发者、作者服务器或学校。
- 对 main 启用 PR 规则与必需的 `verify` 检查；工作流、发布工具和目录变更均由维护者审核。只有一个维护者时，先安排审核人再要求另一人批准。
- Actions 需要写 Contents 和创建 Release，无需服务器部署 Token。作者端需要对应公钥、公开仓库和持久目录，见作者端 `docs/GITHUB-MARKETPLACE.md`。

服务器暂不可用时仍可投稿、审核和生成 GitHub 发布结果；学校可见的新目录须等作者端恢复并同步成功。开发者应长期保留已上架附件，尚未缓存该版本的作者服务仍需要它。

## 下架、撤销与恢复

通过 PR 将版本标记 `unpublished`，或标记 `revoked` 并填写 `revokedAt`、`revokeReason`。不删除历史记录和附件。作者端同步后停止列出该版本，但历史包 URL 与学校已安装缓存保留。

恢复可通过新 PR 改回 `submitted`，内容必须与原版本一致。同步每 5 分钟检查一次；公开接口有 60 秒缓存和 300 秒 stale-while-revalidate，作者端也支持“立即同步”，不承诺瞬时传播。

## 网站与旧部署

`website/` 提供浏览、详情和投稿入口，与学校读取同一作者端清单，不保存第二份审核状态或社区模板包。部署见 [网站说明](../website/README.md)。

旧 `marketplace:sign` 和未启用 GitHub 模式的作者端数据库管理 API 保留；启用 GitHub 模式后，公开目录以成功同步的签名目录为准。
