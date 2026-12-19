import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/account/messages.tsx', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../components/InvestorLiveChat.tsx', import.meta.url), 'utf8');

test('support opens in the screenshot-matched live chat and accepts explicit section links', () => {
  assert.match(source, /const initialMode: SupportMode = params\.mode === 'tickets' \? 'tickets' : params\.mode === 'help' \? 'help' : 'chat'/);
  assert.match(source, /<InvestorLiveChat/);
  assert.match(source, /if \(params\.mode !== 'tickets'\) return;/);
  assert.match(source, /setMode\('tickets'\)/);
});

test('support popup exposes live chat, Help Center, and tickets accessibly', () => {
  assert.match(chat, /testID=\{popup === 'support' \? 'support-chat-menu'/);
  assert.match(chat, /OG EXPORTS · SUPPORT/);
  assert.match(chat, /\['chat', 'Live chat'/);
  assert.match(chat, /\['help', 'Help Center'/);
  assert.match(chat, /\['tickets', 'Tickets'/);
  assert.match(chat, /testID=\{`support-chat-menu-\$\{value\}`\}/);
  assert.match(chat, /accessibilityRole="button"/);
});

test('chat keeps its existing translation control and keyboard-safe composer', () => {
  assert.match(chat, /support-chat-language-button/);
  assert.match(chat, /TRANSLATE REPLIES TO/);
  assert.match(chat, /<KeyboardAvoidingView[^>]*behavior="padding" keyboardVerticalOffset=\{0\}/);
  assert.match(chat, /testID="support-chat-messages"/);
});

test('support messages remain text and do not offer voice or call actions', () => {
  assert.doesNotMatch(chat, /Voice call|Video call|Send call link|Schedule call|Record voice/i);
});
