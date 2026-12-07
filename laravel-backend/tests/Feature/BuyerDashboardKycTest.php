<?php

use App\Models\KycApplication;
use App\Models\KycDocument;
use App\Models\User;
use App\Models\UserProfile;
use App\Support\BuyerProfileChecklist;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleSeeder::class);

    $this->buyer = User::factory()->create([
        'name' => 'Buyer Test',
        'account_status' => 'active',
    ]);
    $this->buyer->assignRole('buyer');
    UserProfile::query()->create([
        'user_id' => $this->buyer->id,
        'company_name' => 'Buyer Co',
        'country' => 'Pakistan',
    ]);
});

it('returns approved kyc_status when company application is approved', function () {
    KycApplication::query()->create([
        'user_id' => $this->buyer->id,
        'type' => 'company',
        'status' => 'approved',
        'submitted_at' => now()->subDay(),
        'reviewed_at' => now(),
    ]);

    $this->actingAs($this->buyer)
        ->withHeader('Origin', 'http://localhost:5000')
        ->getJson('/api/buyer/dashboard')
        ->assertOk()
        ->assertJsonPath('data.kyc_status', 'approved')
        ->assertJsonPath('data.kyc_approved', true);
});

it('returns approved kyc_status from profile meta even when a newer company application is pending', function () {
    KycApplication::query()->create([
        'user_id' => $this->buyer->id,
        'type' => 'company',
        'status' => 'approved',
        'submitted_at' => now()->subDays(2),
        'reviewed_at' => now()->subDay(),
    ]);

    KycApplication::query()->create([
        'user_id' => $this->buyer->id,
        'type' => 'company',
        'status' => 'pending',
        'submitted_at' => now(),
    ]);

    $this->buyer->profile->update([
        'meta' => [
            'kyc' => true,
            'kyc_complete' => true,
        ],
    ]);

    $this->actingAs($this->buyer->fresh())
        ->withHeader('Origin', 'http://localhost:5000')
        ->getJson('/api/buyer/dashboard')
        ->assertOk()
        ->assertJsonPath('data.kyc_status', 'approved')
        ->assertJsonPath('data.kyc_approved', true);
});

it('returns missing kyc_status when buyer has no application or meta', function () {
    $this->actingAs($this->buyer)
        ->withHeader('Origin', 'http://localhost:5000')
        ->getJson('/api/buyer/dashboard')
        ->assertOk()
        ->assertJsonPath('data.kyc_status', 'missing')
        ->assertJsonPath('data.kyc_approved', false);
});

it('marks company registration done on profile checklist when approved kyc has registration document', function () {
    $this->buyer->profile->update(['company_name' => null]);

    $kyc = KycApplication::query()->create([
        'user_id' => $this->buyer->id,
        'type' => 'company',
        'status' => 'approved',
        'submitted_at' => now()->subDay(),
        'reviewed_at' => now(),
    ]);

    foreach ([
        'company_registration',
        'import_license',
        'tax_registration',
        'kyc_documents',
    ] as $docType) {
        KycDocument::query()->create([
            'kyc_application_id' => $kyc->id,
            'doc_type' => $docType,
            'path' => "kyc/{$docType}.pdf",
            'original_name' => "{$docType}.pdf",
        ]);
    }

    // Legacy uploads remain stored but are no longer required checklist items.
    KycDocument::query()->create([
        'kyc_application_id' => $kyc->id,
        'doc_type' => 'banking_details',
        'path' => 'kyc/banking_details.pdf',
        'original_name' => 'banking_details.pdf',
    ]);

    $this->buyer->profile->update([
        'meta' => [
            'kyc' => true,
            'kyc_complete' => true,
            'import_license' => true,
            'tax_registration' => true,
            'banking_details' => true,
        ],
    ]);

    $response = $this->actingAs($this->buyer->fresh())
        ->withHeader('Origin', 'http://localhost:5000')
        ->getJson('/api/buyer/dashboard')
        ->assertOk()
        ->assertJsonPath('data.kyc_status', 'approved')
        ->assertJsonPath('data.profile_completion', 100);

    $checklist = $response->json('data.profile_checklist');
    expect($checklist)->toBeArray();
    expect($checklist)->toHaveCount(4);

    $byLabel = collect($checklist)->keyBy('label');
    expect($byLabel->get('Company Registration')['done'] ?? false)->toBeTrue()
        ->and($byLabel->get('Import License')['done'] ?? false)->toBeTrue()
        ->and($byLabel->get('Tax Registration')['done'] ?? false)->toBeTrue()
        ->and($byLabel->get('KYC Documents')['done'] ?? false)->toBeTrue()
        ->and($byLabel->has('Banking Details'))->toBeFalse();
});

it('does not require banking details in the buyer profile checklist when legacy data exists', function () {
    $kyc = KycApplication::query()->create([
        'user_id' => $this->buyer->id,
        'type' => 'company',
        'status' => 'pending',
        'submitted_at' => now(),
    ]);
    KycDocument::query()->create([
        'kyc_application_id' => $kyc->id,
        'doc_type' => 'banking_details',
        'path' => 'kyc/banking_details.pdf',
        'original_name' => 'banking_details.pdf',
    ]);
    $this->buyer->profile->update(['meta' => ['banking_details' => true]]);

    $checklist = BuyerProfileChecklist::build($this->buyer->fresh());
    $labels = collect($checklist)->pluck('label')->all();

    expect($checklist)->toHaveCount(4)
        ->and($labels)->not->toContain('Banking Details');
});
