import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const motion = read('lib/motion.tsx');
const navigation = read('app/_layout.tsx');
const controls = read('components/InvestorUI.tsx');
const dashboardCharts = read('components/BuyerDashboardCharts.tsx');
const buyerOverview = read('app/buyer-overview.tsx');
const shipmentList = read('app/buyer-shipments.tsx');
const timeline = read('components/BuyerShipmentTimeline.tsx');

test('page and component motion supports reduced motion, fades, slides, and scale entrances', () => {
  assert.match(motion, /variant = 'slide-up'/);
  assert.match(motion, /variant\?: 'fade' \| 'slide-up' \| 'scale-in'/);
  assert.match(motion, /if \(reduceMotion\)/);
  assert.match(navigation, /slide_from_left/);
  assert.match(navigation, /slide_from_right/);
});

test('tab screen re-entry visibly slides, crossfades, and scales without delaying taps', () => {
  assert.match(controls, /if \(reduceMotion \|\| !isHeaderlessTabRoute\)/);
  assert.match(controls, /Animated\.timing\(pageTransition/);
  assert.match(controls, /outputRange: \[18, 0\]/);
  assert.match(controls, /outputRange: \[0\.97, 1\]/);
  assert.match(controls, /isInteraction: false/);
  assert.match(controls, /transition\.stop\(\)/);
});

test('buttons, skeletons, and success feedback use bounded motion', () => {
  assert.match(controls, /android_ripple=/);
  assert.match(controls, /MOTION\.pressScale/);
  assert.match(controls, /Animated\.loop\(Animated\.timing\(shimmer/);
  assert.match(controls, /transform: \[\{ scale \}\]/);
});

test('dashboard animates non-financial counts and charts while preserving exact money rendering', () => {
  assert.match(dashboardCharts, /function AnimatedCount/);
  assert.match(dashboardCharts, /function AnimatedSpendBar/);
  assert.match(dashboardCharts, /function AnimatedStatusSegment/);
  assert.match(dashboardCharts, /money\(total, currency, \{ preserveSource: true \}\)/);
});

test('purchase and percentage counters animate real dashboard values and stop for reduced motion', () => {
  assert.match(motion, /export function MotionValueText/);
  assert.match(motion, /!motionSettingsReady \|\| reduceMotion/);
  assert.match(buyerOverview, /value=\{totalPurchaseValue\}/);
  assert.match(buyerOverview, /value=\{completedTradeValue\}/);
  assert.match(buyerOverview, /value=\{processingTradeValue\}/);
  assert.match(buyerOverview, /value=\{displayDiscountPercentage\}/);
  assert.match(buyerOverview, /accessibilityLabel=\{formatTradeCurrency\(totalPurchaseValue\)\}/);
});

test('shipment progress, milestones, and expand controls animate without ignoring reduced motion', () => {
  assert.match(shipmentList, /MotionProgress/);
  assert.match(shipmentList, /MotionReveal variant="slide-up"/);
  assert.match(shipmentList, /Animated\.timing\(rotation/);
  assert.match(shipmentList, /if \(!reduceMotion && Platform\.OS !== 'web'\)/);
  assert.match(timeline, /Math\.min\(index \* MOTION\.revealStagger, MOTION\.staggerCap\)/);
});
