# Contributing

Keep changes within the template repository boundary. The host application, school data, credentials, authorization rules, and deployment configuration do not belong here.

## Before opening a pull request

Run:

```bash
npm run typecheck
npm test
npm run format:check
```

For template visual work, also run `npm run harness` and inspect the result in a Chromium-based browser.

## Package rules

- Put every template in `public/templates/<id>/<semver>/`.
- Keep the package self-contained and use package-relative paths only.
- Use a fixed semantic version in `manifest.json`; never use `latest`.
- Add a new version directory for every released change.
- Update or add focused tests when manifest, protocol, import, installation, or official-template behavior changes.
- Do not commit generated output, credentials, school data, or host-only application code.

## Pull request contents

Include the package or protocol change, the focused tests that cover it, and the commands you ran. If a check was not run, state why and what remains unverified.
