import assert from 'node:assert/strict';
import test from 'node:test';
import { TEMPLATE_API_VERSION, type TemplateManifest } from '../src/shared/templateContracts.js';
import { validateTemplateImport, type TemplateImportFile } from '../src/services/templateImport.js';

const manifest: TemplateManifest = {
  manifestVersion: 1,
  id: 'novora.phase-zero',
  name: 'Phase 0',
  version: '1.0.0',
  templateApiVersion: TEMPLATE_API_VERSION,
  entry: 'index.html',
  theme: 'dark',
  license: 'MIT',
  mobileReady: true,
  supportsReducedMotion: true,
};

const file = (path: string, size = 10): TemplateImportFile => ({ path, size });

test('accepts a valid local static template package', () => {
  const result = validateTemplateImport(
    { manifest, files: [file('index.html'), file('board.css'), file('board.js')] },
    { currentNovoraVersion: '2.8.5' },
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.resourcePaths, ['index.html', 'board.css', 'board.js']);
});

test('returns a structured missing-entry error', () => {
  const result = validateTemplateImport({ manifest, files: [file('board.js')] });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.some((item) => item.code === 'missing_entry' && item.path === 'index.html'));
  }
});

test('rejects an external HTML entry before package inspection', () => {
  const result = validateTemplateImport({
    manifest: { ...manifest, entry: 'https://example.com/index.html' },
    files: [file('index.html')],
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.errors.some((item) => item.code === 'invalid_manifest'));
});

test('rejects traversal, absolute and unsupported resource paths', () => {
  const result = validateTemplateImport({
    manifest,
    files: [file('index.html'), file('../index.html'), file('/index.html'), file('assets/app.exe')],
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.some((item) => item.code === 'invalid_resource_path'));
    assert.ok(result.errors.some((item) => item.code === 'unsupported_file_type'));
  }
});

test('rejects a package requiring a newer Novora version', () => {
  const result = validateTemplateImport(
    { manifest: { ...manifest, minNovoraVersion: '2.9.0' }, files: [file('index.html')] },
    { currentNovoraVersion: '2.8.5' },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.errors.some((item) => item.code === 'incompatible_novora_version'));
});
