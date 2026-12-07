import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeBuyerVerificationSteps } from './buyer-verification-summary.ts';

test('summarizes required uploads, compliance review, and the next outstanding item', () => {
  const result = summarizeBuyerVerificationSteps([
    { label: 'Company Registration', status: 'verified', document: { path: 'registration.pdf' } },
    { label: 'Import License', status: 'pending', document: null },
    { label: 'Tax Registration', status: 'review', document: { path: 'tax.pdf' } },
    { label: 'KYC Documents', status: 'pending', document: null },
    { label: 'Banking Details', status: 'pending', document: null },
  ]);

  assert.deepEqual(result, {
    requiredCount: 5,
    uploadedCount: 2,
    verifiedCount: 1,
    underReviewCount: 1,
    remainingCount: 3,
    nextRequiredLabel: 'Import License',
  });
});

test('rejected documents appear as the next required action even when a file exists', () => {
  const result = summarizeBuyerVerificationSteps([
    { label: 'Registration certificate', status: 'pending', desc: 'Rejected — please re-upload Registration certificate', document: { path: 'old.pdf' } },
  ]);

  assert.equal(result.uploadedCount, 1);
  assert.equal(result.remainingCount, 1);
  assert.equal(result.nextRequiredLabel, 'Registration certificate');
});

test('empty or malformed steps produce a safe empty summary', () => {
  assert.deepEqual(summarizeBuyerVerificationSteps([null, [], 'bad']), {
    requiredCount: 0,
    uploadedCount: 0,
    verifiedCount: 0,
    underReviewCount: 0,
    remainingCount: 0,
    nextRequiredLabel: '',
  });
});
