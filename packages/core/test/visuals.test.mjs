import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  syntheticLevel,
  BUILTIN_VISUAL_META,
  builtinVisualMeta,
  defaultVisualSettings,
  isVisualApiCompatible,
  validateVisualManifest,
} from '../dist/index.js';

test('syntheticLevel stays in 0..1 across states and time', () => {
  for (const state of ['idle', 'listening', 'thinking', 'speaking']) {
    for (let t = 0; t < 20; t += 0.13) {
      const v = syntheticLevel(t, state, 1.7);
      assert.ok(v >= 0 && v <= 1, `${state}@${t} -> ${v}`);
    }
  }
});

test('syntheticLevel: speaking is livelier than idle on average', () => {
  const avg = (state) => {
    let s = 0;
    let n = 0;
    for (let t = 0; t < 30; t += 0.1, n++) s += syntheticLevel(t, state);
    return s / n;
  };
  assert.ok(avg('speaking') > avg('idle'));
});

test('built-in catalog: 4 CSS orbs + 8 canvas, unique ids', () => {
  const css = BUILTIN_VISUAL_META.filter((v) => v.kind === 'css');
  const canvas = BUILTIN_VISUAL_META.filter((v) => v.kind === 'canvas');
  assert.equal(css.length, 4);
  assert.equal(canvas.length, 8);
  const ids = BUILTIN_VISUAL_META.map((v) => v.manifest.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every built-in manifest validates', () => {
  for (const { manifest } of BUILTIN_VISUAL_META) {
    assert.deepEqual(validateVisualManifest(manifest), [], `${manifest.id} should be valid`);
  }
});

test('builtinVisualMeta throws on unknown id', () => {
  assert.throws(() => builtinVisualMeta('nope'));
  assert.equal(builtinVisualMeta('bloom').manifest.name, 'Bloom');
});

test('defaultVisualSettings reads schema defaults', () => {
  assert.deepEqual(defaultVisualSettings(builtinVisualMeta('bloom').manifest), { petals: 5 });
  assert.deepEqual(defaultVisualSettings(builtinVisualMeta('halo').manifest), {}); // no settings
});

test('validateVisualManifest catches problems', () => {
  assert.ok(validateVisualManifest(null).length > 0);
  assert.ok(validateVisualManifest({ id: 'x' }).length > 0); // missing required
  const badSurface = validateVisualManifest({
    id: 'x', name: 'X', version: '1.0.0', apiVersion: '1.x', author: 'a',
    description: 'd', surface: 'purple', accent: '#000',
  });
  assert.ok(badSurface.some((e) => e.includes('surface')));
});

test('isVisualApiCompatible accepts 1.x, rejects 2.x', () => {
  assert.equal(isVisualApiCompatible('1.x'), true);
  assert.equal(isVisualApiCompatible('1.0'), true);
  assert.equal(isVisualApiCompatible('2.0'), false);
});
