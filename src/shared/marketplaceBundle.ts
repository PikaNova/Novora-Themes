import { createHash } from 'node:crypto';
import type { MarketplaceCatalog } from './templateMarketplace.js';

export interface MarketplaceBundle {
  bundleVersion: 1;
  revision: string;
  createdAt: string;
  catalog: MarketplaceCatalog;
  packages: Array<{ templateId: string; version: string; files: Array<{ path: string; base64: string }> }>;
  signature?: { algorithm: 'ed25519'; publicKey: string; value: string };
}

/** Same directory-v1 format used by the school installer; includes paths and sizes. */
export function hashBundleFiles(files: Array<{ path: string; base64: string }>): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const data = Buffer.from(file.base64, 'base64');
    hash.update(file.path);
    hash.update('\0');
    hash.update(String(data.length));
    hash.update('\0');
    hash.update(data);
    hash.update('\0');
  }
  return hash.digest('hex');
}
