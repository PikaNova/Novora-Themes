import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { TEMPLATE_API_VERSION } from '../src/shared/templateContracts.js';
import { readTemplateImportPackage } from '../src/services/templateLocalPackage.js';

test('reads a local template directory as import metadata', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'novora-template-'));
  await mkdir(path.join(root, 'assets'));
  await writeFile(
    path.join(root, 'manifest.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'sample.theme',
      name: 'Sample Theme',
      version: '1.0.0',
      templateApiVersion: TEMPLATE_API_VERSION,
      entry: 'index.html',
      theme: 'dark',
      license: 'MIT',
      mobileReady: true,
      supportsReducedMotion: true,
    }),
  );
  await writeFile(path.join(root, 'index.html'), '<!doctype html>');
  await writeFile(path.join(root, 'assets', 'board.css'), 'body {}');

  const pkg = await readTemplateImportPackage(root);
  assert.equal(pkg.manifest && typeof pkg.manifest === 'object' && 'id' in pkg.manifest, true);
  assert.deepEqual(pkg.files.map((file) => [file.path, file.kind]).sort(), [
    ['assets/board.css', 'file'],
    ['index.html', 'file'],
    ['manifest.json', 'file'],
  ]);
});
