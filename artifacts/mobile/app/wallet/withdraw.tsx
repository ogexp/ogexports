import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateInvestorWithdrawal,
  useGetInvestorDashboard,
  useGetInvestorProfile,
  useGetInvestorWithdrawals,
  useGetInvestorWallet,
  useSendInvestorWithdrawalOtp,
} from '@workspace/api-client-react';
import { Action, Card, EmptyState, ErrorState, Field, Screen, Section, Status, SuccessFeedback, SuccessMark } from '@/components/InvestorUI';
import { ServerPagination } from '@/components/ServerPagination';
import { formatUiStatus } from '@/lib/strings';
import { serverPageInfo } from '@/lib/server-pagination';
import { TransactionPasswordResetModal } from '@/components/TransactionPasswordResetModal';
import { amount as readAmount, availableBalanceFromDashboard, first, list, messageOf, money, record, unwrap, walletCurrencyFromSources } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useAppPreferences } from '@/context/AppPreferencesContext';
import { useColors } from '@/hooks/useColors';
import { buildWithdrawalRequest, maximumWithdrawalPayout, parseWithdrawalAmount, resolveWithdrawalDisplayTerms, withSubmittedWithdrawalBreakdown } from '@/lib/withdrawal-flow';
import { motionHaptic } from '@/lib/motion';
import { createTransactionReceipt, saveTransactionReceipt } from '@/lib/transaction-receipt';
import { rememberFinancialDetail } from '@/lib/financial-detail-cache';
import { GlassLayers } from '@/components/GlassSurface';

const withdrawalPurposes = ['Profit Withdrawal', 'Principal Return', 'Business Expense', 'Personal Use'] as const;

type WithdrawalBankDetails = {
  bank_name: string;
  account_holder: string;
  account_number: string;
  iban: string;
  swift: string;
  branch: string;
};

function normalizeWithdrawalBank(value: Record<string, unknown>): WithdrawalBankDetails {
  return {
    bank_name: first(value, ['bank_name', 'bank']),
    account_holder: first(value, ['account_holder', 'account_title']),
    account_number: first(value, ['account_number']),
    iban: first(value, ['iban']),
    swift: first(value, ['swift', 'swift_code', 'bic']),
    branch: first(value, ['branch', 'branch_name']),
  };
}

function hasUsableWithdrawalBank(value: WithdrawalBankDetails) {
  return Boolean(value.bank_name && value.account_holder && value.account_number);
}

function savedWithdrawalBank(profile: Record<string, unknown>): WithdrawalBankDetails | null {
  const accounts = list(profile.bank_accounts).map(account => record(account));
  const isDefault = (account: Record<string, unknown>) => {
    const flag = first(account, ['is_default', 'default']).toLowerCase();
    return flag === 'true' || flag === '1';
  };
  const candidates = [
    record(profile.default_bank_account),
    accounts.find(isDefault) ?? {},
    record(profile.withdraw_bank),
    ...accounts,
  ];
  for (const candidate of candidates) {
    const bank = normalizeWithdrawalBank(candidate);
    if (hasUsableWithdrawalBank(bank)) return bank;
  }
  return null;
}

function WithdrawalProgress({ withdrawal }: { withdrawal: Record<string, unknown> }) {
  const colors = useColors();
  const rawStatus = first(withdrawal, ['status', 'withdrawal_status'], 'Not provided');
  const explanation = first(withdrawal, ['status_message', 'status_description', 'progress_note']);

  return <Card style={{ marginTop: 12 }}>
    <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '700' }}>Withdrawal tracking</Text>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 13 }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>Current status</Text>
      <Status value={rawStatus} />
    </View>
    <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 17, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 12 }}>
      {explanation || 'Withdrawal history shows updates returned by OG Exports.'}
    </Text>
  </Card>;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
    <Text style={{ color: colors.mutedForeground, fontSize: 12, flex: 0.9 }}>{label}</Text>
    <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: '600', textAlign: 'right', flex: 1.1 }}>{value || '—'}</Text>
  </View>;
}

function CheckRow({ checked, disabled, title, detail, onPress, testID }: {
  checked: boolean;
  disabled?: boolean;
  title: string;
  detail?: string;
  onPress: () => void;
  testID?: string;
}) {
  const colors = useColors();
  return <Pressable
    accessibilityRole="checkbox"
    accessibilityState={{ checked, disabled }}
    testID={testID}
    disabled={disabled}
    onPress={onPress}
    style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 11, opacity: disabled ? 0.55 : 1 }}
  >
    <View style={{
      width: 21,
      height: 21,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: checked ? colors.primary : colors.border,
      backgroundColor: checked ? colors.primary : colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    }}>
      {checked ? <Feather name="check" size={14} color={colors.primaryForeground} /> : null}
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '600' }}>{title}</Text>
      {detail ? <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginTop: 3 }}>{detail}</Text> : null}
    </View>
  </Pressable>;
}

