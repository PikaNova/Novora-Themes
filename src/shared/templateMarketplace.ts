import {
  isMarketplaceSecurityUpdate,
  securityUpdateIdentity,
  type MarketplaceSecurityUpdate,
} from './marketplaceSecurity.js';
import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { releaseAssetUrl, validateReleaseDownload, type ReleaseDownload } from './templateReleasePackage.js';

export const MARKETPLACE_CATALOG_VERSION = 1 as const;
export const MARKETPLACE_SIGNATURE_ALGORITHM = 'ed25519' as const;
export const MARKETPLACE_ARTIFACT_FORMAT = 'directory-v1' as const;

export type MarketplaceReleaseStatus = 'submitted' | 'approved' | 'published' | 'revoked' | 'unpublished';

export interface MarketplacePublisher {
  id: string;
  name: string;
  repository: string;
}

export interface MarketplaceReleaseSignature {
  algorithm: typeof MARKETPLACE_SIGNATURE_ALGORITHM;
  publicKey: string;
  value: string;
  signedPayloadVersion: 1;
}

export interface MarketplacePreview {
  source: 'runtime-v1';
  width: 1920;
  height: 1080;
  packageSha256: string;
  images: { before: string; live: string; ended: string };
}

export interface MarketplaceArtifact {
  format: typeof MARKETPLACE_ARTIFACT_FORMAT;
  path?: string;
  baseUrl?: string;
  sha256: string;
  files?: string[];
  download?: ReleaseDownload;
  preview?: MarketplacePreview;
}

export interface MarketplaceRelease {
  version: string;
  status: MarketplaceReleaseStatus;
  templateApiVersion: number;
  manifestPath: string;
  sourceRepository: string;
  sourceRef: string;
  /** Author-owned Release attachment; only metadata is submitted to the central catalog. */
  releaseAsset?: { tag: string; name: string; size: number; sha256: string };
  artifact?: MarketplaceArtifact;
  signature?: MarketplaceReleaseSignature;
  revokedAt?: string;
  revokeReason?: string;
}

export interface MarketplaceTemplate {
  id: string;
  name: string;
  publisher: MarketplacePublisher;
  license: string;
  versions: MarketplaceRelease[];
}

export interface MarketplaceCatalog {
  marketplaceVersion: typeof MARKETPLACE_CATALOG_VERSION;
  templates: MarketplaceTemplate[];
  securityUpdates?: MarketplaceSecurityUpdate[];
}

const idPattern = /^[a-z0-9][a-z0-9._-]{2,127}$/;
const semverPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const sha256Pattern = /^[a-f0-9]{64}$/;
const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;
const httpsUrlPattern = /^https:\/\/[^\s]+$/;
const commitPattern = /^[0-9a-f]{7,64}$/;
const releaseStatuses: readonly MarketplaceReleaseStatus[] = [
  'submitted',
  'approved',
  'published',
  'revoked',
  'unpublished',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown, maxLength = 512): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function validatePublisher(value: unknown, errors: string[], pathName: string): value is MarketplacePublisher {
  if (!isRecord(value)) {
    errors.push(`${pathName} must be an object`);
    return false;
  }
  if (!isString(value.id, 128) || !idPattern.test(value.id)) errors.push(`${pathName}.id is invalid`);
  if (!isString(value.name, 160)) errors.push(`${pathName}.name is invalid`);
  if (!isString(value.repository, 512) || !httpsUrlPattern.test(value.repository)) {
    errors.push(`${pathName}.repository must be an HTTPS URL`);
  }
  return true;
}

function validateSignature(value: unknown, errors: string[], pathName: string): value is MarketplaceReleaseSignature {
  if (!isRecord(value)) {
    errors.push(`${pathName} must be an object`);
    return false;
  }
  if (value.algorithm !== MARKETPLACE_SIGNATURE_ALGORITHM) errors.push(`${pathName}.algorithm is unsupported`);
  if (!isString(value.publicKey, 256) || !base64Pattern.test(value.publicKey))
    errors.push(`${pathName}.publicKey is invalid`);
  if (!isString(value.value, 256) || !base64Pattern.test(value.value)) errors.push(`${pathName}.value is invalid`);
  if (value.signedPayloadVersion !== 1) errors.push(`${pathName}.signedPayloadVersion is unsupported`);
  return true;
}

