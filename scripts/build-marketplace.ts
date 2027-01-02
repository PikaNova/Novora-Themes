import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildMarketplaceBundle } from '../src/services/marketplaceBuild.js';
const revision = process.env.GITHUB_SHA || process.argv[2];
const output = process.argv[3] || 'artifacts/marketplace-candidate.json';
const bundle = await buildMarketplaceBundle(
  process.cwd(),
  JSON.parse(await readFile('catalog/index.json', 'utf8')),
  revision || '',
  {
    writeOfficialAsset: async (name, bytes) => {
      const directory = path.join(path.dirname(output), 'official-packages');
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, name), bytes);
    },
  },
);
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(bundle));
console.log(
  `Prepared ${bundle.catalog.templates.reduce((sum, template) => sum + template.versions.length, 0)} packages at ${revision}`,
);