function TransactionPasswordEntryField({ onValueChange }: { onValueChange: (value: string) => void }) {
  const [value, setValue] = useState('');
  return <Field
    label="Transaction password"
    value={value}
    onChangeText={next => {
      setValue(next);
      onValueChange(next);
    }}
    placeholder="Transaction password"
    secureTextEntry
    autoCapitalize="none"
  />;
}

export default function Withdraw() {
  const { token, user } = useAuth();
  const appPreferences = useAppPreferences();
  const colors = useColors();
  const queryClient = useQueryClient();
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 50;
  const dashboardQuery = useGetInvestorDashboard({ query: { queryKey: ['investor-dashboard'], enabled: Boolean(token), staleTime: 30_000, refetchOnMount: 'always' } });
  const walletQuery = useGetInvestorWallet({ query: { queryKey: ['investor-wallet'], enabled: Boolean(token), staleTime: 30_000, refetchOnMount: 'always' } });
  const profileQuery = useGetInvestorProfile({ query: { queryKey: ['investor-profile'], enabled: Boolean(token), refetchOnMount: 'always' } });
  const historyQuery = useGetInvestorWithdrawals({ page: historyPage, per_page: historyPageSize }, { query: { queryKey: ['investor-withdrawals', historyPage, historyPageSize], enabled: Boolean(token), refetchOnMount: 'always' } });
  const create = useCreateInvestorWithdrawal();
  const sendOtp = useSendInvestorWithdrawalOtp();
  const dashboard = unwrap(dashboardQuery.data);
  const wallet = record(dashboard.wallet);
  const profile = unwrap(profileQuery.data);
  const walletEndpoint = record(record(walletQuery.data).data ?? walletQuery.data);
  const walletCurrency = walletCurrencyFromSources(walletEndpoint, dashboardQuery.data).toUpperCase();
  const usdWalletReady = walletCurrency === 'USD';
  const walletCurrencyLoading = (walletQuery.isLoading || walletQuery.isFetching)
    && !first(walletEndpoint, ['currency', 'default_currency']);
  const currencyCheckLoading = dashboardQuery.isLoading || dashboardQuery.isFetching || walletCurrencyLoading;
  const availableBalance = usdWalletReady ? availableBalanceFromDashboard(dashboardQuery.data) : null;
  const pendingBalance = usdWalletReady ? readAmount(wallet, ['pending_balance']) : null;
  const savedBankDetails = useMemo(() => savedWithdrawalBank(profile), [profile]);
  const withdrawals = list(historyQuery.data);
  const withdrawalPageInfo = serverPageInfo(historyQuery.data);
  const withdrawalTerms = resolveWithdrawalDisplayTerms({
    apiFee: usdWalletReady
      ? readAmount(dashboard, ['withdrawal_fee', 'transaction_fee', 'fee'])
        ?? readAmount(wallet, ['withdrawal_fee', 'transaction_fee', 'fee'])
      : null,
    apiFeeUsd: usdWalletReady
      ? readAmount(dashboard, ['withdrawal_fee_usd']) ?? readAmount(wallet, ['withdrawal_fee_usd'])
      : null,
    apiFeeCurrency: usdWalletReady
      ? first(dashboard, ['withdrawal_fee_currency'], first(wallet, ['withdrawal_fee_currency']))
      : 'USD',
    apiProcessingTime: first(dashboard, ['estimated_processing_time', 'processing_time'],
      first(wallet, ['estimated_processing_time', 'processing_time'])),
    apiMinimumWithdrawal: usdWalletReady
      ? readAmount(dashboard, ['minimum_withdrawal_amount']) ?? readAmount(wallet, ['minimum_withdrawal_amount'])
      : null,
    apiMinimumWithdrawalUsd: usdWalletReady
      ? readAmount(dashboard, ['minimum_withdrawal_usd']) ?? readAmount(wallet, ['minimum_withdrawal_usd'])
      : null,
    apiMinimumWithdrawalCurrency: usdWalletReady
      ? first(dashboard, ['minimum_withdrawal_currency'], first(wallet, ['minimum_withdrawal_currency']))
      : 'USD',
    walletCurrency: 'USD',
  });
  const {
    fee,
    processingTime,
    minimumWithdrawalAmount,
  } = withdrawalTerms;
  const taxTreatment = first(dashboard, ['tax_treatment', 'tax_status'],
    first(wallet, ['tax_treatment', 'tax_status']));
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [swift, setSwift] = useState('');
  const [branch, setBranch] = useState('');
  const [autoFillBank, setAutoFillBank] = useState(false);
  const [saveBankDetails, setSaveBankDetails] = useState(true);
  const [bankDetailsTouched, setBankDetailsTouched] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [otp, setOtp] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const transactionPasswordRef = useRef('');
  const [hasTransactionPasswordInput, setHasTransactionPasswordInput] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [submittedAmount, setSubmittedAmount] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stage, setStage] = useState<'overview' | 'form' | 'security' | 'submitted'>('overview');
  const [confirmation, setConfirmation] = useState<Record<string, unknown> | null>(null);
  const [successFeedbackVisible, setSuccessFeedbackVisible] = useState(false);
  const [selectedWithdrawalId, setSelectedWithdrawalId] = useState('');
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState('');
  const withdrawalCurrency = 'USD';
  const maxPayout = maximumWithdrawalPayout(availableBalance, fee);
  const minimumPayoutForValidation = minimumWithdrawalAmount ?? withdrawalTerms.minimumWithdrawalUsd;
  const amountNumber = fee == null || minimumPayoutForValidation == null
    ? null
    : parseWithdrawalAmount(amount, availableBalance, fee, minimumPayoutForValidation);
  const enteredAmount = Number(amount);
  const amountBelowMinimum = amount.trim() !== ''
    && Number.isFinite(enteredAmount)
    && minimumWithdrawalAmount != null
    && Math.round(enteredAmount * 100) < Math.round(minimumWithdrawalAmount * 100);
  const historySelection = withdrawals.find(item => first(item, ['id', 'reference', 'withdraw_id']) === selectedWithdrawalId);
  const progressWithdrawal = confirmation ?? (historySelection ? record(historySelection) : null);

  async function downloadReceipt(source: Record<string, unknown>) {
    setReceiptError('');
    setReceiptBusy(true);
    try {
      await saveTransactionReceipt(createTransactionReceipt('withdrawal', source));
    } catch (err) {
      setReceiptError(messageOf(err));
    } finally {
      setReceiptBusy(false);
    }
  }

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setTimeout(() => setOtpCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (stage !== 'form' || profileQuery.isLoading || bankDetailsTouched || !savedBankDetails) return;
    setAutoFillBank(true);
    setBankName(savedBankDetails.bank_name);
    setAccountHolder(savedBankDetails.account_holder);
    setAccountNumber(savedBankDetails.account_number);
    setIban(savedBankDetails.iban);
    setSwift(savedBankDetails.swift);
    setBranch(savedBankDetails.branch);
  }, [stage, profileQuery.isLoading, savedBankDetails, bankDetailsTouched]);

  async function requestOtp() {
    setError('');
    setNotice('');
    if (currencyCheckLoading) {
      setError('Wait for the wallet currency to be confirmed before continuing.');
      return;
    }
    if (!usdWalletReady) {
      setError('A USD wallet is required before you can request a withdrawal.');
      return;
    }
    try {
      const result = record(await sendOtp.mutateAsync());
      const data = record(result.data);
      setOtpEmail(first(data, ['email']));
      setOtpCooldown(60);
      setOtp('');
      setNotice(first(result, ['message'], 'Verification code requested. Check the email registered to your account.'));
      setStage('security');
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function continueToSecurity() {
    setError('');
    setNotice('');
    if (currencyCheckLoading) {
      setError('Wait for the wallet currency to be confirmed before continuing.');
      return;
    }
    if (!usdWalletReady) {
      setError('A USD wallet is required before you can request a withdrawal.');
      return;
    }
    if (dashboardQuery.isError || dashboardQuery.isFetching) {
      setError(dashboardQuery.isError
        ? 'Available balance could not be loaded. Retry before continuing.'
        : 'Please wait while the available balance is refreshed.');
      return;
    }
    if (fee == null || minimumPayoutForValidation == null) {
      setError('Withdrawal terms are not available yet. Refresh your wallet details and try again.');
      return;
    }
    if (amountNumber == null || !withdrawalCurrency) {
      setError('Enter a payout that meets the minimum shown above and fits the available balance after the fee.');
      return;
    }
    if (!bankName.trim() || !accountHolder.trim() || !accountNumber.trim()) {
      setError('Complete the required bank name, account holder, and account number fields.');
      return;
    }
    if (otpCooldown > 0) {
      setStage('security');
      return;
    }
    await requestOtp();
  }

  function updateTransactionPassword(value: string) {
    transactionPasswordRef.current = value;
    setHasTransactionPasswordInput(value.length > 0);
    setError('');
  }

  async function submit() {
    setError('');
    setNotice('');
    if (currencyCheckLoading) {
      setError('Wait for the wallet currency to be confirmed before continuing.');
      return;
    }
    if (!usdWalletReady) {
      setError('A USD wallet is required before you can request a withdrawal.');
      return;
    }
    if (dashboardQuery.isError || dashboardQuery.isFetching) {
      setError(dashboardQuery.isError
        ? 'Available balance could not be loaded. Retry before continuing.'
        : 'Please wait while the available balance is refreshed.');
      return;
    }
    const validAmount = fee == null || minimumPayoutForValidation == null
      ? null
      : parseWithdrawalAmount(amount, availableBalance, fee, minimumPayoutForValidation);
    if (fee == null || minimumPayoutForValidation == null) {
      setError('Withdrawal terms are not available yet. Refresh your wallet details and try again.');
      setStage('form');
      return;
    }
    if (validAmount == null || !withdrawalCurrency || !bankName.trim() || !accountHolder.trim() || !accountNumber.trim()) {
      setError('Enter a payout that meets the minimum shown above and fits the available balance after the fee.');
      setStage('form');
      return;
    }
    if (otp.trim().length !== 6 || !transactionPasswordRef.current) {
      setError('Enter the emailed code and your transaction password.');
      return;
    }
    try {
      const response = record(await create.mutateAsync({
        data: buildWithdrawalRequest(validAmount, otp, transactionPasswordRef.current, {
          bank_name: bankName,
          account_holder: accountHolder,
          account_number: accountNumber,
          iban,
          swift,
          branch,
        }, saveBankDetails, purpose, withdrawalCurrency),
      }));
      const withdrawal = withSubmittedWithdrawalBreakdown(record(response.data), validAmount, fee);
      setConfirmation(withdrawal);
      setSuccessFeedbackVisible(true);
      setSelectedWithdrawalId(first(withdrawal, ['id', 'reference', 'withdraw_id']));
      setSubmittedAmount(validAmount);
      setNotice('Your withdrawal request has been received.');
      setStage('submitted');
      setOtp('');
      setOtpEmail('');
      setOtpCooldown(0);
      transactionPasswordRef.current = '';
      setHasTransactionPasswordInput(false);
      void historyQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['investor-wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['investor-wallet-transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['investor-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['investor-profile'] });
    } catch (err) { motionHaptic('error'); setError(messageOf(err)); }
  }

  const withdrawalStatus = first(confirmation ?? {}, ['status', 'state', 'withdrawal_status']).trim();
  const normalizedWithdrawalStatus = withdrawalStatus.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const withdrawalTransferConfirmed = ['settled', 'completed', 'paid', 'paid out', 'transferred'].includes(normalizedWithdrawalStatus);
  const withdrawalApproved = normalizedWithdrawalStatus === 'approved';
  const withdrawalNeedsAttention = ['rejected', 'declined', 'failed', 'error', 'cancelled', 'canceled'].includes(normalizedWithdrawalStatus);
  const successTitle = withdrawalTransferConfirmed
    ? 'Withdrawal completed'
    : withdrawalApproved
      ? 'Withdrawal approved'
      : withdrawalNeedsAttention
        ? 'Withdrawal status updated'
        : 'Withdrawal request received';
  const successBody = withdrawalTransferConfirmed
    ? 'This withdrawal is marked as completed in your OG Exports account. This does not verify receipt by your bank.'
    : withdrawalApproved
      ? 'Your withdrawal has been approved. Approval does not confirm that funds have reached your bank account.'
      : withdrawalNeedsAttention
        ? 'The withdrawal request needs attention. Review the current status and any note in your withdrawal history.'
      : 'Your withdrawal request is under review. A submitted request does not confirm that funds have reached your bank account.';

  return <Screen title="Withdraw" subtitle="Request a payout from your OG Exports wallet">
    {dashboardQuery.isError && availableBalance == null
      ? <ErrorState message="Withdrawable balance could not be loaded." error={dashboardQuery.error} onRetry={() => void dashboardQuery.refetch()} />
      : null}
    {!dashboardQuery.isLoading && !dashboardQuery.isError && usdWalletReady && availableBalance == null
      ? <ErrorState message="Available balance was not returned by OG Exports." onRetry={() => void dashboardQuery.refetch()} />
      : null}
    {stage === 'overview' ? <>
      {!currencyCheckLoading && !dashboardQuery.isError && !usdWalletReady ? <Card testID="withdraw-usd-wallet-pending" style={{ borderColor: colors.primary, borderWidth: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.lightGreen, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="shield" size={17} color={colors.primary} />
          </View>
          <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '700', flex: 1 }}>Withdrawals are currently unavailable</Text>
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 6 }}>
          Your wallet must be confirmed in USD before you can submit a withdrawal. Your balance is protected and hidden until the conversion is recorded.
        </Text>
        <View style={{ flexDirection: 'row', gap: 9, marginTop: 12 }}>
          <View style={{ flex: 1 }}><Action title="Refresh status" icon="refresh-cw" loading={dashboardQuery.isFetching} onPress={() => void dashboardQuery.refetch()} /></View>
          <View style={{ flex: 1 }}><Action title="Contact Support" icon="message-circle" secondary onPress={() => router.push('/account/messages' as never)} /></View>
        </View>
      </Card> : null}
      {notice ? <Text style={{ color: colors.primary, fontSize: 12, lineHeight: 18 }}>{notice}</Text> : null}
      {currencyCheckLoading ? <Card><Text style={{ color: colors.mutedForeground }}>Confirming the wallet currency…</Text></Card> : null}
      {usdWalletReady ? <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1, borderTopWidth: 3, borderTopColor: colors.border }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 11, fontWeight: '600' }}>Available balance</Text>
          <Text style={{ color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 7 }}>
            {availableBalance == null ? 'Unavailable' : money(availableBalance, 'USD')}
          </Text>
        </Card>
        <Card style={{ flex: 1, borderTopWidth: 3, borderTopColor: colors.primary }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 11, fontWeight: '600' }}>Withdrawable balance</Text>
          <Text style={{ color: colors.primary, fontSize: 19, fontWeight: '700', marginTop: 7 }}>
            {availableBalance == null ? 'Unavailable' : money(availableBalance, 'USD')}
          </Text>
        </Card>
      </View> : null}
      {usdWalletReady ? <Card>
        <Text style={{ color: colors.foreground, fontWeight: '700', marginBottom: 3 }}>Withdrawal limits</Text>
        <DetailRow label="Minimum withdrawal" value={money(minimumPayoutForValidation, 'USD')} />
      </Card> : null}
      {availableBalance != null && minimumWithdrawalAmount != null && availableBalance < minimumWithdrawalAmount
        ? <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 17 }}>
            Available balance is below the minimum payout.
          </Text>
        : null}
      {usdWalletReady ? <Card testID="withdraw-processing-info">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 4 }}>
          <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: colors.lightGreen, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="clock" size={15} color={colors.primary} />
          </View>
          <Text style={{ color: colors.foreground, fontWeight: '700', fontSize: 14 }}>Processing information</Text>
        </View>
        <DetailRow label="Processing time" value={processingTime || 'Not provided'} />
        <DetailRow label="Withdrawal fee" value={fee == null ? 'Unavailable' : money(fee, 'USD')} />
        <DetailRow label="Tax treatment" value={taxTreatment || 'Not specified'} />
        <DetailRow label="Wallet currency" value={currencyCheckLoading ? 'Checking…' : usdWalletReady ? 'USD' : 'USD conversion pending'} />
      </Card> : null}
      {pendingBalance != null && pendingBalance > 0 ? <Card>
        <DetailRow label="Pending withdrawals reserved" value={money(pendingBalance, 'USD')} />
        <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 17, marginTop: 6 }}>
          Pending requests are reserved funds, not completed wallet movements.
        </Text>
      </Card> : null}
      {usdWalletReady ? <Card>
        <Action
          title="Proceed to Withdraw"
          icon="arrow-right"
          disabled={currencyCheckLoading || dashboardQuery.isError || !usdWalletReady}
          onPress={() => { setError(''); setNotice(''); setBankDetailsTouched(false); setStage('form'); }}
        />
      </Card> : null}
    </> : null}

    {stage === 'form' && !usdWalletReady ? <Card testID="withdraw-form-currency-blocked">
      <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '700' }}>
        {currencyCheckLoading ? 'Confirming wallet currency' : 'USD wallet required'}
      </Text>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 6 }}>
        {currencyCheckLoading
          ? 'Please wait while OG Exports confirms your wallet currency.'
          : 'The withdrawal form is locked until OG Exports confirms and records your wallet conversion.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 9, marginTop: 12 }}>
        <View style={{ flex: 1 }}><Action title="Back" secondary onPress={() => setStage('overview')} /></View>
        <View style={{ flex: 1 }}><Action title="Refresh status" icon="refresh-cw" loading={dashboardQuery.isFetching} onPress={() => void dashboardQuery.refetch()} /></View>
      </View>
      {!currencyCheckLoading ? <View style={{ marginTop: 9 }}>
        <Action title="Contact Support" icon="message-circle" secondary onPress={() => router.push('/account/messages' as never)} />
      </View> : null}
    </Card> : null}

    {stage === 'form' && usdWalletReady ? <Card>
      <Section title="Bank Details & Amount" />
      {currencyCheckLoading ? <Card><Text style={{ color: colors.mutedForeground }}>Confirming the wallet currency…</Text></Card> : null}
      {!currencyCheckLoading && !usdWalletReady ? <Card testID="withdraw-usd-wallet-required">
        <Text style={{ color: colors.foreground, fontWeight: '700' }}>USD wallet required</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 5 }}>
          This withdrawal cannot continue until your app wallet has been converted to USD.
        </Text>
      </Card> : null}
      {profileQuery.isError ? <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginBottom: 8 }}>
        Saved bank details could not be loaded. You can still enter them below.
      </Text> : null}
      <CheckRow
        checked={autoFillBank}
        disabled={!savedBankDetails}
        title="Use saved default account"
        detail={savedBankDetails ? 'Details are filled from your investor profile and can be edited.' : 'No saved default account is available; enter the bank details manually.'}
        testID="withdraw-autofill-bank"
        onPress={() => {
          if (!savedBankDetails) return;
          const next = !autoFillBank;
          setAutoFillBank(next);
          if (next) {
            setBankDetailsTouched(false);
            setBankName(savedBankDetails.bank_name);
            setAccountHolder(savedBankDetails.account_holder);
            setAccountNumber(savedBankDetails.account_number);
            setIban(savedBankDetails.iban);
            setSwift(savedBankDetails.swift);
            setBranch(savedBankDetails.branch);
          }
        }}
      />
      {!dashboardQuery.isError && usdWalletReady ? <Field
        label="Withdrawal amount"
        value={amount}
        onChangeText={value => { setAmount(value); setError(''); }}
        placeholder="0.00"
        keyboardType="decimal-pad"
        autoCapitalize="none"
        editable={!currencyCheckLoading && !appPreferences.isSaving}
      /> : null}
      {!currencyCheckLoading && !dashboardQuery.isError && usdWalletReady ? <>
        <DetailRow label="Wallet currency" value="USD" />
        <DetailRow label="Minimum withdrawal" value={money(minimumPayoutForValidation, 'USD')} />
        {amount.trim() && amountNumber == null ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 11, lineHeight: 16, marginTop: 3 }}>
          {amountBelowMinimum
            ? 'Payout must meet the minimum withdrawal shown above.'
            : 'Enter a valid payout amount that fits the available balance after the withdrawal fee.'}
        </Text> : null}
        <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 4, marginBottom: 12 }}>
          <Text>Maximum payout after fee:</Text>
          <Text> {maxPayout == null ? 'Unavailable' : money(maxPayout, 'USD')}</Text>
        </Text>
        <DetailRow
          label="Withdrawal fee"
          value={fee != null ? money(fee, 'USD') : 'Unavailable'}
        />
        {amountNumber != null && fee != null
          ? <DetailRow label="Total wallet debit" value={money(amountNumber + fee, 'USD')} />
          : null}
      </> : null}
      <Field label="Bank name *" value={bankName} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setBankName(value); setError(''); }} placeholder="Bank name" autoCapitalize="words" maxLength={255} />
      <Field label="Account holder *" value={accountHolder} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setAccountHolder(value); setError(''); }} placeholder="Account holder name" autoCapitalize="words" maxLength={255} />
      <Field label="Account number *" value={accountNumber} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setAccountNumber(value); setError(''); }} placeholder="Account number" keyboardType="default" autoCapitalize="none" maxLength={100} />
      <Field label="IBAN" value={iban} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setIban(value); setError(''); }} placeholder="IBAN" autoCapitalize="characters" maxLength={100} />
      <Field label="SWIFT / BIC" value={swift} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setSwift(value); setError(''); }} placeholder="SWIFT / BIC" autoCapitalize="characters" maxLength={50} />
      <Field label="Branch" value={branch} onChangeText={value => { setBankDetailsTouched(true); setAutoFillBank(false); setBranch(value); setError(''); }} placeholder="Branch" autoCapitalize="words" maxLength={255} />
      <CheckRow
        checked={saveBankDetails}
        title="Save bank details to my profile for future withdrawals"
        detail="OG Exports will receive your choice with this withdrawal request."
        testID="withdraw-save-bank-details"
        onPress={() => setSaveBankDetails(value => !value)}
      />
      <Section title="Withdrawal purpose (optional)" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {withdrawalPurposes.map(option => {
          const selected = purpose === option;
          return <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected }} testID={`withdraw-purpose-${option.toLowerCase().replaceAll(' ', '-')}`} onPress={() => setPurpose(selected ? '' : option)} style={{
            paddingVertical: 8,
            paddingHorizontal: 11,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: selected ? colors.primary : colors.border,
            backgroundColor: selected ? colors.lightGreen : colors.card,
          }}>
            <Text style={{ color: selected ? colors.primary : colors.foreground, fontSize: 11, fontWeight: selected ? '700' : '500' }}>{option}</Text>
          </Pressable>;
        })}
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, marginBottom: 12 }}>{error}</Text> : null}
      {notice ? <Text style={{ color: colors.primary, lineHeight: 19, marginBottom: 12 }}>{notice}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 0.8 }}><Action title="Back" secondary onPress={() => { setError(''); setStage('overview'); }} /></View>
        <View style={{ flex: 1.4 }}>
          <Action
            title="Continue to Security"
            icon="arrow-right"
            loading={sendOtp.isPending}
            disabled={currencyCheckLoading || dashboardQuery.isError || !usdWalletReady}
            onPress={() => void continueToSecurity()}
          />
        </View>
      </View>
    </Card> : null}

    {stage === 'security' ? <Card testID="withdraw-security-step">
      <Section title="Security verification" />
      {currencyCheckLoading ? <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginBottom: 10 }}>Confirming the wallet currency…</Text> : null}
      <Text style={{ color: colors.mutedForeground, lineHeight: 19, marginBottom: 14 }}>
        {otpEmail ? <><Text>Code sent to</Text><Text> {otpEmail}</Text></> : 'Enter the six-digit code sent to your registered email.'}
      </Text>
      <View style={{ borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassFill, overflow: 'hidden', borderRadius: 14, padding: 14, marginBottom: 14 }}><GlassLayers tone="gold" />
        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '700', marginBottom: 10 }}>OTP verification</Text>
        <Field
          label="Six-digit email code"
          value={otp}
          onChangeText={value => { setOtp(value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
          placeholder="000000"
          keyboardType="numeric"
          autoCapitalize="none"
          autoFocus
          maxLength={6}
        />
        <Action
          title="Resend verification code"
          secondary
          loading={sendOtp.isPending}
          disabled={otpCooldown > 0 || currencyCheckLoading}
          onPress={() => void requestOtp()}
        />
        {otpCooldown > 0 ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 7 }}>
          <Text>Resend available in</Text><Text> {otpCooldown}s</Text>
        </Text> : null}
      </View>
      <View style={{ borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassFill, overflow: 'hidden', borderRadius: 14, padding: 14, marginBottom: 12 }}><GlassLayers tone="gold" />
        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '700', marginBottom: 10 }}>Transaction password</Text>
        <TransactionPasswordEntryField onValueChange={updateTransactionPassword} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>Forgot password?</Text>
          <Pressable accessibilityRole="button" onPress={() => setShowResetModal(true)}>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Reset here</Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>or set one in</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/account/settings' as never)}>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Settings</Text>
          </Pressable>
        </View>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, marginBottom: 12 }}>{error}</Text> : null}
      {notice ? <Text style={{ color: colors.primary, lineHeight: 19, marginBottom: 12 }}>{notice}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 0.8 }}><Action title="Back" secondary disabled={create.isPending} onPress={() => {
          transactionPasswordRef.current = '';
          setHasTransactionPasswordInput(false);
          setError('');
          setStage('form');
        }} /></View>
        <View style={{ flex: 1.4 }}>
          <Action
            title="Verify & Continue"
            icon="arrow-right"
            loading={create.isPending}
            disabled={otp.length !== 6 || !hasTransactionPasswordInput || currencyCheckLoading || !usdWalletReady}
            onPress={() => void submit()}
          />
        </View>
      </View>
    </Card> : null}

    {stage === 'submitted' && confirmation ? <Card style={{ borderColor: colors.primary }} testID="withdraw-submitted">
      <SuccessMark feedback="none" />
       <Text style={{ color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 10 }}>Withdrawal request received</Text>
      <Text style={{ color: colors.mutedForeground, lineHeight: 19, marginTop: 7 }}>
         <Text>Current status:</Text><Text> {formatUiStatus(first(confirmation, ['status', 'state'], 'Not provided'))}.</Text>
      </Text>
      <DetailRow label="Reference" value={first(confirmation, ['withdraw_id', 'reference', 'id'], 'Not provided')} />
      <DetailRow
        label="Requested amount"
        value={money(readAmount(confirmation, ['amount']) ?? submittedAmount, first(confirmation, ['currency'], withdrawalCurrency || 'USD'))}
      />
      <DetailRow
        label="Withdrawal fee"
        value={readAmount(confirmation, ['fee', 'withdrawal_fee']) != null
          ? money(readAmount(confirmation, ['fee', 'withdrawal_fee']), first(confirmation, ['fee_currency', 'currency', 'wallet_currency'], withdrawalCurrency || 'USD'))
          : first(confirmation, ['currency', 'wallet_currency'], withdrawalCurrency) === 'USD'
            && readAmount(confirmation, ['fee_usd', 'withdrawal_fee_usd']) != null
            ? money(readAmount(confirmation, ['fee_usd', 'withdrawal_fee_usd']), 'USD')
            : 'Unavailable'}
      />
      <View
        testID="withdraw-total-debit"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginTop: 10,
          paddingHorizontal: 13,
          paddingVertical: 13,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.glassBorder,
          backgroundColor: colors.glassFill,
          overflow: 'hidden',
        }}
      >
        <GlassLayers tone="gold" />
        <Text style={{ color: colors.mutedForeground, fontSize: 13, fontWeight: '700', flex: 1 }}>Total wallet debit</Text>
        <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: '800', textAlign: 'right' }}>
          {money(readAmount(confirmation, ['total_debit', 'total_debit_usd']), first(confirmation, ['currency'], withdrawalCurrency || 'USD'))}
        </Text>
      </View>
      <DetailRow label="Processing time" value={first(confirmation, ['estimated_processing_time'], processingTime || 'Not provided')} />
      <WithdrawalProgress withdrawal={confirmation} />
      {notice ? <Text style={{ color: colors.primary, lineHeight: 19, marginTop: 10 }}>{notice}</Text> : null}
      {receiptError ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12, marginTop: 10 }}>{receiptError}</Text> : null}
      <View style={{ marginTop: 12 }}>
        <Action
          title={receiptBusy ? 'Preparing receipt…' : 'Save / share receipt PDF'}
          icon="download"
          loading={receiptBusy}
          disabled={receiptBusy}
          onPress={() => void downloadReceipt(confirmation)}
        />
      </View>
      <View style={{ marginTop: 14 }}><Action title="Request another withdrawal" secondary onPress={() => {
        setConfirmation(null);
        setSelectedWithdrawalId('');
        setNotice('');
        setError('');
        setAmount('');
        setBankDetailsTouched(false);
        setPurpose('');
        setOtp('');
        setOtpEmail('');
        transactionPasswordRef.current = '';
        setHasTransactionPasswordInput(false);
        setStage('overview');
      }} /></View>
    </Card> : null}

    <Section title="Recent withdrawals" right={<Pressable accessibilityRole="button" accessibilityLabel="Refresh withdrawal history" onPress={() => {
      void historyQuery.refetch();
      void dashboardQuery.refetch();
    }} style={{ width: 38, height: 36, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.primary, fontSize: 18 }}>↻</Text>
    </Pressable>} />
    {historyQuery.isError ? <ErrorState message="Withdrawal history could not be loaded." error={historyQuery.error} onRetry={() => void historyQuery.refetch()} /> : null}
    {historyQuery.isLoading ? <Card><Text style={{ color: colors.mutedForeground }}>Loading withdrawal history…</Text></Card> : null}
    {!historyQuery.isLoading && !historyQuery.isError && withdrawals.length === 0 ? <EmptyState title="No withdrawals yet" body="Your payout requests will appear here with their review status." /> : null}
    {withdrawals.map((item, index) => {
      const id = first(item, ['id', 'reference', 'withdraw_id'], String(index));
      const detailId = first(item, ['id', 'withdrawal_id', 'withdraw_id']);
      const selected = id === selectedWithdrawalId;
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel="Open withdrawal details" accessibilityState={{ selected }} onPress={() => {
        if (/^\d+$/.test(detailId)) {
          rememberFinancialDetail(first(record(user), ['id']), 'withdrawal', detailId, item);
          router.push({ pathname: '/account/transaction/[id]', params: { id: detailId, kind: 'withdrawal', page: '1' } });
          return;
        }
        setSelectedWithdrawalId(selected ? '' : id);
        if (!selected) {
          setConfirmation(null);
          setStage('overview');
        }
      }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderColor: selected ? colors.primary : colors.border }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontWeight: '700' }}>{first(item, ['reference', 'withdraw_id'], 'Withdrawal request')}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 4 }}>{money(readAmount(item, ['amount']), first(item, ['currency'], withdrawalCurrency || 'USD'))} · {first(item, ['created_at', 'date'], '—')}</Text>
          </View>
          <Status value={first(item, ['status', 'state'], '—')} />
        </Card>
      </Pressable>;
    })}
    <ServerPagination
      pageInfo={withdrawalPageInfo}
      loading={historyQuery.isFetching}
      onPageChange={setHistoryPage}
      label="withdrawals"
      testID="withdrawal-history-pagination"
    />
    {historySelection && stage !== 'submitted' ? <Card style={{ borderColor: colors.primary }}>
      <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '700' }}>Withdrawal record</Text>
      <DetailRow label="Server reference" value={first(historySelection, ['withdraw_id', 'reference'], 'Not provided')} />
      <DetailRow label="Server status" value={first(historySelection, ['status', 'state', 'withdrawal_status'], 'Not provided')} />
      <DetailRow
        label="Requested amount returned by OG Exports"
        value={readAmount(historySelection, ['amount']) == null
          ? 'Not provided'
          : money(readAmount(historySelection, ['amount']), first(historySelection, ['currency', 'amount_currency', 'wallet_currency']))}
      />
      <DetailRow label="Date returned by OG Exports" value={first(historySelection, ['created_at', 'date'], 'Not provided')} />
      <DetailRow
        label="Withdrawal fee returned by OG Exports"
        value={readAmount(historySelection, ['fee', 'withdrawal_fee']) == null
          ? 'Not provided'
          : money(readAmount(historySelection, ['fee', 'withdrawal_fee']), first(historySelection, ['fee_currency', 'currency', 'wallet_currency']))}
      />
      <DetailRow
        label="Total wallet debit returned by OG Exports"
        value={readAmount(historySelection, ['total_debit']) == null
          ? 'Not provided'
          : money(readAmount(historySelection, ['total_debit']), first(historySelection, ['total_debit_currency', 'wallet_currency', 'currency']))}
      />
      {receiptError ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12, marginTop: 8 }}>{receiptError}</Text> : null}
      <View style={{ marginTop: 10 }}>
        <Action
          title={receiptBusy ? 'Preparing receipt…' : 'Save / share receipt PDF'}
          icon="download"
          loading={receiptBusy}
          disabled={receiptBusy}
          onPress={() => void downloadReceipt(record(historySelection))}
        />
      </View>
    </Card> : null}
    {progressWithdrawal && stage !== 'submitted' ? <WithdrawalProgress withdrawal={progressWithdrawal} /> : null}

    <TransactionPasswordResetModal
      visible={showResetModal}
      onClose={() => setShowResetModal(false)}
      onSuccess={() => setNotice('Transaction password updated. You can use it to confirm withdrawals.')}
    />
    <SuccessFeedback
      visible={successFeedbackVisible}
      title={successTitle}
      body={successBody}
      feedback={withdrawalTransferConfirmed ? 'success' : withdrawalApproved ? 'approved' : withdrawalNeedsAttention ? 'attention' : 'ack'}
      status={withdrawalStatus ? formatUiStatus(withdrawalStatus) : undefined}
      reference={first(confirmation ?? {}, ['reference', 'withdraw_id', 'id']) || undefined}
      onDismiss={() => setSuccessFeedbackVisible(false)}
      testID="withdraw-success-feedback"
    />
  </Screen>;
}
