---
name: Mobile navigation motion
description: Investor app bottom-tab behavior during scrolling and reduced-motion preferences.
---

Keep the investor app's bottom tab bar fixed and visible while the user scrolls. Preserve all five tabs and their existing routes.

**Why:** The user asked to stop the navigation from disappearing during scrolling and keep it in one fixed position.

**How to apply:** Apply the fixed-visible behavior across Dashboard, Opportunities, Portfolio, Wallet, and Profile. Do not bind scroll activity to tab-bar visibility or move the bar off-screen.
