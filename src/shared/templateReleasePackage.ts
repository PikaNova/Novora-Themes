import { createHash } from 'node:crypto';

export type ReleasePackageFile = { path: string; base64: string };
export type ReleaseDownload = { url: string; size: number; sha256: string };
export const MAX_RELEASE_BYTES = 72 * 1024 * 1024;
const pathPattern = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const extensions = new Set([
  'html',
  'css',
  'js',
  'mjs',
  'json',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'avif',
  'svg',
  'ico',
  'woff',
  'woff2',
  'ttf',
  'otf',
  'txt',
]);

export function releaseAssetUrl(repository: string, tag: string, name: string): string {
  if (
    !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    typeof tag !== 'string' ||
    !tag ||
    tag.length > 200 ||
    /[\s\x00-\x1f]/.test(tag) ||
    tag === 'latest' ||
    typeof name !== 'string' ||
    !/^[A-Za-z0-9_][A-Za-z0-9_.-]*\.novora-template\.json$/.test(name) ||
    name.length > 200
  ) {
    throw new Error('Use a fixed GitHub Release tag and a .novora-template.json attachment');
  }
  return `${repository}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;
}

export function validateReleaseDownload(value: unknown, repository: string): asserts value is ReleaseDownload {
  const download = value as ReleaseDownload;
  if (
    !download ||
    !Number.isSafeInteger(download.size) ||
    download.size <= 0 ||
    download.size > MAX_RELEASE_BYTES ||
    typeof download.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(download.sha256) ||
    typeof download.url !== 'string'
  )
    throw new Error('Invalid Release attachment size or SHA-256');
  const prefix = repository + '/releases/download/';
  if (!download.url.startsWith(prefix)) throw new Error('Release attachment must belong to the declared repository');
  const parts = download.url.slice(prefix.length).split('/');
  if (
    parts.length !== 2 ||
    releaseAssetUrl(repository, decodeURIComponent(parts[0]), decodeURIComponent(parts[1])) !== download.url
  )
    throw new Error('Invalid fixed Release attachment URL');
}

/** Hashes the exact directory-v1 bytes used by the school installer. */
export function hashReleaseFiles(files: readonly ReleasePackageFile[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const bytes = Buffer.from(file.base64, 'base64');
    hash.update(file.path).update('\0').update(String(bytes.length)).update('\0').update(bytes).update('\0');
  }
  return hash.digest('hex');
}

/** Data-only package: never extracts an archive or executes author scripts. */
export function parseReleasePackage(bytes: Uint8Array): { files: ReleasePackageFile[]; manifest: Record<string, any> } {
  if (bytes.byteLength > MAX_RELEASE_BYTES) throw new Error('Release attachment exceeds 72 MiB');
  const value = JSON.parse(Buffer.from(bytes).toString('utf8'));
  if (value?.packageVersion !== 1 || !Array.isArray(value.files) || !value.files.length || value.files.length > 256)
    throw new Error('Invalid template Release package');
  const paths = new Set<string>();
  let size = 0;
  for (const file of value.files) {
    if (
      !file ||
      typeof file.path !== 'string' ||
      file.path.length > 240 ||
      file.path.split('/').length > 8 ||
      !pathPattern.test(file.path) ||
      paths.has(file.path) ||
      !extensions.has(file.path.split('.').at(-1)?.toLowerCase() || '') ||
      typeof file.base64 !== 'string'
    )
      throw new Error('Invalid or duplicate template resource path');
    paths.add(file.path);
    const body = Buffer.from(file.base64, 'base64');
    size += body.length;
    if (body.toString('base64') !== file.base64 || body.length > 10 * 1024 * 1024 || size > 50 * 1024 * 1024)
      throw new Error('Invalid template resource size or encoding');
  }
  const manifestFile = value.files.find((file: ReleasePackageFile) => file.path === 'manifest.json');
  const manifest = JSON.parse(Buffer.from(manifestFile?.base64 || '', 'base64').toString('utf8'));
  if (
    !manifest ||
    manifest.manifestVersion !== 1 ||
    manifest.templateApiVersion !== 1 ||
    typeof manifest.id !== 'string' ||
    typeof manifest.version !== 'string' ||
    typeof manifest.entry !== 'string' ||
    !/\.html$/i.test(manifest.entry) ||
    !paths.has(manifest.entry) ||
    (manifest.previews !== undefined &&
      (!Array.isArray(manifest.previews) ||
        manifest.previews.some((p: unknown) => typeof p !== 'string' || !paths.has(p))))
  )
    throw new Error('Invalid package manifest or missing entry/preview');
  return { files: value.files, manifest };
}

/** Bounded download without server credentials; checks the exact published attachment. */
export async function downloadReleasePackage(
  download: ReleaseDownload,
  repository: string,
  fetcher: typeof fetch = fetch,
) {
  validateReleaseDownload(download, repository);
  const response = await fetcher(download.url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok || !response.body) throw new Error(`Release attachment download failed: ${response.status}`);
  if (Number(response.headers.get('content-length')) > download.size) {
    await response.body.cancel();
    throw new Error('Release attachment size mismatch');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > download.size) throw new Error('Release attachment size mismatch');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel();
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = Buffer.concat(chunks);
  if (size !== download.size || createHash('sha256').update(bytes).digest('hex') !== download.sha256)
    throw new Error('Release attachment size or SHA-256 mismatch');
  return { ...parseReleasePackage(bytes), bytes };
}
