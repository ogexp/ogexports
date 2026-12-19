<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InvestorNotificationCampaign extends Model
{
    protected $fillable = [
        'created_by',
        'template_key',
        'type',
        'category',
        'title',
        'body',
        'href',
        'target_type',
        'target_user_id',
        'scheduled_at',
        'enabled',
        'status',
        'recipient_count',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'scheduled_at' => 'datetime',
            'sent_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function targetUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'target_user_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(InvestorNotificationEvent::class, 'campaign_id');
    }
}
