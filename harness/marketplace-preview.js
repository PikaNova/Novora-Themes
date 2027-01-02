// Trusted host only. Template documents remain sandboxed with opaque origins.
const frame = document.querySelector('#template');
const state = (window.previewHarness = { ready: false, pongs: 0, sequence: 0, error: '', phase: 'live' });
const sessionId = crypto.randomUUID();
const params = new URLSearchParams(location.search);
let port;
let heartbeat = 0;
const pendingPings = new Set();
let online = true;
let timeSynced = true;
function send(message) {
  port.postMessage({ protocolVersion: 1, sessionId, ...message });
}
function publish() {
  send({
    type: 'host.snapshot',
    snapshot: {
      protocolVersion: 1,
      sequence: ++state.sequence,
      emittedAt: Date.now(),
      exam: {
        masterTitle: '期末考试',
        phase: state.phase,
        clock: state.phase === 'before' ? '08:51:45' : state.phase === 'ended' ? '11:00:00' : '10:02:24',
        dateText: '2027年1月2日 星期六',
        currentName: state.phase === 'empty' ? null : '数学',
        startHM: state.phase === 'empty' ? null : '09:00',
        endHM: state.phase === 'empty' ? null : '11:00',
        progressPct: state.phase === 'live' ? 52 : state.phase === 'ended' ? 100 : 0,
        elapsedText: state.phase === 'ended' ? '02:00:00' : '01:02:24',
        remainingText: state.phase === 'ended' ? '00:00:00' : '00:57:36',
        countdownText: '00:08:15',
        nextName: ['before', 'live'].includes(state.phase) ? '英语' : null,
        nextStartHM: ['before', 'live'].includes(state.phase) ? '14:00' : null,
        urgency: 'normal',
        timeSynced,
        online,
      },
      host: {
        runtime: 'ready',
        fullscreen: false,
        reducedMotion: true,
        locale: 'zh-CN',
        timezone: 'Asia/Shanghai',
        brand: { logoVisible: true, watermarkVisible: true },
        systemControls: { announcements: true, templateSwitcher: true, recovery: true },
        safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
      },
      template: {
        installationId: params.get('id') + '@' + params.get('version'),
        templateId: params.get('id'),
        version: params.get('version'),
      },
    },
  });
}
state.setScenario = (scenario) => {
  state.phase = ['before', 'live', 'ended', 'empty'].includes(scenario) ? scenario : 'live';
  online = scenario !== 'offline';
  timeSynced = scenario !== 'unsynced';
  publish();
};
frame.addEventListener('load', () => {
  const channel = new MessageChannel();
  port = channel.port1;
  port.onmessage = ({ data }) => {
    if (data?.sessionId !== sessionId || data.protocolVersion !== 1) return;
    if (data.type === 'template.ready') {
      state.ready = true;
      publish();
    }
    if (data.type === 'template.pong' && pendingPings.delete(data.heartbeatId)) state.pongs++;
    if (data.type === 'template.action')
      send({
        type: 'host.action_result',
        result: { requestId: data.requestId, action: data.action, ok: false, code: 'not_allowed' },
      });
  };
  port.start();
  frame.contentWindow.postMessage({ type: 'host.connect', protocolVersion: 1, sessionId }, '*', [channel.port2]);
});
frame.src = params.get('entry');
setInterval(() => {
  if (state.ready) {
    const heartbeatId = String(++heartbeat);
    pendingPings.add(heartbeatId);
    send({ type: 'host.ping', heartbeatId });
  }
}, 300);
