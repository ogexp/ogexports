import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/account/messages.tsx', import.meta.url), 'utf8');

test('Support opens directly in live chat and still respects explicit section links', () => {
  assert.match(source, /useState<SupportMode>\('chat'\)/);
  assert.match(source, /params\.mode === 'help' \|\| params\.mode === 'chat' \|\| params\.mode === 'tickets'/);
  assert.match(source, /if \(params\.mode === 'tickets'\) \{/);
});

test('Help Center and Tickets are available from an accessible top-left popup', () => {
  assert.match(source, /supportMenuAnchor\.current\?\.measureInWindow/);
  assert.match(source, /testID="support-section-menu-trigger"/);
  assert.match(source, /<Modal[\s\S]*?visible=\{supportMenuVisible\}/);
  assert.match(source, /testID="support-section-menu-popup"/);
  assert.match(source, /testID=\{`support-section-option-\$\{section\.value\}`\}/);
  assert.match(source, /const otherSupportSections = supportSections\.filter\(section => section\.value !== mode\)/);
  assert.doesNotMatch(source, /accessibilityRole="tablist"|testID=\{`support-tab-/);
});

test('support popup contains no call or voice actions', () => {
  assert.doesNotMatch(source, /Voice call|Video call|Send call link|Schedule call|Record voice/i);
});

