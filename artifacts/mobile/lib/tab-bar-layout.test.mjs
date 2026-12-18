import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const layout = readFileSync(new URL('../app/(tabs)/_layout.tsx', import.meta.url), 'utf8');

test('five investor routes use Classic Tabs with an opaque surface', () => {
  assert.match(layout, /from 'expo-router\/native-tabs'/, 'SDK-stable NativeTabs import stays unchanged');
  assert.match(layout, /<ClassicLayout \/>/);
  assert.match(layout, /backgroundColor: colors\.card/);
  assert.doesNotMatch(layout, /BlurView|isLiquidGlassAvailable/);
  for (const route of ['index', 'opportunities', 'portfolio', 'wallet', 'profile']) {
    assert.match(layout, new RegExp(`\\['${route}'`), `${route} remains a bottom tab`);
  }
  assert.match(layout, /toValue: visible \? 0 : 112/);
});
