// Explicit cross-project check; no production dependency on adjacent checkouts.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
const [authorRoot, hostRoot] = process.argv.slice(2);
if (!authorRoot || !hostRoot)
  throw new Error('Usage: node scripts/check-marketplace-delivery.mjs <author-root> <host-root> [--serve]');
const directory = await mkdtemp(path.join(tmpdir(), 'novora-market-delivery-'));
const load = (root, file) => import(pathToFileURL(path.resolve(root, file)).href);
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const candidate = path.join(directory, 'candidate.json'),
  published = path.join(directory, 'marketplace.json');
execFileSync(process.execPath, ['.tools/scripts/build-marketplace.js', revision, candidate], {
  stdio: 'inherit',
  env: { ...process.env, GITHUB_SHA: revision },
});
execFileSync(process.execPath, ['.tools/scripts/publish-marketplace.js', candidate, published], {
  stdio: 'inherit',
  env: {
    ...process.env,
    GITHUB_SHA: revision,
    MARKETPLACE_SIGNING_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  },
});
process.env.TEMPLATE_MARKETPLACE_REPOSITORY = 'PikaNova/Novora-Themes';
process.env.TEMPLATE_MARKETPLACE_DATA_ROOT = path.join(directory, 'store');
process.env.TEMPLATE_MARKETPLACE_PUBLIC_KEYS = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
process.env.PORT = process.argv.includes('--serve') ? '5191' : '0';
process.env.HOST = '127.0.0.1';
delete process.env.DATABASE_URL;
const snapshot = await load(authorRoot, 'server-dist/api/_marketplaceSnapshot.js');
const signedBundle = JSON.parse(await readFile(published, 'utf8'));
assert.equal(signedBundle.bundleVersion, 2);
assert.equal('packages' in signedBundle, false);
await snapshot.installMarketplaceSnapshot(signedBundle, async (url, init) => {
  assert.equal(new Headers(init?.headers).has('authorization'), false);
  const name = decodeURIComponent(new URL(url).pathname.split('/').at(-1));
  return new Response(await readFile(path.join(directory, 'official-packages', name)));
});
const { startServer } = await load(authorRoot, 'server-dist/server-runtime.js');
const { default: handler } = await load(authorRoot, 'server-dist/api/template-marketplace.js');
const server = startServer({
  name: 'marketplace-delivery-check',
  routes: { '/api/template-marketplace': handler },
  packageDir: snapshot.marketplacePackageRoot(),
});
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const remote = await load(hostRoot, '.test-check/src/templates/templateMarketplaceRemote.js');
  const host = await load(hostRoot, '.test-check/src/templates/templateHostCatalog.js');
  const market = await load(hostRoot, '.test-check/src/templates/templateMarketplace.js');
  const { createTemplateInstallationStore } = await load(
    hostRoot,
    '.test-check/src/templates/templateInstallations.js',
  );
  assert.deepEqual(
    await remote.refreshRemoteTemplateCatalog(base + '/api/template-marketplace', fetch, [
      process.env.TEMPLATE_MARKETPLACE_PUBLIC_KEYS,
    ]),
    {
      loaded: signedBundle.catalog.templates.reduce((sum, template) => sum + template.versions.length, 0),
      skipped: 0,
    },
  );
  const values = new Map(),
    cached = new Map();
  const options = {
    storage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    cache: {
      put: async (name, url, resource) => cached.set(name + url, resource),
      has: async (name, url) => cached.has(name + url),
      deleteCache: async () => {},
    },
  };
  const store = createTemplateInstallationStore(options);
  for (const entry of host.getTemplateCatalog().filter((entry) => entry.marketplaceSourceUrl)) {
    const pkg = await market.fetchOfficialTemplatePackage(entry);
    const record = await store.install(pkg);
    store.activate(record);
    assert.equal(store.active(entry.templateId).version, entry.version);
    assert.equal(createTemplateInstallationStore(options).active(entry.templateId).version, entry.version);
    console.log(
      `Installed and restored ${entry.templateId}@${entry.version}: ${record.resourcePaths.length} cached resources`,
    );
  }
  assert.equal((await (await fetch(base + '/api/template-marketplace')).json()).revision, revision);
  console.log('PASS: build → sign → persist → HTTP → host validate → integrity → install/activate/restore');
  if (process.argv.includes('--serve')) console.log(`PREVIEW ${base}/api/template-marketplace`);
  else {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
} catch (error) {
  await new Promise((resolve) => server.close(resolve));
  throw error;
}
