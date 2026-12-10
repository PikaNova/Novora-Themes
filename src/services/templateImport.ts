import { isTemplateManifest, type TemplateManifest } from '../shared/templateContracts.js';

/** Limits applied before a static template is made available to the installer. */
export const TEMPLATE_IMPORT_LIMITS = {
  maxPackageBytes: 50 * 1024 * 1024,
  maxFileBytes: 10 * 1024 * 1024,
  maxFiles: 256,
  maxPathLength: 240,
  maxPathDepth: 8,
} as const;

export const DEFAULT_NOVORA_VERSION = '2.8.5';

export type TemplateImportFile = {
  path: string;
  /** Uncompressed size. The importer never executes or parses file contents. */
  size: number;
  contentType?: string;
  /** Zip readers may mark links and directories explicitly; both are rejected. */
  kind?: 'file' | 'directory' | 'symlink';
};

export type TemplateImportPackage = {
  manifest: unknown;
  files: readonly TemplateImportFile[];
};

export type TemplateImportErrorCode =
  | 'invalid_manifest'
  | 'unsupported_manifest_version'
  | 'unsupported_template_api_version'
  | 'invalid_template_id'
  | 'invalid_template_version'
  | 'invalid_entry_path'
  | 'external_entry'
  | 'missing_entry'
  | 'invalid_resource_path'
  | 'duplicate_resource_path'
  | 'invalid_file_type'
  | 'unsupported_file_type'
  | 'invalid_file_size'
  | 'file_too_large'
  | 'package_too_large'
  | 'too_many_files'
  | 'missing_preview'
  | 'incompatible_novora_version';

export type TemplateImportError = {
  code: TemplateImportErrorCode;
  message: string;
  path?: string;
};

export type TemplateImportSuccess = {
  ok: true;
  manifest: TemplateManifest;
  resourcePaths: string[];
  totalBytes: number;
};

export type TemplateImportFailure = {
  ok: false;
  errors: TemplateImportError[];
};

export type TemplateImportResult = TemplateImportSuccess | TemplateImportFailure;

export type TemplateImportOptions = {
  currentNovoraVersion?: string;
  limits?: Partial<typeof TEMPLATE_IMPORT_LIMITS>;
};

const packagePathPattern = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const semanticVersionPattern = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const allowedExtensions = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.avif',
  '.svg',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.txt',
]);

function error(code: TemplateImportErrorCode, message: string, path?: string): TemplateImportError {
  return path ? { code, message, path } : { code, message };
}

function compareVersions(left: string, right: string): number {
  const a = semanticVersionPattern.exec(left);
  const b = semanticVersionPattern.exec(right);
  if (!a || !b) return 0;
  for (let index = 1; index <= 3; index += 1) {
    const difference = Number(a[index]) - Number(b[index]);
    if (difference !== 0) return difference;
  }
  if (!a[4] && !b[4]) return 0;
  if (!a[4]) return 1;
  if (!b[4]) return -1;
  return a[4].localeCompare(b[4]);
}

