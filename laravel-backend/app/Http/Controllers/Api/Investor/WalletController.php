<?php

namespace App\Http\Controllers\Api\Investor;

use App\Http\Controllers\Concerns\PaginatesQueries;
use App\Http\Controllers\Controller;
use App\Models\Deposit;
use App\Models\Wallet;
use App\Models\WalletCurrencyConversion;
use App\Models\WalletTransaction;
use App\Models\Withdrawal;
use App\Support\ExchangeRateService;
use App\Support\FinancialTransactionIdResolver;
use App\Support\InvestorWithdrawalBreakdown;
use App\Support\UserDisplayCurrency;
use App\Support\WithdrawalTerms;
use App\Services\InvestorTransactionPdfGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WalletController extends Controller
{
    use PaginatesQueries;

    public function show(Request $request): JsonResponse
    {
        $user = $request->user()->loadMissing('profile');
        $defaultWalletCurrency = 'USD';

        $wallet = Wallet::query()->firstOrCreate(
            ['user_id' => $user->id],
            [
                'currency' => $defaultWalletCurrency,
                'available_balance' => 0,
                'pending_balance' => 0,
            ]
        );

        $walletCurrency = strtoupper(trim((string) ($wallet->currency ?: $defaultWalletCurrency)));

        $ratesPayload = ExchangeRateService::getRates();
        $breakdown = $this->buildDepositBreakdown($user->id);
        $withdrawalTerms = WithdrawalTerms::forCurrency($walletCurrency);

        return response()->json([
            'data' => [
                'id' => $wallet->id,
                'user_id' => $wallet->user_id,
                'currency' => $walletCurrency,
                'available_balance' => (float) $wallet->available_balance,
                'pending_balance' => (float) $wallet->pending_balance,
                'investable_balance' => (float) $wallet->available_balance,
                'deposit_breakdown' => $breakdown,
                'rates_as_of' => $ratesPayload['as_of'],
                'withdrawal_fee' => $withdrawalTerms['fee'],
                'withdrawal_fee_usd' => $withdrawalTerms['fee_usd'],
                'withdrawal_fee_currency' => $withdrawalTerms['fee_currency'],
                'minimum_withdrawal_amount' => $withdrawalTerms['minimum_withdrawal_amount'],
                'minimum_withdrawal_usd' => $withdrawalTerms['minimum_withdrawal_usd'],
                'minimum_withdrawal_currency' => $withdrawalTerms['minimum_withdrawal_currency'],
                'estimated_processing_time' => $withdrawalTerms['estimated_processing_time'],
            ],
        ]);
    }

    public function exchangeRates(): JsonResponse
    {
        $payload = ExchangeRateService::getRates();

        return response()->json([
            'data' => [
                'base' => 'USD',
                'rates' => $payload['rates'],
                'as_of' => $payload['as_of'],
            ],
        ]);
    }

    public function convertToUsd(Request $request): JsonResponse
    {
        $data = $request->validate([
            'confirmed' => ['required', 'accepted'],
            'expected_to_amount' => ['required', 'numeric', 'min:0'],
            'expected_exchange_rate' => ['required', 'numeric', 'gt:0'],
            'rates_as_of' => ['nullable', 'string', 'max:100'],
        ]);
        $user = $request->user();

        $wallet = Wallet::query()->firstOrCreate(
            ['user_id' => $user->id],
            ['currency' => 'USD', 'available_balance' => 0, 'pending_balance' => 0],
        );

        $result = DB::transaction(function () use ($wallet, $user, $data): array {
            $wallet = Wallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
            $fromCurrency = strtoupper(trim((string) $wallet->currency));

            if ($fromCurrency === 'USD') {
                return [
                    'status' => 'already_usd',
                    'currency' => 'USD',
                    'available_balance' => (float) $wallet->available_balance,
                ];
            }

            if (! ExchangeRateService::isSupported($fromCurrency)) {
                abort(422, 'This wallet currency cannot be converted to USD.');
            }
            if (abs((float) $wallet->pending_balance) > 0.0001) {
                abort(422, 'Wallet conversion is unavailable while funds are reserved.');
            }
            if (Deposit::query()
                ->where('investor_id', $wallet->user_id)
                ->whereNotIn('status', ['approved', 'rejected', 'cancelled', 'failed'])
                ->exists()) {
                abort(422, 'Wallet conversion is unavailable while a deposit is unresolved.');
            }
            if (Withdrawal::query()
                ->where('investor_id', $wallet->user_id)
                ->whereIn('status', ['pending', 'processing', 'review', 'under_review'])
                ->exists()) {
                abort(422, 'Wallet conversion is unavailable while a withdrawal is unresolved.');
            }
            if (WalletTransaction::query()
                ->where('wallet_id', $wallet->id)
                ->whereIn('status', ['pending', 'processing', 'review', 'under_review'])
                ->exists()) {
                abort(422, 'Wallet conversion is unavailable while a wallet transaction is unresolved.');
            }

            $fromAmount = round((float) $wallet->available_balance, 2);
            if ($fromAmount < 0) {
                abort(422, 'A negative wallet balance cannot be converted.');
            }
            $conversion = ExchangeRateService::convert($fromAmount, $fromCurrency, 'USD');
            if (
                abs($conversion['amount'] - (float) $data['expected_to_amount']) > 0.01
                || abs($conversion['rate'] - (float) $data['expected_exchange_rate']) > 0.00000001
                || (($data['rates_as_of'] ?? null) !== null && $data['rates_as_of'] !== $conversion['as_of'])
            ) {
                abort(409, 'The exchange quote changed. Review the updated USD amount and confirm again.');
            }

            foreach ($wallet->transactions()->lockForUpdate()->get() as $transaction) {
                $meta = is_array($transaction->meta) ? $transaction->meta : [];
                if (! isset($meta['currency'])) {
                    $meta['currency'] = strtoupper((string) ($meta['wallet_currency'] ?? $fromCurrency));
                    $transaction->meta = $meta;
                    $transaction->save();
                }
            }

            $wallet->forceFill([
                'currency' => 'USD',
                'available_balance' => $conversion['amount'],
            ])->save();

            WalletCurrencyConversion::query()->create([
                'wallet_id' => $wallet->id,
                'initiated_by' => $user->id,
                'from_currency' => $fromCurrency,
                'to_currency' => 'USD',
                'from_amount' => $fromAmount,
                'to_amount' => $conversion['amount'],
                'exchange_rate' => $conversion['rate'],
                'rates_as_of' => $conversion['as_of'],
            ]);

            return [
                'status' => 'converted',
                'from_currency' => $fromCurrency,
                'to_currency' => 'USD',
                'from_amount' => $fromAmount,
                'to_amount' => $conversion['amount'],
                'exchange_rate' => $conversion['rate'],
                'rates_as_of' => $conversion['as_of'],
            ];
        }, 3);

        return response()->json([
            'message' => $result['status'] === 'converted' ? 'Wallet converted to USD.' : 'Wallet is already in USD.',
            'data' => $result,
        ]);
    }

    public function transactions(Request $request): JsonResponse
    {
        $wallet = Wallet::query()->firstOrCreate(
            ['user_id' => $request->user()->id],
            [
                'currency' => 'USD',
                'available_balance' => 0,
                'pending_balance' => 0,
            ]
        );

        $transactions = $wallet->transactions()
            ->with('wallet:id,currency')
            ->latest()
            ->paginate($this->perPage($request));

        return response()->json($transactions);
    }

    public function transaction(Request $request, int $id): JsonResponse
    {
        $wallet = Wallet::query()
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $transaction = FinancialTransactionIdResolver::findOrFail(
            WalletTransaction::query()->where('wallet_id', $wallet->id),
            $id,
        );
        $meta = is_array($transaction->meta) ? $transaction->meta : [];
        $withdrawal = $transaction->type === 'withdrawal' && is_numeric($meta['withdrawal_id'] ?? null)
            ? Withdrawal::query()
                ->where('investor_id', $request->user()->id)
                ->find($meta['withdrawal_id'])
            : null;
        $transactionData = $transaction->toArray();
        $transactionData['withdrawal_breakdown'] = $withdrawal
            ? InvestorWithdrawalBreakdown::fromWithdrawal($withdrawal, $transaction)
            : null;

        return response()->json(['data' => $transactionData]);
    }

    public function transactionPdf(Request $request, int $id, InvestorTransactionPdfGenerator $pdf): \Symfony\Component\HttpFoundation\Response
    {
        $wallet = Wallet::query()->where('user_id', $request->user()->id)->firstOrFail();

        $transaction = FinancialTransactionIdResolver::findOrFail(
            WalletTransaction::query()->where('wallet_id', $wallet->id),
            $id,
        );

        return $pdf->walletTransaction($transaction, $request->user());
    }

    /**
     * @return list<array{currency: string, original_total: float, converted_total: float}>
     */
    private function buildDepositBreakdown(int $userId): array
    {
        $approved = Deposit::query()
            ->where('investor_id', $userId)
            ->where('status', 'approved')
            ->get(['currency', 'amount', 'converted_amount']);

        $grouped = [];

        foreach ($approved as $deposit) {
            $code = strtoupper($deposit->currency ?: 'USD');
            if (! isset($grouped[$code])) {
                $grouped[$code] = ['original_total' => 0.0, 'converted_total' => 0.0];
            }
            $grouped[$code]['original_total'] += (float) $deposit->amount;
            $grouped[$code]['converted_total'] += (float) ($deposit->converted_amount ?? $deposit->amount);
        }

        $breakdown = [];
        foreach ($grouped as $currency => $totals) {
            $breakdown[] = [
                'currency' => $currency,
                'original_total' => round($totals['original_total'], 2),
                'converted_total' => round($totals['converted_total'], 2),
            ];
        }

        usort($breakdown, fn ($a, $b) => strcmp($a['currency'], $b['currency']));

        return $breakdown;
    }
}
