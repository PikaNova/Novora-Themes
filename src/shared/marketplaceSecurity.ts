/** Signed release safety statements, independent of catalog visibility and package delivery. */
export interface MarketplaceSecurityUpdate {
  schemaVersion: 1;
  templateId: string;
  version: string;
  sourceRepository: string;
  artifactSha256: string;
  /** Strictly increasing for this exact release identity, including restorations. */
  sequence: number;
  status: 'revoked' | 'restored';
  issuedAt: string;
  reason: string;
  signature?: { algorithm: 'ed25519'; publicKey: string; value: string };
}

export function securityUpdateIdentity(
  update: Pick<MarketplaceSecurityUpdate, 'templateId' | 'version' | 'sourceRepository' | 'artifactSha256'>,
): string {
  return JSON.stringify([update.templateId, update.version, update.sourceRepository, update.artifactSha256]);
}

export function isMarketplaceSecurityUpdate(value: unknown): value is MarketplaceSecurityUpdate {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as MarketplaceSecurityUpdate;
  const fields = [
    'schemaVersion',
    'templateId',
    'version',
    'sourceRepository',
    'artifactSha256',
    'sequence',
    'status',
    'issuedAt',
    'reason',
    'signature',
  ];
  return (
    Object.keys(item).every((key) => fields.includes(key)) &&
    item.schemaVersion === 1 &&
    typeof item.templateId === 'string' &&
    /^[a-z0-9][a-z0-9._-]{2,127}$/.test(item.templateId) &&
    typeof item.version === 'string' &&
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(item.version) &&
    typeof item.sourceRepository === 'string' &&
    /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(item.sourceRepository) &&
    typeof item.artifactSha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(item.artifactSha256) &&
    Number.isSafeInteger(item.sequence) &&
    item.sequence > 0 &&
    (item.status === 'revoked' || item.status === 'restored') &&
    typeof item.issuedAt === 'string' &&
    Number.isFinite(Date.parse(item.issuedAt)) &&
    typeof item.reason === 'string' &&
    item.reason.trim().length > 0 &&
    item.reason.length <= 1000
  );
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
    .join(',')}}`;
}

export function securityUpdateSigningPayload(update: MarketplaceSecurityUpdate): string {
  const { signature: _signature, ...unsigned } = update;
  return canonical({ purpose: 'novora.marketplace.release-safety.v1', ...unsigned });
}
