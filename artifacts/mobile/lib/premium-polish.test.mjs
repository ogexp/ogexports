import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import colors from '../constants/colors.ts';

const root = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
const splash = readFileSync(new URL('../app/index.tsx', import.meta.url), 'utf8');
const localizedText = readFileSync(new URL('../components/LocalizedText.tsx', import.meta.url), 'utf8');
const sharedUi = readFileSync(new URL('../components/InvestorUI.tsx', import.meta.url), 'utf8');
const tabs = readFileSync(new URL('../app/(tabs)/_layout.tsx', import.meta.url), 'utf8');
const webTheme = readFileSync(new URL('../../og-container-admin/src/index.css', import.meta.url), 'utf8');

test('mobile typography uses OG Exports web font families with loaded weight variants', () => {
  assert.match(webTheme, /--font-sans: 'Plus Jakarta Sans'/);
  assert.match(webTheme, /--font-heading: 'Outfit'/);
  assert.match(localizedText, /PlusJakartaSans_400Regular/);
  assert.match(localizedText, /PlusJakartaSans_500Medium/);
  assert.match(localizedText, /Outfit_600SemiBold/);
  assert.match(localizedText, /Outfit_700Bold/);
  assert.match(tabs, /PlusJakartaSans_500Medium/);
  assert.match(tabs, /PlusJakartaSans_600SemiBold/);
  for (const font of ['PlusJakartaSans_400Regular', 'PlusJakartaSans_500Medium', 'PlusJakartaSans_600SemiBold', 'PlusJakartaSans_700Bold',
    'Outfit_500Medium', 'Outfit_600SemiBold', 'Outfit_700Bold']) {
    assert.ok(root.includes(font), `${font} is loaded before app screens render`);
  }
  assert.doesNotMatch(root + localizedText + splash, /Inter_/);
});

test('app waits for font loading or an explicit font error before hiding native splash', () => {
  const hideFontsSplash = root.indexOf('if (fontsLoaded || fontError) void SplashScreen.hideAsync()');
  const loadingGate = root.indexOf('if (!fontsLoaded && !fontError) return null;');
  assert.ok(hideFontsSplash >= 0);
  assert.ok(loadingGate > hideFontsSplash, 'the font-loading effect runs before any conditional return');
  assert.doesNotMatch(splash, /SplashScreen\.hideAsync/);
  assert.match(splash, /const INTRO_MIN_DURATION = 7000/);
});

test('shared controls use consistent premium card and control radii', () => {
  assert.equal(colors.radius, 12);
  assert.equal(colors.radiusCard, 20);
  assert.equal(colors.radiusControl, 14);
  assert.match(sharedUi, /borderRadius: colors\.radiusCard/);
  assert.match(sharedUi, /borderRadius: colors\.radiusControl/);
  assert.match(sharedUi, /elevation: 3/);
});

test('data cards use a distinct warm-gold glass layer without recolouring status cards', () => {
  assert.equal(colors.light.glassCardGold, 'rgba(240, 180, 61, 0.34)');
  assert.equal(colors.dark.glassCardGold, 'rgba(240, 180, 61, 0.04)');
  assert.match(sharedUi, /<GlassLayers tone="gold" \/>/);
  assert.match(sharedUi, /semanticBackground \? null : <GlassLayers tone="gold" \/>/);
});
