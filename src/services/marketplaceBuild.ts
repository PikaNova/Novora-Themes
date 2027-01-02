import { createHash } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { validateMarketplaceCatalog, type MarketplaceCatalog } from '../shared/templateMarketplace.js';
import type { MarketplaceBundle } from '../shared/marketplaceBundle.js';
import {
  downloadReleasePackage,
  parseReleasePackage,
  hashReleaseFiles,
  releaseAssetUrl,
} from '../shared/templateReleasePackage.js';
import { packageTemplateDirectory } from './templateReleasePackage.js';
import { validateTemplateImport } from './templateImport.js';

const officialRepository = 'https://github.com/PikaNova/Novora-Themes';
type BuildOptions = {
  fetcher?: typeof fetch;
  collectRuntimePackage?: (pkg: {
    templateId: string;
    version: string;
    files: Array<{ path: string; base64: string }>;
  }) => void;
  writeOfficialAsset?: (name: string, bytes: Buffer) => Promise<void>;
};
/** Validate finished developer assets as data. Never clone, build or execute third-party sources. */
export async function buildMarketplaceBundle(
  root: string,
  value: unknown,
  revision: string,
  options: BuildOptions = {},
): Promise<MarketplaceBundle> {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('A full Git commit revision is required');
  const validation = validateMarketplaceCatalog(value);
  if (!validation.ok) throw new Error(validation.errors.join('; '));
  const catalog: MarketplaceCatalog = structuredClone(validation.catalog);
  for (const template of catalog.templates) {
    for (const release of template.versions) {
      if (
        release.status === 'revoked' &&
        !catalog.securityUpdates?.some(
          (update) =>
            update.templateId === template.id &&
            update.version === release.version &&
            update.sourceRepository === release.sourceRepository &&
            update.status === 'revoked' &&
            (!release.artifact?.sha256 || update.artifactSha256 === release.artifact.sha256),
        )
      )
        throw new Error('Revoked releases require a matching release safety statement');
    }
    template.versions = template.versions.filter(
      (release) =>
        !['revoked', 'unpublished'].includes(release.status) &&
        !catalog.securityUpdates?.some(
          (update) =>
            update.templateId === template.id &&
            update.version === release.version &&
            update.sourceRepository === release.sourceRepository &&
            update.status === 'revoked',
        ),
    );

    for (const release of template.versions) {
      let bytes: Buffer;
      let download;
      if (release.releaseAsset) {
        if (!/^[a-f0-9]{40}$/.test(release.sourceRef))
          throw new Error('Developer templates require a full source commit SHA');
        const asset = release.releaseAsset;
        download = {
          url: releaseAssetUrl(release.sourceRepository, asset.tag, asset.name),
          size: asset.size,
          sha256: asset.sha256,
        };
        bytes = (await downloadReleasePackage(download, release.sourceRepository, options.fetcher)).bytes;
      } else {
        if (release.sourceRepository !== officialRepository)
          throw new Error(
            'Community templates require releaseAsset metadata; publish the package in the developer repository Release',
          );
        const manifestPath = path.resolve(root, release.manifestPath);
        if (!manifestPath.startsWith(path.resolve(root) + path.sep) || path.basename(manifestPath) !== 'manifest.json')
          throw new Error('Unsafe manifest path');
        const directory = await realpath(path.dirname(manifestPath));
        if (!directory.startsWith((await realpath(root)) + path.sep))
          throw new Error('Template directory escapes repository');
        bytes = await packageTemplateDirectory(directory);
        const name = `${template.id}-${release.version}.novora-template.json`;
        download = {
          url: releaseAssetUrl(officialRepository, `marketplace-${revision}`, name),
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        };
        await options.writeOfficialAsset?.(name, bytes);
        release.sourceRef = revision;
      }
      const { files, manifest } = parseReleasePackage(bytes);
      const checked = validateTemplateImport({
        manifest,
        files: files.map((file) => ({
          path: file.path,
          size: Buffer.from(file.base64, 'base64').length,
          kind: 'file',
        })),
      });
      if (!checked.ok) throw new Error(checked.errors.map((error) => error.message).join('; '));
      if (
        manifest.id !== template.id ||
        manifest.version !== release.version ||
        manifest.license !== template.license ||
        manifest.templateApiVersion !== release.templateApiVersion
      )
        throw new Error('Catalog does not match manifest');
      const digest = hashReleaseFiles(files);
      if (release.status === 'published' && release.artifact?.sha256 !== digest)
        throw new Error('Previously published package was modified');
      options.collectRuntimePackage?.({ templateId: template.id, version: release.version, files });
      // School signing payload has a fixed top-level schema. Keep delivery metadata inside artifact.
      const normalized = {
        version: release.version,
        status: 'approved' as const,
        templateApiVersion: release.templateApiVersion,
        manifestPath: 'manifest.json',
        sourceRepository: release.sourceRepository,
        sourceRef: release.sourceRef,
        artifact: {
          format: 'directory-v1' as const,
          baseUrl: `/template-packages/${template.id}/${release.version}/`,
          sha256: digest,
          files: files.map((file) => file.path).sort(),
          download,
        },
      };
      template.versions[template.versions.indexOf(release)] = normalized;
    }
  }
  catalog.templates = catalog.templates.filter((template) => template.versions.length);
  return { bundleVersion: 2, revision, createdAt: new Date().toISOString(), catalog };
}
