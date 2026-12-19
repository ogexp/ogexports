<?php

namespace App\Support;

/**
 * The approved investor notification copy and its safe in-app destination.
 *
 * Business-event entries are emitted by verified application events. Only entries
 * marked manual_campaign may be sent from the administrator campaign composer.
 */
final class InvestorNotificationCatalog
{
    /** @var array<string, array{category:string,title:string,body:string,href:string,manual_campaign:bool,verified_credit_only?:bool}> */
    private const ITEMS = [
        'deposit_request_received' => ['category' => 'wallet', 'title' => 'Deposit Request Received', 'body' => 'Your deposit request has been successfully submitted and is awaiting verification.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false],
        'deposit_under_review' => ['category' => 'wallet', 'title' => 'Deposit Under Review', 'body' => 'Your deposit is currently being reviewed by our finance team.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false],
        'deposit_successfully_credited' => ['category' => 'wallet', 'title' => 'Deposit Successfully Credited', 'body' => 'Your deposit has been verified and successfully credited to your investment account.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false, 'verified_credit_only' => true],
        'deposit_request_declined' => ['category' => 'wallet', 'title' => 'Deposit Request Declined', 'body' => 'Your deposit request could not be approved. Please review the details or contact our support team.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false],
        'deposit_verification_pending' => ['category' => 'wallet', 'title' => 'Deposit Verification Pending', 'body' => 'We are awaiting confirmation of your deposit. You will be notified once verification is complete.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false],
        'deposit_transaction_unsuccessful' => ['category' => 'wallet', 'title' => 'Deposit Transaction Unsuccessful', 'body' => 'Your deposit could not be processed. Please check your payment details and try again.', 'href' => '/account/transactions?tab=Deposits', 'manual_campaign' => false],

        'withdrawal_request_received' => ['category' => 'wallet', 'title' => 'Withdrawal Request Received', 'body' => 'Your withdrawal request has been successfully submitted for processing.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],
        'withdrawal_under_review' => ['category' => 'wallet', 'title' => 'Withdrawal Under Review', 'body' => 'Your withdrawal request is currently undergoing financial verification.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],
        'withdrawal_approved' => ['category' => 'wallet', 'title' => 'Withdrawal Approved', 'body' => 'Your withdrawal request has been approved and is being prepared for disbursement.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],
        'withdrawal_processing' => ['category' => 'wallet', 'title' => 'Withdrawal Processing', 'body' => 'Your funds are being processed for transfer to your designated bank account.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],
        'withdrawal_successfully_processed' => ['category' => 'wallet', 'title' => 'Withdrawal Successfully Processed', 'body' => 'Your withdrawal has been successfully processed. Please check your registered bank account.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false, 'verified_transaction_only' => true],
        'withdrawal_request_declined' => ['category' => 'wallet', 'title' => 'Withdrawal Request Declined', 'body' => 'Your withdrawal request could not be approved. Please review the applicable details.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],
        'withdrawal_transaction_failed' => ['category' => 'wallet', 'title' => 'Withdrawal Transaction Failed', 'body' => 'Your withdrawal could not be completed. Please contact our support team for assistance.', 'href' => '/account/transactions?tab=Withdrawals', 'manual_campaign' => false],

        'kyc_completion_required' => ['category' => 'kyc', 'title' => 'Complete Your Identity Verification', 'body' => 'Verify your identity to unlock investment opportunities and access account services.', 'href' => '/account/kyc', 'manual_campaign' => false],
        'verification_documents_received' => ['category' => 'kyc', 'title' => 'Verification Documents Received', 'body' => 'Your KYC documents have been successfully submitted for verification.', 'href' => '/account/kyc', 'manual_campaign' => false],
        'identity_verification_in_progress' => ['category' => 'kyc', 'title' => 'Identity Verification in Progress', 'body' => 'Our compliance team is reviewing your submitted documents.', 'href' => '/account/kyc', 'manual_campaign' => false],
        'identity_successfully_verified' => ['category' => 'kyc', 'title' => 'Identity Successfully Verified', 'body' => 'Your identity verification is complete. You can now access eligible investment services.', 'href' => '/account/kyc', 'manual_campaign' => false],
        'additional_verification_required' => ['category' => 'kyc', 'title' => 'Additional Verification Required', 'body' => 'Your submitted documents require further attention. Please review and resubmit the necessary information.', 'href' => '/account/kyc', 'manual_campaign' => false],
        'verification_update_required' => ['category' => 'kyc', 'title' => 'Verification Update Required', 'body' => 'Your verification documents require an update. Please submit the latest documents to maintain account compliance.', 'href' => '/account/kyc', 'manual_campaign' => false],

        'investment_successfully_submitted' => ['category' => 'investment', 'title' => 'Investment Successfully Submitted', 'body' => 'Your investment request has been successfully received.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_application_under_review' => ['category' => 'investment', 'title' => 'Investment Application Under Review', 'body' => 'Your investment application is currently being evaluated by our investment team.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_successfully_approved' => ['category' => 'investment', 'title' => 'Investment Successfully Approved', 'body' => 'Your investment has been officially approved and registered.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_application_not_approved' => ['category' => 'investment', 'title' => 'Investment Application Not Approved', 'body' => 'Your investment application could not be approved. Please contact our team for further information.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_now_active' => ['category' => 'investment', 'title' => 'Investment Now Active', 'body' => 'Your investment is now active. View your investment details and track its progress.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_return_credited' => ['category' => 'wallet', 'title' => 'Investment Return Credited', 'body' => 'Your investment return has been credited to your account, subject to the applicable investment terms.', 'href' => '/account/transactions?tab=Investments', 'manual_campaign' => false, 'verified_credit_only' => true],
        'investment_maturity_reminder' => ['category' => 'investment', 'title' => 'Investment Maturity Reminder', 'body' => 'Your investment is approaching its scheduled maturity date. Review your investment details.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_reached_maturity' => ['category' => 'investment', 'title' => 'Investment Reached Maturity', 'body' => 'Your investment has reached its scheduled maturity date. Please review the available settlement details.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_successfully_closed' => ['category' => 'investment', 'title' => 'Investment Successfully Closed', 'body' => 'Your investment cycle has been completed. View your final investment statement.', 'href' => '/account/portfolio', 'manual_campaign' => false],

        'shipment_booking_initiated' => ['category' => 'trade', 'title' => 'Shipment Booking Initiated', 'body' => 'Your shipment booking process has been initiated.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_booking_confirmed' => ['category' => 'trade', 'title' => 'Shipment Booking Confirmed', 'body' => 'Your shipment booking has been officially confirmed.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'container_assigned' => ['category' => 'trade', 'title' => 'Container Successfully Assigned', 'body' => 'A container has been assigned to your shipment. Tracking details are now available.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'cargo_loading_in_progress' => ['category' => 'trade', 'title' => 'Cargo Loading in Progress', 'body' => 'Your shipment is currently undergoing cargo loading and preparation.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'container_received_at_port' => ['category' => 'trade', 'title' => 'Container Received at Port', 'body' => 'Your container has successfully entered the designated port terminal.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'container_loaded_on_vessel' => ['category' => 'trade', 'title' => 'Container Loaded on Vessel', 'body' => 'Your container has been successfully loaded onto the designated vessel.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_departed_origin_port' => ['category' => 'trade', 'title' => 'Shipment Departed Origin Port', 'body' => 'Your shipment has departed from the origin port and is now in transit.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_currently_in_transit' => ['category' => 'trade', 'title' => 'Shipment Currently in Transit', 'body' => 'Your container is progressing towards its designated destination port.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'transshipment_in_progress' => ['category' => 'trade', 'title' => 'Transshipment in Progress', 'body' => 'Your shipment is undergoing a scheduled transshipment operation.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_arrived_at_destination' => ['category' => 'trade', 'title' => 'Shipment Arrived at Destination', 'body' => 'Your container has arrived at the destination port.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'customs_clearance_in_progress' => ['category' => 'trade', 'title' => 'Customs Clearance in Progress', 'body' => 'Your shipment is currently undergoing destination customs clearance.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'customs_clearance_completed' => ['category' => 'trade', 'title' => 'Customs Clearance Completed', 'body' => 'Your shipment has successfully cleared destination customs.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_out_for_delivery' => ['category' => 'trade', 'title' => 'Shipment Out for Delivery', 'body' => 'Your container has been released for onward delivery.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'shipment_successfully_delivered' => ['category' => 'trade', 'title' => 'Shipment Successfully Delivered', 'body' => 'Your shipment has successfully reached its designated delivery destination.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],

        'investment_returns_generated' => ['category' => 'wallet', 'title' => 'Investment Returns Generated', 'body' => 'Returns have been generated from your investment activity, subject to the applicable terms.', 'href' => '/account/transactions?tab=Investments', 'manual_campaign' => false, 'verified_credit_only' => true],
        'returns_successfully_credited' => ['category' => 'wallet', 'title' => 'Returns Successfully Credited', 'body' => 'Your eligible investment returns have been credited to your available balance.', 'href' => '/account/transactions?tab=Investments', 'manual_campaign' => false, 'verified_credit_only' => true],
        'monthly_statement_available' => ['category' => 'wallet', 'title' => 'Monthly Investment Statement Available', 'body' => 'Your latest monthly investment statement is ready for review.', 'href' => '/account/reports', 'manual_campaign' => false],
        'transaction_confirmation_available' => ['category' => 'wallet', 'title' => 'Transaction Confirmation Available', 'body' => 'Your latest transaction receipt is available in your account.', 'href' => '/account/transactions', 'manual_campaign' => false],
        'account_balance_updated' => ['category' => 'wallet', 'title' => 'Account Balance Updated', 'body' => 'Your available account balance has been successfully updated.', 'href' => '/(tabs)/wallet', 'manual_campaign' => false],
        'scheduled_payment_reminder' => ['category' => 'investment', 'title' => 'Scheduled Payment Reminder', 'body' => 'A scheduled payment associated with your investment is approaching its due date.', 'href' => '/account/portfolio', 'manual_campaign' => false],
        'investment_settlement_completed' => ['category' => 'investment', 'title' => 'Investment Settlement Completed', 'body' => 'Your investment settlement has been successfully processed.', 'href' => '/account/portfolio', 'manual_campaign' => false, 'verified_credit_only' => true],

        'welcome_to_og_exports' => ['category' => 'account', 'title' => 'Welcome to OG Exports', 'body' => 'Your account has been successfully created. Welcome to OG Exports Investment Platform.', 'href' => '/account/notifications', 'manual_campaign' => false],
        'new_login_detected' => ['category' => 'security', 'title' => 'New Login Detected', 'body' => 'A new login to your account has been detected. Please review your account activity.', 'href' => '/account/security', 'manual_campaign' => false],
        'password_successfully_updated' => ['category' => 'security', 'title' => 'Password Successfully Updated', 'body' => 'Your account password has been successfully changed.', 'href' => '/account/security', 'manual_campaign' => false],
        'password_reset_requested' => ['category' => 'security', 'title' => 'Password Reset Requested', 'body' => 'A password reset request has been initiated for your account.', 'href' => '/account/security', 'manual_campaign' => false],
        'new_device_registered' => ['category' => 'security', 'title' => 'New Device Registered', 'body' => 'Your account has been accessed from a new device.', 'href' => '/account/security', 'manual_campaign' => false],
        'profile_successfully_updated' => ['category' => 'account', 'title' => 'Profile Successfully Updated', 'body' => 'Your account information has been successfully updated.', 'href' => '/account/profile', 'manual_campaign' => false],
        'account_access_restricted' => ['category' => 'security', 'title' => 'Account Access Restricted', 'body' => 'Certain account services are temporarily restricted. Please contact our compliance team.', 'href' => '/account/security', 'manual_campaign' => false],
        'account_successfully_activated' => ['category' => 'account', 'title' => 'Account Successfully Activated', 'body' => 'Your account is now active and ready to access available platform services.', 'href' => '/account/notifications', 'manual_campaign' => false],

        'vip_status_upgraded' => ['category' => 'account', 'title' => 'VIP Status Upgraded', 'body' => 'Your transaction volume has qualified you for an upgraded membership tier.', 'href' => '/account/profile', 'manual_campaign' => true],
        'diamond_membership_unlocked' => ['category' => 'account', 'title' => 'Diamond Membership Unlocked', 'body' => 'You have achieved Diamond status. Explore your exclusive membership benefits.', 'href' => '/account/profile', 'manual_campaign' => true],
        'exclusive_reward_unlocked' => ['category' => 'account', 'title' => 'Exclusive Reward Unlocked', 'body' => 'You have qualified for a new reward under the OG Exports Rewards Programme.', 'href' => '/account/profile', 'manual_campaign' => true],
        'exclusive_discount_available' => ['category' => 'account', 'title' => 'Exclusive Discount Available', 'body' => 'A new preferential discount is now available under your membership benefits.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => true],
        'investment_milestone_achieved' => ['category' => 'investment', 'title' => 'Investment Milestone Achieved', 'body' => 'Congratulations! You have reached a new milestone on your OG Exports journey.', 'href' => '/account/portfolio', 'manual_campaign' => true],

        'new_investment_opportunity' => ['category' => 'trade', 'title' => 'New Investment Opportunity Available', 'body' => 'Explore the latest investment opportunities available on the OG Exports platform.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'new_trade_opportunity' => ['category' => 'trade', 'title' => 'New Trade Project Announced', 'body' => 'A new trade project has been introduced. View its details and participation terms.', 'href' => '/(tabs)/opportunities', 'manual_campaign' => false],
        'app_maintenance_notice' => ['category' => 'account', 'title' => 'Scheduled Platform Maintenance', 'body' => 'We will be performing scheduled maintenance to enhance platform performance and reliability.', 'href' => '/account/notifications', 'manual_campaign' => true],
        'important_policy_update' => ['category' => 'account', 'title' => 'Important Policy Update', 'body' => 'Our platform policies have been updated. Please review the latest terms and conditions.', 'href' => '/account/notifications', 'manual_campaign' => true],
        'official_og_exports_notice' => ['category' => 'account', 'title' => 'Official Notice from OG Exports', 'body' => 'An important announcement is available. Please review the details in your account.', 'href' => '/account/notifications', 'manual_campaign' => true],
        'support_request_updated' => ['category' => 'support', 'title' => 'Your Support Request Has Been Updated', 'body' => 'Our support team has responded to your inquiry. View the latest response in your account.', 'href' => '/account/messages', 'manual_campaign' => false],
    ];

    /** @return array<string, array<string, mixed>> */
    public static function all(): array
    {
        return self::ITEMS;
    }

    /** @return array<string, mixed>|null */
    public static function get(string $key): ?array
    {
        return self::ITEMS[$key] ?? ($key === 'shipment_status_updated'
            ? [
                'category' => 'trade',
                'title' => 'Shipment Status Updated',
                'body' => 'A shipment status has been updated. Review the latest details in OG Exports.',
                'href' => '/(tabs)/opportunities',
                'manual_campaign' => false,
            ]
            : null);
    }

    public static function keyForType(string $type): ?string
    {
        foreach (self::ITEMS as $key => $item) {
            if ($key === $type) {
                return $key;
            }
        }

        return match ($type) {
            InvestorNotificationTypes::DEPOSIT_SUBMITTED => 'deposit_request_received',
            InvestorNotificationTypes::DEPOSIT_APPROVED => 'deposit_successfully_credited',
            InvestorNotificationTypes::DEPOSIT_REJECTED => 'deposit_request_declined',
            InvestorNotificationTypes::WITHDRAWAL_SUBMITTED => 'withdrawal_request_received',
            InvestorNotificationTypes::WITHDRAWAL_APPROVED => 'withdrawal_approved',
            InvestorNotificationTypes::WITHDRAWAL_REJECTED => 'withdrawal_request_declined',
            InvestorNotificationTypes::KYC_SUBMITTED => 'verification_documents_received',
            InvestorNotificationTypes::KYC_APPROVED => 'identity_successfully_verified',
            InvestorNotificationTypes::KYC_REJECTED => 'verification_update_required',
            InvestorNotificationTypes::SHIPMENT_UPDATE => 'shipment_status_updated',
            InvestorNotificationTypes::INVESTMENT => 'investment_successfully_submitted',
            InvestorNotificationTypes::INVESTMENT_APPROVED => 'investment_successfully_approved',
            InvestorNotificationTypes::INVESTMENT_REJECTED => 'investment_application_not_approved',
            InvestorNotificationTypes::INVESTMENT_COMPLETED => 'investment_successfully_closed',
            InvestorNotificationTypes::OPPORTUNITY_PUBLISHED => 'new_trade_opportunity',
            InvestorNotificationTypes::SUPPORT_TICKET, InvestorNotificationTypes::NEW_MESSAGE => 'support_request_updated',
            default => null,
        };
    }

    public static function categoryForType(string $type): ?string
    {
        $key = self::keyForType($type);

        return $key ? self::get($key)['category'] : null;
    }

    public static function allowsManualCampaign(string $key): bool
    {
        return (bool) (self::ITEMS[$key]['manual_campaign'] ?? false);
    }

    /**
     * Resolve known shipment event text from an administrator-recorded milestone.
     *
     * @return array{key:string,category:string,title:string,body:string,href:string,manual_campaign:bool}
     */
    public static function forShipmentStatus(mixed $status): array
    {
        $normalized = is_string($status)
            ? strtolower(trim(preg_replace('/[^a-z0-9]+/i', '_', $status) ?? '', '_'))
            : '';

        $key = match ($normalized) {
            'booking_initiated', 'booking_started' => 'shipment_booking_initiated',
            'booking_confirmed' => 'shipment_booking_confirmed',
            'container_assigned' => 'container_assigned',
            'loading', 'loading_started', 'loading_in_progress', 'cargo_loading_in_progress' => 'cargo_loading_in_progress',
            'arrived_at_port', 'received_at_port', 'container_received_at_port' => 'container_received_at_port',
            'cargo_loaded', 'loading_completed', 'loaded_on_vessel', 'container_loaded_on_vessel' => 'container_loaded_on_vessel',
            'departed', 'departure', 'container_departed', 'vessel_departed', 'shipment_departed_origin_port' => 'shipment_departed_origin_port',
            'in_transit', 'shipping', 'transit', 'shipment_currently_in_transit' => 'shipment_currently_in_transit',
            'transshipment', 'transshipment_update', 'transshipment_in_progress' => 'transshipment_in_progress',
            'arrived', 'arrived_destination', 'arrival', 'shipment_arrived_at_destination' => 'shipment_arrived_at_destination',
            'customs', 'customs_processing', 'customs_started', 'custom_clearance', 'customs_clearance_in_progress' => 'customs_clearance_in_progress',
            'customs_completed', 'customs_cleared', 'customs_clearance_completed' => 'customs_clearance_completed',
            'out_for_delivery' => 'shipment_out_for_delivery',
            'delivered', 'shipment_successfully_delivered' => 'shipment_successfully_delivered',
            default => 'shipment_status_updated',
        };

        return ['key' => $key, ...self::get($key)];
    }
}
