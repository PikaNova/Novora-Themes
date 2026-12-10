import assert from 'node:assert/strict';
import test from 'node:test';
import {
  previewFramePolicy,
  TEMPLATE_DOCUMENT_CSP,
  TEMPLATE_FIXTURE_PATH,
} from '../src/shared/templatePreviewPolicy.js';

test('allows only the local fixture frame from the preview page', () => {
  const base = "default-src 'self'; frame-src 'none'; object-src 'none'";
  assert.equal(previewFramePolicy(base), "default-src 'self'; frame-src 'self'; object-src 'none'");
});

test('keeps the template document sandboxed and network-free', () => {
  assert.equal(TEMPLATE_FIXTURE_PATH, '/templates/phase-zero/1.0.0/index.html');
  assert.match(TEMPLATE_DOCUMENT_CSP, /sandbox allow-scripts/);
  assert.match(TEMPLATE_DOCUMENT_CSP, /default-src 'none'/);
  assert.match(TEMPLATE_DOCUMENT_CSP, /frame-ancestors 'self'/);
  assert.doesNotMatch(TEMPLATE_DOCUMENT_CSP, /unsafe-inline/);
});
