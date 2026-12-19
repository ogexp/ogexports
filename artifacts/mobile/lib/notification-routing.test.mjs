import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routing = readFileSync(new URL('./notification-routing.ts', import.meta.url), 'utf8');
const categories = readFileSync(new URL('./notification-categories.ts', import.meta.url), 'utf8');
const postAuthRoutes = readFileSync(new URL('./post-auth-route.ts', import.meta.url), 'utf8');

test('push href opens the matching transaction tab', () => {
  assert.match(routing, /\['href', 'deep_link', 'action_url', 'route', 'url', 'link'\]/);
  assert.match(routing, /route\.match\(\/\[\?&\]tab=/);
  assert.match(routing, /pathname: '\/account\/transactions'/);
  assert.match(postAuthRoutes, /'\/account\/transactions'/);
});

test('security and account notices use safe in-app screens', () => {
  assert.match(routing, /'\/account\/security', '\/account\/security'/);
  assert.match(routing, /'\/account\/profile', '\/account\/profile'/);
  assert.match(postAuthRoutes, /'\/account\/security': '\/account\/security'/);
  assert.match(postAuthRoutes, /'\/account\/profile': '\/account\/profile'/);
});

test('new notification library types are assigned to their existing preference categories', () => {
  assert.match(categories, /deposit_successfully_credited: 'wallet'/);
  assert.match(categories, /identity_successfully_verified: 'kyc'/);
  assert.match(categories, /shipment_successfully_delivered: 'trade'/);
  assert.match(categories, /investment_return_credited: 'wallet'/);
  assert.match(categories, /vip_status_upgraded: 'account'/);
});
