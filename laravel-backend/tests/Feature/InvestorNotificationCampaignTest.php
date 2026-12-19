<?php

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\InvestorNotificationCampaign;
use App\Models\InvestorNotificationEvent;
use App\Models\User;
use App\Support\InvestorNotificationCatalog;
use App\Support\InvestorSecurityNotifications;
use App\Support\NotifiesUsers;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Http\Request as HttpRequest;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleSeeder::class);
    config([
        'services.investor_push.notification_url' => '',
        'services.investor_push.url' => '',
        'services.investor_push.replit_domains' => '',
        'services.investor_push.session_secret' => '',
    ]);
    Http::preventStrayRequests();

    $this->admin = User::factory()->create([
        'account_status' => 'active',
        'email_verified_at' => now(),
    ]);
    $this->admin->assignRole('admin');

    $this->investor = User::factory()->create([
        'account_status' => 'active',
        'email_verified_at' => now(),
    ]);
    $this->investor->assignRole('investor');
});

it('exposes the complete approved notification library and protects verified financial events', function () {
    expect(InvestorNotificationCatalog::all())->toHaveCount(68)
        ->and(InvestorNotificationCatalog::allowsManualCampaign('official_og_exports_notice'))->toBeTrue()
        ->and(InvestorNotificationCatalog::allowsManualCampaign('deposit_successfully_credited'))->toBeFalse()
        ->and(InvestorNotificationCatalog::get('returns_successfully_credited')['verified_credit_only'])->toBeTrue();
});

it('deduplicates the same investor event while retaining a real status transition', function () {
    $payload = [
        'deposit_id' => 415,
        'transaction_status' => 'pending',
        'href' => '/account/transactions?tab=Deposits',
    ];

    NotifiesUsers::notify($this->investor, 'deposit_submitted', 'Deposit received', 'Under review.', $payload);
    NotifiesUsers::notify($this->investor, 'deposit_submitted', 'Deposit received', 'Under review.', $payload);
    NotifiesUsers::notify($this->investor, 'deposit_submitted', 'Deposit under review', 'Still under review.', [
        ...$payload,
        'transaction_status' => 'under_review',
    ]);

    expect(AppNotification::query()->where('user_id', $this->investor->id)->count())->toBe(2)
        ->and(InvestorNotificationEvent::query()->where('user_id', $this->investor->id)->count())->toBe(2)
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->first()->data['category'])->toBe('wallet')
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->first()->title)->toBe('Deposit Request Received');
});

it('does not send investment-return notices without a confirmed wallet credit', function () {
    expect(NotifiesUsers::notify(
        $this->investor,
        'returns_successfully_credited',
        'Returns credited',
        'Your investment return has been credited.',
    ))->toBeNull()
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->count())->toBe(0)
        ->and(InvestorNotificationEvent::query()->where('user_id', $this->investor->id)->count())->toBe(0);
});

it('does not announce a completed withdrawal without verified payout evidence', function () {
    expect(NotifiesUsers::notify(
        $this->investor,
        'withdrawal_successfully_processed',
        'Withdrawal complete',
        'Your withdrawal was sent.',
    ))->toBeNull()
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->count())->toBe(0)
        ->and(InvestorNotificationEvent::query()->where('user_id', $this->investor->id)->count())->toBe(0);
});

it('alerts investors once when a previously unseen device logs in', function () {
    $request = HttpRequest::create('/api/auth/mobile-login', 'POST', [], [], [], [
        'HTTP_USER_AGENT' => 'OG Exports iOS 6.0',
    ]);

    InvestorSecurityNotifications::successfulLogin($this->investor, $request, 'login.mobile_success');
    InvestorSecurityNotifications::successfulLogin($this->investor, $request, 'login.mobile_success');

    $newDeviceRequest = HttpRequest::create('/api/auth/mobile-login', 'POST', [], [], [], [
        'HTTP_USER_AGENT' => 'OG Exports Android 6.0',
    ]);
    InvestorSecurityNotifications::successfulLogin($this->investor, $newDeviceRequest, 'login.mobile_success');

    expect(AuditLog::query()->where('user_id', $this->investor->id)->count())->toBe(3)
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->where('type', 'new_login_detected')->count())->toBe(2);
});

it('allows admins to schedule a manual campaign and dispatches it once', function () {
    $this->actingAs($this->admin)
        ->withHeader('Origin', 'http://localhost:5000')
        ->postJson('/api/admin/investor-notification-campaigns', [
            'template_key' => 'official_og_exports_notice',
            'title' => 'Important investor notice',
            'body' => 'Please review the latest platform update in OG Exports.',
            'target_type' => 'all_investors',
            'scheduled_at' => now()->subMinute()->toIso8601String(),
            'enabled' => true,
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'scheduled');

    $this->artisan('investor-notifications:dispatch')->assertExitCode(0);
    $this->artisan('investor-notifications:dispatch')->assertExitCode(0);

    $campaign = InvestorNotificationCampaign::query()->first();

    expect($campaign->fresh()->status)->toBe('sent')
        ->and($campaign->recipient_count)->toBe(1)
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->count())->toBe(1)
        ->and(InvestorNotificationEvent::query()->where('campaign_id', $campaign->id)->count())->toBe(1);
});

it('blocks investors and manual campaigns from impersonating verified financial events', function () {
    $this->actingAs($this->investor)
        ->withHeader('Origin', 'http://localhost:5000')
        ->postJson('/api/admin/investor-notification-campaigns', [
            'template_key' => 'official_og_exports_notice',
            'target_type' => 'all_investors',
            'enabled' => false,
        ])
        ->assertForbidden();

    $this->actingAs($this->admin)
        ->withHeader('Origin', 'http://localhost:5000')
        ->postJson('/api/admin/investor-notification-campaigns', [
            'template_key' => 'deposit_successfully_credited',
            'target_type' => 'all_investors',
            'enabled' => false,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('template_key');

    $this->actingAs($this->admin)
        ->withHeader('Origin', 'http://localhost:5000')
        ->postJson('/api/admin/investor-notification-campaigns', [
            'template_key' => 'vip_status_upgraded',
            'target_type' => 'all_investors',
            'enabled' => false,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('target_type');
});
