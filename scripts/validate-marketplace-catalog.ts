import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  hashTemplateDirectory,
  validateMarketplaceCatalog,
  verifyMarketplaceReleaseSignature,
} from '../src/shared/templateMarketplace.js';
import { isTemplateManifest, type TemplateManifest } from '../src/shared/templateContracts.js';

const root = process.cwd();
const catalogPath = path.resolve(process.argv[2] ?? 'catalog/index.json');

function fail(message: string): never {
  console.error(`Marketplace catalog validation failed: ${message}`);
  process.exit(1);
}

const catalogValue = JSON.parse(await readFile(catalogPath, 'utf8')) as unknown;
const validation = validateMarketplaceCatalog(catalogValue);
if (!validation.ok) {
  for (const error of validation.errors) console.error(`- ${error}`);
  fail(catalogPath);
}

for (const template of validation.catalog.templates) {
  for (const release of template.versions) {
    const manifestPath = path.resolve(root, release.manifestPath);
    if (!manifestPath.startsWith(`${root}${path.sep}`))
      fail(`${template.id}@${release.version}: manifest path escapes repository`);
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as unknown;
    if (!isTemplateManifest(manifest)) fail(`${template.id}@${release.version}: manifest is invalid`);
    if (manifest.id !== template.id) fail(`${template.id}@${release.version}: catalog id does not match manifest id`);
    if (manifest.version !== release.version)
      fail(`${template.id}@${release.version}: catalog version does not match manifest version`);
    if (manifest.templateApiVersion !== release.templateApiVersion) {
      fail(`${template.id}@${release.version}: catalog API version does not match manifest`);
    }
    if (manifest.license !== template.license)
      fail(`${template.id}@${release.version}: catalog license does not match manifest`);

    if (release.status === 'published') {
      if (!release.artifact || !release.signature)
        fail(`${template.id}@${release.version}: published release is incomplete`);
      const templateRoot = path.dirname(manifestPath);
      const digest = await hashTemplateDirectory(templateRoot);
      if (release.artifact.path !== path.relative(root, templateRoot).split(path.sep).join('/')) {
        fail(`${template.id}@${release.version}: artifact path does not match manifest directory`);
      }
      if (digest !== release.artifact.sha256)
        fail(`${template.id}@${release.version}: artifact digest does not match package`);
      if (!verifyMarketplaceReleaseSignature(release)) fail(`${template.id}@${release.version}: signature is invalid`);
    }
  }
}

console.log(
  `Marketplace catalog valid: ${validation.catalog.templates.length} templates, ${validation.catalog.templates.reduce((count, template) => count + template.versions.length, 0)} releases`,
);
