import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { buildMarketplaceBundle } from '../src/services/marketplaceBuild.js';
import { packageTemplateDirectory } from '../src/services/templateReleasePackage.js';
import { hashReleaseFiles, parseReleasePackage, releaseAssetUrl } from '../src/shared/templateReleasePackage.js';

test('v2 directory keeps official assets separate and leaves the source catalog unchanged', async () => {
  const catalog = JSON.parse(await readFile('catalog/index.json', 'utf8'));
  const before = structuredClone(catalog);
  const assets = new Map<string, Buffer>();
  const runtimePackages: Array<{
    templateId: string;
    version: string;
    files: Array<{ path: string; base64: string }>;
  }> = [];
  const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'b'.repeat(40), {
    collectRuntimePackage: (pkg) => runtimePackages.push(pkg),
    writeOfficialAsset: async (name, bytes) => {
      assets.set(name, bytes);
    },
  });
  assert.deepEqual(catalog, before);
  assert.equal(bundle.bundleVersion, 2);
  assert.equal('packages' in bundle, false);
  for (const template of bundle.catalog.templates)
    for (const release of template.versions) {
      const pkg = parseReleasePackage(assets.get(`${template.id}-${release.version}.novora-template.json`)!);
      const runtime = runtimePackages.find((pkg) => pkg.templateId === template.id && pkg.version === release.version);
      assert.deepEqual(runtime?.files, pkg.files, 'runtime gets the exact bytes of the published attachment');
      assert.equal(release.sourceRef, 'b'.repeat(40));
      assert.equal(release.manifestPath, 'manifest.json');
      assert.equal(release.artifact?.baseUrl, `/template-packages/${template.id}/${release.version}/`);
      assert.equal(release.artifact?.sha256, hashReleaseFiles(pkg.files));
      assert.deepEqual(release.artifact?.files, pkg.files.map((file) => file.path).sort());
    }
  catalog.templates.forEach((template: any) =>
    template.versions.forEach((release: any) => (release.status = 'unpublished')),
  );
  assert.equal((await buildMarketplaceBundle(process.cwd(), catalog, 'c'.repeat(40))).catalog.templates.length, 0);
});

test('community submission downloads the exact developer Release asset without republishing or source execution', async () => {
  const original = await packageTemplateDirectory('public/templates/phase-zero/1.0.1');
  assert.deepEqual(
    await packageTemplateDirectory('public/templates/phase-zero/1.0.1'),
    original,
    'deterministic developer package',
  );
  const value = JSON.parse(original.toString());
  const manifestFile = value.files.find((file: any) => file.path === 'manifest.json');
  const manifest = JSON.parse(Buffer.from(manifestFile.base64, 'base64').toString());
  manifest.id = 'example.morning';
  manifestFile.base64 = Buffer.from(JSON.stringify(manifest)).toString('base64');
  const bytes = Buffer.from(JSON.stringify(value));
  const asset = {
    tag: 'v1.0.1',
    name: 'morning-1.0.1.novora-template.json',
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  const release = {
    version: manifest.version,
    status: 'submitted',
    templateApiVersion: 1,
    manifestPath: 'manifest.json',
    sourceRepository: 'https://github.com/example/morning',
    sourceRef: 'a'.repeat(40),
    releaseAsset: asset,
  };
  const catalog = {
    marketplaceVersion: 1,
    templates: [
      {
        id: manifest.id,
        name: 'Morning',
        publisher: { id: 'example', name: 'Example', repository: release.sourceRepository },
        license: 'MIT',
        versions: [release],
      },
    ],
  };
  let downloads = 0;
  let runtimeFiles: Array<{ path: string; base64: string }> = [];
  const options = {
    collectRuntimePackage: (pkg: { files: typeof runtimeFiles }) => {
      runtimeFiles = pkg.files;
    },
    fetcher: (async (url, init) => {
      downloads++;
      assert.equal(url, releaseAssetUrl(release.sourceRepository, asset.tag, asset.name));
      assert.equal(new Headers(init?.headers).has('authorization'), false);
      return new Response(bytes);
    }) as typeof fetch,
    writeOfficialAsset: async () => {
      assert.fail('Community assets must never be re-uploaded');
    },
  };
  const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'c'.repeat(40), options);
  assert.equal(downloads, 1);
  assert.deepEqual(
    runtimeFiles,
    value.files,
    'community runtime uses the downloaded developer package, not source/build output',
  );
  assert.equal('packages' in bundle, false);
  const published = bundle.catalog.templates[0].versions[0];
  assert.equal(published.sourceRef, release.sourceRef);
  assert.equal(published.releaseAsset, undefined, 'school signature payload must not contain source-only fields');
  assert.equal(published.artifact?.download?.sha256, asset.sha256);
  assert.equal(JSON.stringify(bundle).includes('base64'), false);
  release.releaseAsset.sha256 = '0'.repeat(64);
  await assert.rejects(buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40), options), /SHA-256/);
  release.releaseAsset.sha256 = createHash('sha256').update(bytes).digest('hex');
  release.sourceRef = 'a'.repeat(7);
  await assert.rejects(buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40), options), /full source commit/);
  release.sourceRef = 'a'.repeat(40);
  release.releaseAsset = undefined as any;
  await assert.rejects(
    buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40), options),
    /releaseAsset metadata/,
  );
});

