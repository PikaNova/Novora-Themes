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
    assert.match(harness.headers.get('content-type') || '', /text\/html/);

    const entry = await fetch(`${base}/templates/phase-zero/1.0.0/index.html`);
    assert.equal(entry.status, 200);
    assert.match(entry.headers.get('content-security-policy') || '', /sandbox allow-scripts/);
    assert.match(entry.headers.get('content-security-policy') || '', /default-src 'none'/);

    const script = await fetch(`${base}/templates/phase-zero/1.0.0/board.js`);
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
