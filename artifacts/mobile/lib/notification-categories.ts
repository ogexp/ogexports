import { first, record } from './data';

export const NOTIFICATION_CATEGORIES = [
  { key: 'trade', label: 'Trade', icon: 'truck', legacy: ['marketUpdates'], description: 'Shipment and project updates' },
  { key: 'investment', label: 'Investment', icon: 'trending-up', legacy: ['marketUpdates'], description: 'Investment confirmations and status' },
  { key: 'wallet', label: 'Wallet', icon: 'credit-card', legacy: ['depositApproved', 'withdrawalCompleted', 'profitCredit'], description: 'Deposits, withdrawals and credits' },
  { key: 'kyc', label: 'KYC', icon: 'shield', legacy: ['kycUpdate', 'documentRequired'], description: 'Verification requests and status' },
  { key: 'support', label: 'Support', icon: 'help-circle', legacy: [], description: 'Support replies and ticket status updates' },
  { key: 'security', label: 'Security', icon: 'lock', legacy: [], description: 'Sign-in and account security activity' },
  { key: 'account', label: 'Account', icon: 'user', legacy: ['adminAnnounce'], description: 'Announcements and account notices' },
] as const;

export type NotificationCategoryKey = typeof NOTIFICATION_CATEGORIES[number]['key'];
export type NotificationCategoryLabel = typeof NOTIFICATION_CATEGORIES[number]['label'];
export type NotificationCategoryFilter = 'All' | NotificationCategoryLabel;

const categoryByKey = Object.fromEntries(
  NOTIFICATION_CATEGORIES.map(category => [category.key, category]),
) as Record<NotificationCategoryKey, typeof NOTIFICATION_CATEGORIES[number]>;

const categoryByType: Record<string, NotificationCategoryKey> = {
  shipment_update: 'trade',
  trade_update: 'trade',
  project_trade_update: 'trade',
  update: 'trade',
  investment: 'investment',
  investment_approved: 'investment',
  investment_rejected: 'investment',
  investment_completed: 'investment',
  payout_progress: 'investment',
  deposit: 'wallet',
  deposit_submitted: 'wallet',
  deposit_approved: 'wallet',
  deposit_rejected: 'wallet',
  deposit_cancelled: 'wallet',
  withdrawal: 'wallet',
  withdrawal_submitted: 'wallet',
  withdrawal_approved: 'wallet',
  withdrawal_rejected: 'wallet',
  profit: 'wallet',
  profit_credit: 'wallet',
  support_ticket: 'support',
  new_message: 'support',
  kyc_approved: 'kyc',
  kyc_rejected: 'kyc',
  kyc_submitted: 'kyc',
  document_required: 'kyc',
  security: 'security',
  security_alert: 'security',
  new_device: 'security',
  new_device_login: 'security',
  announcement: 'account',
  deposit_request_received: 'wallet',
  deposit_under_review: 'wallet',
  deposit_successfully_credited: 'wallet',
  deposit_request_declined: 'wallet',
  deposit_verification_pending: 'wallet',
  deposit_transaction_unsuccessful: 'wallet',
  withdrawal_request_received: 'wallet',
  withdrawal_under_review: 'wallet',
  withdrawal_processing: 'wallet',
  withdrawal_successfully_processed: 'wallet',
  withdrawal_request_declined: 'wallet',
  withdrawal_transaction_failed: 'wallet',
  kyc_completion_required: 'kyc',
  verification_documents_received: 'kyc',
  identity_verification_in_progress: 'kyc',
  identity_successfully_verified: 'kyc',
  additional_verification_required: 'kyc',
  verification_update_required: 'kyc',
  investment_application_received: 'investment',
  investment_application_under_review: 'investment',
  investment_successfully_activated: 'investment',
  returns_successfully_credited: 'wallet',
  investment_maturity_reminder: 'investment',
  investment_reached_maturity: 'investment',
  investment_position_closed: 'investment',
  shipment_booking_initiated: 'trade',
  shipment_booking_confirmed: 'trade',
  container_assigned: 'trade',
  shipment_loading_started: 'trade',
  shipment_loading_completed: 'trade',
  shipment_departed: 'trade',
  shipment_in_transit: 'trade',
  shipment_transshipment_update: 'trade',
  shipment_arrived_destination: 'trade',
  customs_processing_started: 'trade',
  customs_processing_completed: 'trade',
  shipment_out_for_delivery: 'trade',
  shipment_delivered: 'trade',
  shipment_status_updated: 'trade',
  monthly_statement_available: 'wallet',
  investment_returns_generated: 'wallet',
  new_investment_opportunity: 'trade',
  deposit_transaction_confirmation: 'wallet',
  withdrawal_transaction_confirmation: 'wallet',
  account_balance_updated: 'wallet',
  scheduled_payment_reminder: 'investment',
  welcome_to_og_exports: 'account',
  account_successfully_activated: 'account',
  password_successfully_updated: 'security',
  password_reset_requested: 'security',
  profile_details_updated: 'account',
  account_access_restricted: 'security',
  vip_status_upgraded: 'account',
  diamond_membership_unlocked: 'account',
  exclusive_reward_unlocked: 'account',
  exclusive_discount_available: 'account',
  investment_milestone_achieved: 'investment',
  new_trade_opportunity: 'trade',
  app_maintenance_notice: 'account',
  important_policy_update: 'account',
  support_request_updated: 'support',
  official_og_exports_notice: 'account',
  investment_successfully_submitted: 'investment',
  investment_successfully_approved: 'investment',
  investment_application_not_approved: 'investment',
  investment_now_active: 'investment',
  investment_return_credited: 'wallet',
  investment_successfully_closed: 'investment',
  cargo_loading_in_progress: 'trade',
  container_received_at_port: 'trade',
  container_loaded_on_vessel: 'trade',
  shipment_departed_origin_port: 'trade',
  shipment_currently_in_transit: 'trade',
  transshipment_in_progress: 'trade',
  shipment_arrived_at_destination: 'trade',
  customs_clearance_in_progress: 'trade',
  customs_clearance_completed: 'trade',
  shipment_successfully_delivered: 'trade',
  transaction_confirmation_available: 'wallet',
  investment_settlement_completed: 'investment',
  new_login_detected: 'security',
  new_device_registered: 'security',
  profile_successfully_updated: 'account',
};

