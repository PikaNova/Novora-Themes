import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  hashTemplateDirectory,
  signMarketplaceRelease,
  validateMarketplaceCatalog,
  verifyMarketplaceReleaseSignature,
  type MarketplaceRelease,
} from '../src/shared/templateMarketplace.js';

test('central catalog contains fixed official releases', async () => {
  const catalog = JSON.parse(await readFile('catalog/index.json', 'utf8')) as unknown;
  const result = validateMarketplaceCatalog(catalog);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  for (const id of ['novora.phase-zero', 'novora.classroom-light', 'novora.information-dense']) {
    assert.ok(
      result.catalog.templates.some((template) => template.id === id),
      `${id} remains registered`,
    );
  }
});

test('catalog rejects duplicate release identities and incomplete published releases', () => {
  const invalid = {
    marketplaceVersion: 1,
    templates: [
      {
        id: 'sample.theme',
        name: 'Sample',
        publisher: { id: 'pikanova', name: 'PikaNova', repository: 'https://example.com/repo' },
        license: 'MIT',
        versions: [
          {
            version: '1.0.0',
            status: 'published',
            templateApiVersion: 1,
            manifestPath: 'public/templates/sample/1.0.0/manifest.json',
            sourceRepository: 'https://example.com/repo',
            sourceRef: 'abc',
          },
          {
            version: '1.0.0',
            status: 'approved',
            templateApiVersion: 1,
            manifestPath: 'public/templates/sample/1.0.0/manifest.json',
            sourceRepository: 'https://example.com/repo',
            sourceRef: 'abc',
          },
        ],
      },
    ],
  };
  const result = validateMarketplaceCatalog(invalid);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.includes('duplicates sample.theme@1.0.0')));
  assert.ok(result.errors.some((error) => error.includes('artifact is required')));
});

test('signed release includes a verifiable directory digest and Ed25519 signature', async () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const release: MarketplaceRelease = {
    version: '1.0.0',
    status: 'approved',
    templateApiVersion: 1,
    manifestPath: 'public/templates/phase-zero/1.0.1/manifest.json',
    sourceRepository: 'https://github.com/PikaNova/Novora-Themes',
    sourceRef: '8afef97',
    artifact: {
      format: 'directory-v1',
      path: 'public/templates/phase-zero/1.0.1',
      sha256: await hashTemplateDirectory('public/templates/phase-zero/1.0.1'),
    },
  };
  const signed = signMarketplaceRelease(release, privateKey);
  assert.equal(signed.status, 'published');
  assert.equal(verifyMarketplaceReleaseSignature(signed), true);
  assert.equal(verifyMarketplaceReleaseSignature({ ...signed, version: '2.0.0' }), false);
});

test('accepts an HTTPS object storage base URL for a signed release', () => {
  const catalog = {
    marketplaceVersion: 1,
    templates: [
      {
        id: 'sample.theme',
        name: 'Sample',
        publisher: { id: 'example', name: 'Example', repository: 'https://example.com/repo' },
        license: 'MIT',
        versions: [
          {
            version: '1.0.0',
            status: 'approved',
            templateApiVersion: 1,
            manifestPath: 'manifest.json',
            sourceRepository: 'https://example.com/repo',
            sourceRef: 'abcdef1',
            artifact: {
              format: 'directory-v1',
              baseUrl: 'https://cdn.example.com/sample/1.0.0/',
              sha256: 'a'.repeat(64),
            },
          },
        ],
      },
    ],
  };
  const result = validateMarketplaceCatalog(catalog);
  assert.equal(result.ok, true);
});
