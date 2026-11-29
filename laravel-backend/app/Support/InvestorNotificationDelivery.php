<?php

namespace App\Support;

use App\Models\InvestorNotificationEvent;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

final class InvestorNotificationDelivery
{
    /**
     * A first push-only attempt may receive its message in memory. We do not
     * persist that copy because it can contain private review details.
     *
     * @param  array{type:string,title:string,body:?string,data:array<string,mixed>}|null  $firstAttempt
     */
    public static function dispatch(int $id, ?array $firstAttempt = null): void
    {
        $event = InvestorNotificationEvent::query()->find($id);
        if (! $event || in_array($event->status, ['sent', 'no_devices'], true) || $event->attempts >= 5) {
            return;
        }

        $event->forceFill([
            'status' => 'sending',
            'attempts' => $event->attempts + 1,
            'attempted_at' => now(),
            'last_error' => null,
        ])->save();

        try {
            $user = User::query()->find($event->user_id);
            if (! $user || ! $user->hasRole('investor')) {
                $event->forceFill([
                    'status' => 'failed',
                    'last_error' => 'Investor account is no longer available.',
                ])->save();

                return;
            }

            $notification = $event->notification_id
                ? $event->notification()->first()
                : null;
            if ($notification) {
                $accepted = InvestorPushBridge::sendNotification($user, $notification, $event->event_id);
            } else {
                $payload = $firstAttempt ?? self::retryPayload($event);
                $accepted = InvestorPushBridge::sendPushOnly(
                    $user,
                    $payload['type'],
                    $payload['title'],
                    $payload['body'],
                    $payload['data'],
                    $event->event_id,
                );
            }

            $event->forceFill([
                'status' => $accepted === null ? 'failed' : ($accepted > 0 ? 'sent' : 'no_devices'),
                'accepted_devices' => $accepted ?? 0,
                'last_error' => $accepted === null ? 'Push delivery could not be confirmed.' : null,
                'sent_at' => $accepted === null ? null : now(),
            ])->save();
        } catch (Throwable $exception) {
            $event->forceFill([
                'status' => 'failed',
                'last_error' => 'Push delivery encountered an unexpected error.',
            ])->save();

            Log::warning('Investor notification delivery failed.', [
                'event_id' => $event->event_id,
                'error_type' => $exception::class,
            ]);
        }
    }

    /**
     * @return array{type:string,title:string,body:?string,data:array<string,mixed>}
     */
    private static function retryPayload(InvestorNotificationEvent $event): array
    {
        $campaign = $event->campaign;
        if ($campaign) {
            return [
                'type' => $event->type,
                'title' => $campaign->title,
                'body' => $campaign->body,
                'data' => [
                    'category' => $campaign->category,
                    'campaign_id' => $campaign->id,
                    'href' => $campaign->href,
                ],
            ];
        }

        $templateKey = $event->template_key ?: InvestorNotificationCatalog::keyForType($event->type);
        $template = $templateKey ? InvestorNotificationCatalog::get($templateKey) : null;

        return [
            'type' => $event->type,
            'title' => $template['title'] ?? 'OG Exports account update',
            'body' => $template['body'] ?? 'A new account update is ready. Open OG Exports to review it.',
            'data' => [
                'category' => $template['category'] ?? 'account',
                'template_key' => $templateKey,
                'href' => $template['href'] ?? '/account/notifications',
            ],
        ];
    }
}
