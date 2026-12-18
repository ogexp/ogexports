import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ambientFieldGeometry, canAnimateAmbient } from './ambient-motion-policy.ts';

const activeState = {
  reduceMotion: false,
  motionSettingsReady: true,
  appState: 'active',
  isFocused: true,
  isDocumentVisible: true,
};

test('shared route backgrounds stay opaque and do not allocate decorative fields', () => {
  const source = readFileSync(new URL('../components/GlassSurface.tsx', import.meta.url), 'utf8');
  assert.match(source, /backgroundColor: colors\.background/);
  assert.doesNotMatch(source, /Svg|LinearGradient|RadialGradient|BlurView/);
});

test('ambient motion runs only with known preferences on an active visible screen', () => {
  for (const appState of ['active', 'inactive', 'background', 'unknown', 'extension', null]) {
    for (const reduceMotion of [true, false]) {
      for (const motionSettingsReady of [true, false]) {
        for (const isFocused of [true, false]) {
          for (const isDocumentVisible of [true, false]) {
            const state = { appState, reduceMotion, motionSettingsReady, isFocused, isDocumentVisible };
            const expected = appState === 'active' && !reduceMotion && motionSettingsReady && isFocused && isDocumentVisible;
            assert.equal(canAnimateAmbient(state), expected, JSON.stringify(state));
          }
        }
      }
    }
  }
});

test('ambient motion pauses and can resume without changing account or screen state', () => {
  assert.equal(canAnimateAmbient(activeState), true);
  for (const pausedState of [
    { reduceMotion: true }, { motionSettingsReady: false },
    { appState: 'background' }, { appState: null }, { isFocused: false },
    { isDocumentVisible: false },
  ]) {
    assert.equal(canAnimateAmbient({ ...activeState, ...pausedState }), false);
    assert.equal(canAnimateAmbient(activeState), true);
  }
  assert.deepEqual(activeState, {
    reduceMotion: false, motionSettingsReady: true, appState: 'active',
    isFocused: true, isDocumentVisible: true,
  });
});

test('legacy glass decoration adds no separate animation workload', () => {
  const source = readFileSync(new URL('../components/GlassSurface.tsx', import.meta.url), 'utf8');
  assert.match(source, /export function GlassLayers\(\)\s*\{\s*return null;/);
  assert.doesNotMatch(source, /Animated|BlurView|setInterval|requestAnimationFrame/);
});

test('recovery popup surface is opaque without depending on motion context', () => {
  const source = readFileSync(new URL('../components/GlassSurface.tsx', import.meta.url), 'utf8');
  const popup = readFileSync(new URL('../components/GlassPopupSurface.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source + popup, /BlurView|useOptionalMotion/);
  assert.match(popup, /backgroundColor: colors\.card/);
});
