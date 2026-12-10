import {
  activateTemplateInstallation,
  createTemplateInstallationRecord,
  emptyTemplateInstallationIndex,
  getActiveTemplateInstallation,
  isTemplateInstallationIndex,
  rollbackTemplateInstallation,
  TEMPLATE_INSTALL_INDEX_KEY,
  validateTemplatePackage,
  type TemplateInstallationIndex,
  type TemplateInstallationRecord,
  type TemplatePackage,
  type TemplatePackageResource,
} from '../utils/templateInstallations.js';

export interface TemplateCacheAdapter {
  put(cacheName: string, url: string, resource: TemplatePackageResource): Promise<void>;
  has(cacheName: string, url: string): Promise<boolean>;
  deleteCache(cacheName: string): Promise<void>;
}

export interface TemplateInstallationStoreOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  cache?: TemplateCacheAdapter;
  now?: () => number;
  createInstallationId?: () => string;
}

function getStorage(storage?: Pick<Storage, 'getItem' | 'setItem'>): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  return storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage);
}

function randomInstallationId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `install-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function cacheUrl(record: Pick<TemplateInstallationRecord, 'templateId' | 'version' | 'installationId'>, path: string) {
  return `${TEMPLATE_INSTALL_PATH_PREFIX}${encodeURIComponent(record.templateId)}/${encodeURIComponent(record.version)}/${encodeURIComponent(record.installationId)}/${path}`;
}

export const TEMPLATE_INSTALL_PATH_PREFIX = '/__novora/templates/';

function readIndex(storage?: Pick<Storage, 'getItem' | 'setItem'>): TemplateInstallationIndex {
  const raw = getStorage(storage)?.getItem(TEMPLATE_INSTALL_INDEX_KEY);
  if (!raw) return emptyTemplateInstallationIndex();
  try {
    const parsed: unknown = JSON.parse(raw);
    return isTemplateInstallationIndex(parsed) ? parsed : emptyTemplateInstallationIndex();
  } catch {
    return emptyTemplateInstallationIndex();
  }
}

function writeIndex(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, index: TemplateInstallationIndex) {
  if (!storage) throw new Error('template_storage_unavailable');
  storage.setItem(TEMPLATE_INSTALL_INDEX_KEY, JSON.stringify(index));
}

export function createBrowserTemplateCache(): TemplateCacheAdapter {
  return {
    async put(cacheName, url, resource) {
      if (typeof caches === 'undefined') throw new Error('template_cache_unavailable');
      const cache = await caches.open(cacheName);
      const body = resource.body instanceof Response ? resource.body.clone() : resource.body;
      await cache.put(
        url,
        new Response(body as BodyInit, {
          headers: resource.contentType ? { 'content-type': resource.contentType } : undefined,
        }),
      );
    },
    async has(cacheName, url) {
      if (typeof caches === 'undefined') return false;
      return Boolean(await (await caches.open(cacheName)).match(url));
    },
    async deleteCache(cacheName) {
      if (typeof caches !== 'undefined') await caches.delete(cacheName);
    },
  };
}

export function createTemplateInstallationStore(options: TemplateInstallationStoreOptions = {}) {
  const storage = getStorage(options.storage);
  const cache = options.cache ?? createBrowserTemplateCache();
  const now = options.now ?? Date.now;
  const createInstallationId = options.createInstallationId ?? randomInstallationId;

  async function install(pkg: TemplatePackage): Promise<TemplateInstallationRecord> {
    const validated = validateTemplatePackage(pkg);
    const installationId = createInstallationId();
    const cacheName = `novora-template-${installationId}`;
    const record = createTemplateInstallationRecord({ installationId, pkg: validated, installedAt: now(), cacheName });
    try {
      for (const resource of pkg.resources) await cache.put(cacheName, cacheUrl(record, resource.path), resource);
      for (const path of validated.resourcePaths) {
        if (!(await cache.has(cacheName, cacheUrl(record, path)))) throw new Error('resource_not_cached');
      }
      const next = activateTemplateInstallation(readIndex(storage), record);
      writeIndex(storage, next);
      return { ...record, status: 'active' };
    } catch (error) {
      await cache.deleteCache(cacheName).catch(() => undefined);
      throw error;
    }
  }

  function list(): TemplateInstallationRecord[] {
    return readIndex(storage).installations;
  }

  function active(templateId: string) {
    return getActiveTemplateInstallation(readIndex(storage), templateId);
  }

  async function rollback(templateId: string): Promise<TemplateInstallationRecord> {
    const index = readIndex(storage);
    const next = rollbackTemplateInstallation(index, templateId);
    const selected = getActiveTemplateInstallation(next, templateId);
    if (!selected) throw new Error('no_rollback_version');
    if (!(await cache.has(selected.cacheName, cacheUrl(selected, selected.manifest.entry))))
      throw new Error('rollback_cache_missing');
    writeIndex(storage, next);
    return selected;
  }

  return { install, list, active, rollback, readIndex: () => readIndex(storage) };
}

export function templateEntryUrl(record: TemplateInstallationRecord): string {
  return cacheUrl(record, record.manifest.entry);
}
