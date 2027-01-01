import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { validateTemplateImport, type TemplateImportFile } from '../src/services/templateImport.js';
import type { TemplateManifest } from '../src/shared/templateContracts.js';

const templatesRoot = path.resolve('public/templates');

const contentTypes: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function listFiles(root: string): TemplateImportFile[] {
  const files: TemplateImportFile[] = [];
  function walk(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolute);
        continue;
      }
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      files.push({
        path: relative,
        size: statSync(absolute).size,
        contentType: contentTypes[path.extname(entry.name).toLowerCase()],
      });
    }
  }
  walk(root);
  return files;
}

test('every official template is a valid, self-contained package', () => {
  const packageDirectories = readdirSync(templatesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      readdirSync(path.join(templatesRoot, entry.name), { withFileTypes: true })
        .filter((version) => version.isDirectory())
        .map((version) => ({
          id: entry.name,
          version: version.name,
          root: path.join(templatesRoot, entry.name, version.name),
        })),
    );

  assert.ok(packageDirectories.length > 0, 'at least one official template must be checked in');

  for (const directory of packageDirectories) {
    const manifest = JSON.parse(readFileSync(path.join(directory.root, 'manifest.json'), 'utf8')) as TemplateManifest;
    assert.equal(directory.version, manifest.version, `${manifest.id} lives in the wrong version directory`);
    const result = validateTemplateImport(
      { manifest, files: listFiles(directory.root) },
      { currentNovoraVersion: '2.8.5' },
    );
    assert.equal(
      result.ok,
      true,
      `${manifest.id}@${manifest.version}: ${JSON.stringify(!result.ok ? result.errors : [])}`,
    );
  }
});

test('new official package documents opt out of browser translation before startup', () => {
  for (const [slug, version] of [
    ['phase-zero', '1.0.2'],
    ['classroom-light', '1.0.1'],
    ['information-dense', '1.0.1'],
  ]) {
    const html = readFileSync(path.join(templatesRoot, slug, version, 'index.html'), 'utf8');
    assert.match(html, /<html[^>]*translate="no"[^>]*class="notranslate"/);
  }
});
