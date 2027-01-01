import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const idPattern = /^[a-z0-9][a-z0-9._-]{2,127}$/;
const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const projectRoot =
  path.basename(path.dirname(import.meta.dirname)) === '.tools'
    ? path.resolve(import.meta.dirname, '../..')
    : path.resolve(import.meta.dirname, '..');
const sourceTemplate = path.join(projectRoot, 'public', 'templates', 'phase-zero', '1.0.2');

function usage(): never {
  console.error('Usage: npm run create-template -- <id> [version]');
  process.exit(2);
}

function displayName(id: string): string {
  return id
    .split(/[._-]+/u)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const [, , id, version = '1.0.0'] = process.argv;
if (!id || !idPattern.test(id)) {
  console.error('Template id must match [a-z0-9][a-z0-9._-]{2,127}.');
  usage();
}
if (!versionPattern.test(version)) {
  console.error('Template version must use semantic versioning, for example 1.0.0.');
  usage();
}

const target = path.join(projectRoot, 'public', 'templates', id, version);
try {
  await access(target);
  console.error(`Template directory already exists: ${path.relative(projectRoot, target)}`);
  process.exit(1);
} catch {
  // The target is expected to be absent before scaffolding.
}

await mkdir(path.dirname(target), { recursive: true });
await cp(sourceTemplate, target, { recursive: true });
const manifestPath = path.join(target, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as Record<string, unknown>;
manifest.id = id;
manifest.name = displayName(id);
manifest.version = version;
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(`Created ${path.relative(projectRoot, target)}`);
console.log('Next: npm run validate:template -- ' + path.relative(projectRoot, target));
