---
name: Expo store versioning
description: How to set the store-facing version for OG Exports Expo builds.
---

Set the target store version explicitly and verify it in the completed build metadata. A successful OG Exports iOS build reported the nested `ios.version` rather than the shared `expo.version`; do not assume one overrides the other. Keep iOS `buildNumber` and Android `versionCode` as their separate platform build identifiers.

**Why:** Build metadata for the production build from the iOS 2.1.5 release recorded version 2.1.5 while the same commit's shared version was 3.3.9. Earlier observations had reported the shared version, so build metadata is the authoritative check.

**How to apply:** For an iOS-only release, set `ios.version` explicitly while preserving the shared Android version, then confirm the completed build's appVersion and appBuildVersion before sharing the IPA. For Android, verify `expo.version` and `android.versionCode`.