function validateArtifact(value: unknown, errors: string[], pathName: string): value is MarketplaceArtifact {
  if (!isRecord(value)) {
    errors.push(`${pathName} must be an object`);
    return false;
  }
  if (value.format !== MARKETPLACE_ARTIFACT_FORMAT) errors.push(`${pathName}.format is unsupported`);
  const hasPath = isString(value.path, 512) && !value.path.startsWith('/') && !value.path.includes('..');
  const hasBaseUrl =
    isString(value.baseUrl, 2048) && (value.baseUrl.startsWith('/') || /^https:\/\/[^\s]+$/.test(value.baseUrl));
  if (!hasPath && !hasBaseUrl) {
    errors.push(`${pathName} must provide a safe path or HTTPS baseUrl`);
  }
  if (!isString(value.sha256, 64) || !sha256Pattern.test(value.sha256)) errors.push(`${pathName}.sha256 is invalid`);
  return true;
}

function validateRelease(value: unknown, errors: string[], pathName: string): value is MarketplaceRelease {
  if (!isRecord(value)) {
    errors.push(`${pathName} must be an object`);
    return false;
  }
  if (!isString(value.version, 64) || !semverPattern.test(value.version)) errors.push(`${pathName}.version is invalid`);
  if (!releaseStatuses.includes(value.status as MarketplaceReleaseStatus)) errors.push(`${pathName}.status is invalid`);
  if (
    typeof value.templateApiVersion !== 'number' ||
    !Number.isInteger(value.templateApiVersion) ||
    value.templateApiVersion < 1
  ) {
    errors.push(`${pathName}.templateApiVersion is invalid`);
  }
  if (!isString(value.manifestPath, 512) || value.manifestPath.startsWith('/') || value.manifestPath.includes('..')) {
    errors.push(`${pathName}.manifestPath must be a repository-relative path`);
  }
  if (!isString(value.sourceRepository, 512) || !httpsUrlPattern.test(value.sourceRepository)) {
    errors.push(`${pathName}.sourceRepository must be an HTTPS URL`);
  }
  if (!isString(value.sourceRef, 128) || !commitPattern.test(value.sourceRef)) {
    errors.push(`${pathName}.sourceRef must be an immutable commit SHA`);
  }
  if (value.releaseAsset !== undefined) {
    try {
      if (!isRecord(value.releaseAsset)) throw new Error('releaseAsset must be an object');
      const asset = value.releaseAsset;
      validateReleaseDownload(
        {
          url: releaseAssetUrl(String(value.sourceRepository), asset.tag as string, asset.name as string),
          size: asset.size,
          sha256: asset.sha256,
        },
        String(value.sourceRepository),
      );
      if (value.manifestPath !== 'manifest.json')
        throw new Error('manifestPath must be manifest.json inside the Release package');
    } catch (error) {
      errors.push(`${pathName}.releaseAsset: ${(error as Error).message}`);
    }
  }
  if (value.status === 'published' && !value.artifact)
    errors.push(`${pathName}.artifact is required for published releases`);
  if (value.artifact) validateArtifact(value.artifact, errors, `${pathName}.artifact`);
  if (isRecord(value.artifact) && value.artifact.download !== undefined) {
    try {
      validateReleaseDownload(value.artifact.download, String(value.sourceRepository));
    } catch (error) {
      errors.push(`${pathName}.artifact.download: ${(error as Error).message}`);
    }
  }
  if (value.status === 'published' && !value.signature)
    errors.push(`${pathName}.signature is required for published releases`);
  if (value.signature) validateSignature(value.signature, errors, `${pathName}.signature`);
  if (value.status === 'revoked') {
    if (!isValidDate(value.revokedAt)) errors.push(`${pathName}.revokedAt is required for revoked releases`);
    if (!isString(value.revokeReason, 1000)) errors.push(`${pathName}.revokeReason is required for revoked releases`);
  }
  return true;
}

