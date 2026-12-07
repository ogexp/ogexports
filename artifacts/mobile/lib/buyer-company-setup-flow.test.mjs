import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  areBuyerCompanyVerificationDocumentsComplete,
  BUYER_COMPANY_SETUP_STEPS,
  nextBuyerCompanySetupTab,
} from './buyer-company-setup-flow.ts';
import { hasUiTranslation } from './strings.ts';

const app = readFileSync(new URL('../app/buyer-company.tsx', import.meta.url), 'utf8');

test('buyer company setup advances in the requested order', () => {
  assert.equal(nextBuyerCompanySetupTab('company'), 'verification');
  assert.equal(nextBuyerCompanySetupTab('verification'), 'contacts');
  assert.equal(nextBuyerCompanySetupTab('contacts'), 'preferences');
  assert.equal(nextBuyerCompanySetupTab('preferences'), null);
});

test('only backend verification documents are marked required; contacts and trade preferences are optional', () => {
  assert.equal(BUYER_COMPANY_SETUP_STEPS.find(step => step.id === 'verification')?.importance, 'required');
  assert.equal(BUYER_COMPANY_SETUP_STEPS.find(step => step.id === 'contacts')?.importance, 'optional');
  assert.equal(BUYER_COMPANY_SETUP_STEPS.find(step => step.id === 'preferences')?.importance, 'optional');
  assert.equal(BUYER_COMPANY_SETUP_STEPS.find(step => step.id === 'verification')?.tabLabel, 'Documents');
});

test('company verification setup copy has translations in every supported language', () => {
  const languages = ['ur', 'ar', 'ru', 'zh-CN', 'fr', 'es', 'de'];
  const phrases = [
    ...BUYER_COMPANY_SETUP_STEPS.flatMap(step => [step.title, step.tabLabel, step.description]),
    'Required',
    'Optional',
    'Start here',
    'Company verification',
    'Required documents',
    'Required document',
    'Next required item',
    'Required documents uploaded',
    'Required company documents',
    'Upload the listed records. OG Exports compliance will review each submission.',
    'verified',
    'in review',
    'need action',
    'Compliance verification',
    'Add company details',
    'Complete required documents',
    'View verification',
    'All required documents are verified.',
    'Submitted documents are in compliance review.',
    'Review your company verification status.',
    'Add your business details to get started',
    'Company details saved. Next, upload the four required verification documents.',
    'All required documents are submitted. Company contacts and trade preferences are optional.',
  ];

  for (const phrase of phrases) {
    for (const language of languages) {
      assert.ok(hasUiTranslation(phrase, language), `Missing ${language} translation for: ${phrase}`);
    }
  }
});

test('verification advances only when every requested document has a saved path', () => {
  assert.equal(areBuyerCompanyVerificationDocumentsComplete([]), false);
  assert.equal(areBuyerCompanyVerificationDocumentsComplete([
    { document: { path: 'upload/kyc/company-registration.pdf' } },
    { document: null },
  ]), false);
  assert.equal(areBuyerCompanyVerificationDocumentsComplete([
    { document: { path: 'upload/kyc/company-registration.pdf' } },
    { document: { path: 'upload/kyc/import-license.pdf' } },
  ]), true);
  assert.equal(areBuyerCompanyVerificationDocumentsComplete([
    { document: { path: '  ' } },
  ]), false);
});

test('the profile page wires automatic step changes to confirmed saves and compact upload controls', () => {
  assert.match(app, /await refreshCompany\(\);\s*setTab\(nextBuyerCompanySetupTab\('company'\) \?\? 'verification'\)/);
  assert.match(app, /!isComplete && hasCompletedVerification/);
  assert.match(app, /setTab\(nextBuyerCompanySetupTab\('verification'\) \?\? 'contacts'\)/);
  assert.match(app, /setTab\(nextBuyerCompanySetupTab\('contacts'\) \?\? 'preferences'\)/);
  assert.match(app, /testID=\{`buyer-company-upload-\$\{docType\}`\}/);
  assert.match(app, /title="Save & add another"/);
  assert.match(app, /Required company documents/);
  assert.match(app, /Required documents uploaded/);
  assert.match(app, /'banking_details'[\s\S]*?first\(row, \['label'\]\) !== 'Banking Details'/);
  assert.match(app, /Required<\/Text>/);
});
