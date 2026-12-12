import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  fitTemplateDisplayResolution,
  TEMPLATE_BASELINE_RESOLUTION,
  TEMPLATE_DISPLAY_RESOLUTIONS,
} from '../src/shared/templateDisplayResolutions.js';

test('requires Full HD 1080p while listing higher resolutions as optional capabilities', () => {
  assert.deepEqual(
    [TEMPLATE_BASELINE_RESOLUTION.width, TEMPLATE_BASELINE_RESOLUTION.height, TEMPLATE_BASELINE_RESOLUTION.support],
    [1920, 1080, 'baseline'],
  );
  assert.deepEqual(
    TEMPLATE_DISPLAY_RESOLUTIONS.filter((resolution) => resolution.support === 'optional').map(({ width, height }) => [
      width,
      height,
    ]),
    [
      [1280, 720],
      [2560, 1440],
      [3840, 2160],
      [4096, 2160],
    ],
  );
});

test('fits logical template viewports into the available preview area without changing their aspect ratio', () => {
  const fitted = fitTemplateDisplayResolution(TEMPLATE_BASELINE_RESOLUTION, 1280, 720);
  assert.deepEqual(fitted, { scale: 2 / 3, width: 1280, height: 720 });
});

test('static Harness exposes the same viewport presets as the reusable configuration', () => {
  const harness = readFileSync('public/template-harness.html', 'utf8');
  const presets = [...harness.matchAll(/id: '([^']+)', label: '[^']+', width: (\d+), height: (\d+)/g)];
  assert.deepEqual(
    presets.map(([, id, width, height]) => ({ id, width: Number(width), height: Number(height) })),
    TEMPLATE_DISPLAY_RESOLUTIONS.map(({ id, width, height }) => ({ id, width, height })),
  );
});
