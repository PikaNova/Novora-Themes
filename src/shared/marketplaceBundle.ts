import { createHash } from 'node:crypto';
import type { MarketplaceCatalog } from './templateMarketplace.js';

export interface MarketplaceBundle {
  /** v2 is a signed directory: package bytes live in developer Release assets. */
  bundleVersion: 2;
  revision: string;
  createdAt: string;
  catalog: MarketplaceCatalog;
  previews?: Array<{ templateId: string; version: string; files: Array<{ path: string; base64: string }> }>;
  signature?: { algorithm: 'ed25519'; publicKey: string; value: string };
}

/** Same directory-v1 format used by the school installer; includes paths and sizes. */
export function hashBundleFiles(files: Array<{ path: string; base64: string }>): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const data = Buffer.from(file.base64, 'base64');
    hash.update(file.path);
    hash.update('\0');
    hash.update(String(data.length));
    hash.update('\0');
    hash.update(data);
    hash.update('\0');
  }
  return hash.digest('hex');
}

/** Publication gate: the browser job must supply all three real, version-bound PNGs. */
export function validateRuntimePreviews(bundle: MarketplaceBundle): void {
  const scenes = ['before', 'live', 'ended'] as const;
  const expected = bundle.catalog.templates.flatMap((template) =>
    template.versions.map((release) => ({ template, release })),
  );
  if (!Array.isArray(bundle.previews) || bundle.previews.length !== expected.length)
    throw new Error('Runtime previews are missing');
  let totalBytes = 0;
  for (const { template, release } of expected) {
    const preview = release.artifact?.preview;
    const matches = bundle.previews.filter(
      (item) => item.templateId === template.id && item.version === release.version,
    );
    if (
      !preview ||
      preview.source !== 'runtime-v1' ||
      preview.width !== 1920 ||
      preview.height !== 1080 ||
      preview.packageSha256 !== release.artifact?.sha256 ||
      matches.length !== 1
    )
      throw new Error('Runtime preview identity mismatch');
    const files = matches[0].files;
    if (files.length !== 3) throw new Error('Three runtime preview images are required');
    for (const scene of scenes) {
      if (
        preview.images[scene] !== `/template-previews/${bundle.revision}/${template.id}/${release.version}/${scene}.png`
      )
        throw new Error('Invalid runtime preview URL');
      const matching = files.filter((file) => file.path === scene + '.png');
      if (matching.length !== 1) throw new Error('Runtime preview image missing or duplicated');
      const bytes = Buffer.from(matching[0].base64, 'base64');
      totalBytes += bytes.length;
      if (
        bytes.length < 33 ||
        bytes.length > 5 * 1024 * 1024 ||
        bytes.toString('base64') !== matching[0].base64 ||
        bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        bytes.readUInt32BE(8) !== 13 ||
        bytes.toString('ascii', 12, 16) !== 'IHDR' ||
        bytes.readUInt32BE(16) !== 1920 ||
        bytes.readUInt32BE(20) !== 1080
      )
        throw new Error('Invalid runtime preview PNG');
    }
  }
  if (totalBytes > 20 * 1024 * 1024) throw new Error('Runtime previews exceed 20 MiB');
}
