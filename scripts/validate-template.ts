import path from 'node:path';
import { DEFAULT_NOVORA_VERSION, validateTemplateImport } from '../src/services/templateImport.js';
import { readTemplateImportPackage } from '../src/services/templateLocalPackage.js';

const directory = process.argv[2];
if (!directory) {
  console.error('Usage: npm run validate:template -- <path>');
  process.exit(2);
}

try {
  const result = validateTemplateImport(await readTemplateImportPackage(directory), {
    currentNovoraVersion: DEFAULT_NOVORA_VERSION,
  });
  if (!result.ok) {
    console.error(`Template validation failed: ${path.resolve(directory)}`);
    for (const item of result.errors) {
      console.error(`- ${item.code}${item.path ? ` (${item.path})` : ''}: ${item.message}`);
    }
    process.exit(1);
  }
  console.log(
    `Template valid: ${result.manifest.id}@${result.manifest.version} (${result.resourcePaths.length} files, ${result.totalBytes} bytes)`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
