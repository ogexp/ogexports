import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const layout = readFileSync(new URL('../app/(tabs)/_layout.tsx', import.meta.url), 'utf8');
const behavior = readFileSync(new URL('../context/TabBarBehaviorContext.tsx', import.meta.url), 'utf8');

test('bottom navigation stays visible while each tab page scrolls', () => {
  assert.match(layout, /hidden=\{!visible\}/);
  assert.match(layout, /minimizeBehavior="never"/);
  assert.doesNotMatch(layout, /minimizeBehavior="onScrollDown"/);
  assert.match(layout, /position: 'absolute'/);
  assert.match(behavior, /TabBarVisibilityContext\.Provider value=\{true\}/);
  assert.doesNotMatch(behavior, /createTabBarScrollController|setVisible/);
});

test('the shared tab bar stays visible regardless of scroll activity', () => {
  assert.match(behavior, /TabBarScrollContext\.Provider value=\{idleScrollBehavior\}/);
  assert.match(behavior, /TabBarVisibilityContext\.Provider value=\{true\}/);
  assert.doesNotMatch(behavior, /createTabBarScrollController|onVisibilityChange/);
});
