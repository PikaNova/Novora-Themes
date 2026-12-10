import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type {
  TemplateConnectMessage,
  TemplateOutboundMessage,
  TemplateSnapshot,
} from '../src/shared/templateContracts.js';
import { createTemplateRuntime } from '../src/templates/templateRuntime.js';

const snapshot: TemplateSnapshot = {
  protocolVersion: 1,
  sequence: 12,
  emittedAt: 1000,
  exam: {
    masterTitle: 'Test exam',
    phase: 'empty',
    clock: '09:00:00',
    dateText: 'Wednesday',
    currentName: null,
    startHM: null,
    endHM: null,
    progressPct: 0,
    elapsedText: '',
    remainingText: '',
    countdownText: '',
    nextName: null,
    nextStartHM: null,
    urgency: 'normal',
    timeSynced: true,
    online: true,
  },
  host: {
    runtime: 'starting',
    fullscreen: false,
    reducedMotion: false,
    locale: 'en',
    timezone: 'UTC',
    brand: { logoVisible: true, watermarkVisible: true },
    systemControls: { announcements: true, templateSwitcher: true, recovery: true },
    safeArea: { top: 0, bottom: 0, left: 0, right: 0 },
  },
  template: { installationId: 'phase-zero', templateId: 'novora.phase-zero', version: '1.0.0' },
};

function start(t: TestContext) {
  const statuses: string[] = [];
  const runtime = createTemplateRuntime({
    getSnapshot: () => snapshot,
    onStatusChange: (status) => statuses.push(status),
  });
  t.after(() => runtime.stop());

  let init!: TemplateConnectMessage;
  let port!: MessagePort;
  runtime.connect({
    postMessage(...args: unknown[]) {
      init = args[0] as TemplateConnectMessage;
      [port] = args[2] as MessagePort[];
    },
  });
  t.after(() => port.close());

  function nextMessage() {
    return new Promise<TemplateOutboundMessage>((resolve) => {
      port.onmessage = (event: MessageEvent<TemplateOutboundMessage>) => resolve(event.data);
    });
  }

  return { statuses, runtime, init, port, nextMessage };
}

test('sends a ready snapshot and keeps fullscreen under host control', { timeout: 3000 }, async (t) => {
  const { init, port, nextMessage, statuses } = start(t);
  const { protocolVersion, sessionId } = init;
  const first = nextMessage();
  port.postMessage({ type: 'template.ready', protocolVersion, sessionId });

  const initial = await first;
  assert.equal(initial.type, 'host.snapshot');
  assert.equal(initial.snapshot.host.runtime, 'ready');
  assert.deepEqual(initial.snapshot.exam, snapshot.exam);
  assert.deepEqual(statuses, ['ready']);

  const actionReply = nextMessage();
  port.postMessage({
    type: 'template.action',
    protocolVersion,
    sessionId,
    requestId: 'fullscreen',
    action: 'requestFullscreen',
  });
  assert.deepEqual(await actionReply, {
    type: 'host.action_result',
    protocolVersion,
    sessionId,
    result: { ok: false, requestId: 'fullscreen', action: 'requestFullscreen', code: 'not_allowed' },
  });
});

test('falls back when the iframe never becomes ready', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { statuses } = start(t);
  t.mock.timers.tick(6000);
  assert.deepEqual(statuses, ['failed']);
});

test('falls back when a ready template stops answering heartbeats', { timeout: 3000 }, async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { init, port, nextMessage, statuses } = start(t);
  port.postMessage({ ...init, type: 'template.ready' });
  assert.equal((await nextMessage()).type, 'host.snapshot');

  const ping = nextMessage();
  t.mock.timers.tick(5000);
  assert.equal((await ping).type, 'host.ping');

  t.mock.timers.tick(5000);
  assert.deepEqual(statuses, ['ready', 'failed']);
});