export function validateMarketplaceCatalog(
  value: unknown,
): { ok: true; catalog: MarketplaceCatalog } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ['catalog must be an object'] };
  if (value.marketplaceVersion !== MARKETPLACE_CATALOG_VERSION) {
    errors.push(`marketplaceVersion must be ${MARKETPLACE_CATALOG_VERSION}`);
  }
  if (
    !Array.isArray(value.templates) ||
    (value.templates.length === 0 && (!Array.isArray(value.securityUpdates) || value.securityUpdates.length === 0))
  ) {
    errors.push('templates must be non-empty unless release safety statements are provided');
  }
  if (value.securityUpdates !== undefined) {
    const identities = new Set<string>();
    if (!Array.isArray(value.securityUpdates)) errors.push('securityUpdates must be an array');
    else
      for (const update of value.securityUpdates) {
        if (!isMarketplaceSecurityUpdate(update)) {
          errors.push('Invalid release safety statement');
          continue;
        }
        const identity = securityUpdateIdentity(update);
        if (identities.has(identity)) errors.push('Duplicate release safety identity');
        identities.add(identity);
      }
  }
  const templateIds = new Set<string>();
  const releaseKeys = new Set<string>();
  if (Array.isArray(value.templates)) {
    value.templates.forEach((template, templateIndex) => {
      const templatePath = `templates[${templateIndex}]`;
      if (!isRecord(template)) {
        errors.push(`${templatePath} must be an object`);
        return;
      }
      if (!isString(template.id, 128) || !idPattern.test(template.id)) errors.push(`${templatePath}.id is invalid`);
      if (typeof template.id === 'string') {
        if (templateIds.has(template.id)) errors.push(`${templatePath}.id is duplicated`);
        templateIds.add(template.id);
      }
      if (!isString(template.name, 160)) errors.push(`${templatePath}.name is invalid`);
      validatePublisher(template.publisher, errors, `${templatePath}.publisher`);
      if (!isString(template.license, 160)) errors.push(`${templatePath}.license is invalid`);
      if (!Array.isArray(template.versions) || template.versions.length === 0) {
        errors.push(`${templatePath}.versions must be a non-empty array`);
        return;
      }
      template.versions.forEach((release, releaseIndex) => {
        const releasePath = `${templatePath}.versions[${releaseIndex}]`;
        validateRelease(release, errors, releasePath);
        if (isRecord(release) && typeof template.id === 'string' && typeof release.version === 'string') {
          const key = `${template.id}@${release.version}`;
          if (releaseKeys.has(key)) errors.push(`${releasePath} duplicates ${key}`);
          releaseKeys.add(key);
        }
      });
    });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, catalog: value as unknown as MarketplaceCatalog };
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`);
  return `{${entries.join(',')}}`;
}

export function releaseSigningPayload(release: MarketplaceRelease): string {
  const { signature: _signature, ...unsignedRelease } = release;
  return canonicalJson(unsignedRelease);
}

export function signMarketplaceRelease(
  release: MarketplaceRelease,
  privateKey: KeyObject | string,
): MarketplaceRelease {
  const key = typeof privateKey === 'string' ? createPrivateKey(privateKey) : privateKey;
  const publishedRelease = { ...release, status: 'published' as const };
  const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64');
  const value = sign(null, Buffer.from(releaseSigningPayload(publishedRelease)), key).toString('base64');
  return {
    ...publishedRelease,
    signature: {
      algorithm: MARKETPLACE_SIGNATURE_ALGORITHM,
      publicKey,
      value,
      signedPayloadVersion: 1,
    },
  };
}

export function verifyMarketplaceReleaseSignature(release: MarketplaceRelease): boolean {
  if (!release.signature) return false;
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(release.signature.publicKey, 'base64'),
      format: 'der',
      type: 'spki',
    });
    return verify(
      null,
      Buffer.from(releaseSigningPayload(release)),
      publicKey,
      Buffer.from(release.signature.value, 'base64'),
    );
  } catch {
    return false;
  }
}

export async function hashTemplateDirectory(root: string): Promise<string> {
  const entries: string[] = [];
  async function walk(current: string): Promise<void> {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute);
      } else if (entry.isFile()) {
        entries.push(path.relative(root, absolute).split(path.sep).join('/'));
      }
    }
  }
  await walk(root);
  entries.sort();
  const hash = createHash('sha256');
  for (const relative of entries) {
    const absolute = path.join(root, relative);
    const fileStats = await stat(absolute);
    hash.update(relative);
    hash.update('\0');
    hash.update(String(fileStats.size));
    hash.update('\0');
    hash.update(await readFile(absolute));
    hash.update('\0');
  }
  return hash.digest('hex');
}
