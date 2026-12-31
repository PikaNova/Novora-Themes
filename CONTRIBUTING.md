# 贡献指南

所有修改都应保持在本仓库的模板开发边界内。Novora 宿主应用、学校数据、凭据、授权规则和部署配置不属于本仓库。

## 提交 Pull Request 前

请运行：

```bash
npm run typecheck
npm run marketplace:validate
npm test
npm run format:check
```

如果修改涉及模板视觉，请同时运行 `npm run harness`，并在 Chromium 浏览器中检查结果。

新模板建议从脚手架开始：

```bash
npm run create-template -- classroom-light 1.0.0
npm run validate:template -- public/templates/classroom-light/1.0.0
```

启动 Harness 后，在“本地模板”选择器中选择新模板；它会从 `public/templates` 自动发现合法的模板清单。

## 模板包规则

- 模板放在 `public/templates/<id>/<semver>/`。
- 模板包必须自包含，只能使用包内相对路径。
- `manifest.json` 使用固定语义化版本，不能使用 `latest`。
- 每次发布新版本都要新增目录，不能覆盖旧版本。
- 修改清单、协议、导入、安装或官方模板行为时，补充相应的定向测试。
- 不要提交生成物、凭据、学校数据或仅属于宿主应用的代码。

## Pull Request 内容

请包含模板或协议改动、覆盖该改动的定向测试，以及实际执行过的命令。如果有检查未执行，请说明原因和仍未验证的部分。

## 中央目录提交

新增或更新模板目录记录时，运行 `npm run marketplace:validate`。发布版本必须使用固定版本目录；签名发布记录由作者端私钥生成，私钥不得提交到仓库。详细流程见 `docs/MARKETPLACE-PUBLISHING.md`。
