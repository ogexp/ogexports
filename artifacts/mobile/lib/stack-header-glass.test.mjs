import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const rootLayout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
const authLayout = readFileSync(new URL('../app/(auth)/_layout.tsx', import.meta.url), 'utf8');
const glassSurface = readFileSync(new URL('../components/StackHeaderGlass.tsx', import.meta.url), 'utf8');

test('root native stack title headers use the shared themed glass surface', () => {
  assert.match(rootLayout, /headerBackground:\s*\(\)\s*=>\s*<StackHeaderGlass\s*\/>/);
  assert.match(rootLayout, /headerStyle:\s*\{\s*backgroundColor:\s*'transparent'\s*\}/);
  assert.match(rootLayout, /headerShadowVisible:\s*false/);
  assert.match(rootLayout, /headerTintColor:\s*colors\.primary/);
  assert.match(rootLayout, /title:\s*t\('Opportunity'\)/);
  assert.match(rootLayout, /title:\s*t\('Investment'\)/);
  assert.match(rootLayout, /safeBackButton\('\/\(tabs\)\/trade',\s*'project-header-back'\)/);
});

test('auth stack title headers share the glass treatment and retain title/back configuration', () => {
  assert.match(authLayout, /headerBackground:\s*\(\)\s*=>\s*<StackHeaderGlass\s*\/>/);
  assert.match(authLayout, /headerStyle:\s*\{\s*backgroundColor:\s*'transparent'\s*\}/);
  assert.match(authLayout, /headerShadowVisible:\s*false/);
  assert.match(authLayout, /headerBackTitle:\s*'Back'/);
  assert.match(authLayout, /headerTintColor:\s*colors\.primary/);
  assert.match(authLayout, /title:\s*'Verification'/);
  assert.match(authLayout, /title:\s*'Reset password'/);
});

test('shared header background uses native glass only when available and has translucent platform fallback', () => {
  assert.match(glassSurface, /Platform\.OS === 'ios' && isLiquidGlassAvailable\(\)/);
  assert.match(glassSurface, /<GlassView/);
  assert.match(glassSurface, /<BlurView/);
  assert.match(glassSurface, /colors=\{\[colors\.canvasWashTeal, colors\.background, colors\.canvasWashGold\]\}/);
  assert.match(glassSurface, /intensity=\{Platform\.OS === 'web' \? 38 : 48\}/);
  assert.match(glassSurface, /backgroundColor:\s*colors\.glassFill/);
  assert.match(glassSurface, /<GlassLayers\s*\/>/);
  assert.match(glassSurface, /pointerEvents="none"/);
});
