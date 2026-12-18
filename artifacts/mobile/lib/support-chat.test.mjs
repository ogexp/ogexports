import assert from 'node:assert/strict';
import test from 'node:test';
import { supportMessagePresentation } from './support-chat.ts';

test('uses the selected server-provided translation and keeps the original visible', () => {
  assert.deepEqual(
    supportMessagePresentation({
      message: 'Hello',
      translations: { ar: 'مرحبا' },
    }, 'Arabic'),
    { body: 'مرحبا', original: 'Hello' },
  );
});

test('reads nested translations and supports Urdu without inventing a translation', () => {
  assert.deepEqual(
    supportMessagePresentation({
      body: 'Your withdrawal is being reviewed.',
      translations: { ur: { text: 'آپ کی رقم نکلوانے کی درخواست کا جائزہ لیا جا رہا ہے۔' } },
    }, 'Urdu'),
    { body: 'آپ کی رقم نکلوانے کی درخواست کا جائزہ لیا جا رہا ہے۔', original: 'Your withdrawal is being reviewed.' },
  );
  assert.deepEqual(
    supportMessagePresentation({ body: 'No server translation is available.' }, 'Arabic'),
    { body: 'No server translation is available.', original: '' },
  );
});
