import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('existing developer Release attachment metadata is immutable regardless of JSON property order', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'novora-market-immutability-'));
  const script = path.resolve('scripts/check-marketplace-immutability.mjs');
  const release = {
    version: '1.0.0',
    sourceRepository: 'https://github.com/example/theme',
    sourceRef: 'a'.repeat(40),
    manifestPath: 'manifest.json',
    templateApiVersion: 1,
    releaseAsset: { tag: 'v1.0.0', name: 'theme.novora-template.json', size: 10, sha256: 'b'.repeat(64) },
  };
  const catalog = { templates: [{ id: 'example.theme', versions: [release] }] };
  const file = path.join(directory, 'catalog/index.json');
  try {
    await mkdir(path.dirname(file));
    await writeFile(file, JSON.stringify(catalog));
    execFileSync('git', ['init', directory], { stdio: 'ignore' });
    execFileSync('git', ['-C', directory, 'add', '.']);
    execFileSync(
      'git',
      ['-C', directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture'],
      { stdio: 'ignore' },
    );
    const base = execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const run = () =>
      execFileSync(process.execPath, [script], {
        cwd: directory,
        env: { ...process.env, MARKETPLACE_BASE_SHA: base },
        stdio: 'pipe',
      });
    release.releaseAsset = { sha256: 'b'.repeat(64), size: 10, name: 'theme.novora-template.json', tag: 'v1.0.0' };
    await writeFile(file, JSON.stringify(catalog));
    assert.doesNotThrow(run);
    for (const [key, value] of Object.entries({
      tag: 'v2.0.0',
      name: 'other.novora-template.json',
      size: 11,
      sha256: 'c'.repeat(64),
    })) {
      const next = structuredClone(catalog);
      (next.templates[0].versions[0].releaseAsset as any)[key] = value;
      await writeFile(file, JSON.stringify(next));
      assert.throws(run, /immutable Release attachment/);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
