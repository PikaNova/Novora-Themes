import { readFile, writeFile } from 'node:fs/promises';
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { canonicalJson, signMarketplaceRelease } from '../src/shared/templateMarketplace.js';
import { hashBundleFiles, type MarketplaceBundle } from '../src/shared/marketplaceBundle.js';
const bundle: MarketplaceBundle = JSON.parse(
  await readFile(process.argv[2] || 'artifacts/marketplace-candidate.json', 'utf8'),
);
if (bundle.bundleVersion !== 1 || bundle.revision !== process.env.GITHUB_SHA)
  throw new Error('Candidate revision differs from publishing revision');
if (!process.env.MARKETPLACE_SIGNING_KEY) throw new Error('MARKETPLACE_SIGNING_KEY is required');
const key = createPrivateKey(process.env.MARKETPLACE_SIGNING_KEY);
for (const template of bundle.catalog.templates) {
  template.versions = template.versions.map((release) => {
    const pkg = bundle.packages.find((pkg) => pkg.templateId === template.id && pkg.version === release.version);
    if (!pkg || hashBundleFiles(pkg.files) !== release.artifact?.sha256)
      throw new Error('Candidate integrity mismatch');
    return signMarketplaceRelease(release, key);
  });
}
const unsigned = { ...bundle };
delete unsigned.signature;
bundle.signature = {
  algorithm: 'ed25519',
  publicKey: createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64'),
  value: sign(null, Buffer.from(canonicalJson(unsigned)), key).toString('base64'),
};
await writeFile(process.argv[3] || 'artifacts/marketplace.json', JSON.stringify(bundle));
console.log(`Signed marketplace ${bundle.revision}; private key was not written to disk`);
