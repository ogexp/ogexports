<?php

namespace App\Support;

use App\Models\AppNotification;
use App\Models\InvestorNotificationEvent;
use App\Models\User;
use App\Services\NotificationMailer;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class NotifiesUsers
{
    public static function notify(User $user, string $type, string $title, ?string $body = null, ?array $data = null): ?AppNotification
    {
        if (! $user->hasRole('investor')) {
            return self::shouldDeliverInApp($user, $type)
                ? AppNotification::create([
                    'user_id' => $user->id,
                    'type' => $type,
                    'title' => $title,
                    'body' => $body,
                    'data' => $data,
                    'created_at' => now(),
                ])
                : null;
        }

        [$title, $body, $data] = self::standardizeInvestorCopy($type, $title, $body, $data ?? []);
        $templateKey = InvestorNotificationCatalog::keyForType($type);
        $template = $templateKey ? InvestorNotificationCatalog::get($templateKey) : null;
        $creditId = $data['wallet_transaction_id'] ?? $data['transaction_id'] ?? null;
        $hasTransactionId = is_int($creditId)
            ? $creditId > 0
            : (is_string($creditId) && ctype_digit($creditId) && (int) $creditId > 0);
        $requiresVerifiedCredit = (bool) ($template['verified_credit_only'] ?? false);
        $requiresVerifiedTransaction = (bool) ($template['verified_transaction_only'] ?? false);
        $hasVerifiedFinancialRecord = (! $requiresVerifiedCredit && ! $requiresVerifiedTransaction)
            || ($requiresVerifiedCredit && ($data['verified_credit'] ?? false) === true && $hasTransactionId)
            || ($requiresVerifiedTransaction && ($data['verified_transaction'] ?? false) === true && $hasTransactionId);
        if (! $hasVerifiedFinancialRecord) {
            Log::warning('Investor notification skipped because a verified financial record was missing.', [
                'notification_type' => $type,
            ]);

            return null;
        }

        $eventKey = self::eventKey($user, $type, $data);

        [$event, $notification, $created] = DB::transaction(function () use ($user, $type, $title, $body, $data, $eventKey) {
            $event = InvestorNotificationEvent::query()->firstOrCreate(
                ['user_id' => $user->id, 'event_key' => $eventKey],
                [
                    'campaign_id' => is_numeric($data['campaign_id'] ?? null) ? (int) $data['campaign_id'] : null,
                    'event_id' => (string) Str::uuid(),
                    'type' => $type,
                    'template_key' => is_string($data['template_key'] ?? null) ? $data['template_key'] : null,
                    'status' => 'pending',
                ],
            );

            if (! $event->wasRecentlyCreated) {
                return [
                    $event,
                    $event->notification_id ? AppNotification::query()->find($event->notification_id) : null,
                    false,
                ];
            }

            $notification = self::shouldDeliverInApp($user, $type)
                ? AppNotification::query()->create([
                    'user_id' => $user->id,
                    'type' => $type,
                    'title' => $title,
                    'body' => $body,
                    'data' => $data,
                    'created_at' => now(),
                ])
                : null;

            if ($notification) {
                $event->forceFill(['notification_id' => $notification->id])->save();
            }

            return [$event, $notification, true];
        });

        if ($created) {
            DB::afterCommit(static function () use ($event, $notification, $type, $title, $body, $data): void {
                $payload = $notification ? null : [
                    'type' => $type,
                    'title' => $title,
                    'body' => $body,
                    'data' => $data,
                ];
                InvestorNotificationDelivery::dispatch($event->id, $payload);
            });
        }

        return $notification;
    }

    /**
     * @param  array<string, string|int|float|null>  $emailVars
     */
    public static function notifyAndEmail(
        User $user,
        string $type,
        string $title,
        ?string $body = null,
        ?array $data = null,
        ?string $emailSlug = null,
        array $emailVars = []
    ): ?AppNotification {
        $notification = self::notify($user, $type, $title, $body, $data);

        if ($emailSlug) {
            NotificationMailer::sendTemplated($user, $emailSlug, array_merge([
                'title' => $title,
                'body' => $body ?? '',
                'portal_url' => config('app.frontend_url', config('app.url')),
            ], $emailVars));
        }

        return $notification;
    }

    /**
     * @param  array<string, string|int|float|null>  $emailVars
     */
    public static function notifyManyAndEmail(
        iterable $users,
        string $type,
        string $title,
        ?string $body = null,
        ?array $data = null,
        ?string $emailSlug = null,
        array $emailVars = []
    ): void {
        foreach ($users as $user) {
            self::notifyAndEmail($user, $type, $title, $body, $data, $emailSlug, $emailVars);
        }
    }

    public static function notifyMany(iterable $users, string $type, string $title, ?string $body = null, ?array $data = null): void
    {
        foreach ($users as $user) {
            self::notify($user, $type, $title, $body, $data);
        }
    }

    private static function shouldDeliverInApp(User $user, string $type): bool
    {
        if (! $user->hasRole('investor')) {
            return true;
        }

        $user->loadMissing('profile');
        $prefs = is_array($user->profile?->meta['notification_prefs'] ?? null)
            ? $user->profile->meta['notification_prefs']
            : [];

        if ($prefs === []) {
            return true;
        }

        if (array_key_exists('inApp', $prefs) && ! $prefs['inApp']) {
            return false;
        }

        $prefKey = InvestorNotificationPrefMap::prefKeyForType($type);
        if (array_key_exists($prefKey, $prefs) && $prefs[$prefKey] === false) {
            return false;
        }

        $legacyPrefKey = InvestorNotificationPrefMap::legacyPrefKeyForType($type);
        if (! array_key_exists($prefKey, $prefs)
            && $legacyPrefKey !== null
            && array_key_exists($legacyPrefKey, $prefs)
            && $prefs[$legacyPrefKey] === false) {
            return false;
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private static function standardizeInvestorCopy(string $type, string $title, ?string $body, array $data): array
    {
        $templateKey = InvestorNotificationCatalog::keyForType($type);
        if ($type === InvestorNotificationTypes::SHIPMENT_UPDATE) {
            $templateKey = InvestorNotificationCatalog::forShipmentStatus($data['status'] ?? $data['stage'] ?? null)['key'];
        }

        $template = $templateKey ? InvestorNotificationCatalog::get($templateKey) : null;
        if ($template && ! is_numeric($data['campaign_id'] ?? null)) {
            $title = $template['title'];
            $body = $template['body'];
            $data['template_key'] = $templateKey;
        }

        $category = $template['category']
            ?? InvestorNotificationCatalog::categoryForType($type)
            ?? InvestorNotificationPrefMap::prefKeyForType($type)
            ?? 'account';

        $data['category'] = $category;
        if ($templateKey !== null && ! isset($data['template_key'])) {
            $data['template_key'] = $templateKey;
        }

        $data['href'] = self::investorHref($data, $template['href'] ?? null);

        return [$title, $body, $data];
    }

    /**
     * Normalize old web-portal URLs into existing mobile routes.
     *
     * @param  array<string, mixed>  $data
     */
    private static function investorHref(array $data, ?string $fallback): string
    {
        $depositId = $data['deposit_id'] ?? null;
        if (is_int($depositId) || (is_string($depositId) && ctype_digit($depositId))) {
            return '/account/transactions?tab=Deposits&search='.rawurlencode((string) $depositId);
        }

        $withdrawalId = $data['withdrawal_id'] ?? null;
        if (is_int($withdrawalId) || (is_string($withdrawalId) && ctype_digit($withdrawalId))) {
            return '/account/transactions?tab=Withdrawals&search='.rawurlencode((string) $withdrawalId);
        }

        $walletTransactionId = $data['wallet_transaction_id'] ?? null;
        if (is_int($walletTransactionId) || (is_string($walletTransactionId) && ctype_digit($walletTransactionId))) {
            $tab = match ($data['transaction_type'] ?? null) {
                'deposit' => 'Deposits',
                'withdrawal' => 'Withdrawals',
                default => 'Investments',
            };

            return '/account/transactions?tab='.$tab.'&search='.rawurlencode((string) $walletTransactionId);
        }

        $investmentId = $data['investment_id'] ?? null;
        if (is_int($investmentId) || (is_string($investmentId) && ctype_digit($investmentId))) {
            return '/position/'.rawurlencode((string) $investmentId);
        }

        $projectId = $data['project_id'] ?? null;
        if (is_int($projectId) || (is_string($projectId) && ctype_digit($projectId))) {
            return '/project/'.rawurlencode((string) $projectId);
        }

        $href = $data['href'] ?? null;
        if (is_string($href)
            && str_starts_with($href, '/')
            && ! str_starts_with($href, '//')
            && ! str_contains($href, '\\')
            && preg_match('/[\x00-\x1f]/', $href) !== 1
            && preg_match('#^/(?:account/|wallet/|\(tabs\)/|project/|position/)#', $href) === 1) {
            return $href;
        }

        return $fallback ?? '/account/notifications';
    }

    /**
     * Stable per-user event key, including the actual status for legitimate later
     * transitions. A server-generated one-off key is used when an event has no
     * durable business identifier, rather than merging unrelated identical copy.
     *
     * @param  array<string, mixed>  $data
     */
    private static function eventKey(User $user, string $type, array $data): string
    {
        $explicit = $data['notification_event_key'] ?? $data['event_key'] ?? null;
        if (is_string($explicit) && trim($explicit) !== '') {
            return mb_substr(trim($explicit), 0, 150);
        }

        foreach ([
            'deposit_id',
            'withdrawal_id',
            'trade_update_id',
            'kyc_id',
            'application_id',
            'investment_id',
            'transaction_id',
            'ticket_id',
            'message_id',
            'announcement_id',
            'report_id',
            'project_id',
            'wallet_transaction_id',
            'profile_id',
        ] as $key) {
            $id = $data[$key] ?? null;
            if (! is_int($id) && ! (is_string($id) && $id !== '')) {
                continue;
            }

            $status = $data['transaction_status']
                ?? $data['payout_status']
                ?? $data['status']
                ?? $data['support_event']
                ?? '';
            $version = $data['event_version'] ?? $data['updated_at'] ?? '';

            return hash('sha256', implode('|', [
                $user->id,
                $type,
                $key,
                (string) $id,
                is_scalar($status) ? (string) $status : '',
                is_scalar($version) ? (string) $version : '',
            ]));
        }

        return 'adhoc:'.Str::uuid();
    }
}
