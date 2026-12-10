import assert from 'node:assert/strict';
import test from 'node:test';
import { TEMPLATE_API_VERSION, type TemplateManifest } from '../src/shared/templateContracts.js';
import {
  createTemplateInstallationStore,
  templateEntryUrl,
  type TemplateCacheAdapter,
} from '../src/services/templateInstallations.js';
import { TEMPLATE_INSTALL_INDEX_KEY } from '../src/utils/templateInstallations.js';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

class MemoryCache implements TemplateCacheAdapter {
  values = new Map<string, Set<string>>();
  fail = false;
  async put(cacheName: string, url: string) {
    if (this.fail) throw new Error('write_failed');
    const urls = this.values.get(cacheName) ?? new Set<string>();
    urls.add(url);
    this.values.set(cacheName, urls);
  }
  async has(cacheName: string, url: string) {
    return this.values.get(cacheName)?.has(url) ?? false;
  }
  async deleteCache(cacheName: string) {
    this.values.delete(cacheName);
  }
}

const manifest = (version: string): TemplateManifest => ({
  manifestVersion: 1,
  id: 'novora.phase-zero',
  name: 'Phase 0',
  version,
  templateApiVersion: TEMPLATE_API_VERSION,
  entry: 'index.html',
  theme: 'dark',
  license: 'MIT',
  mobileReady: true,
  supportsReducedMotion: true,
});

function pkg(version: string) {
  return { manifest: manifest(version), resources: [{ path: 'index.html', body: '<main>offline</main>' }] };
}

function setup() {
  const storage = new MemoryStorage();
  const cache = new MemoryCache();
  let sequence = 0;
  const store = createTemplateInstallationStore({
    storage,
    cache,
    now: () => ++sequence,
    createInstallationId: () => `installation-${++sequence}`,
  });
  return { storage, cache, store };
}

test('installs a fixed version and exposes its cached entry while offline', async () => {
  const { store } = setup();
  const installed = await store.install(pkg('1.0.0'));
  assert.equal(installed.status, 'active');
  assert.equal(store.active('novora.phase-zero')?.version, '1.0.0');
  assert.equal(templateEntryUrl(installed), '/__novora/templates/novora.phase-zero/1.0.0/installation-1/index.html');
});

test('invalid packages never replace the active version', async () => {
  const { store } = setup();
  await store.install(pkg('1.0.0'));
  await assert.rejects(
    () => store.install({ manifest: manifest('latest'), resources: [{ path: 'index.html', body: '' }] }),
    /invalid_manifest|version_must_be_fixed/,
  );
  await assert.rejects(() => store.install({ manifest: manifest('1.1.0'), resources: [] }), /missing_entry/);
  assert.equal(store.active('novora.phase-zero')?.version, '1.0.0');
});

test('a failed download leaves metadata and the active cache untouched', async () => {
  const { store, cache } = setup();
  await store.install(pkg('1.0.0'));
  cache.fail = true;
  await assert.rejects(() => store.install(pkg('1.1.0')), /write_failed/);
  assert.equal(store.active('novora.phase-zero')?.version, '1.0.0');
  assert.equal(store.list().length, 1);
});

test('keeps one rollback version and can activate it again offline', async () => {
  const { store, storage } = setup();
  const first = await store.install(pkg('1.0.0'));
  await store.install(pkg('1.1.0'));
  assert.equal(store.list().length, 2);
  const rolledBack = await store.rollback('novora.phase-zero');
  assert.equal(rolledBack.installationId, first.installationId);
  assert.equal(store.active('novora.phase-zero')?.version, '1.0.0');
  assert.ok(storage.getItem(TEMPLATE_INSTALL_INDEX_KEY));
});
