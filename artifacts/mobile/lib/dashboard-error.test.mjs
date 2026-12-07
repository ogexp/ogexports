import assert from 'node:assert/strict';
import test from 'node:test';
import { describeDashboardError } from './dashboard-error.ts';

test('expired sessions offer a safe sign-in recovery action', () => {
  const result = describeDashboardError({ status: 401 });
  assert.equal(result.kind, 'unauthorized');
  assert.equal(result.action, 'reauthenticate');
  assert.equal(result.actionLabel, 'Sign in again');
});

test('permission errors direct the investor to support', () => {
  const result = describeDashboardError({ status: 403 });
  assert.equal(result.kind, 'forbidden');
  assert.equal(result.action, 'support');
});

test('server failures and missing routes stay distinct from authentication', () => {
  assert.equal(describeDashboardError({ status: 404 }).kind, 'not-found');
  assert.equal(describeDashboardError({ status: 503 }).kind, 'server');
});

test('network and timeout errors show a connection retry', () => {
  assert.equal(describeDashboardError(new TypeError('Network request failed')).kind, 'network');
  assert.equal(describeDashboardError({ name: 'ApiRequestTimeoutError' }).kind, 'network');
});

test('unknown failures do not expose raw server details or URLs', () => {
  const result = describeDashboardError(new Error('Unexpected response from https://private.example'));
  assert.equal(result.kind, 'unknown');
  assert.doesNotMatch(result.message, /private\.example|https:/);
});
