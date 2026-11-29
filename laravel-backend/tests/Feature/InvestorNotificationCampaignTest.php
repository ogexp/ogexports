<?php

use App\Models\AppNotification;
use App\Models\InvestorNotificationCampaign;
use App\Models\InvestorNotificationEvent;
use App\Models\User;
use App\Support\InvestorNotificationCatalog;
use App\Support\NotifiesUsers;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleSeeder::class);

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
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->first()->data['category'])->toBe('wallet');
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

    expect(InvestorNotificationCampaign::query()->first()->fresh()->status)->toBe('sent')
        ->and(InvestorNotificationCampaign::query()->first()->recipient_count)->toBe(1)
        ->and(AppNotification::query()->where('user_id', $this->investor->id)->count())->toBe(1)
        ->and(InvestorNotificationEvent::query()->where('campaign_id', 1)->count())->toBe(1);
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
});
