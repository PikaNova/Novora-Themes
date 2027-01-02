let config;
let catalog;
let items = [];
let filter = 'all';
const $ = (selector) => document.querySelector(selector);
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const official = (template) => template.publisher.id === 'pikanova';
const hrefFor = (id, version) => '#template=' + encodeURIComponent(id) + '&version=' + encodeURIComponent(version);
function safeUrl(value, base) {
  try {
    const url = new URL(value, base);
    return ['https:', 'http:'].includes(url.protocol) && (url.protocol === 'https:' || url.origin === location.origin)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
const sceneLabels = { before: '候考', live: '考试中', ended: '已结束' };
function runtimeShots(item) {
  const p = item.release.artifact?.preview;
  if (
    !p ||
    p.source !== 'runtime-v1' ||
    p.width !== 1920 ||
    p.height !== 1080 ||
    p.packageSha256 !== item.release.artifact?.sha256
  )
    return null;
  const result = {};
  for (const scene of Object.keys(sceneLabels)) {
    const value = p.images?.[scene];
    if (typeof value !== 'string') return null;
    const url = safeUrl(value, config.catalogUrl);
    if (!url) return null;
    const parsed = new URL(url),
      parts = parsed.pathname.split('/');
    if (
      parsed.origin !== new URL(config.catalogUrl).origin ||
      parts.length !== 6 ||
      parts[1] !== 'template-previews' ||
      !/^[a-f0-9]{40}$/.test(parts[2]) ||
      parts[3] !== item.template.id ||
      parts[4] !== item.release.version ||
      parts[5] !== scene + '.png' ||
      parsed.search ||
      parsed.hash
    )
      return null;
    result[scene] = url;
  }
  return result;
}
function runtimeGallery(parent, item) {
  const shots = runtimeShots(item);
  if (!shots) return false;
  const controls = node('div', undefined, 'filters preview-scenes');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', '预览场景');
  const image = node('img', undefined, 'detail-shot');
  image.width = 1920;
  image.height = 1080;
  const failure = node('p', '运行预览图加载失败，请稍后重试。', 'status');
  failure.hidden = true;
  const select = (scene) => {
    image.hidden = false;
    failure.hidden = true;
    image.src = shots[scene];
    image.alt = item.template.name + ' · ' + sceneLabels[scene] + '运行截图';
    for (const button of controls.children) button.setAttribute('aria-pressed', String(button.dataset.scene === scene));
  };
  for (const [scene, label] of Object.entries(sceneLabels)) {
    const button = node('button', label);
    button.type = 'button';
    button.dataset.scene = scene;
    button.onclick = () => select(scene);
    controls.append(button);
  }
  image.onerror = () => {
    image.hidden = true;
    failure.hidden = false;
  };
  select('live');
  parent.append(
    controls,
    image,
    failure,
    node('p', '自动运行截图 · 1920 × 1080 · v' + item.release.version, 'detail-copy'),
  );
  return true;
}
function screenshot(item) {
  const generated = runtimeShots(item);
  if (generated) return generated.live;
  const preview = item.manifest?.previews?.[0];
  if (preview) {
    const url = safeUrl(preview, item.baseUrl);
    if (url && url.startsWith(item.baseUrl)) return url;
  }
  const images = {
    'novora.phase-zero': 'phase-zero',
    'novora.classroom-light': 'classroom-light',
    'novora.information-dense': 'information-dense',
  };
  return images[item.template.id] ? `./assets/${images[item.template.id]}.png` : null;
}
function attachImage(parent, item, className) {
  const src = screenshot(item);
  if (!src) {
    parent.append(node('div', '作者尚未提供预览图', 'status'));
    return;
  }
  const image = node('img', undefined, className);
  image.src = src;
  image.alt = `${item.template.name}效果截图`;
  parent.append(image);
}
function renderCards() {
  const query = $('#search').value.trim().toLocaleLowerCase();
  const matches = items.filter(
    (item) =>
      (filter === 'all' || official(item.template) === (filter === 'official')) &&
      [item.template.name, item.template.description, item.template.publisher.name]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
  );
  $('#templates').replaceChildren();
  $('#count').textContent =
    `${matches.length} 个模板` + (catalog?.revision ? ` · 目录 ${catalog.revision.slice(0, 7)}` : '');
  for (const item of matches) {
    const card = $('#card-template').content.cloneNode(true);
    card.querySelector('a').href = hrefFor(item.template.id, item.release.version);
    const image = card.querySelector('img');
    const src = screenshot(item);
    if (src) {
      image.src = src;
      image.alt = `${item.template.name}效果截图`;
      image.addEventListener('error', () => {
        image.hidden = true;
        image.nextElementSibling.hidden = false;
      });
    } else {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    }
    card.querySelector('h2').textContent = item.template.name;
    card.querySelector('.card-category').textContent = official(item.template) ? '官方模板' : '社区模板';
    card.querySelector('.card-version').textContent = 'v' + item.release.version;
    card.querySelector('.card-description').textContent =
      item.template.description || '查看模板效果、兼容版本与安装说明。';
    card.querySelector('.card-author').textContent = `BY ${item.template.publisher.name}  /  ${item.template.license}`;
    $('#templates').append(card);
  }
  if (!matches.length)
    $('#templates').append(
      node('p', items.length ? '没有匹配的模板，试试其他关键词。' : '目录已连接，暂时还没有正式发布的模板。', 'status'),
    );
}
function link(text, href, className) {
  const a = node('a', text, className);
  a.href = href;
  if (/^https?:/.test(href)) {
    a.target = '_blank';
    a.rel = 'noreferrer';
  }
  return a;
}
function renderDetail(id, version) {
  const container = $('#detail-view');
  container.replaceChildren();
  container.append(link('← 探索模板', '#', 'back'));
  const template = catalog.templates.find((template) => template.id === id);
  const release = template?.versions.find((release) => release.version === version && release.status === 'published');
  if (!release) {
    container.append(node('h1', '这个版本尚未发布，或已下架。', 'page-title'));
    return;
  }
  const item = items.find((item) => item.template.id === id);
  const baseUrl = safeUrl(release.artifact?.baseUrl, config.catalogUrl);
  container.append(
    node('p', official(template) ? 'OFFICIAL COLLECTION / 官方模板' : 'COMMUNITY COLLECTION / 社区模板', 'eyebrow'),
    node('h1', template.name, 'page-title'),
    node('p', template.description || `由 ${template.publisher.name} 创作的 Novora 看板模板。`, 'lede'),
  );
  const grid = node('div', undefined, 'detail-grid');
  const main = node('div');
  const info = node('aside', undefined, 'detail-info');
  if (!runtimeGallery(main, { template, release })) {
    if (item && release.version === item.release.version) attachImage(main, item, 'detail-shot');
    else main.append(node('p', '这个版本暂未提供预览图。', 'status'));
  }
  if (release.notes) main.append(node('h2', '版本说明'), node('p', release.notes, 'detail-copy'));
  main.append(node('p', '截图用于展示布局；实际考试内容、时间、品牌和控制功能由 Novora 宿主提供。', 'detail-copy'));
  info.append(node('h2', '模板信息'));
  const dl = node('dl');
  function field(label, value) {
    const row = node('div');
    row.append(node('dt', label));
    const dd = node('dd');
    if (typeof value === 'string') dd.textContent = value;
    else dd.append(value);
    row.append(dd);
    dl.append(row);
  }
  const select = node('select');
  select.setAttribute('aria-label', '查看模板版本');
  for (const r of [...template.versions]
    .filter((r) => r.status === 'published')
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))) {
    const option = node('option', 'v' + r.version);
    option.value = r.version;
    option.selected = r.version === release.version;
    select.append(option);
  }
  select.onchange = () => {
    location.hash = hrefFor(template.id, select.value);
  };
  field('版本', select);
  field('作者', template.publisher.name);
  field('许可证', template.license);
  field('模板 API', String(release.templateApiVersion));
  field(
    '兼容性',
    item?.manifest?.minNovoraVersion && item.release.version === release.version
      ? 'Novora ≥ ' + item.manifest.minNovoraVersion
      : '请在 Novora 内检查兼容性',
  );
  field('固定提交', release.sourceRef);
  const source = safeUrl(release.sourceRepository);
  if (source) field('源码', link('查看作者仓库 ↗', source));
  info.append(dl);
  const install = node('div', undefined, 'install-guide');
  install.append(node('h3', '在 Novora 中安装'));
  const steps = node('ol');
  for (const text of [
    '打开系统设置 → 模板市场。',
    `刷新目录，找到「${template.name}」的 ${release.version} 版本。`,
    '检查兼容性、预览效果，再安装并启用。',
  ])
    steps.append(node('li', text));
  install.append(steps);
  info.append(install);
  grid.append(main, info);
  container.append(grid);
  document.title = `${template.name} · Novora 模板市场`;
}
function route() {
  const hash = location.hash.slice(1);
  const params = new URLSearchParams(hash);
  const isDetail = params.has('template');
  const guide = hash === 'contribute';
  $('#catalog-view').hidden = isDetail || guide;
  $('#detail-view').hidden = !isDetail;
  $('#contribute-view').hidden = !guide;
  document.title = guide ? '开发与投稿 · Novora 模板市场' : '模板市场 · Novora';
  if (isDetail) {
    if (catalog) renderDetail(params.get('template'), params.get('version'));
    else {
      $('#detail-view').replaceChildren(link('← 探索模板', '#', 'back'), node('p', '正在读取模板信息…', 'status'));
    }
  }
}
async function load() {
  $('#catalog-status').replaceChildren();
  $('#count').textContent = '正在读取已发布目录…';
  try {
    const configResponse = await fetch('./config.json', { cache: 'no-store' });
    if (!configResponse.ok) throw new Error('网站配置不可用');
    config = await configResponse.json();
    config.catalogUrl = new URL(config.catalogUrl, location.href).href;
    const response = await fetch(config.catalogUrl, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`目录服务返回 ${response.status}`);
    const payload = await response.json();
    catalog = payload.catalog ?? payload;
    if (catalog.marketplaceVersion !== 1 || !Array.isArray(catalog.templates)) throw new Error('目录格式不受支持');
    items = await Promise.all(
      catalog.templates.map(async (template) => {
        const release = [...template.versions]
          .filter((release) => release.status === 'published')
          .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
        if (!release) return null;
        const baseUrl = safeUrl(release.artifact?.baseUrl, config.catalogUrl);
        if (!baseUrl) return null;
        let manifest = null;
        try {
          const response = await fetch(new URL(release.manifestPath, baseUrl), { signal: AbortSignal.timeout(8000) });
          if (response.ok) manifest = await response.json();
        } catch {}
        return { template, release, baseUrl, manifest };
      }),
    );
    items = items.filter(Boolean);
    renderCards();
    route();
  } catch (error) {
    catalog = null;
    items = [];
    $('#templates').replaceChildren();
    $('#count').textContent = '目录暂不可用';
    const status = node('div', undefined, 'status');
    status.append(node('h2', '暂时无法连接模板目录'), node('p', '请稍后重试。已安装模板的使用不受这个网站影响。'));
    const retry = node('button', '重新加载');
    retry.onclick = () => void load();
    status.append(retry);
    $('#catalog-status').replaceChildren(status);
    if (location.hash.startsWith('#template='))
      $('#detail-view').replaceChildren(
        link('← 探索模板', '#', 'back'),
        node('p', '暂时无法读取模板详情，请返回重试。', 'status'),
      );
  }
}
$('#search').addEventListener('input', renderCards);
for (const button of document.querySelectorAll('[data-filter]'))
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    for (const b of document.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', String(b === button));
    renderCards();
  });
window.addEventListener('hashchange', () => {
  route();
  window.scrollTo(0, 0);
});
route();
void load();
