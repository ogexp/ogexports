import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const layout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
const screens = readFileSync(new URL('../components/InvestorUI.tsx', import.meta.url), 'utf8');

test('all native page-title headers use the branded wash without a white divider', () => {
  assert.match(layout, /headerStyle:\s*\{\s*backgroundColor:\s*colors\.canvasWashTeal\s*\}/);
  assert.match(layout, /headerShadowVisible:\s*false/);
});

test('in-page headings keep the shared full-screen branded backdrop', () => {
  assert.match(screens, /<BrandBackdrop active=\{screenFocused\} \/>/);
  assert.match(screens, /<Text style=\{\[s\.title,\s*\{\s*color:\s*colors\.foreground\s*\}\]\}>\{title\}<\/Text>/);
});
