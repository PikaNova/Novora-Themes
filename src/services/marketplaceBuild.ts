import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateMarketplaceCatalog, type MarketplaceCatalog } from '../shared/templateMarketplace.js';
import { hashBundleFiles, type MarketplaceBundle } from '../shared/marketplaceBundle.js';
import { readTemplateImportPackage } from './templateLocalPackage.js';
import { validateTemplateImport } from './templateImport.js';

const git = promisify(execFile);

/** Checkout only data from pinned author revisions. Never install or execute author code. */
export async function buildMarketplaceBundle(
  root: string,
  value: unknown,
  revision: string,
): Promise<MarketplaceBundle> {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('A full Git commit revision is required');
  const validation = validateMarketplaceCatalog(value);
  if (!validation.ok) throw new Error(validation.errors.join('; '));
  const catalog: MarketplaceCatalog = structuredClone(validation.catalog);
  const bundle: MarketplaceBundle = {
    bundleVersion: 1,
    revision,
    createdAt: new Date().toISOString(),
    catalog,
    packages: [],
  };
  const checkoutRoot = await mkdtemp(path.join(tmpdir(), 'novora-market-'));
  const sources = new Map<string, string>();
  let totalBytes = 0;
  try {
    for (const template of catalog.templates) {
      template.versions = template.versions.filter((release) => !['revoked', 'unpublished'].includes(release.status));
      for (const release of template.versions) {
        let sourceRoot = root;
        if (release.sourceRepository !== 'https://github.com/PikaNova/Novora-Themes') {
          if (
            !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(release.sourceRepository) ||
            !/^[a-f0-9]{40}$/.test(release.sourceRef)
          ) {
            throw new Error('External templates require a GitHub repository and full commit SHA');
          }
          const key = release.sourceRepository + '@' + release.sourceRef;
          if (!sources.has(key)) {
            sourceRoot = path.join(checkoutRoot, String(sources.size));
            await git('git', ['init', sourceRoot]);
            await git(
              'git',
              [
                '-C',
                sourceRoot,
                '-c',
                'credential.helper=',
                'fetch',
                '--depth=1',
                release.sourceRepository,
                release.sourceRef,
              ],
              { timeout: 120000 },
            );
            await git('git', [
              '-C',
              sourceRoot,
              '-c',
              'core.hooksPath=/dev/null',
              'checkout',
              '--detach',
              'FETCH_HEAD',
            ]);
            sources.set(key, sourceRoot);
          }
          sourceRoot = sources.get(key)!;
        }
        const manifestPath = path.resolve(sourceRoot, release.manifestPath);
        if (
          !manifestPath.startsWith(path.resolve(sourceRoot) + path.sep) ||
          path.basename(manifestPath) !== 'manifest.json'
        )
          throw new Error('Unsafe manifest path');
        const directory = path.dirname(manifestPath);
        const realDirectory = await realpath(directory);
        if (!realDirectory.startsWith((await realpath(sourceRoot)) + path.sep))
          throw new Error('Template directory escapes repository');
        const pkg = await readTemplateImportPackage(directory);
        const checked = validateTemplateImport(pkg);
        if (!checked.ok) throw new Error(checked.errors.map((error) => error.message).join('; '));
        if (
          checked.manifest.id !== template.id ||
          checked.manifest.version !== release.version ||
          checked.manifest.license !== template.license ||
          checked.manifest.templateApiVersion !== release.templateApiVersion
        )
          throw new Error('Catalog does not match manifest');
        const files = await Promise.all(
          pkg.files.map(async (file) => ({
            path: file.path,
            base64: (await readFile(path.join(directory, file.path))).toString('base64'),
          })),
        );
        totalBytes += checked.totalBytes;
        if (totalBytes > 72 * 1024 * 1024)
          throw new Error('Marketplace snapshot exceeds 72 MiB; split the catalog before publishing');
        const digest = hashBundleFiles(files);
        if (release.status === 'published' && release.artifact?.sha256 !== digest)
          throw new Error('Previously published package was modified');
        release.status = 'approved';
        if (sourceRoot === root) release.sourceRef = revision;
        release.manifestPath = 'manifest.json';
        release.artifact = {
          format: 'directory-v1',
          baseUrl: `/template-packages/${template.id}/${release.version}/`,
          sha256: digest,
          files: files.map((file) => file.path).sort(),
        };
        delete release.signature;
        bundle.packages.push({ templateId: template.id, version: release.version, files });
      }
    }
    catalog.templates = catalog.templates.filter((template) => template.versions.length);
    return bundle;
  } finally {
    await rm(checkoutRoot, { recursive: true, force: true });
  }
}
