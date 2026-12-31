import { lstat, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { TemplateImportFile, TemplateImportPackage } from './templateImport.js';

function toPackagePath(root: string, filePath: string): string {
  return path.relative(root, filePath).split(path.sep).join('/');
}

async function collectFiles(root: string, current: string, files: TemplateImportFile[]): Promise<void> {
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const filePath = path.join(current, entry.name);
    const packagePath = toPackagePath(root, filePath);
    if (entry.isDirectory()) {
      await collectFiles(root, filePath, files);
      continue;
    }
    if (entry.isSymbolicLink()) {
      files.push({ path: packagePath, size: 0, kind: 'symlink' });
      continue;
    }
    if (!entry.isFile()) {
      files.push({ path: packagePath, size: 0, kind: 'directory' });
      continue;
    }
    const fileStats = await stat(filePath);
    files.push({ path: packagePath, size: fileStats.size, kind: 'file' });
  }
}

/** Reads a local static template directory without executing any template code. */
export async function readTemplateImportPackage(directory: string): Promise<TemplateImportPackage> {
  const root = path.resolve(directory);
  const rootStats = await lstat(root);
  if (!rootStats.isDirectory()) throw new Error(`Template path is not a directory: ${directory}`);

  let manifest: unknown;
  try {
    manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Unable to read manifest.json: ${message}`);
  }

  const files: TemplateImportFile[] = [];
  await collectFiles(root, root, files);
  return { manifest, files };
}
