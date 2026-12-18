import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateExpectedProfitFromRoi,
  calculatePortfolioValueWithEstimates,
  estimateDistributionDateFromInvestment,
  formatContainerStatus,
  ensurePortfolioValueIncludesAvailableBalance,
  estimateDistributionDateIso,
  formatEstimatedDistributionDate,
  formatDistributionStatus,
  formatReportedPayoutDate,
  formatTargetReturnPercentage,
  parseRoiPercentageLabel,
  pendingDistributionWithEstimates,
  resolveDistributedReturns,
  targetReturnPercentage,
} from './investment-metrics.ts';

test('calculates expected profit from the invested amount and ROI percentage', () => {
  assert.equal(calculateExpectedProfitFromRoi(300, 4), 12);
});

test('does not invent expected profit when amount or ROI is missing', () => {
  assert.equal(calculateExpectedProfitFromRoi(null, 4), null);
  assert.equal(calculateExpectedProfitFromRoi(300, null), null);
});

test('portfolio value is never below its same-currency available wallet balance', () => {
  assert.equal(ensurePortfolioValueIncludesAvailableBalance(0, 800, true), 800);
  assert.equal(ensurePortfolioValueIncludesAvailableBalance(1_200, 800, true), 1_200);
  assert.equal(ensurePortfolioValueIncludesAvailableBalance(null, 800, true), 800);
});

test('does not compare available balance against portfolio value in a different currency', () => {
  assert.equal(ensurePortfolioValueIncludesAvailableBalance(1_000, 800, false), 1_000);
});

test('adds active investment profit estimates to pending distributions and portfolio value', () => {
  const estimatedProfit = calculateExpectedProfitFromRoi(2_500, 5);
  assert.equal(estimatedProfit, 125);
  assert.equal(pendingDistributionWithEstimates(0, estimatedProfit, true), 125);
  assert.equal(calculatePortfolioValueWithEstimates(2_500, 2_500, 2_500, 0, estimatedProfit, true), 5_125);
});

test('portfolio fallback includes active principal and reserved wallet funds when the API total is absent or stale', () => {
  assert.equal(calculatePortfolioValueWithEstimates(0, 4_000, 1_100, 0, 0, true), 5_100);
  assert.equal(calculatePortfolioValueWithEstimates(null, 4_000, 1_100, 0, 0, true, 75), 5_175);
});

