import { createTemplateInstallationStore, templateEntryUrl } from '../services/templateInstallations.js';
import { type TemplatePhase, type TemplateRuntimeStatus, type TemplateSnapshot } from '../shared/templateContracts.js';
import { createTemplateRuntime } from './templateRuntime.js';
import { createTemplateSnapshot, formatTemplateDuration } from './templateSnapshot.js';

const TEMPLATE_ID = 'novora.phase-zero';
const TEMPLATE_VERSION = '1.0.1';
const BUNDLED_ENTRY = '/templates/phase-zero/1.0.1/index.html';
const phases: Array<{ id: TemplatePhase; label: string }> = [
  { id: 'empty', label: '空场' },
  { id: 'before', label: '候考' },
  { id: 'live', label: '考试中' },
  { id: 'ended', label: '已结束' },
];

const style = document.createElement('style');
style.textContent = `
  * { box-sizing: border-box; }
  html, body, #template-harness { width: 100%; min-height: 100%; margin: 0; }
  body { background: #101921; color: #eef5f7; font: 14px/1.4 system-ui, sans-serif; }
  .harness { min-height: 100dvh; display: grid; grid-template-rows: auto 1fr; }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; padding: 10px 14px; background: #17242e; border-bottom: 1px solid #405564; }
  .brand { display: flex; align-items: center; gap: 8px; margin-right: auto; min-width: 180px; }
  .brand-mark { width: 24px; height: 24px; border: 2px solid #8ec6d2; border-radius: 50%; display: grid; place-items: center; font-size: 10px; font-weight: 800; }
  .brand strong { display: block; font-size: 13px; }
  .brand small, .status { color: #adc0ce; font-size: 11px; }
  button { min-height: 32px; padding: 5px 10px; border: 1px solid #526979; border-radius: 6px; color: inherit; background: transparent; cursor: pointer; }
  button:hover, button[aria-pressed="true"] { background: #39596c; }
  .status { min-width: 110px; text-align: right; }
  .stage { min-height: 0; position: relative; overflow: hidden; }
  iframe { display: block; width: 100%; height: 100%; min-height: 520px; border: 0; background: #111; }
  .host-watermark { position: absolute; right: 12px; bottom: 10px; z-index: 2; padding: 4px 7px; color: #fff; background: #17242e; border: 1px solid #77909c; border-radius: 4px; font-size: 11px; pointer-events: none; }
  .failure { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: 10px; background: #101921; }
  @media (max-width: 620px) { .brand { width: 100%; } .status { flex: 1; } iframe { min-height: 440px; } }
`;
document.head.append(style);

const root = document.querySelector<HTMLDivElement>('#template-harness');
if (!root) throw new Error('template_harness_root_missing');

root.innerHTML = `
  <main class="harness">
    <header class="toolbar">
      <div class="brand"><span class="brand-mark">N</span><span><strong>Novora 模板 Runtime</strong><small>独立宿主 · 模拟数据</small></span></div>
      ${phases.map((phase) => `<button type="button" data-phase="${phase.id}" aria-pressed="${phase.id === 'live'}">${phase.label}</button>`).join('')}
      <button type="button" data-toggle="online">模拟离线</button>
      <button type="button" data-toggle="timeSynced">模拟未校时</button>
      <span class="status" role="status">准备中</span>
    </header>
    <section class="stage">
      <iframe title="Novora 教室模板" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
      <span class="host-watermark" aria-hidden="true">Novora · 宿主水印</span>
      <div class="failure" hidden><strong>模板运行失败</strong><span>已由独立宿主检测到运行故障。</span><button type="button">重新加载</button></div>
    </section>
  </main>
`;

const frame = root.querySelector('iframe')!;
const statusElement = root.querySelector<HTMLElement>('.status')!;
const failure = root.querySelector<HTMLElement>('.failure')!;
const phaseButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-phase]'));
let phase: TemplatePhase = 'live';
let online = navigator.onLine;
let timeSynced = true;
let now = Date.now();
const timerAnchor = now;
let runtime: ReturnType<typeof createTemplateRuntime> | undefined;
let attempt = 0;

function snapshot(status: TemplateRuntimeStatus): TemplateSnapshot {
  now = Date.now();
  return createTemplateSnapshot(
    {
      masterTitle: '期末考试 · Runtime 验证',
      phase,
      clock: new Date(now).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
      dateText: new Date(now).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'full' }),
      currentName: phase === 'empty' ? null : '数学',
      startHM: phase === 'empty' ? null : '09:00',
      endHM: phase === 'empty' ? null : '11:00',
      progressPct:
        phase === 'live'
          ? Math.min(100, ((57 * 60 + 36 + (now - timerAnchor) / 1000) / 7200) * 100)
          : phase === 'ended'
            ? 100
            : 0,
      elapsedText: formatTemplateDuration(57 * 60 + 36 + (now - timerAnchor) / 1000),
      remainingText: formatTemplateDuration(2 * 60 * 60 - 57 * 60 - 36 - (now - timerAnchor) / 1000),
      countdownText: formatTemplateDuration(8 * 60 + 15 - (now - timerAnchor) / 1000),
      nextName: phase === 'before' || phase === 'live' ? '英语' : null,
      nextStartHM: phase === 'before' || phase === 'live' ? '14:00' : null,
      urgency: 'normal',
      timeSynced,
      online,
    },
    {
      sequence: Math.floor(now / 1000),
      emittedAt: now,
      runtime: status,
      fullscreen: false,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      timezone: 'Asia/Shanghai',
      template: {
        installationId: 'phase-zero',
        templateId: TEMPLATE_ID,
        version: TEMPLATE_VERSION,
      },
    },
  );
}

function publish() {
  runtime?.publish();
}

async function resolveEntry(): Promise<string> {
  try {
    const installed = createTemplateInstallationStore().active(TEMPLATE_ID);
    return installed ? templateEntryUrl(installed) : BUNDLED_ENTRY;
  } catch {
    return BUNDLED_ENTRY;
  }
}

async function start() {
  failure.hidden = true;
  statusElement.textContent = '启动 Runtime…';
  runtime?.stop();
  runtime = createTemplateRuntime({
    getSnapshot: () => snapshot('ready'),
    onStatusChange: (next) => {
      statusElement.textContent = next === 'ready' ? 'Runtime 已连接' : 'Runtime 启动失败';
      if (next === 'failed') failure.hidden = false;
    },
  });
  frame.onload = () => runtime?.connect(frame.contentWindow);
  frame.onerror = () => {
    statusElement.textContent = '模板入口加载失败';
    failure.hidden = false;
  };
  frame.src = `${await resolveEntry()}?harness=${Date.now()}-${++attempt}`;
}

phaseButtons.forEach((button) =>
  button.addEventListener('click', () => {
    phase = button.dataset.phase as TemplatePhase;
    phaseButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    publish();
  }),
);

root.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach((button) =>
  button.addEventListener('click', () => {
    const key = button.dataset.toggle;
    if (key === 'online') {
      online = !online;
      button.textContent = online ? '模拟离线' : '恢复在线';
    } else {
      timeSynced = !timeSynced;
      button.textContent = timeSynced ? '模拟未校时' : '恢复校时';
    }
    publish();
  }),
);

root.querySelector('.failure button')!.addEventListener('click', () => void start());
window.addEventListener('online', () => {
  online = true;
  publish();
});
window.addEventListener('offline', () => {
  online = false;
  publish();
});
window.setInterval(() => publish(), 1000);
void start();
