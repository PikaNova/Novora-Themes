# Novora Themes

`Novora-Themes` is the public development repository for the Novora classroom display template marketplace. It gives template authors, reviewers, and Novora host developers one shared place to download the versioned contracts, official examples, validation code, runtime harness, and test suite.

This repository is not the Novora application. The host application owns exam data, clock synchronization, permissions, branding, announcements, fallback UI, CSP, installation UI, and deployment routing. This repository owns the template-facing surface and the reusable verification tooling.

## What you can do here

- Build a static HTML/CSS/JavaScript template that runs inside the Novora template iframe.
- Validate a package manifest and its resource list before submitting it.
- Run the official Phase Zero template in a standalone browser harness.
- Exercise the MessagePort handshake, heartbeat, snapshot delivery, cache installation, and rollback behavior with focused tests.
- Copy the official template as a starting point for a new design.

## Requirements

- Node.js 22 or newer (Node 24 is also supported).
- npm 10 or newer.
- A modern Chromium-based browser for the visual harness.

## Quick start

```bash
npm install
npm run typecheck
npm test
npm run format:check
```

Run the standalone harness:

```bash
npm run harness
```

Open `http://127.0.0.1:5173/template-harness.html`. `npm test` also starts the harness on a random local port and checks the harness page, template entry, JavaScript MIME type, and sandbox CSP. The harness loads the checked-in Phase Zero package and exercises the same host/template protocol used by Novora. It is a development aid, not a replacement for the host application's final visual acceptance.

## Repository layout

| Path                                    | Purpose                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `src/shared/templateContracts.ts`       | Manifest schema, message envelopes, snapshot types, and validation.            |
| `src/templates/templateRuntime.ts`      | Host-side MessagePort session, heartbeat, and lifecycle handling.              |
| `src/templates/TemplateFrame.tsx`       | Sandboxed iframe host used by the preview adapter.                             |
| `src/templates/templateSnapshot.ts`     | Shared snapshot construction and duration formatting.                          |
| `src/templates/templateHarness.ts`      | TypeScript harness source for the standalone runtime demo.                     |
| `src/services/templateImport.ts`        | Package metadata validation and size/path/type limits.                         |
| `src/services/templateInstallations.ts` | Cache Storage installation, index updates, and rollback.                       |
| `src/utils/templateInstallations.ts`    | Pure installation-index rules.                                                 |
| `public/templates/phase-zero/1.0.0`     | Official example template.                                                     |
| `public/template-harness.html`          | Standalone browser harness controls and host loop.                             |
| `src/pages/TemplatePreviewPage.tsx`     | Host-side React preview adapter (kept as a reference implementation).          |
| `tests`                                 | Contract, runtime, snapshot, import, installation, and official-package tests. |
| `.github/workflows/verify.yml`          | CI for typecheck, tests, and formatting.                                       |

## Template author workflow

1. Copy `public/templates/phase-zero/1.0.0` to a new directory named after the template id and semantic version, for example `public/templates/classroom-light/1.1.0`.
2. Keep the package self-contained. Every HTML, CSS, JavaScript, JSON, image, and font resource must stay inside that package directory and be referenced with a package-relative path.
3. Update `manifest.json`. `id` and `version` are immutable identity fields; use a new version directory for every change. Never use `latest` in a manifest or installation reference.
4. Keep the entry file as an HTML document. Do not use remote URLs for the entry or for declared preview images.
5. Run `npm test`, `npm run typecheck`, and the browser harness. The official-package test validates every checked-in template against the same rules as a submitted package.
6. Open a pull request with the package, any focused test changes, and the commands you ran.

## Host/template protocol

The template document receives a dedicated `MessagePort` after the host sends `host.connect` to the iframe window. The host sends:

- `host.snapshot`: validated exam and host presentation data.
- `host.ping`: a heartbeat request.
- `host.dispose`: session teardown.
- `host.action_result`: the result of a requested host action.

The template may send only:

- `template.ready`: completes the handshake.
- `template.pong`: acknowledges a heartbeat.
- `template.action`: requests an action listed in the contract. The current runtime responds with `not_allowed`; future host actions require an explicit authorization change.

The host owns branding, announcements, system controls, permissions, time calculation, and all side effects. A template only renders the exam dashboard and may adjust its layout for the supplied host state.

## Testing and release rules

- `npm run typecheck` checks the public source and test contracts.
- `npm test` compiles the test graph and runs every test file.
- `npm run format:check` checks repository formatting.
- CI runs the same commands on every push and pull request.
- Template versions are immutable. Never edit a released version directory in place.
- Official templates are validated against the same package rules as third-party templates.
- Do not commit credentials, school data, generated test output, or host-only application code.

## Status

The repository contains the recovered Phase Zero implementation and is ready for template author onboarding. The Novora host still decides when a template is activated in a real classroom; passing this repository's checks does not replace host integration or visual acceptance.
