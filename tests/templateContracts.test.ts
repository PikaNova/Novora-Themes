import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isTemplateInboundMessage,
  isTemplateManifest,
  TEMPLATE_API_VERSION,
  TEMPLATE_PROTOCOL_VERSION,
  type TemplateManifest,
} from '../src/shared/templateContracts.js';

const manifest: TemplateManifest = {
  manifestVersion: 1,
  id: 'novora.phase-zero',
  name: 'Phase 0',
  version: '1.0.0',
  templateApiVersion: TEMPLATE_API_VERSION,
  entry: 'index.html',
  theme: 'dark',
  license: 'MIT',
  mobileReady: true,
  supportsReducedMotion: true,
};

test('accepts manifests for versioned HTML entries and local preview assets', () => {
  assert.equal(isTemplateManifest(manifest), true);
  assert.equal(
    isTemplateManifest({ ...manifest, entry: 'app/index.html', previews: ['previews/classroom.webp'] }),
    true,
  );
});

test('rejects manifests with unsupported versions, fields, or non-package paths', () => {
  for (const invalid of [
    { ...manifest, templateApiVersion: 2 },
    { ...manifest, publisher: 'Unverified publisher' },
    { ...manifest, entry: 'app.js' },
    { ...manifest, entry: '../index.html' },
    { ...manifest, entry: '/index.html' },
    { ...manifest, entry: 'app/index.html?preview=1' },
    { ...manifest, previews: ['https://example.com/preview.webp'] },
    { ...manifest, minNovoraVersion: 'latest' },
  ]) {
    assert.equal(isTemplateManifest(invalid), false, JSON.stringify(invalid));
  }
});

test('validates ready, pong and approved action envelope shapes', () => {
  const session = { protocolVersion: TEMPLATE_PROTOCOL_VERSION, sessionId: 'session-1' };
  assert.equal(isTemplateInboundMessage({ ...session, type: 'template.ready' }), true);
  assert.equal(isTemplateInboundMessage({ ...session, type: 'template.pong', heartbeatId: 'ping-1' }), true);
  assert.equal(
    isTemplateInboundMessage({ ...session, type: 'template.action', action: 'requestFullscreen', requestId: '1' }),
    true,
  );
});

test('rejects the wrong message direction, protocol version, action or payload shape', () => {
  const session = { protocolVersion: TEMPLATE_PROTOCOL_VERSION, sessionId: 'session-1' };
  const request = { ...session, type: 'template.action', action: 'requestFullscreen', requestId: '1' };
  for (const invalid of [
    { ...session, type: 'host.ping', heartbeatId: 'ping-1' },
    { ...session, type: 'template.pong' },
    { ...request, protocolVersion: 2 },
    { ...request, action: 'openAnnouncements' },
    { ...request, requestId: 'a'.repeat(129) },
    { ...request, payload: {} },
  ]) {
    assert.equal(isTemplateInboundMessage(invalid), false, JSON.stringify(invalid));
  }
});
