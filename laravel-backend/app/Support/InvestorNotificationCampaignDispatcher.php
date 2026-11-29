<?php

namespace App\Support;

use App\Models\InvestorNotificationCampaign;
use App\Models\InvestorNotificationEvent;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

final class InvestorNotificationCampaignDispatcher
{
    public function run(): void
    {
        $this->retryFailedEvents();
        $campaignIds = InvestorNotificationCampaign::query()
            ->where('enabled', true)
            ->whereNotNull('scheduled_at')
            ->where('scheduled_at', '<=', now())
            ->where(function ($query) {
                $query->where('status', 'scheduled')
                    ->orWhere(function ($query) {
                        $query->where('status', 'sending')
                            ->where('updated_at', '<', now()->subMinutes(10));
                    });
            })
            ->orderBy('scheduled_at')
            ->limit(20)
            ->pluck('id');

        foreach ($campaignIds as $id) {
            $this->sendCampaign((int) $id);
        }
    }

    private function retryFailedEvents(): void
    {
        $events = InvestorNotificationEvent::query()
            ->whereIn('status', ['pending', 'failed', 'sending'])
            ->where('attempts', '<', 5)
            ->where(function ($query) {
                $query->where(function ($pending) {
                    $pending->whereIn('status', ['pending', 'failed'])
                        ->where(function ($attempt) {
                            $attempt->whereNull('attempted_at')
                                ->orWhere('attempted_at', '<', now()->subMinutes(2));
                        });
                })->orWhere(function ($sending) {
                    $sending->where('status', 'sending')
                        ->where('attempted_at', '<', now()->subMinutes(10));
                });
            })
            ->orderBy('id')
            ->limit(100)
            ->pluck('id');

        foreach ($events as $id) {
            InvestorNotificationDelivery::dispatch((int) $id);
        }
    }

    private function sendCampaign(int $id): void
    {
        $campaign = DB::transaction(function () use ($id) {
            $campaign = InvestorNotificationCampaign::query()->lockForUpdate()->find($id);
            if (! $campaign
                || ! $campaign->enabled
                || ! in_array($campaign->status, ['scheduled', 'sending'], true)
                || ! $campaign->scheduled_at
                || $campaign->scheduled_at->isFuture()) {
                return null;
            }

            $campaign->forceFill(['status' => 'sending'])->save();

            return $campaign;
        });

        if (! $campaign) {
            return;
        }

        try {
            $recipients = $this->recipients($campaign);
            $recipientCount = 0;

            $recipients->chunkById(100, function ($users) use ($campaign, &$recipientCount): void {
                foreach ($users as $user) {
                    $recipientCount++;
                    NotifiesUsers::notify(
                        $user,
                        $campaign->type,
                        $campaign->title,
                        $campaign->body,
                        [
                            'category' => $campaign->category,
                            'campaign_id' => $campaign->id,
                            'notification_event_key' => 'campaign:'.$campaign->id.':user:'.$user->id,
                            'href' => $campaign->href,
                        ],
                    );
                }
            });

            $campaign->forceFill([
                'status' => 'sent',
                'enabled' => false,
                'recipient_count' => $recipientCount,
                'sent_at' => now(),
            ])->save();
        } catch (Throwable $exception) {
            $campaign->forceFill(['status' => 'scheduled'])->save();
            Log::warning('Investor notification campaign dispatch failed.', [
                'campaign_id' => $campaign->id,
                'error_type' => $exception::class,
            ]);
        }
    }

    private function recipients(InvestorNotificationCampaign $campaign)
    {
        $query = User::query()
            ->role('investor')
            ->where('account_status', 'active')
            ->whereNotNull('email_verified_at')
            ->orderBy('id');

        return match ($campaign->target_type) {
            'individual' => $query->whereKey($campaign->target_user_id),
            'verified_investors' => $query->whereHas('latestInvestorKycApplication', fn ($q) => $q->whereIn('status', ['verified', 'approved'])),
            'pending_kyc' => $query->where(function ($q) {
                $q->whereDoesntHave('latestInvestorKycApplication')
                    ->orWhereHas('latestInvestorKycApplication', fn ($kyc) => $kyc->whereIn('status', ['pending', 'review', 'submitted']));
            }),
            'active_investors' => $query->whereHas('investments', fn ($q) => $q->where('status', 'active')),
            default => $query,
        };
    }
}
