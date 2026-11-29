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

test('chat has a searchable, saved reply-language preference without claiming automatic translation', () => {
  assert.match(source, /testID="support-reply-language-trigger"/);
  assert.match(source, /Reply language preference/);
  assert.match(source, /AsyncStorage\.getItem\(replyLanguageStorageKey\)/);
  assert.match(source, /AsyncStorage\.setItem\(replyLanguageStorageKey, language\.code\)/);
  assert.match(source, /testID="support-reply-language-search"/);
  assert.match(source, /testID="support-reply-language-list"/);
  assert.match(source, /Chat messages are not translated automatically\./);
});

test('support popup contains no call or voice actions', () => {
  assert.doesNotMatch(source, /Voice call|Video call|Send call link|Schedule call|Record voice/i);
});

