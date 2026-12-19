<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\InvestorNotificationCampaign;
use App\Models\User;
use App\Support\AuditsActions;
use App\Support\InvestorNotificationCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class InvestorNotificationCampaignController extends Controller
{
    public function catalog(): JsonResponse
    {
        $items = [];
        foreach (InvestorNotificationCatalog::all() as $key => $item) {
            $items[] = ['key' => $key, ...$item];
        }

        return response()->json(['data' => $items]);
    }

    public function index(): JsonResponse
    {
        $campaigns = InvestorNotificationCampaign::query()
            ->with('targetUser:id,name,email')
            ->withCount('events')
            ->withCount([
                'events as delivered_count' => fn ($query) => $query->where('status', 'sent'),
            ])
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $campaigns]);
    }

    public function investors(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $search = trim((string) ($data['search'] ?? ''));
        $investors = User::query()
            ->role('investor')
            ->where('account_status', 'active')
            ->whereNotNull('email_verified_at')
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search) {
                $query->where('name', 'like', '%'.$search.'%')
                    ->orWhere('email', 'like', '%'.$search.'%');
            }))
            ->orderBy('name')
            ->limit(50)
            ->get(['id', 'name', 'email']);

        return response()->json(['data' => $investors]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatedCampaign($request);
        $template = $this->manualTemplate($data['template_key']);
        $this->assertTemplateAudience($data['template_key'], $data['target_type']);
        $targetUser = $this->validateTarget($data);
        $enabled = (bool) ($data['enabled'] ?? false);
        $scheduledAt = $data['scheduled_at'] ?? null;
        if ($enabled && ! $scheduledAt) {
            $scheduledAt = now();
        }

        $campaign = InvestorNotificationCampaign::query()->create([
            'created_by' => $request->user()->id,
            'template_key' => $data['template_key'],
            'type' => $data['template_key'],
            'category' => $template['category'],
            'title' => trim($data['title'] ?? $template['title']),
            'body' => trim($data['body'] ?? $template['body']),
            'href' => $template['href'],
            'target_type' => $data['target_type'],
            'target_user_id' => $targetUser?->id,
            'scheduled_at' => $scheduledAt,
            'enabled' => $enabled,
            'status' => $enabled ? 'scheduled' : 'draft',
        ]);

        AuditsActions::log('investor_notification.campaign_created', 'investor_notifications', $request->user(), [
            'campaign_id' => $campaign->id,
            'target_type' => $campaign->target_type,
            'template_key' => $campaign->template_key,
        ]);

        return response()->json(['data' => $campaign->load('targetUser:id,name,email')], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $campaign = InvestorNotificationCampaign::query()->findOrFail($id);
        if (in_array($campaign->status, ['sent', 'sending'], true)) {
            throw ValidationException::withMessages([
                'campaign' => ['A sent or currently sending notification campaign cannot be changed.'],
            ]);
        }

        $data = $this->validatedCampaign($request, partial: true);
        $templateKey = $data['template_key'] ?? $campaign->template_key;
        $template = $this->manualTemplate($templateKey);
        $targetType = $data['target_type'] ?? $campaign->target_type;
        $targetUserId = array_key_exists('target_user_id', $data)
            ? $data['target_user_id']
            : $campaign->target_user_id;
        $this->assertTemplateAudience($templateKey, $targetType);
        $targetData = [
            'target_type' => $targetType,
            'target_user_id' => $targetUserId,
        ];
        $targetUser = $this->validateTarget($targetData);
        $enabled = array_key_exists('enabled', $data) ? (bool) $data['enabled'] : $campaign->enabled;
        $scheduledAt = array_key_exists('scheduled_at', $data) ? $data['scheduled_at'] : $campaign->scheduled_at;
        if ($enabled && ! $scheduledAt) {
            $scheduledAt = now();
        }

        $campaign->fill([
            'template_key' => $templateKey,
            'type' => $templateKey,
            'category' => $template['category'],
            'title' => trim($data['title'] ?? $campaign->title),
            'body' => trim($data['body'] ?? $campaign->body),
            'href' => $template['href'],
            'target_type' => $targetType,
            'target_user_id' => $targetUser?->id,
            'scheduled_at' => $scheduledAt,
            'enabled' => $enabled,
            'status' => $enabled ? 'scheduled' : 'disabled',
        ])->save();

        AuditsActions::log('investor_notification.campaign_updated', 'investor_notifications', $request->user(), [
            'campaign_id' => $campaign->id,
            'enabled' => $campaign->enabled,
            'status' => $campaign->status,
        ]);

        return response()->json(['data' => $campaign->fresh()->load('targetUser:id,name,email')]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedCampaign(Request $request, bool $partial = false): array
    {
        $required = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'template_key' => [$required, 'string', Rule::in(array_keys(InvestorNotificationCatalog::all()))],
            'title' => [$partial ? 'sometimes' : 'nullable', 'string', 'min:1', 'max:120'],
            'body' => [$partial ? 'sometimes' : 'nullable', 'string', 'min:1', 'max:1500'],
            'target_type' => [$required, 'string', Rule::in([
                'all_investors',
                'verified_investors',
                'pending_kyc',
                'active_investors',
                'individual',
            ])],
            'target_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'scheduled_at' => ['sometimes', 'nullable', 'date'],
            'enabled' => ['sometimes', 'boolean'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function manualTemplate(string $key): array
    {
        $template = InvestorNotificationCatalog::get($key);
        if (! $template || ! InvestorNotificationCatalog::allowsManualCampaign($key)) {
            throw ValidationException::withMessages([
                'template_key' => ['This notification is generated only from a verified account event.'],
            ]);
        }

        return $template;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function validateTarget(array $data): ?User
    {
        $targetType = $data['target_type'] ?? null;
        $userId = $data['target_user_id'] ?? null;
        if ($targetType === 'individual') {
            if (! is_numeric($userId)) {
                throw ValidationException::withMessages([
                    'target_user_id' => ['Choose an active, verified investor.'],
                ]);
            }

            $user = User::query()
                ->role('investor')
                ->where('account_status', 'active')
                ->whereNotNull('email_verified_at')
                ->find($userId);
            if (! $user) {
                throw ValidationException::withMessages([
                    'target_user_id' => ['Choose an active, verified investor.'],
                ]);
            }

            return $user;
        }

        if ($userId !== null) {
            throw ValidationException::withMessages([
                'target_user_id' => ['A specific investor is only used with the individual audience.'],
            ]);
        }

        return null;
    }

    private function assertTemplateAudience(string $templateKey, string $targetType): void
    {
        if (in_array($templateKey, [
            'vip_status_upgraded',
            'diamond_membership_unlocked',
            'exclusive_reward_unlocked',
            'investment_milestone_achieved',
        ], true) && $targetType !== 'individual') {
            throw ValidationException::withMessages([
                'target_type' => ['Choose the specific investor who qualified for this account benefit.'],
            ]);
        }
    }
}
