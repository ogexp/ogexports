---
name: API origin configuration
description: The user's interface constraint for configuring the OG Exports investor API.
---

Do not display or let investors edit the API server address anywhere in the OG Exports mobile app. Keep the API base URL internal to app configuration.

**Why:** the user asked to hide the investor API server address from users.

**How to apply:** configure the API base URL through app build/environment settings. Keep login focused on credentials, remove user-facing server controls, and use plain support-oriented errors without exposing configuration details.

Evaluate physical Expo Go authentication separately from browser-preview CORS failures.

**Why:** The user confirmed that phone login and registration both worked after the app-side auth fixes, while the browser preview's origin was still blocked by the live API's CORS policy.

**How to apply:** A browser `Failed to fetch` caused by CORS is not evidence that native QR-preview authentication is broken. Keep the native and web outcomes distinct when diagnosing or reporting auth.

For browser development previews, route Laravel calls through a development-only proxy with a fixed upstream; do not add transient Expo preview hostnames to production CORS.

**Why:** Expo preview origins can change, and broadening production CORS for an ephemeral development host is unnecessary when the backend can enforce its existing bearer-token authorization through a same-origin proxy.

**How to apply:** Keep native and store builds pointed directly at the Laravel API. Restrict the preview proxy to development mode, a fixed Laravel origin, and API/media paths; verify public health and confirm protected investor routes still require authentication.