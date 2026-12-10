import { isTemplateManifest, type TemplateManifest } from '../shared/templateContracts.js';

export const TEMPLATE_INSTALL_INDEX_VERSION = 1 as const;
export const TEMPLATE_INSTALL_INDEX_KEY = 'novora.template-installations.v1';

export type TemplateInstallationStatus = 'active' | 'rollback' | 'staged' | 'failed';

export interface TemplateInstallationRecord {
  installationId: string;
  templateId: string;
  version: string;
  manifest: TemplateManifest;
  status: TemplateInstallationStatus;
  installedAt: number;
  resourcePaths: string[];
  cacheName: string;
}

export interface TemplateInstallationIndex {
  version: typeof TEMPLATE_INSTALL_INDEX_VERSION;
  installations: TemplateInstallationRecord[];
  activeByTemplate: Record<string, string>;
}

export interface TemplatePackageResource {
  path: string;
  body: string | Blob | ArrayBuffer | ArrayBufferView | Response;
  contentType?: string;
}

export interface TemplatePackage {
  manifest: unknown;
  resources: readonly TemplatePackageResource[];
}

export interface TemplatePackageValidation {
  manifest: TemplateManifest;
  resourcePaths: string[];
}

const pathPattern = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const versionPattern = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/;

function isValidPath(value: string): boolean {
  return pathPattern.test(value) && !value.split('/').some((part) => part === '.' || part === '..');
}

function isFixedVersion(value: string): boolean {
  return value !== 'latest' && versionPattern.test(value);
}

export function validateTemplatePackage(pkg: TemplatePackage): TemplatePackageValidation {
  if (!isTemplateManifest(pkg.manifest)) throw new Error('invalid_manifest');
  const manifest = pkg.manifest;
  if (!isFixedVersion(manifest.version)) throw new Error('version_must_be_fixed');
  const resources = new Map<string, TemplatePackageResource>();
  for (const resource of pkg.resources) {
    if (!isValidPath(resource.path) || resources.has(resource.path)) throw new Error('invalid_resource_path');
    resources.set(resource.path, resource);
  }
  if (!resources.has(manifest.entry)) throw new Error('missing_entry');
  for (const preview of manifest.previews ?? []) {
    if (!resources.has(preview)) throw new Error('missing_preview');
  }
  return { manifest, resourcePaths: [...resources.keys()] };
}

export function emptyTemplateInstallationIndex(): TemplateInstallationIndex {
  return { version: TEMPLATE_INSTALL_INDEX_VERSION, installations: [], activeByTemplate: {} };
}

export function isTemplateInstallationIndex(value: unknown): value is TemplateInstallationIndex {
  if (!value || typeof value !== 'object') return false;
  const index = value as Partial<TemplateInstallationIndex>;
  return (
    index.version === TEMPLATE_INSTALL_INDEX_VERSION && Array.isArray(index.installations) && !!index.activeByTemplate
  );
}

export function createTemplateInstallationRecord({
  installationId,
  pkg,
  installedAt,
  cacheName,
}: {
  installationId: string;
  pkg: TemplatePackageValidation;
  installedAt: number;
  cacheName: string;
}): TemplateInstallationRecord {
  return {
    installationId,
    templateId: pkg.manifest.id,
    version: pkg.manifest.version,
    manifest: pkg.manifest,
    status: 'staged',
    installedAt,
    resourcePaths: pkg.resourcePaths,
    cacheName,
  };
}

/** Creates the next index only after all package resources have been verified. */
export function activateTemplateInstallation(
  index: TemplateInstallationIndex,
  staged: TemplateInstallationRecord,
): TemplateInstallationIndex {
  if (staged.status !== 'staged') throw new Error('installation_not_staged');
  const previous = index.activeByTemplate[staged.templateId];
  const installations = index.installations
    .filter((record) => record.installationId !== staged.installationId)
    .map((record) => (record.installationId === previous ? { ...record, status: 'rollback' as const } : record))
    .filter(
      (record) =>
        record.templateId !== staged.templateId || record.status !== 'rollback' || record.installationId === previous,
    );
  const next: TemplateInstallationRecord = { ...staged, status: 'active' };
  const sameTemplate = [next, ...installations.filter((record) => record.templateId === staged.templateId)];
  const retained = sameTemplate.slice(0, 2);
  return {
    version: TEMPLATE_INSTALL_INDEX_VERSION,
    installations: [...retained, ...installations.filter((record) => record.templateId !== staged.templateId)],
    activeByTemplate: { ...index.activeByTemplate, [staged.templateId]: staged.installationId },
  };
}

export function rollbackTemplateInstallation(
  index: TemplateInstallationIndex,
  templateId: string,
): TemplateInstallationIndex {
  const currentId = index.activeByTemplate[templateId];
  const candidates = index.installations
    .filter((record) => record.templateId === templateId && record.installationId !== currentId)
    .sort((a, b) => b.installedAt - a.installedAt);
  const previous = candidates[0];
  if (!previous) throw new Error('no_rollback_version');
  return {
    version: TEMPLATE_INSTALL_INDEX_VERSION,
    installations: index.installations.map((record) => {
      if (record.templateId !== templateId) return record;
      if (record.installationId === previous.installationId) return { ...record, status: 'active' as const };
      if (record.installationId === currentId) return { ...record, status: 'rollback' as const };
      return record;
    }),
    activeByTemplate: { ...index.activeByTemplate, [templateId]: previous.installationId },
  };
}

export function getActiveTemplateInstallation(index: TemplateInstallationIndex, templateId: string) {
  const id = index.activeByTemplate[templateId];
  return index.installations.find((record) => record.installationId === id && record.status === 'active');
}
