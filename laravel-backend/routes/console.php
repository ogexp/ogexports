<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('news:sync-google')->hourly()->withoutOverlapping();

Artisan::command('investor-notifications:dispatch', function () {
    app(\App\Support\InvestorNotificationCampaignDispatcher::class)->run();
})->purpose('Send due investor notification campaigns and retry failed push deliveries');

Schedule::command('investor-notifications:dispatch')->everyMinute()->withoutOverlapping(5);
