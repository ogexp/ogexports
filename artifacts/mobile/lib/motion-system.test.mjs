import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('shared reveals and progress use Reanimated while respecting reduced motion', () => {
  const motion = source('./motion.tsx');
  assert.match(motion, /from 'react-native-reanimated'/);
  assert.match(motion, /withDelay\(Math\.max\(0, delay\), withTiming/);
  assert.match(motion, /useAnimatedStyle\(\(\) => \(\{ opacity: opacity\.value \}\)\)/);
  assert.match(motion, /if \(reduceMotion\)/);
  assert.match(motion, /cancelAnimation\(opacity\)/);
  assert.match(motion, /export function usePressMotion/);
  assert.match(motion, /withSpring\(MOTION\.pressScale, MOTION\.spring\)/);
});

test('primary actions and interactive trade cards share spring press feedback', () => {
  const sharedUi = source('../components/InvestorUI.tsx');
  const home = source('../app/(tabs)/index.tsx');
  const opportunity = source('../components/OpportunityCard.tsx');
  const dashboard = source('../components/DashboardWidgets.tsx');

  assert.match(sharedUi, /usePressMotion\(!disabled && !loading\)/);
  assert.match(sharedUi, /onPressIn=\{pressMotion\.onPressIn\}/);
  assert.match(home, /function HomeQuickActionButton/);
  assert.match(home, /usePressMotion\(\)/);
  assert.match(opportunity, /usePressMotion\(Boolean\(onPress\)\)/);
  assert.match(dashboard, /usePressMotion\(Boolean\(item\.onPress\)\)/);
});

test('existing swipe actions run through native gesture and spring handling', () => {
  const sharedUi = source('../components/InvestorUI.tsx');
  const swipeAction = sharedUi.slice(sharedUi.indexOf('export function SwipeAction'));
  assert.match(swipeAction, /Gesture\.Pan\(\)/);
  assert.match(swipeAction, /activeOffsetX\(\[-12, 12\]\)/);
  assert.match(swipeAction, /failOffsetY\(\[-8, 8\]\)/);
  assert.match(swipeAction, /directed > -40/);
  assert.match(swipeAction, /directed > 44/);
  assert.match(swipeAction, /runOnJS\(selectionFeedback\)\(\)/);
  assert.match(swipeAction, /withSpring\(/);
});

test('glass popups skip entrance motion until settings allow it', () => {
  const popup = source('../components/GlassPopupSurface.tsx');
  assert.match(popup, /motion\?\.motionSettingsReady && !motion\.reduceMotion/);
  assert.match(popup, /FadeInDown[\s\S]*springify\(\)/);
  assert.match(popup, /Platform\.OS !== 'web'/);
});

test('loading skeletons fade in without adding continuous feed animation', () => {
  const sharedUi = source('../components/InvestorUI.tsx');
  const home = source('../app/(tabs)/index.tsx');
  assert.match(sharedUi, /return <MotionReveal><Card>/);
  assert.match(home, /GlassEffectsProvider reflections=\{false\}/);
});
