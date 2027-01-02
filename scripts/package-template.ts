import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { packageTemplateDirectory } from '../src/services/templateReleasePackage.js';
const [directory, output] = process.argv.slice(2);
if (!directory || !output || !/\.novora-template\.json$/.test(output))
  throw new Error('Usage: npm run package:template -- <built-directory> <output.novora-template.json>');
const bytes = await packageTemplateDirectory(directory);
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, bytes);
console.log(
  JSON.stringify(
    { name: path.basename(output), size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') },
    null,
    2,
  ),
);
