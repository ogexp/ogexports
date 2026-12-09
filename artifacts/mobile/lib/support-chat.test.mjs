import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/account/messages.tsx', import.meta.url), 'utf8');

test('support chat accepts common images and office documents but excludes audio and video', () => {
  const mimeList = source.match(/const CHAT_ATTACHMENT_MIME_TYPES = \[([\s\S]*?)\] as const/);
  assert.ok(mimeList, 'chat attachment MIME allowlist is present');
  assert.match(mimeList[1], /image\/jpeg/);
  assert.match(mimeList[1], /image\/png/);
  assert.match(mimeList[1], /application\/pdf/);
  assert.match(mimeList[1], /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
  assert.doesNotMatch(mimeList[1], /audio|video|voice/i);
  assert.match(source, /const MAX_CHAT_ATTACHMENTS = 10/);
  assert.match(source, /MAX_CHAT_IMAGE_BYTES = 8 \* 1024 \* 1024/);
});

test('chat uploads selected files and sends the existing attachment message fields', () => {
  assert.match(source, /uploadInvestorFile\(/);
  assert.match(source, /attachment\.mimeType,\s*'messages',\s*apiOrigin/s);
  assert.match(source, /attachment_path:\s*path/);
  assert.match(source, /attachment_name:\s*attachment\.name/);
  assert.match(source, /attachment_mime:\s*attachment\.mimeType/);
  assert.match(source, /for \(const attachment of attachmentsToSend\)/);
  assert.match(source, /const basePath = `\$\{apiOrigin\.replace\(\/\\\/\+\$\/, ''\)\}\/`/);
});

test('chat supports native and web selection, removal, previews, and text-only sending', () => {
  assert.match(source, /ExpoFile\.pickFileAsync\(\{\s*multipleFiles: true/s);
  assert.match(source, /DocumentPicker\.getDocumentAsync\([\s\S]*?multiple: true/);
  assert.match(source, /testID="support-chat-selected-files"/);
  assert.match(source, /support-chat-remove-attachment-/);
  assert.match(source, /testID="support-chat-attach"/);
  assert.match(source, /testID="support-chat-send"/);
  assert.match(source, /if \(body\) \{\s*await send\.mutateAsync/s);
  assert.doesNotMatch(source, /Voice call|Video call|Send call link|Schedule call|Record voice/i);
});

