import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const buyerMessages = read('../app/(buyer-tabs)/buyer-messages.tsx');
const supportMessages = read('../app/account/messages.tsx');
const supportOptions = read('../components/BuyerSupportOptions.tsx');
const liveChat = read('../app/buyer-live-chat.tsx');
const buyerTabs = read('../app/(buyer-tabs)/_layout.tsx');
const rootLayout = read('../app/_layout.tsx');

test('Buyer Messages opens a three-option support hub before live chat', () => {
  assert.match(buyerMessages, /initialMode="options"/);
  assert.match(supportOptions, /value: 'chat', label: 'Live chat'/);
  assert.match(supportOptions, /value: 'help', label: 'Help Center'/);
  assert.match(supportOptions, /value: 'tickets', label: 'Tickets'/);
  assert.match(supportOptions, /LinearGradient/);
  assert.match(supportOptions, /testID=\{`buyer-support-option-\$\{option\.value\}`\}/);
  assert.match(buyerMessages, /onOpenChat=\{\(\) => router\.push\('\/buyer-live-chat'/);
});

test('live chat is a separate screen with a back path to support options', () => {
  assert.match(liveChat, /initialMode="chat"/);
  assert.match(liveChat, /router\.replace\('\/\(buyer-tabs\)\/buyer-messages'\)/);
  assert.match(rootLayout, /Stack\.Screen name="buyer-live-chat"/);
  assert.match(supportMessages, /safeAreaTop=\{buyerMode && mode === 'chat'\}/);
});

test('support hub keeps the buyer tab bar visible while its content scrolls', () => {
  assert.match(buyerTabs, /keepNavigationVisible/);
  assert.match(buyerTabs, /pathname\.split\('\//);
  assert.match(buyerTabs, /TabBarBehaviorProvider alwaysVisible=\{keepNavigationVisible\}/);
});
