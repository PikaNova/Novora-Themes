import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readTemplateImportPackage } from './templateLocalPackage.js';
import { validateTemplateImport } from './templateImport.js';
import { parseReleasePackage } from '../shared/templateReleasePackage.js';

export async function packageTemplateDirectory(directory: string): Promise<Buffer> {
  const pkg = await readTemplateImportPackage(directory);
  const checked = validateTemplateImport(pkg);
  if (!checked.ok) throw new Error(checked.errors.map((error) => error.message).join('; '));
  const files = await Promise.all(
    [...pkg.files]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map(async (file) => ({
        path: file.path,
        base64: (await readFile(path.join(directory, file.path))).toString('base64'),
      })),
  );
  const bytes = Buffer.from(JSON.stringify({ packageVersion: 1, files }));
  parseReleasePackage(bytes);
  return bytes;
}
