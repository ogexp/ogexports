import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const route = readFileSync(new URL('../app/account/messages.tsx', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../components/InvestorLiveChat.tsx', import.meta.url), 'utf8');

test('Live chat opens as its own Buyer support screen while retaining API messaging', () => {
  assert.match(route, /const initialMode: SupportMode = params\.mode === 'tickets' \? 'tickets' : params\.mode === 'help' \? 'help' : 'chat'/);
  assert.match(route, /mode === 'chat'/);
  assert.match(route, /<Stack\.Screen options=\{\{ headerShown: false \}\}/);
  assert.match(route, /<InvestorLiveChat/);
  assert.match(route, /send\.mutateAsync\(\{ conversation: conversationId, data: \{ body: message\.trim\(\) \} \}\)/);
  assert.match(route, /refetchInterval: mode === 'chat' && conversationId \? 5_000 : false/);
});

test('chat matches the support layout and handles keyboard, translation, speech and sending', () => {
  for (const text of [
    'Buyer support',
    'Messages with OG Exports support',
    'Translate replies to',
    'support-chat-menu',
    'support-chat-language-button',
    'support-chat-messages',
    'Write a message to support',
    'support-chat-attachment',
    'support-chat-send',
    'Speech.speak',
    'Original',
    'keyboardShouldPersistTaps="handled"',
    'behavior="padding"',
  ]) {
    assert.ok(chat.includes(text), `missing live-chat UI element: ${text}`);
  }
  assert.match(chat, /width: '88%',\s+alignSelf: own \? 'flex-end' : 'flex-start'/);
  assert.match(chat, /ListEmptyComponent=\{\s*isLoading \?/);
  assert.match(chat, /editable=\{Boolean\(conversationId\) && !conversationError\}/);
});
