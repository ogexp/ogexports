---
name: Android upload signing identity
description: EAS Android signer must match the OG Exports Play upload certificate before an AAB is delivered.
---

The historical EAS AAB and a later production AAB both used a SHA-256 signing fingerprint different from the known Google Play upload certificate. The user reported restoring and verifying the original key, but the resulting AAB still did not match.

**Why:** An AAB signed with a different key cannot update the existing Play app. Expo signs Android builds with the keystore currently associated with the EAS project.

**How to apply:** After every production build, compare the AAB signer SHA-256 fingerprint against the known Play upload certificate. Treat a reported credential restore as unverified until the built artifact matches. Do not deliver a mismatched AAB; never generate a replacement key or request a keystore password/private key in chat. Keep auto-submit disabled unless the user separately asks to submit.
