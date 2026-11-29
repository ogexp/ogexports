---
name: Mobile navigation motion
description: Investor app bottom-tab behavior during scrolling and reduced-motion preferences.
---

Keep the investor app's bottom tab bar fixed and visible while pages scroll across Dashboard, Opportunities, Portfolio, Wallet, and Profile.

**Why:** The user clarified that scrolling should not make the navigation bar disappear; this supersedes the earlier hide-on-scroll direction.

**How to apply:** Keep both native and classic tabs visible throughout scrolling. Scroll and touch callbacks must not hide the bar. Preserve the five-tab layout and any unrelated accessibility or reduced-motion behavior.
