<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('investor_notification_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('template_key', 80);
            $table->string('type', 80);
            $table->string('category', 24);
            $table->string('title', 120);
            $table->text('body');
            $table->string('href', 255);
            $table->string('target_type', 40);
            $table->foreignId('target_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('scheduled_at')->nullable();
            $table->boolean('enabled')->default(false);
            $table->string('status', 20)->default('draft');
            $table->unsignedInteger('recipient_count')->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->index(['enabled', 'status', 'scheduled_at'], 'investor_notif_campaign_due_idx');
        });

        Schema::create('investor_notification_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('campaign_id')->nullable()
                ->constrained('investor_notification_campaigns')->nullOnDelete();
            $table->string('event_key', 150);
            $table->uuid('event_id')->unique();
            $table->unsignedBigInteger('notification_id')->nullable()->index();
            $table->string('type', 80);
            $table->string('template_key', 80)->nullable();
            $table->string('status', 20)->default('pending');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->unsignedInteger('accepted_devices')->default(0);
            $table->text('last_error')->nullable();
            $table->timestamp('attempted_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'event_key'], 'investor_notif_event_user_key_unique');
            $table->index(['status', 'attempted_at'], 'investor_notif_event_retry_idx');
            $table->index(['campaign_id', 'status'], 'investor_notif_event_campaign_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('investor_notification_events');
        Schema::dropIfExists('investor_notification_campaigns');
    }
};
