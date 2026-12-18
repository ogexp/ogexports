import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import colors from '../constants/colors.ts';

function rgba(value) {
  if (value.startsWith('#')) return [...value.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255), 1];
  const parts = value.match(/[\d.]+/g).map(Number);
  return [parts[0] / 255, parts[1] / 255, parts[2] / 255, parts[3] ?? 1];
}

function luminance(value) {
  const channels = value.slice(0, 3).map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('investor surfaces are opaque and use the green/neutral appearance palette', () => {
  for (const appearance of ['light', 'dark']) {
    const theme = colors[appearance];
    assert.equal(rgba(theme.card)[3], 1);
    assert.equal(rgba(theme.glassFill)[3], 1, 'legacy surface aliases remain opaque');
    assert.equal(rgba(theme.glassTintTeal)[3], 1);
    assert.equal(theme.buttonBackground, '#15523F');
    assert.ok(contrast(rgba(theme.buttonBackground), rgba(theme.buttonForeground)) >= 4.5);
    assert.ok(contrast(rgba(theme.background), rgba(theme.foreground)) >= 4.5);
    assert.ok(contrast(rgba(theme.card), rgba(theme.foreground)) >= 4.5);
    assert.ok(contrast(rgba(theme.card), rgba(theme.mutedForeground)) >= 4.5);
  }
});

test('shared legacy surface components never blur or paint translucent glass', () => {
  const surface = readFileSync(new URL('../components/GlassSurface.tsx', import.meta.url), 'utf8');
  const popup = readFileSync(new URL('../components/GlassPopupSurface.tsx', import.meta.url), 'utf8');
  assert.match(surface, /export function GlassLayers\(\)\s*\{\s*return null;/);
  assert.match(surface, /backgroundColor: colors\.background/);
  assert.match(popup, /backgroundColor: colors\.card/);
  assert.doesNotMatch(`${surface}\n${popup}`, /BlurView|opacity:\s*0\.\d+/);
});
