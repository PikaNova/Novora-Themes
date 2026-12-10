import assert from 'node:assert/strict';
import test from 'node:test';
import type { TemplateExamSnapshot } from '../src/shared/templateContracts.js';
import { createTemplateSnapshot, formatTemplateDuration } from '../src/templates/templateSnapshot.js';

const exam: TemplateExamSnapshot = {
  masterTitle: '期末考试',
  phase: 'live',
  clock: '09:00:00',
  dateText: '2026年12月10日',
  currentName: '数学',
  startHM: '08:00',
  endHM: '10:00',
  progressPct: 50,
  elapsedText: '01:00:00',
  remainingText: '01:00:00',
  countdownText: '00:00:00',
  nextName: '英语',
  nextStartHM: '14:00',
  urgency: 'normal',
  timeSynced: true,
  online: true,
};

test('formats durations without negative values and with padded fields', () => {
  assert.equal(formatTemplateDuration(0), '00:00:00');
  assert.equal(formatTemplateDuration(3661.9), '01:01:01');
  assert.equal(formatTemplateDuration(-12), '00:00:00');
});

test('builds a protocol snapshot with host-owned defaults', () => {
  const snapshot = createTemplateSnapshot(exam, {
    sequence: 42,
    emittedAt: 1700000000000,
    runtime: 'ready',
    fullscreen: true,
    reducedMotion: false,
    timezone: 'Asia/Shanghai',
    template: { installationId: 'phase-zero', templateId: 'novora.phase-zero', version: '1.0.0' },
  });

  assert.equal(snapshot.protocolVersion, 1);
  assert.equal(snapshot.sequence, 42);
  assert.deepEqual(snapshot.exam, exam);
  assert.deepEqual(snapshot.host.brand, { logoVisible: true, watermarkVisible: true });
  assert.deepEqual(snapshot.host.systemControls, {
    announcements: true,
    templateSwitcher: true,
    recovery: true,
  });
  assert.deepEqual(snapshot.host.safeArea, { top: 0, right: 0, bottom: 0, left: 0 });
  assert.equal(snapshot.host.runtime, 'ready');
  assert.equal(snapshot.template.version, '1.0.0');
});

test('accepts host-provided safe areas', () => {
  const snapshot = createTemplateSnapshot(exam, {
    sequence: 1,
    emittedAt: 1,
    runtime: 'starting',
    fullscreen: false,
    reducedMotion: true,
    timezone: 'UTC',
    safeArea: { top: 56, right: 8, bottom: 8, left: 8 },
    template: { installationId: 'x', templateId: 'novora.x', version: '1.0.0' },
  });
  assert.deepEqual(snapshot.host.safeArea, { top: 56, right: 8, bottom: 8, left: 8 });
});
