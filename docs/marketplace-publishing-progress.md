# 公开模板市场阶段进度

- 日期：2026-12-31
- 当前状态：签名发布工具已支持 HTTPS 固定包目录；作者端和主应用接入已完成。
- 范围：中央模板目录、作者提交自动检查、完整性摘要和签名发布工具。
- 当前阶段：公开市场第一段已完成；学校私有模板库和 P0/Phase 0 压力验证按当前范围后置。

## 已完成

- 新增 `catalog/index.json`，登记三个官方固定版本：
  - `novora.phase-zero@1.0.1`
  - `novora.classroom-light@1.0.0`
  - `novora.information-dense@1.0.0`
- 目录校验会检查模板 ID、固定语义化版本、作者仓库、不可变提交引用、manifest 一致性和重复版本。
- `published` 记录必须带目录摘要和 Ed25519 签名；`revoked` 记录必须带撤销时间和原因。
- 新增 `npm run marketplace:validate`，可在本地和 GitHub Actions 中复用。
- 新增 `npm run marketplace:sign`，使用作者端私钥输出签名发布记录；私钥不进入仓库。
- 添加中央目录、提交和签名发布文档。
- GitHub Actions 已在每次 Push 和 Pull Request 中执行中央目录校验。

## 可运行成果

```text
npm run marketplace:validate
→ Marketplace catalog valid: 3 templates, 3 releases

npm run marketplace:sign -- catalog/index.json novora.phase-zero 1.0.1 \
  --private-key <author-private-key.pem> \
  --output <release.json>
→ Signed marketplace release: novora.phase-zero@1.0.1
```

签名输出包含 `directory-v1` 摘要、Ed25519 公钥和签名值，可由目录校验器独立验证。

## 待办

- 真实发布操作还需要把固定版本文件同步到作者端 `TEMPLATE_MARKETPLACE_PACKAGE_ROOT/<template-id>/<version>/`，然后用 `--base-url` 生成签名记录。
- 公开目录网页和模板详情页属于后续体验增强，不阻塞作者市场 API 与主应用安装闭环。
- 学校私有模板库、多设备下发和 P0/Phase 0 压力验证保持后置。
