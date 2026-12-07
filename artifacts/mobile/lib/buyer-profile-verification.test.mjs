import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const profile = readFileSync(new URL('../app/(buyer-tabs)/buyer-profile.tsx', import.meta.url), 'utf8');

test('buyer profile shows server-backed verification progress and links directly to the next setup step', () => {
  assert.match(profile, /useGetBuyerCompany/);
  assert.match(profile, /buyer-profile-verification-card/);
  assert.match(profile, /verificationSummary\.uploadedCount/);
  assert.match(profile, /verificationSummary\.nextRequiredLabel/);
  assert.match(profile, /params: \{ tab: needsCompanyDetails \? 'company' : 'verification' \}/);
});
