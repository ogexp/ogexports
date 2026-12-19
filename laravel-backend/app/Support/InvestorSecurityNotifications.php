<?php

namespace App\Support;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

final class InvestorSecurityNotifications
{
    /**
     * Save a login audit event and alert an investor only for a device signature
     * that has not appeared in their successful login history before.
     *
     * @param  array<string, mixed>  $meta
     */
    public static function successfulLogin(User $user, Request $request, string $action, array $meta = []): void
    {
        $userAgent = trim((string) $request->userAgent());
        $deviceFingerprint = hash('sha256', strtolower($userAgent !== '' ? $userAgent : 'unknown'));

        $previouslySeen = AuditLog::query()
            ->where('user_id', $user->id)
            ->whereIn('action', ['login.success', 'login.mobile_success', 'login.2fa_success'])
            ->where(function ($query) use ($deviceFingerprint, $userAgent) {
                $query->where('meta->device_fingerprint', $deviceFingerprint);
                if ($userAgent !== '') {
                    $query->orWhere('meta->user_agent', $userAgent);
                }
            })
            ->exists();

        $meta['user_agent'] = $userAgent;
        $meta['device'] = $meta['device'] ?? UserAgentParser::parseDevice($userAgent);
        $meta['device_fingerprint'] = $deviceFingerprint;
        AuditsActions::log($action, 'security', $user, $meta);

        if (! $user->hasRole('investor') || $previouslySeen) {
            return;
        }

        NotifiesUsers::notify(
            $user,
            'new_login_detected',
            'New Login Detected',
            'A new login to your account has been detected. Please review your account activity.',
            [
                'notification_event_key' => 'new-login-device:'.$deviceFingerprint,
                'href' => '/account/security',
            ],
        );
    }
}
