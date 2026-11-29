<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvestorNotificationEvent extends Model
{
    protected $fillable = [
        'user_id',
        'campaign_id',
        'event_key',
        'event_id',
        'notification_id',
        'type',
        'template_key',
        'status',
        'attempts',
        'accepted_devices',
        'last_error',
        'attempted_at',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'attempted_at' => 'datetime',
            'sent_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function notification(): BelongsTo
    {
        return $this->belongsTo(AppNotification::class);
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(InvestorNotificationCampaign::class, 'campaign_id');
    }
}
