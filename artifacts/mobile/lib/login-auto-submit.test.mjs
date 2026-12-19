import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { AUTO_SIGN_IN_DELAY_MS, AUTO_SIGN_IN_IDLE_MS, getLoginAttemptKey, isAutoSignInEligible } from './login-auto-submit.ts';

test('auto sign-in waits for a usable email, a password, and the investor API', () => {
  assert.equal(isAutoSignInEligible('investor@example.com', 'correct horse', 'https://api.example.com'), true);
  assert.equal(isAutoSignInEligible(' investor@example.com ', 'password', 'https://api.example.com'), true);
  assert.equal(isAutoSignInEligible('investor@example.com', '', 'https://api.example.com'), false);
  assert.equal(isAutoSignInEligible('not-an-email', 'password', 'https://api.example.com'), false);
  assert.equal(isAutoSignInEligible('investor@example.com', 'password', ''), false);
});

test('sign-in attempts deduplicate unchanged credentials without ignoring password changes', () => {
  assert.equal(getLoginAttemptKey(' Investor@example.com ', 'pass-one'), getLoginAttemptKey('investor@example.com', 'pass-one'));
  assert.notEqual(getLoginAttemptKey('investor@example.com', 'pass-one'), getLoginAttemptKey('investor@example.com', 'pass-two'));
  assert.equal(AUTO_SIGN_IN_DELAY_MS, 1000);
  assert.equal(AUTO_SIGN_IN_IDLE_MS, 2000);
});

test('login screen automatically submits after typing pauses and preserves verification challenges', () => {
  const login = readFileSync(new URL('../app/(auth)/login.tsx', import.meta.url), 'utf8');

  assert.match(login, /onSubmitEditing=\{\(\) => scheduleAutoSignIn\(email, password, AUTO_SIGN_IN_DELAY_MS\)\}/);
  assert.match(login, /setTimeout\(\(\) => \{[\s\S]*?submit\(nextEmail, nextPassword\)[\s\S]*?delay/);
  assert.match(login, /function updateEmail\(value: string\) \{[\s\S]*?clearAutoSignInTimer\(\)[\s\S]*?scheduleAutoSignIn\(value, password\)/);
  assert.match(login, /function updatePassword\(value: string\) \{[\s\S]*?clearAutoSignInTimer\(\)[\s\S]*?scheduleAutoSignIn\(email, value\)/);
  assert.match(login, /readTwoFactorLoginChallenge\(response\)/);
  assert.match(login, /openEmailVerification\(response\)/);
  assert.match(login, /router\.replace\(resolvePostAuthHref\(returnTo\)\)/);
});