test('Portfolio summary maps canonical dashboard totals and floors the total at available balance', () => {
  const source = readFileSync(new URL('../app/account/portfolio.tsx', import.meta.url), 'utf8');
  assert.match(source, /amount\(summary, \['active_investment'\]\)/);
  assert.match(source, /amount\(summary, \['pending_balance'\]\)/);
  assert.match(source, /ensurePortfolioValueIncludesAvailableBalance\(/);
  assert.match(source, /const distributedReturns = amount\(summary, \['distributed_returns'\]\)/);
  assert.match(source, /const pendingCurrencyMatches = pendingDistributionCurrency\.toUpperCase\(\) === valuationCurrency/);
});

test('counts reported pending credits once and avoids estimates across currencies', () => {
  assert.equal(calculatePortfolioValueWithEstimates(5_050, 2_500, 2_500, 50, 125, true), 5_175);
  assert.equal(calculatePortfolioValueWithEstimates(5_175, 2_500, 2_500, 50, 125, true), 5_175);
  assert.equal(pendingDistributionWithEstimates(50, 125, true), 175);
  assert.equal(calculatePortfolioValueWithEstimates(2_500, 2_500, 2_500, 0, 125, false), 2_500);
  assert.equal(pendingDistributionWithEstimates(0, 125, false), 0);
});

test('portfolio distributed returns prioritize confirmed distribution totals, including reported zero', () => {
  assert.deepEqual(resolveDistributedReturns(90, null, 0, null, 'USD'), { value: 0, currency: 'USD' });
  assert.deepEqual(resolveDistributedReturns(0, 0, 25, 25, 'USD'), { value: 25, currency: 'USD' });
  assert.deepEqual(resolveDistributedReturns(null, 90, null, 0, 'PKR'), { value: 0, currency: 'USD' });
  assert.deepEqual(resolveDistributedReturns(null, null, 25, null, 'USD'), { value: 25, currency: 'USD' });
  assert.deepEqual(resolveDistributedReturns(null, null, null, 0, 'USD'), { value: 0, currency: 'USD' });
  assert.deepEqual(resolveDistributedReturns(90, null, null, null, 'USD'), { value: 90, currency: 'USD' });
});

test('extracts a single percentage from the API ROI label, not an ambiguous range', () => {
  assert.equal(parseRoiPercentageLabel('4.00%'), 4);
  assert.equal(parseRoiPercentageLabel('Target return: 4,5%'), 4.5);
  assert.equal(parseRoiPercentageLabel('4%–8%'), null);
});

test('admin-saved expected return takes priority over stale investment ROI labels', () => {
  const project = { expected_return_pct: 18, roi_label: '4%' };
  const staleInvestment = { expected_return_pct: 4, roi: 4 };
  const returnPct = targetReturnPercentage([project, staleInvestment]);

  assert.equal(returnPct, 18);
  assert.equal(formatTargetReturnPercentage(returnPct), '18%');
  assert.equal(calculateExpectedProfitFromRoi(500, returnPct), 90);
});

test('agreement terms show the opportunity return instead of a fixed percentage', () => {
  const source = readFileSync(new URL('../app/project/[id].tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /stated return of 4%/);
  assert.match(source, /The stated return of \$\{projectedReturn\}/);
});

test('formats ISO payout dates without shifting date-only values', () => {
  assert.match(formatReportedPayoutDate('2026-10-06') ?? '', /2026/);
  assert.equal(formatReportedPayoutDate('2026-02-30'), null);
});

test('estimates a target distribution date from the selected cycle days', () => {
  assert.equal(estimateDistributionDateIso(45, new Date(2026, 9, 17)), '2026-12-01');
  assert.equal(estimateDistributionDateIso(1, new Date(2026, 11, 31)), '2027-01-01');
  assert.equal(estimateDistributionDateIso(0, new Date(2026, 9, 17)), null);
  assert.equal(estimateDistributionDateIso(null, new Date(2026, 9, 17)), null);
});

test('estimates payout from the investment date and formats container statuses for display', () => {
  assert.equal(estimateDistributionDateFromInvestment(45, '2026-10-17T12:00:00Z'), '2026-12-01');
  assert.equal(estimateDistributionDateFromInvestment(null, '2026-10-17'), null);
  assert.equal(formatContainerStatus('in_transit'), 'In Transit');
  assert.equal(formatContainerStatus('—'), 'Not reported');
});

test('keeps a server-reported target date ahead of the cycle-based estimate', () => {
  const expected = formatReportedPayoutDate('2026-11-20');
  assert.equal(formatEstimatedDistributionDate('2026-11-20', 45, new Date(2026, 9, 17)), expected);
  assert.equal(formatEstimatedDistributionDate('', 45, new Date(2026, 9, 17)), formatReportedPayoutDate('2026-12-01'));
  assert.equal(formatEstimatedDistributionDate('', null, new Date(2026, 9, 17)), '—');
});

test('humanizes server distribution status and shows a clear fallback when it is absent', () => {
  assert.equal(formatDistributionStatus('awaiting_distribution'), 'Awaiting Distribution');
  assert.equal(formatDistributionStatus('—'), 'Awaiting update');
});

test('only reports a distribution as completed when its confirmation timestamp exists', () => {
  assert.equal(formatDistributionStatus('distributed'), 'Awaiting update');
  assert.equal(formatDistributionStatus('scheduled'), 'Scheduled');
  assert.equal(formatDistributionStatus('processing'), 'Processing');
  assert.equal(formatDistributionStatus('processing', '2026-10-06T12:00:00Z'), 'Distributed');
});
