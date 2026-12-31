# 中央模板目录与发布

`catalog/index.json` 是 Novora-Themes 的中央模板目录。作者通过 Pull Request 提交模板版本，CI 先校验目录记录和包内 `manifest.json` 是否一致。

## 目录状态

- `submitted`：作者已提交，等待自动检查或人工处理。
- `approved`：自动检查和人工审核通过，等待签名发布。
- `published`：包含完整性摘要和 Ed25519 签名，可被市场分发。
- `revoked`：版本被撤销，不应再安装或重新启用。
- `unpublished`：从公开目录下架，保留历史记录。

版本记录必须使用固定语义化版本和仓库内相对路径。已发布版本不能覆盖；任何内容变化都要新建版本目录。

## 提交前检查

```bash
npm run marketplace:validate
npm run typecheck
npm test
npm run format:check
```

## 签名发布

签名私钥只保存在作者端服务器或 CI Secret。签名工具会根据模板目录生成确定性的目录摘要，并输出发布记录；私钥文件不会写入仓库。

```bash
npm run marketplace:sign -- catalog/index.json novora.phase-zero 1.0.1 \
  --private-key C:/secure/novora-market-ed25519.pem \
  --output artifacts/novora.phase-zero-1.0.1.release.json
```

发布记录生成后，发布流水线还要把它合并进目录，将对应版本状态设为 `published`，再由 CI 复跑目录校验。


## 对象存储发布

当模板资源已经同步到作者端或对象存储的固定目录时，签名命令可以把目录地址写进不可变发布记录：

```text
npm run marketplace:sign -- catalog/index.json novora.phase-zero 1.0.1 \
  --private-key <author-private-key.pem> \
  --base-url https://author.example.com/template-packages/novora.phase-zero/1.0.1/ \
  --package-root /var/lib/novora/template-packages \
  --output <release.json>
```

`--base-url` 必须是 HTTPS；传入 `--package-root` 时，工具会以不可覆盖方式把模板复制到 `<package-root>/<template-id>/<version>/`。目录中至少包含 `manifest.json`、入口文件和入口引用的本地资源。作者端发布时会再次校验签名；主应用下载后还会校验 manifest、包摘要和版本。
