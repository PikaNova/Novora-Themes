# 用开发者 Release + 元数据 PR 发布模板

更新：2027-01-02。**模板成品发布在开发者自己的 GitHub Release，官方仓库只接收社区模板的目录元数据。** GitHub PR 记录投稿、审核和上架结果。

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

提交 PR 并附 1920×1080 效果图与检查结果。维护者审核 PR；合并本身即批准发布，不需要再修改为 `approved`。相同模板 ID+版本的源码引用、清单路径、API、Release Tag、附件名、大小及摘要均不可修改；任何内容变更必须递增版本。替换开发者附件不会静默更新已发布模板，而会导致校验失败。

## 3. 查看上架结果

PR 检查和合并后的自动流水线会真实运行成品附件，检查六种状态，并为候考、考试中、已结束各生成一张1920×1080截图。运行失败会阻断发布；通过后才发布签名目录，详见[自动运行检查与截图](RUNTIME-PREVIEWS.md)。社区模板不在官方仓库重新构建，不收录源码或成品包。开发者可在 PR 检查和仓库 Actions 中查看校验结果。

公共目录更新后，模板网站和学校端才会出现新版本；合并不等于立即可用。开发者应长期保留已上架的 Release 附件，不删除或替换同版本内容。

## 更新、下架与恢复

- 更新模板内容时递增版本，创建新的 Release 附件，再提交一条新的版本记录。
- 下架通过 PR 将版本标记为 `unpublished`；撤销使用 `revoked` 并填写 `revokedAt`、`revokeReason`。保留原目录记录与附件。
- 恢复通过新 PR 将状态改回 `submitted`，内容和附件必须与原版本一致；有改动则发布新版本。
- 公开目录更新和缓存传播需要时间。下架不会自动删除学校已安装的模板，也不会强制切换正在使用的版本。

## 投稿前检查

- [ ] 已公开固定版本的 Release 和成品附件。
- [ ] 版本、完整源码 SHA、附件 Tag、名称、字节数和 SHA-256 均与实际一致。
- [ ] `manifest.json`、文件列表、许可证和 API 版本校验通过。
- [ ] 已附上 1920×1080 效果图，检查各考试阶段及离线、未校时状态。
- [ ] 已在实际宿主中检查离线运行；社区 PR 仅包含目录元数据。
