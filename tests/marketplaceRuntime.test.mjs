import assert from 'node:assert/strict';
import test from 'node:test';
import { createSocket } from 'node:dgram';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildMarketplaceBundle } from '../.tools/src/services/marketplaceBuild.js';
import { hashBundleFiles, validateRuntimePreviews } from '../.tools/src/shared/marketplaceBundle.js';
import { renderMarketplacePreviews } from '../scripts/render-marketplace-previews.mjs';

const channel = process.env.PLAYWRIGHT_CHANNEL || undefined;
test('actual Chromium renders candidate bytes; runtime failures block preview publication', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'novora-runtime-'));
  const udp = createSocket('udp4');
  await new Promise((resolve) => udp.bind(0, '127.0.0.1', resolve));
  let datagrams = 0;
  udp.on('message', () => datagrams++);
  try {
    const catalog = JSON.parse(await readFile('catalog/index.json', 'utf8'));
    catalog.templates = catalog.templates.slice(0, 1);
    catalog.templates[0].versions = catalog.templates[0].versions.slice(0, 1);
    const packages = [];
    const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'b'.repeat(40), {
      collectRuntimePackage: (pkg) => packages.push(pkg),
    });
    const original = structuredClone(packages[0]);
    const source = Buffer.from(original.files.find((f) => f.path === 'board.js').base64, 'base64').toString();
    const cases = [
      ['no-ready', '', /Timeout/],
      ['no-heartbeat', source.replace("type: 'template.pong'", "type: 'template.no-pong'"), /Timeout/],
      [
        'origin-escape',
        source + '\nvoid parent.document.cookie;',
        /SecurityError|Blocked a frame|cross-origin|Permission denied/,
      ],
      ['stale', source.replace(/renderExam\(message.snapshot.exam\);/, ''), /visible snapshot/],
      ['blank', source + '\ndocument.body.replaceChildren();', /visible snapshot|no rendered content/],
      [
        'webrtc',
        source +
          `\nconst pc = new RTCPeerConnection({iceServers:[{urls:'stun:127.0.0.1:${udp.address().port}'}]}); pc.createDataChannel('probe'); pc.createOffer().then(o=>pc.setLocalDescription(o));`,
        /Blocked WebRTC/,
      ],
      ['throw', "throw new Error('runtime fixture crashed')", /runtime fixture crashed/],
      ['overflow', source + "\ndocument.body.style.minWidth='2500px';", /overflows/],
      [
        'missing',
        source + "\nconst s=document.createElement('script');s.src='./missing.js';document.head.append(s);",
        /404|Resource failed/,
      ],
      [
        'external',
        source + "\nfetch('https://example.invalid/forbidden').catch(()=>{});",
        /Failed to fetch|Content Security Policy|Blocked|Refused|violates/,
      ],
    ];
    // Exercise a real package-relative font using the existing Playwright dependency.
    const fontRoot = fileURLToPath(
      new URL('./lib/vite/traceViewer/', import.meta.resolve('playwright-core/package.json')),
    );
    const fontName = (await readdir(fontRoot)).find((name) => name.startsWith('codicon.') && name.endsWith('.ttf'));
    assert.ok(fontName, 'Playwright bundled test font exists');
    const font = await readFile(path.join(fontRoot, fontName));
    cases.push([
      'local-font',
      source +
        "\nconst face=new FontFace('RuntimeFixture', 'url(./fixture.ttf)');document.fonts.add(face);face.load().catch(e=>console.error('Font failed: '+e));",
      null,
    ]);
    for (const [label, script] of cases) {
      const templateId = 'test.' + label;
      const pkg = structuredClone(original);
      pkg.templateId = templateId;
      const manifestFile = pkg.files.find((f) => f.path === 'manifest.json');
      const manifest = JSON.parse(Buffer.from(manifestFile.base64, 'base64').toString());
      manifest.id = templateId;
      manifestFile.base64 = Buffer.from(JSON.stringify(manifest)).toString('base64');
      if (label === 'local-font') pkg.files.push({ path: 'fixture.ttf', base64: font.toString('base64') });
      pkg.files.find((f) => f.path === 'board.js').base64 = Buffer.from(script).toString('base64');
      packages.push(pkg);
      const t = structuredClone(bundle.catalog.templates[0]);
      t.id = templateId;
      t.versions[0].artifact.sha256 = hashBundleFiles(pkg.files);
      bundle.catalog.templates.push(t);
    }
    const result = await renderMarketplacePreviews(bundle, {
      outputDir: directory,
      channel,
      readyTimeout: 2000,
      packages,
    });
    assert.equal(result.passed, false);
    assert.equal(result.results[0].passed, true, JSON.stringify(result.results[0]));
    assert.deepEqual(result.results[0].scenarios, ['before', 'live', 'ended', 'empty', 'offline', 'unsynced']);
    assert.deepEqual(packages[0], original, 'rendering never modifies the source package');
    for (const [index, [label, , pattern]] of cases.entries()) {
      const failure = result.results[index + 1];
      if (label === 'local-font') {
        assert.equal(failure.passed, true, JSON.stringify(failure));
        continue;
      }
      assert.equal(failure.passed, false, label);
      if (pattern) assert.match(failure.errors.join(';'), pattern, label);
      assert.ok((await readFile(path.join(directory, 'test.' + label, original.version, 'failure.png'))).length > 0);
    }
    assert.equal(datagrams, 0, 'WebRTC cannot send even a loopback UDP datagram');
    assert.throws(() => validateRuntimePreviews(bundle), /missing/, 'partially passing candidates cannot be signed');
    bundle.previews = bundle.previews.slice(0, 1);
    packages.splice(1);
    bundle.catalog.templates = bundle.catalog.templates.slice(0, 1);
    validateRuntimePreviews(bundle);
    const preview = bundle.catalog.templates[0].versions[0].artifact.preview;
    assert.equal(preview.packageSha256, hashBundleFiles(original.files));
    const saved = preview.images.live;
    preview.images.live = '/wrong-version.png';
    assert.throws(() => validateRuntimePreviews(bundle), /URL/);
    preview.images.live = saved;
    bundle.previews[0].files[0].base64 = Buffer.from('not png').toString('base64');
    assert.throws(() => validateRuntimePreviews(bundle), /PNG/);
  } finally {
    udp.close();
    await rm(directory, { recursive: true, force: true });
  }
});
