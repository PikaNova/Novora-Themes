import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPrivateKey } from 'node:crypto';
import {
  hashTemplateDirectory,
  signMarketplaceRelease,
  validateMarketplaceCatalog,
  type MarketplaceRelease,
} from '../src/shared/templateMarketplace.js';

function usage(): never {
  console.error(
    'Usage: npm run marketplace:sign -- <catalog> <template-id> <version> --private-key <pem-file> --output <release-file> [--base-url <object-storage-url>]',
  );
  process.exit(2);
}

const args = process.argv.slice(2);
const catalogPath = args[0];
const templateId = args[1];
const version = args[2];
const privateKeyIndex = args.indexOf('--private-key');
const outputIndex = args.indexOf('--output');
const baseUrlIndex = args.indexOf('--base-url');
const packageRootIndex = args.indexOf('--package-root');
if (
  !catalogPath ||
  !templateId ||
  !version ||
  privateKeyIndex < 0 ||
  outputIndex < 0 ||
  !args[privateKeyIndex + 1] ||
  !args[outputIndex + 1]
)
  usage();

const root = process.cwd();
const catalog = JSON.parse(await readFile(path.resolve(catalogPath), 'utf8')) as unknown;
const validation = validateMarketplaceCatalog(catalog);
if (!validation.ok) throw new Error(validation.errors.join('; '));
const template = validation.catalog.templates.find((item) => item.id === templateId);
const release = template?.versions.find((item) => item.version === version);
if (!release) throw new Error(`Release not found: ${templateId}@${version}`);
if (release.status !== 'approved' && release.status !== 'submitted') {
  throw new Error(`Only submitted or approved releases can be signed: ${release.status}`);
}

const manifestPath = path.resolve(root, release.manifestPath);
const templateRoot = path.dirname(manifestPath);
const artifactPath = path.relative(root, templateRoot).split(path.sep).join('/');
const objectStorageBaseUrl = baseUrlIndex >= 0 ? args[baseUrlIndex + 1] : undefined;
const packageRoot = packageRootIndex >= 0 ? args[packageRootIndex + 1] : undefined;
if (objectStorageBaseUrl && !/^https:\/\/[^\s]+$/.test(objectStorageBaseUrl)) {
  throw new Error('--base-url must be an HTTPS object storage URL');
}
if (packageRootIndex >= 0 && !packageRoot) throw new Error('--package-root requires a directory');
if (packageRoot && !objectStorageBaseUrl) throw new Error('--package-root requires --base-url');
if (packageRoot) {
  const target = path.resolve(packageRoot, templateId, version);
  try {
    await stat(target);
    throw new Error(`Package target already exists and is immutable: ${target}`);
  } catch (error: any) {
    if (error?.code !== 'ENOENT') throw error;
  }
  await mkdir(path.dirname(target), { recursive: true });
  await cp(templateRoot, target, { recursive: true, errorOnExist: true });
}
const unsignedRelease: MarketplaceRelease = {
  ...release,
  status: 'approved',
  manifestPath: objectStorageBaseUrl ? 'manifest.json' : release.manifestPath,
  artifact: {
    format: 'directory-v1',
    ...(objectStorageBaseUrl ? { baseUrl: objectStorageBaseUrl } : { path: artifactPath }),
    sha256: await hashTemplateDirectory(templateRoot),
  },
};
const privateKey = createPrivateKey(await readFile(path.resolve(args[privateKeyIndex + 1]), 'utf8'));
const signedRelease = signMarketplaceRelease(unsignedRelease, privateKey);
await writeFile(path.resolve(args[outputIndex + 1]), `${JSON.stringify(signedRelease, null, 2)}\n`, 'utf8');
console.log(`Signed marketplace release: ${templateId}@${version}`);
