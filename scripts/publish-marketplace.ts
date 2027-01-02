import { isMarketplaceSecurityUpdate, securityUpdateSigningPayload } from '../src/shared/marketplaceSecurity.js';
import { readFile, writeFile } from 'node:fs/promises';
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { canonicalJson, signMarketplaceRelease } from '../src/shared/templateMarketplace.js';
import { validateRuntimePreviews, type MarketplaceBundle } from '../src/shared/marketplaceBundle.js';
const bundle: MarketplaceBundle = JSON.parse(
  await readFile(process.argv[2] || 'artifacts/marketplace-verified.json', 'utf8'),
);
if (bundle.bundleVersion !== 2 || 'packages' in bundle || bundle.revision !== process.env.GITHUB_SHA)
  throw new Error('Candidate revision differs from publishing revision');
validateRuntimePreviews(bundle);
if (Buffer.byteLength(JSON.stringify(bundle)) > 100 * 1024 * 1024) throw new Error('Snapshot exceeds 100 MiB');
if (!process.env.MARKETPLACE_SIGNING_KEY) throw new Error('MARKETPLACE_SIGNING_KEY is required');
const key = createPrivateKey(process.env.MARKETPLACE_SIGNING_KEY);
for (const template of bundle.catalog.templates) {
  template.versions = template.versions.map((release) => {
    if (release.releaseAsset || !release.artifact?.download || !release.artifact.files?.length)
      throw new Error('Candidate is missing verified Release metadata');
    return signMarketplaceRelease(release, key);
  });
}
if (bundle.catalog.securityUpdates) {
  bundle.catalog.securityUpdates = bundle.catalog.securityUpdates.map((update) => {
    if (!isMarketplaceSecurityUpdate(update)) throw new Error('Invalid release safety statement');
    return {
      ...update,
      signature: {
        algorithm: 'ed25519' as const,
        publicKey: createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64'),
        value: sign(null, Buffer.from(securityUpdateSigningPayload(update)), key).toString('base64'),
      },
    };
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
