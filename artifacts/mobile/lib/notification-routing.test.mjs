import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationCategory } from './notification-categories.ts';
import { notificationHref, notificationTarget } from './notification-routing.ts';

test('push href opens the matching transaction tab', () => {
  const item = { data: { href: '/account/transactions?tab=Deposits', category: 'wallet' } };
  const target = notificationTarget(item);
  const href = notificationHref(item);

  assert.equal(target?.kind, 'transaction');
  assert.equal(target?.tab, 'Deposits');
  assert.equal(href && typeof href === 'object' ? href.pathname : null, '/account/transactions');
  assert.equal(href && typeof href === 'object' ? href.params.tab : null, 'Deposits');
});

test('security and account notices use safe in-app screens', () => {
  assert.equal(notificationHref({ data: { href: '/account/security' } }), '/account/security');
  assert.equal(notificationHref({ data: { href: '/account/profile' } }), '/account/profile');
});

test('new notification library types are assigned to their existing preference categories', () => {
  assert.equal(notificationCategory({ type: 'deposit_successfully_credited' }), 'wallet');
  assert.equal(notificationCategory({ type: 'identity_successfully_verified' }), 'kyc');
  assert.equal(notificationCategory({ type: 'shipment_successfully_delivered' }), 'trade');
  assert.equal(notificationCategory({ type: 'investment_return_credited' }), 'wallet');
  assert.equal(notificationCategory({ type: 'vip_status_upgraded' }), 'account');
});
