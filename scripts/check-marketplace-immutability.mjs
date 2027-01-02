import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const base = process.env.MARKETPLACE_BASE_SHA;
if (!base || /^0+$/.test(base)) {
  console.log('No previous revision to compare');
  process.exit(0);
}
if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Invalid base SHA');
let previous;
try {
  previous = JSON.parse(execFileSync('git', ['show', `${base}:catalog/index.json`], { encoding: 'utf8' }));
} catch {
  throw new Error('Cannot read previous catalog; fetch the base commit before publishing');
}
const current = JSON.parse(readFileSync('catalog/index.json', 'utf8'));
for (const template of previous.templates)
  for (const release of template.versions) {
    const next = current.templates
      .find((item) => item.id === template.id)
      ?.versions.find((item) => item.version === release.version);
    if (!next)
      throw new Error(
        `${template.id}@${release.version}: keep the record and mark it unpublished/revoked instead of deleting history`,
      );
    for (const key of ['sourceRepository', 'sourceRef', 'manifestPath', 'templateApiVersion'])
      if (next[key] !== release[key])
        throw new Error(`${template.id}@${release.version}: immutable ${key}; use a new version`);
    if (['tag', 'name', 'size', 'sha256'].some((key) => next.releaseAsset?.[key] !== release.releaseAsset?.[key]))
      throw new Error(`${template.id}@${release.version}: immutable Release attachment; use a new version`);
    if (!release.releaseAsset && release.sourceRepository === 'https://github.com/PikaNova/Novora-Themes') {
      const directory = path.posix.dirname(release.manifestPath);
      const changes = execFileSync('git', ['diff', '--name-only', base, 'HEAD', '--', directory], {
        encoding: 'utf8',
      }).trim();
      if (changes) throw new Error(`${template.id}@${release.version}: package content was changed; use a new version`);
    }
  }
console.log('Existing template identities and package contents are unchanged');