function isPackagePath(path: string, limits: typeof TEMPLATE_IMPORT_LIMITS): boolean {
  if (
    path.length === 0 ||
    path.length > limits.maxPathLength ||
    path.includes('\\') ||
    path.includes('%') ||
    /[\u0000-\u001f\u007f?#:]/u.test(path) ||
    path.startsWith('/') ||
    path.startsWith('//') ||
    !packagePathPattern.test(path)
  ) {
    return false;
  }
  const parts = path.split('/');
  return parts.length <= limits.maxPathDepth && !parts.some((part) => part === '.' || part === '..');
}

function extension(path: string): string {
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  const dot = lastSegment.lastIndexOf('.');
  return dot < 0 ? '' : lastSegment.slice(dot).toLowerCase();
}

function contentTypeMatches(path: string, contentType: string | undefined): boolean {
  if (!contentType) return true;
  const normalized = contentType.split(';', 1)[0].trim().toLowerCase();
  const expected: Record<string, string[]> = {
    '.html': ['text/html'],
    '.css': ['text/css'],
    '.js': ['text/javascript', 'application/javascript'],
    '.mjs': ['text/javascript', 'application/javascript'],
    '.json': ['application/json', 'text/json'],
    '.svg': ['image/svg+xml'],
    '.png': ['image/png'],
    '.jpg': ['image/jpeg'],
    '.jpeg': ['image/jpeg'],
    '.webp': ['image/webp'],
    '.gif': ['image/gif'],
    '.avif': ['image/avif'],
    '.ico': ['image/x-icon', 'image/vnd.microsoft.icon'],
    '.woff': ['font/woff'],
    '.woff2': ['font/woff2'],
    '.ttf': ['font/ttf'],
    '.otf': ['font/otf'],
    '.txt': ['text/plain'],
  };
  return expected[extension(path)]?.includes(normalized) ?? false;
}

/**
 * Validates a local static directory or an already-listed zip package.
 * This function only inspects metadata and never extracts, imports, or runs package code.
 */
export function validateTemplateImport(
  pkg: TemplateImportPackage,
  options: TemplateImportOptions = {},
): TemplateImportResult {
  const limits = { ...TEMPLATE_IMPORT_LIMITS, ...options.limits };
  const errors: TemplateImportError[] = [];

  if (!isTemplateManifest(pkg.manifest)) {
    errors.push(error('invalid_manifest', 'manifest.json does not satisfy the TemplateManifest contract'));
    return { ok: false, errors };
  }
  const manifest = pkg.manifest;
  if (manifest.manifestVersion !== 1)
    errors.push(error('unsupported_manifest_version', 'Unsupported manifest version'));
  if (!/^[a-z0-9][a-z0-9._-]{2,127}$/.test(manifest.id)) {
    errors.push(error('invalid_template_id', 'Template id is invalid'));
  }
  if (!semanticVersionPattern.test(manifest.version)) {
    errors.push(error('invalid_template_version', 'Template version must be semantic versioning'));
  }
  if (!isPackagePath(manifest.entry, limits) || !manifest.entry.toLowerCase().endsWith('.html')) {
    errors.push(error('invalid_entry_path', 'Entry must be a package-relative HTML file', manifest.entry));
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(manifest.entry)) {
    errors.push(error('external_entry', 'Entry must not be an external URL', manifest.entry));
  }
  if (manifest.minNovoraVersion && !semanticVersionPattern.test(manifest.minNovoraVersion)) {
    errors.push(error('incompatible_novora_version', 'Minimum Novora version is invalid'));
  } else if (
    manifest.minNovoraVersion &&
    options.currentNovoraVersion &&
    semanticVersionPattern.test(options.currentNovoraVersion) &&
    compareVersions(options.currentNovoraVersion, manifest.minNovoraVersion) < 0
  ) {
    errors.push(error('incompatible_novora_version', `Requires Novora ${manifest.minNovoraVersion} or newer`));
  }

  if (!Array.isArray(pkg.files)) {
    errors.push(error('invalid_manifest', 'Package file list is required'));
    return { ok: false, errors };
  }
  if (pkg.files.length > limits.maxFiles) errors.push(error('too_many_files', 'Package contains too many files'));

  const paths = new Set<string>();
  let totalBytes = 0;
  for (const file of pkg.files) {
    if (!file || typeof file.path !== 'string' || !isPackagePath(file.path, limits)) {
      errors.push(error('invalid_resource_path', 'Resource path must be package-relative', file?.path));
      continue;
    }
    if (paths.has(file.path)) {
      errors.push(error('duplicate_resource_path', 'Resource path is duplicated', file.path));
      continue;
    }
    paths.add(file.path);
    if (file.kind && file.kind !== 'file')
      errors.push(error('invalid_file_type', 'Directories and links are not allowed', file.path));
    const fileExtension = extension(file.path);
    if (!allowedExtensions.has(fileExtension)) {
      errors.push(
        error('unsupported_file_type', `Unsupported resource extension: ${fileExtension || '(none)'}`, file.path),
      );
    }
    if (!Number.isSafeInteger(file.size) || file.size < 0) {
      errors.push(error('invalid_file_size', 'Resource size must be a non-negative integer', file.path));
    } else {
      totalBytes += file.size;
      if (file.size > limits.maxFileBytes)
        errors.push(error('file_too_large', 'Resource exceeds the per-file size limit', file.path));
    }
    if (!contentTypeMatches(file.path, file.contentType)) {
      errors.push(error('invalid_file_type', 'Content type does not match the resource extension', file.path));
    }
  }
  if (totalBytes > limits.maxPackageBytes)
    errors.push(error('package_too_large', 'Package exceeds the total size limit'));
  if (manifest.entry && !paths.has(manifest.entry))
    errors.push(error('missing_entry', 'Manifest entry is not present in the package', manifest.entry));
  for (const preview of manifest.previews ?? []) {
    if (!paths.has(preview))
      errors.push(error('missing_preview', 'Manifest preview is not present in the package', preview));
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, manifest, resourcePaths: [...paths], totalBytes };
}

export const inspectTemplateImport = validateTemplateImport;
