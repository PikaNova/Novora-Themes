# 用 GitHub PR 发布模板

更新：2027-01-01。GitHub 是投稿、审核与发布记录的唯一来源；作者端提供审核界面和学校分发副本，不再要求作者手工导入发布记录。

## 作者只需要开发、校验和提交 PR

1. 在自己的公开 GitHub 仓库开发自包含静态模板，固定版本；不要包含远程字体或运行时网络依赖。学校当前离线加载器面向已打包的 JavaScript 产物，尚不重写跨文件 ES module 导入图；投稿前需在学校宿主检查离线运行。
2. 提交源码，取得实际的完整 40 位 commit SHA。第三方仓库不能用分支名、Tag 或短 SHA。
3. 在本仓库 `catalog/index.json` 添加模板及其版本记录，提交 PR，附截图与验证结果。首次登记 `status` 使用 `submitted`；合并本身就是批准发布，不需要再改一次 `approved`。
4. 维护者可以在 GitHub 或作者端审核；修改意见和合并结果都写回同一 PR。
5. 合并进入 `main` 后自动生成、签名并发布快照。作者端同步完成后，学校端和模板网站才能看到新版本。

登记示例（SHA 请替换为源码的真实提交号，不要直接复制示例）：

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
      "manifestPath": "public/templates/morning/1.0.0/manifest.json",
      "sourceRepository": "https://github.com/example/morning",
      "sourceRef": "0123456789abcdef0123456789abcdef01234567"
    }
  ]
}
```

`manifestPath` 相对作者仓库根目录。官方模板可以直接保存在本仓库，发布时会记录实际构建提交。相同 ID+版本不能更改源码引用、manifest 路径、API 或包内容；修改请增加版本目录。CI 会与 PR 基线及主分支前一提交比较，保护已登记版本。

```bash
npm run validate:template -- public/templates/my-template/1.0.0
npm run marketplace:validate
npm run typecheck
npm test
npm run format:check
```

外部仓库只被作为固定提交的数据读取；不会安装依赖、运行构建脚本或执行模板。包内文件列表、manifest、预览文件、文件类型及大小都沿用现有模板校验规则。

## 合并后的自动发布

`.github/workflows/publish-marketplace.yml` 仅在 `main` Push 或手动运行时工作：

1. **prepare（无发布密钥）**：验证不可变版本，拉取固定作者提交，校验并收集完整包。单包限制沿用现有规则，整份快照原始内容上限 72 MiB。
2. **publish（marketplace 环境）**：验证候选提交与工作流提交一致，为每个版本的目录摘要和文件列表签名，再对完整快照签名。
3. 创建 `marketplace-<完整提交号>` 的 draft GitHub Release，上传 `marketplace.json`，全部成功后才公开。已公开的同提交快照不会覆盖。

源码目录保留投稿状态，不自动向仓库回写 `published` 或签名，避免机器人二次提交和发布循环。正式发布状态来自签名快照。

## 首次启用需要维护者设置

- 在仓库创建 `marketplace` Environment，部署分支只允许 `main`；设置 `MARKETPLACE_SIGNING_KEY` Secret，内容为 Ed25519 PKCS#8 PEM 私钥。私钥保存在仓库之外，不交给模板作者或学校端。
- 对 `main` 启用 PR 审核和必需的 `verify` 检查，禁止直接推送。工作流、发布工具与目录变更都需要维护者审核。
- 仓库允许 Actions 写 Contents 并创建 Release；无需服务器部署 Token。
- 在作者端配置对应发布公钥、公开仓库和持久目录。详细操作见作者端项目 `docs/GITHUB-MARKETPLACE.md`。

发布不需要连接作者服务器。服务器暂不可用时仍能投稿、审核、合并及生成 GitHub 发布结果。

## 下架、撤销与恢复

通过 PR 将对应版本标记为 `unpublished`，或标记为 `revoked` 并提供 `revokedAt`、`revokeReason`。合并后生成新快照，作者端同步成功后停止公开列出。保留原记录和文件，不删除学校已安装版本，也不打断考试展示。

恢复可通过新 PR 改回 `submitted`；内容必须与原版本一致，否则作者端拒绝覆盖。需要改变内容时使用新版本。

同步每 5 分钟检查一次，公开接口声明 60 秒缓存及 300 秒 stale-while-revalidate；下架不承诺瞬时传播。作者端还提供手工“立即同步”。

## 独立网站

`website/` 单独静态部署，包含列表、搜索、分类、详情、版本选择和投稿指南，读取与学校相同的作者端公开目录；不登录、不运行第三方模板、不维护第二份审核库。部署见 `website/README.md`。

## 旧工具兼容

`marketplace:sign` 和原作者端 `resource=admin` API 保留，供尚未切换 GitHub 模式的旧部署使用。启用 GitHub 模式后，公开目录以快照为准，旧数据库的手工发布不会成为公开发布依据。