test('data-only packages reject traversal, links disguised as resources and missing entries', () => {
  const encode = (files: any[]) => Buffer.from(JSON.stringify({ packageVersion: 1, files }));
  assert.throws(() => parseReleasePackage(encode([{ path: '../index.html', base64: '' }])), /resource path/);
  assert.throws(() => parseReleasePackage(encode([{ path: 'script.exe', base64: '' }])), /resource path/);
  const manifest = {
    manifestVersion: 1,
    templateApiVersion: 1,
    id: 'example.theme',
    version: '1.0.0',
    entry: 'index.html',
  };
  assert.throws(
    () =>
      parseReleasePackage(
        encode([{ path: 'manifest.json', base64: Buffer.from(JSON.stringify(manifest)).toString('base64') }]),
      ),
    /missing entry/,
  );
});

test('safety statements survive an empty catalog without downloading or executing revoked packages', async () => {
  const catalog = JSON.parse(await readFile('catalog/index.json', 'utf8'));
  const template = catalog.templates[0];
  const release = template.versions[0];
  catalog.templates = [
    {
      ...template,
      versions: [{ ...release, status: 'revoked', revokedAt: '2027-01-02T00:00:00Z', revokeReason: 'Unsafe runtime' }],
    },
  ];
  await assert.rejects(buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40)), /safety statement/);
  catalog.securityUpdates = [
    {
      schemaVersion: 1,
      templateId: template.id,
      version: release.version,
      sourceRepository: release.sourceRepository,
      artifactSha256: 'a'.repeat(64),
      sequence: 1,
      status: 'revoked',
      issuedAt: '2027-01-02T00:00:00Z',
      reason: 'Unsafe template runtime',
    },
  ];
  const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40), {
    fetcher: async () => assert.fail('Revocation must not fetch an unsafe package'),
    collectRuntimePackage: () => assert.fail('Revocation must not execute an unsafe package'),
    writeOfficialAsset: async () => assert.fail('Revocation must not repackage an unsafe package'),
  });
  assert.equal(bundle.catalog.templates.length, 0);
  assert.deepEqual(bundle.catalog.securityUpdates, catalog.securityUpdates);
  const invalid = structuredClone(catalog);
  invalid.securityUpdates[0].sequence = 0;
  await assert.rejects(buildMarketplaceBundle(process.cwd(), invalid, 'd'.repeat(40)), /safety statement/);
  invalid.securityUpdates = [catalog.securityUpdates[0], catalog.securityUpdates[0]];
  await assert.rejects(buildMarketplaceBundle(process.cwd(), invalid, 'd'.repeat(40)), /Duplicate/);
});
