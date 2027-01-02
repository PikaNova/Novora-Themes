import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { buildMarketplaceBundle } from '../src/services/marketplaceBuild.js';
const revision = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const catalog = JSON.parse(await readFile(process.argv[2] || 'catalog/index.json', 'utf8'));
const bundle = await buildMarketplaceBundle(process.cwd(), catalog, revision);
console.log(
  `Marketplace catalog valid: ${bundle.catalog.templates.length} templates, ${bundle.catalog.templates.reduce((sum, template) => sum + template.versions.length, 0)} releases`,
);
