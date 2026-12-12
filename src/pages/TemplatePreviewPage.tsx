import { useEffect, useRef, useState } from 'react';
import { useFullscreen } from '../hooks/useFullscreen';
import { TEMPLATE_PROTOCOL_VERSION, type TemplatePhase, type TemplateSnapshot } from '../shared/templateContracts.js';
import {
  fitTemplateDisplayResolution,
  TEMPLATE_BASELINE_RESOLUTION,
  TEMPLATE_DISPLAY_RESOLUTIONS,
  type TemplateDisplayResolutionId,
} from '../shared/templateDisplayResolutions.js';
import { TemplateFrame } from '../templates/TemplateFrame';
import './template-preview.css';

const phases: Array<{ value: TemplatePhase; label: string }> = [
  { value: 'empty', label: '空场' },
  { value: 'before', label: '候考' },
  { value: 'live', label: '考试中' },
  { value: 'ended', label: '已结束' },
];

export default function TemplatePreviewPage() {
  const [phase, setPhase] = useState<TemplatePhase>('live');
  const [online, setOnline] = useState(navigator.onLine);
  const [timeSynced, setTimeSynced] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<TemplateSnapshot['host']['runtime']>('starting');
  const [now, setNow] = useState(Date.now);
  const [resolutionId, setResolutionId] = useState<TemplateDisplayResolutionId>(TEMPLATE_BASELINE_RESOLUTION.id);
  const [viewport, setViewport] = useState({ width: window.innerWidth - 48, height: window.innerHeight - 230 });
  const toolbar = useRef<HTMLElement>(null);
  const { isFullscreen, toggle } = useFullscreen();
  const resolution = TEMPLATE_DISPLAY_RESOLUTIONS.find((item) => item.id === resolutionId)!;
  const stageSize = fitTemplateDisplayResolution(resolution, Math.max(1, viewport.width), Math.max(1, viewport.height));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const resize = () =>
      setViewport({
        width: window.innerWidth - 48,
        height: window.innerHeight - (toolbar.current?.getBoundingClientRect().bottom ?? 182) - 48,
      });
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('resize', resize);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    resize();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const exam: TemplateSnapshot['exam'] = {
    masterTitle: '期末考试 · 演示',
    phase,
    clock: new Date(now).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
    dateText: new Date(now).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'full' }),
    currentName: phase === 'empty' ? null : '数学',
    startHM: phase === 'empty' ? null : '09:00',
    endHM: phase === 'empty' ? null : '11:00',
    progressPct: phase === 'live' ? 48 : phase === 'ended' ? 100 : 0,
    elapsedText: '00:57:36',
    remainingText: '01:02:24',
    countdownText: '00:08:15',
    nextName: phase === 'before' || phase === 'live' ? '英语' : null,
    nextStartHM: phase === 'before' || phase === 'live' ? '14:00' : null,
    urgency: 'normal',
    timeSynced,
    online,
  };
  const snapshot: TemplateSnapshot = {
    protocolVersion: TEMPLATE_PROTOCOL_VERSION,
    sequence: now,
    emittedAt: now,
    exam,
    host: {
      runtime: status,
      fullscreen: isFullscreen,
      reducedMotion: false,
      locale: 'zh-CN',
      timezone: 'Asia/Shanghai',
      brand: { logoVisible: true, watermarkVisible: true },
      systemControls: { announcements: true, templateSwitcher: true, recovery: true },
      safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    },
    template: { installationId: 'phase-zero', templateId: 'novora.phase-zero', version: '1.0.1' },
  };
  return (
    <main className="template-preview">
      <header ref={toolbar} className="template-preview__bar">
        <div className="template-preview__identity">
          <h1>模板预览</h1>
          <span>模拟考试数据</span>
        </div>
        <div className="template-preview__controls">
          {phases.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={phase === item.value}
              onClick={() => setPhase(item.value)}
            >
              {item.label}
            </button>
          ))}
          <button type="button" onClick={() => setTimeSynced((value) => !value)}>
            {timeSynced ? '模拟未校时' : '恢复校时'}
          </button>
          <button type="button" onClick={() => void toggle()}>
            {isFullscreen ? '退出全屏' : '全屏'}
          </button>
          <label className="template-preview__resolution">
            <span>大屏分辨率</span>
            <select
              value={resolutionId}
              onChange={(event) => setResolutionId(event.target.value as TemplateDisplayResolutionId)}
            >
              {TEMPLATE_DISPLAY_RESOLUTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} ({item.width} × {item.height})
                  {item.support === 'baseline' ? ' · 发布基线' : ' · 可选增强'}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <div
        className="template-preview__stage"
        style={{
          width: stageSize.width,
          height: stageSize.height,
          aspectRatio: `${resolution.width} / ${resolution.height}`,
        }}
      >
        <TemplateFrame
          key={attempt}
          snapshot={snapshot}
          title="教室时序模板"
          frameStyle={{
            width: resolution.width,
            height: resolution.height,
            transform: `scale(${stageSize.scale})`,
            transformOrigin: 'top left',
          }}
          onStatusChange={setStatus}
          fallback={
            <section className="template-preview__fallback">
              <p>{status === 'failed' ? '模板无法运行，已切回内置显示' : '正在启动模板…'}</p>
              <h2>{exam.clock}</h2>
              <p>{exam.currentName ?? '暂无考试安排'}</p>
              {status === 'failed' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatus('starting');
                    setAttempt((value) => value + 1);
                  }}
                >
                  重新加载模板
                </button>
              )}
            </section>
          }
        />
      </div>
      <footer>
        Novora 模板 Runtime · {resolution.width} × {resolution.height}
      </footer>
    </main>
  );
}
