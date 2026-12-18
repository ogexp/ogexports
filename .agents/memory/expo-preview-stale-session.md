---
name: Expo preview stale session
description: Refresh the current Expo Go session when it continues to show an older app screen.
---

If an Expo Go preview still shows UI that no longer exists in current source, close the old session and reopen the current Replit Expo QR or development link. Restarting Metro refreshes the served bundle, but an already-open client can remain connected to stale app state.

**Why:** After the Live Chat route changed, the investor app continued showing its previous Support tabs until the current Expo preview session was reopened.

**How to apply:** First confirm the old UI is absent from the current route and check that Metro serves a fresh bundle. Then have the user reopen the active Expo Go QR/link; do not keep editing the current route to compensate for a stale client.
