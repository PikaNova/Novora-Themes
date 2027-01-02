import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { buildMarketplaceBundle } from '../src/services/marketplaceBuild.js';
import { hashBundleFiles } from '../src/shared/marketplaceBundle.js';

test('merged catalog produces complete packages without changing source files', async () => {
  const catalog = JSON.parse(await readFile('catalog/index.json', 'utf8'));
  catalog.templates = catalog.templates.filter((template: any) => template.id === 'novora.phase-zero');
  const before = structuredClone(catalog);
  const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'b'.repeat(40));
  assert.deepEqual(catalog, before);
  const releases = catalog.templates.flatMap((template: any) =>
    template.versions.filter((release: any) => !['unpublished', 'revoked'].includes(release.status)),
  );
  assert.equal(bundle.packages.length, releases.length);
  for (const template of bundle.catalog.templates) {
    for (const release of template.versions) {
      const pkg = bundle.packages.find((pkg) => pkg.templateId === template.id && pkg.version === release.version)!;
      assert.equal(release.sourceRef, 'b'.repeat(40));
      assert.equal(release.manifestPath, 'manifest.json');
      assert.equal(release.artifact?.baseUrl, `/template-packages/${template.id}/${release.version}/`);
      assert.equal(release.artifact?.sha256, hashBundleFiles(pkg.files));
      assert.deepEqual(release.artifact.files, pkg.files.map((file) => file.path).sort());
    }
  }
  catalog.templates.forEach((template: any) =>
    template.versions.forEach((release: any) => (release.status = 'unpublished')),
  );
  const empty = await buildMarketplaceBundle(process.cwd(), catalog, 'c'.repeat(40));
  assert.equal(empty.catalog.templates.length, 0);
  assert.equal(empty.packages.length, 0);
});

test('third-party package is read from the exact pinned repository revision', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const directory = await mkdtemp(path.join(tmpdir(), 'novora-author-repo-'));
  const envNames = ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0'];
  const saved = envNames.map((key) => process.env[key]);
  try {
    const manifest = JSON.parse(await readFile('public/templates/phase-zero/1.0.1/manifest.json', 'utf8'));
    manifest.id = 'example.morning';
    await mkdir(path.join(directory, 'theme'));
    await writeFile(path.join(directory, 'theme/manifest.json'), JSON.stringify(manifest));
    await writeFile(path.join(directory, 'theme/index.html'), '<h1>Morning</h1>');
    execFileSync('git', ['init', directory], { stdio: 'ignore' });
    execFileSync('git', ['-C', directory, 'add', '.']);
    execFileSync(
      'git',
      ['-C', directory, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture'],
      { stdio: 'ignore' },
    );
    const sha = execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    process.env.GIT_CONFIG_COUNT = '1';
    process.env.GIT_CONFIG_KEY_0 = `url.${pathToFileURL(directory).href}.insteadOf`;
    process.env.GIT_CONFIG_VALUE_0 = 'https://github.com/example/morning';
    const catalog = {
      marketplaceVersion: 1,
      templates: [
        {
          id: manifest.id,
          name: 'Morning',
          publisher: { id: 'example', name: 'Example', repository: 'https://github.com/example/morning' },
          license: 'MIT',
          versions: [
            {
              version: manifest.version,
              status: 'submitted',
              templateApiVersion: 1,
              manifestPath: 'theme/manifest.json',
              sourceRepository: 'https://github.com/example/morning',
              sourceRef: sha,
            },
          ],
        },
      ],
    };
    const bundle = await buildMarketplaceBundle(process.cwd(), catalog, 'c'.repeat(40));
    assert.equal(bundle.packages[0].templateId, manifest.id);
    assert.equal(bundle.catalog.templates[0].versions[0].sourceRef, sha);
    catalog.templates[0].versions[0].sourceRef = 'main';
    await assert.rejects(buildMarketplaceBundle(process.cwd(), catalog, 'd'.repeat(40)), /commit SHA/);
  } finally {
    envNames.forEach((name, index) => {
      if (saved[index] === undefined) delete process.env[name];
      else process.env[name] = saved[index];
    });
    await rm(directory, { recursive: true, force: true });
  }
});
