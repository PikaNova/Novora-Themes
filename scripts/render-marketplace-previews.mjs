import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SCENES = ['before', 'live', 'ended'];
const SCENARIOS = [...SCENES, 'empty', 'offline', 'unsynced'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

/** Render only bytes collected into the candidate; never execute author Node/build scripts. */
export async function renderMarketplacePreviews(bundle, { outputDir, readyTimeout = 10000, channel, packages } = {}) {
  if (process.env.CI && process.platform === 'linux' && process.env.NOVORA_PREVIEW_NET_ISOLATED !== '1')
    throw new Error('CI rendering requires scripts/run-preview-isolated.sh');
  if (bundle.bundleVersion !== 2 || !/^[a-f0-9]{40}$/.test(bundle.revision))
    throw new Error('Invalid candidate revision');
  if (!Array.isArray(packages)) throw new Error('Runtime package sidecar is required');
  const releases = bundle.catalog.templates.flatMap((t) => t.versions.map((r) => t.id + '/' + r.version));
  if (
    packages.length !== releases.length ||
    new Set(packages.map((p) => p.templateId + '/' + p.version)).size !== releases.length
  )
    throw new Error('Runtime packages missing or duplicated');
  const { hashBundleFiles } = await import('../.tools/src/shared/marketplaceBundle.js');
  const html = await readFile(path.join(ROOT, 'harness/marketplace-preview.html'));
  const host = await readFile(path.join(ROOT, 'harness/marketplace-preview.js'));
  let activePackage = -1;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let bytes, type;
    if (req.method !== 'GET') {
      res.writeHead(405).end();
      return;
    }
    if (url.pathname === '/') {
      bytes = html;
      type = 'text/html';
    } else if (url.pathname === '/harness.js') {
      bytes = host;
      type = 'text/javascript';
    } else {
      const prefix = `/packages/${activePackage}/`;
      const file =
        url.pathname.startsWith(prefix) &&
        packages[activePackage]?.files.find((file) => '/' + file.path === url.pathname.slice(prefix.length - 1));
      if (!file) {
        res.writeHead(404).end();
        return;
      }
      bytes = Buffer.from(file.base64, 'base64');
      type = MIME[path.extname(file.path).toLowerCase()] || 'application/octet-stream';
      res.setHeader(
        'Content-Security-Policy',
        "sandbox allow-scripts; default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; form-action 'none'; frame-src 'none'; frame-ancestors *",
      );
    }
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(bytes);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const results = [],
    previews = [];
  await mkdir(outputDir, { recursive: true });
  try {
    browser = await chromium.launch({
      headless: true,
      channel,
      chromiumSandbox: true,
      args: ['--disable-dev-shm-usage', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    });
    for (const [index, pkg] of packages.entries()) {
      activePackage = index;
      const release = bundle.catalog.templates
        .find((t) => t.id === pkg.templateId)
        ?.versions.find((r) => r.version === pkg.version);
      if (!release || !/^[a-z0-9][a-z0-9._-]{2,127}$/.test(pkg.templateId) || !/^[0-9A-Za-z.+-]+$/.test(pkg.version))
        throw new Error('Unregistered template package');
      if (hashBundleFiles(pkg.files) !== release.artifact?.sha256)
        throw new Error('Candidate package integrity mismatch');
      const directory = path.join(outputDir, pkg.templateId, pkg.version);
      await mkdir(directory, { recursive: true });
      const context = await browser.newContext({
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        locale: 'zh-CN',
        timezoneId: 'Asia/Shanghai',
        serviceWorkers: 'block',
        acceptDownloads: false,
      });
      // Block the unsupported API before any author script, including in sandboxed frames.
      // Linux CI additionally runs this entire process in a loopback-only network namespace.
      await context.addInitScript(() => {
        for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) {
          Object.defineProperty(globalThis, name, {
            configurable: false,
            writable: false,
            value: function () {
              console.error('Blocked WebRTC: templates must be self-contained');
              throw new Error('Blocked WebRTC');
            },
          });
        }
      });
      const page = await context.newPage();
      page.setDefaultTimeout(readyTimeout);
      const errors = [];
      const record = {
        templateId: pkg.templateId,
        version: pkg.version,
        packageSha256: release.artifact.sha256,
        passed: false,
        scenarios: [],
        errors,
      };
      results.push(record);
      const permitted = (url) => {
        const u = new URL(url);
        return (
          u.origin === origin &&
          (u.pathname === '/' || u.pathname === '/harness.js' || u.pathname.startsWith(`/packages/${index}/`))
        );
      };
      await context.route('**/*', (route) => {
        if (permitted(route.request().url()) && route.request().method() === 'GET') return route.continue();
        errors.push(`Blocked network request: ${route.request().url()}`);
        return route.abort();
      });
      await context.routeWebSocket('**/*', (socket) => {
        errors.push(`Blocked WebSocket: ${socket.url()}`);
        socket.close();
      });
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
      });
      page.on('requestfailed', (request) => errors.push(`Resource failed: ${request.url()}`));
      page.on('dialog', (dialog) => {
        errors.push('Unexpected template dialog');
        void dialog.dismiss();
      });
      context.on('page', (popup) => {
        if (popup !== page) {
          errors.push('Unexpected popup');
          void popup.close();
        }
      });
      let deadline;
      try {
        await Promise.race([
          (async () => {
            await page.clock.setFixedTime(new Date('2027-01-02T02:02:24Z'));
            const manifest = JSON.parse(
              Buffer.from(pkg.files.find((f) => f.path === 'manifest.json').base64, 'base64').toString(),
            );
            const query = new URLSearchParams({
              entry: `/packages/${index}/${manifest.entry}`,
              id: pkg.templateId,
              version: pkg.version,
            });
            await page.goto(origin + '/?' + query, { waitUntil: 'load' });
            await page.waitForFunction(() => window.previewHarness?.ready && window.previewHarness.pongs >= 2);
            const frame = page.frames().find((frame) => frame.url().startsWith(`${origin}/packages/${index}/`));
            if (!frame) throw new Error('Template frame missing');
            const files = [];
            for (const scenario of SCENARIOS) {
              await page.evaluate((scenario) => window.previewHarness.setScenario(scenario), scenario);
              await frame.evaluate(async () => {
                await document.fonts.ready;
                await Promise.all([...document.images].map((image) => image.decode()));
                await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              });
              const expected = await page.evaluate(() => ({
                clock:
                  window.previewHarness.phase === 'before'
                    ? '08:51:45'
                    : window.previewHarness.phase === 'ended'
                      ? '11:00:00'
                      : '10:02:24',
                subject: window.previewHarness.phase === 'empty' ? null : '数学',
              }));
              // Inspect visible DOM output, not a template-reported acknowledgement.
              // Text may be split across styled spans, but cannot be hidden or outside the viewport.
              await frame
                .waitForFunction(({ clock, subject }) => {
                  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                  let text = '',
                    node;
                  while ((node = walker.nextNode())) {
                    const parent = node.parentElement;
                    if (!parent?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
                    const range = document.createRange();
                    range.selectNodeContents(node);
                    const rendered = [...range.getClientRects()].some((rect) => {
                      if (rect.width <= 0 || rect.height <= 0) return false;
                      if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight)
                        return false;
                      const x = (Math.max(0, rect.left) + Math.min(rect.right, innerWidth)) / 2;
                      const y = (Math.max(0, rect.top) + Math.min(rect.bottom, innerHeight)) / 2;
                      const hit = document.elementFromPoint(x, y);
                      return hit && (parent === hit || parent.contains(hit));
                    });
                    if (rendered) text += node.textContent;
                  }
                  text = text.replace(/\s/g, '');
                  return text.includes(clock) && (subject ? text.includes(subject) : !text.includes('数学'));
                }, expected)
                .catch(() => {
                  throw new Error(scenario + ': visible snapshot clock/subject missing or stale');
                });
              const layout = await frame.evaluate(() => ({
                overflow:
                  Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth + 1 ||
                  Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) > innerHeight + 1,
                content: document.body.innerText.trim().length > 0 || !!document.querySelector('canvas,svg,img'),
              }));
              if (layout.overflow) throw new Error(`${scenario}: template overflows 1920x1080`);
              if (!layout.content) throw new Error(`${scenario}: template has no rendered content`);
              const png = await page.locator('#template').screenshot({ animations: 'disabled' });
              // Inspect actual rendered pixels; protocol ready by itself is not a display check.
              const visible = await page.evaluate(async (base64) => {
                const image = new Image();
                image.src = 'data:image/png;base64,' + base64;
                await image.decode();
                const canvas = document.createElement('canvas');
                canvas.width = 64;
                canvas.height = 36;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(image, 0, 0, 64, 36);
                const pixels = ctx.getImageData(0, 0, 64, 36).data,
                  colors = new Set();
                for (let i = 0; i < pixels.length; i += 4)
                  colors.add(`${pixels[i] >> 4},${pixels[i + 1] >> 4},${pixels[i + 2] >> 4}`);
                return colors.size >= 4;
              }, png.toString('base64'));
              if (!visible) throw new Error(`${scenario}: blank or uniform screenshot`);
              if (errors.length) throw new Error(errors.join('; '));
              record.scenarios.push(scenario);
              if (SCENES.includes(scenario)) {
                files.push({ path: scenario + '.png', base64: png.toString('base64') });
                await writeFile(path.join(directory, scenario + '.png'), png);
              }
            }
            // A template must still respond after consuming all fixture states.
            const pongs = await page.evaluate(() => window.previewHarness.pongs);
            await page.waitForFunction((previous) => window.previewHarness.pongs > previous, pongs);
            if (errors.length) throw new Error(errors.join('; '));
            const base = `/template-previews/${bundle.revision}/${pkg.templateId}/${pkg.version}/`;
            release.artifact.preview = {
              source: 'runtime-v1',
              width: 1920,
              height: 1080,
              packageSha256: release.artifact.sha256,
              images: Object.fromEntries(SCENES.map((scene) => [scene, base + scene + '.png'])),
            };
            previews.push({ templateId: pkg.templateId, version: pkg.version, files });
          })(),
          new Promise((_, reject) => {
            deadline = setTimeout(() => reject(new Error('Template runtime exceeded 45 seconds')), 45000);
          }),
        ]);
        record.passed = true;
      } catch (error) {
        errors.push(error.message);
        await page.screenshot({ path: path.join(directory, 'failure.png'), timeout: 3000 }).catch(() => {});
      } finally {
        clearTimeout(deadline);
        await context.close();
      }
      await writeFile(path.join(directory, 'result.json'), JSON.stringify(record, null, 2));
    }
    bundle.previews = previews;
    const report = {
      revision: bundle.revision,
      renderer: 'chromium',
      width: 1920,
      height: 1080,
      results,
      passed: results.every((result) => result.passed),
    };
    await writeFile(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2));
    return report;
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const input = process.argv[2] || 'artifacts/marketplace-candidate.json';
  const output = process.argv[3] || 'artifacts/marketplace-verified.json';
  await rm(output, { force: true });
  const bundle = JSON.parse(await readFile(input, 'utf8'));
  const sidecar = JSON.parse(await readFile(path.join(path.dirname(input), 'runtime-packages.json'), 'utf8'));
  if (sidecar.revision !== bundle.revision) throw new Error('Runtime sidecar revision mismatch');
  const report = await renderMarketplacePreviews(bundle, {
    packages: sidecar.packages,
    outputDir: 'artifacts/template-previews',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  if (!report.passed)
    throw new Error('Template runtime verification failed; see artifacts/template-previews/report.json');
  await writeFile(output, JSON.stringify(bundle));
  console.log(
    `Verified ${report.results.length} template versions and generated ${report.results.length * 3} previews.`,
  );
}
