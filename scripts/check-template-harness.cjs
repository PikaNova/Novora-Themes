const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');

const port = 5300 + Math.floor(Math.random() * 300);
const child = spawn(process.execPath, ['scripts/serve-template-harness.cjs'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderr = '';
child.stderr.on('data', (chunk) => {
  stderr += chunk;
});

async function waitFor(url) {
  let lastError;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      return await fetch(url);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw lastError;
}

(async () => {
  try {
    const base = `http://127.0.0.1:${port}`;
    const harness = await waitFor(`${base}/template-harness.html`);
    assert.equal(harness.status, 200);
    const harnessHtml = await harness.text();
    assert.match(harness.headers.get('content-type') || '', /text\/html/);
    assert.match(harnessHtml, /id="retry"/);
    assert.match(harnessHtml, /模板加载失败/);
    assert.match(harnessHtml, /template\.ready/);

    const index = await fetch(`${base}/template-index.json`);
    assert.equal(index.status, 200);
    const templates = await index.json();
    assert.ok(templates.some((template) => template.id === 'novora.phase-zero' && template.version === '1.0.1'));

    const entry = await fetch(`${base}/templates/phase-zero/1.0.1/index.html`);
    assert.equal(entry.status, 200);
    assert.match(entry.headers.get('content-security-policy') || '', /sandbox allow-scripts/);
    assert.match(entry.headers.get('content-security-policy') || '', /default-src 'none'/);

    const script = await fetch(`${base}/templates/phase-zero/1.0.1/board.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type') || '', /text\/javascript/);
    console.log('Template harness smoke test passed.');
  } finally {
    child.kill();
  }
})().catch((error) => {
  if (stderr) process.stderr.write(stderr);
  console.error(error);
  process.exitCode = 1;
});
