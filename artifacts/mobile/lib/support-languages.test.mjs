import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('./support-languages.ts', import.meta.url), 'utf8');
const languages = Array.from(
  source.matchAll(/\{ name: '([^']+)', code: '([^']+)' \}/g),
  match => ({ name: match[1], code: match[2] }),
);

test('support language picker includes a broad searchable language catalog', () => {
  assert.ok(languages.length >= 130, `Expected broad language coverage, got ${languages.length}`);
  assert.equal(new Set(languages.map(language => language.code)).size, languages.length);
  for (const expected of [
    ['Abkhaz', 'ab'],
    ['Acehnese', 'ace'],
    ['Arabic', 'ar'],
    ['English', 'en'],
    ['Urdu', 'ur'],
    ['Chinese (Simplified)', 'zh-CN'],
  ]) {
    assert.ok(languages.some(language => language.name === expected[0] && language.code === expected[1]));
  }
  assert.match(source, /\.sort\(\(left, right\) => left\.name\.localeCompare\(right\.name, 'en'\)\)/);
});