export function notificationCategory(item: Record<string, unknown>): NotificationCategoryKey {
  const data = record(item.data ?? item.metadata ?? item.payload);
  const explicit = first(item, ['category'], first(data, ['category'])).toLowerCase();
  if (explicit in categoryByKey) return explicit as NotificationCategoryKey;

  const type = first(item, ['type', 'event_type'], first(data, ['type', 'event_type'])).toLowerCase();
  if (categoryByType[type]) return categoryByType[type];

  const context = [
    first(item, ['title', 'subject', 'body', 'message']),
    first(data, ['title', 'subject', 'body', 'message', 'resource_type', 'entity_type']),
  ].join(' ').toLowerCase();
  if (/security|device|sign.?in|password|two.?factor|2fa/.test(context)) return 'security';
  if (/kyc|verification|identity/.test(context)) return 'kyc';
  if (/deposit|withdraw|wallet|profit|credit|payout/.test(context)) return 'wallet';
  if (/investment|position|portfolio/.test(context)) return 'investment';
  if (/trade|project|shipment|container|opportunity/.test(context)) return 'trade';
  return 'account';
}

export function notificationCategoryLabel(category: NotificationCategoryKey): NotificationCategoryLabel {
  return categoryByKey[category].label;
}

export function isNotificationPreferenceEnabled(
  preferences: Record<string, unknown>,
  category: NotificationCategoryKey,
): boolean {
  if (typeof preferences[category] === 'boolean') return preferences[category] as boolean;
  const legacyKeys = categoryByKey[category].legacy;
  const legacyValues = legacyKeys
    .map(key => preferences[key])
    .filter((value): value is boolean => typeof value === 'boolean');
  return !(
    legacyValues.length > 0
    && legacyValues.length === legacyKeys.length
    && legacyValues.every(value => !value)
  );
}