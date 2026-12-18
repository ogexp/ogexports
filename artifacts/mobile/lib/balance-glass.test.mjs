import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('balance-card compatibility layer adds no frost, blur, animation, or opacity', () => {
  const source = read('../components/BalanceGlass.tsx');
  assert.match(source, /return null/);
  assert.doesNotMatch(source, /opacity|BlurView|LinearGradient|Animated|StyleSheet/);
});

test('dashboard and wallet balance heroes remain solid green gradients', () => {
  for (const [path, id] of [
    ['../app/(tabs)/index.tsx', 'home-fixed-balance-card'],
    ['../app/(tabs)/wallet.tsx', 'wallet-balance-card'],
  ]) {
    const source = read(path);
    assert.match(source, new RegExp(`testID="${id}"`));
    assert.match(source, /colors\.balanceCardStart/);
    assert.match(source, /colors\.balanceCardEnd/);
    assert.match(source, /<BalanceGlass/);
  }
});
