import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/account/messages.tsx', import.meta.url), 'utf8');

test('Support opens directly in live chat and still respects explicit section links', () => {
  assert.match(source, /useState<SupportMode>\('chat'\)/);
  assert.match(source, /params\.mode === 'help' \|\| params\.mode === 'chat' \|\| params\.mode === 'tickets'/);
  assert.match(source, /if \(params\.mode === 'tickets'\) \{/);
});

test('all support sections are available from an accessible header three-dot popup', () => {
  assert.match(source, /supportMenuAnchor\.current\?\.measureInWindow/);
  assert.match(source, /testID="support-section-menu-trigger"/);
  assert.match(source, /Feather name="more-vertical"/);
  assert.match(source, /<Stack\.Screen options=\{\{ headerRight: \(\) => supportMenuButton \}\} \/>/);
  assert.match(source, /showHeader=\{mode !== 'chat'\}/);
  assert.match(source, /subtitle=\{mode === 'chat' \? undefined/);
  assert.doesNotMatch(source, /subtitle=.*Messages with OG Exports support/);
  assert.match(source, /<Modal[\s\S]*?visible=\{supportMenuVisible\}/);
  assert.match(source, /testID="support-section-menu-popup"/);
  assert.match(source, /testID=\{`support-section-option-\$\{section\.value\}`\}/);
  assert.match(source, /accessibilityState=\{\{ selected \}\}/);
  assert.match(source, /OG EXPORTS · SUPPORT/);
  assert.doesNotMatch(source, /accessibilityRole="tablist"|testID=\{`support-tab-/);
});

test('chat does not show a reply-language preference or picker', () => {
  assert.doesNotMatch(source, /SUPPORT_REPLY_LANGUAGE|Reply language preference|Chat language|support-reply-language|Search languages/);
  assert.match(source, /testID="support-chat-messages"/);
});

test('chat composer uses automatic keyboard offset below the native header', () => {
  assert.match(source, /<KeyboardAvoidingView[^>]*behavior="padding"[^>]*automaticOffset/);
  assert.match(source, /<KeyboardAvoidingView[\s\S]*?testID="support-chat-message-input"[\s\S]*?<\/KeyboardAvoidingView>/);
});

test('support popup contains no call or voice actions', () => {
  assert.doesNotMatch(source, /Voice call|Video call|Send call link|Schedule call|Record voice/i);
});

