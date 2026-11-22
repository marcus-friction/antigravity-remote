# Google Play Console — Production Release Checklist & Copy-Paste Guide

Use the answers below to complete the mandatory **Monitor and improve → Policy and programs → App content** declarations and **Grow users → Store presence → Main store listing** in Google Play Console before promoting **Remote Client for Antigravity** to **Production**.

---

## 1. Main Store Listing (`Grow users → Store presence → Main store listing`)

| Field | Value |
|---|---|
| **App name** (<= 30 chars) | `Remote Client for Antigravity` |
| **Short description** (<= 80 chars) | `Unofficial remote client for Antigravity: Inbox, Projects, Quotas & Alerts.` |
| **Full description** (<= 4000 chars) | Copy from [`android/app/src/main/play/listings/en-US/full-description.txt`](../android/app/src/main/play/listings/en-US/full-description.txt) |
| **App icon** (`512 x 512 px`) | Upload [`play-icon-512.png`](../android/app/src/main/play/listings/en-US/graphics/icon/play-icon-512.png) |
| **Feature graphic** (`1024 x 500 px`) | Upload [`feature-graphic-1024x500.png`](../android/app/src/main/play/listings/en-US/graphics/feature-graphic/feature-graphic-1024x500.png) |
| **Phone screenshots** (`1428 x 2856 px`) | Upload all six PNGs from [`phone-screenshots`](../android/app/src/main/play/listings/en-US/graphics/phone-screenshots): thread, Inbox, notifications, Projects, Usage, Settings |
| **7-inch tablet screenshots** (`1728 x 1080 px`) | Upload all three PNGs from [`tablet-screenshots`](../android/app/src/main/play/listings/en-US/graphics/tablet-screenshots) |
| **10-inch tablet screenshots** (`1920 x 1200 px`) | Upload all three PNGs from [`large-tablet-screenshots`](../android/app/src/main/play/listings/en-US/graphics/large-tablet-screenshots) |

These are native Android captures with local sample data rendered by the unmodified upstream Antigravity thread UI. The unedited Pixel 10 Pro display-profile originals are [`1280 x 2856 px`](./screenshots/pixel-10-pro); Play exports add plain side gutters without resizing the app. Retake with `npm run capture:play-screenshots -- --build`, then export with `npm run generate:play-assets -- --screenshots-only`.

### Store Settings (`Grow users → Store presence → Store settings`)
- **App or game**: `App`
- **Category**: `Tools` (or `Productivity`)
- **Contact email**: `antigravity-remote@frictionventures.com`
- **Website**: `https://frictionventures.com/antigravity-remote` *(synced automatically via `android/app/src/main/play/contact-website.txt`)*

---

## 2. App Content Declarations (`Policy and programs → App content`)

### A. Privacy Policy
- **Privacy policy URL**: `https://frictionventures.com/antigravity-remote/privacy-policy`
- **Terms of Service URL** (linked in-app & on website): `https://frictionventures.com/antigravity-remote/terms-of-service`

### B. App Access (Login Instructions for Google Play Reviewers)
Select **"All or some functionality in my app is restricted"** → **"Add instructions"**:
- **Instruction name**: `Google Sign-In, Intro Tour & Native Remote Controls`
- **Username / password**: *(Provide a dedicated test Google Account with Antigravity access & non-SMS verification / backup codes if available.)*
- **Any other information required to access your app (Copy-Paste)**:
  ```text
  Remote Client for Antigravity is an independent, unofficial open-source mobile companion client for https://antigravity.google.com developed by Friction Ventures GmbH.
  1. On first launch, a skippable 4-step Quick Intro Tour explains navigation, how to connect the Antigravity Desktop App or CLI (`agy remote-control start` / `/remote-control`), and lets the user decide on Action Notifications (Off by default) and optional Background Keep-Alive (Off by default).
  2. After the tour, the app loads https://antigravity.google.com and standard Google Sign-In (https://accounts.google.com).
  3. Reviewers can inspect all native client features by pulling open or tapping the left-edge drawer handle (or using the docked sidebar on tablets):
     - Inbox, Projects, Usage, and Settings tabs
     - Opt-in Action Notifications ("Off", "Approvals", "All Attention") and bounded Background Keep-Alive ("Off", "5m", "15m", "30m", "60m")
     - "Open Link or Machine ID" handoff validation (e.g., "devbox-demo-1" or "https://antigravity.google.com/r/devbox-demo-1")
     - "Quick Intro Tour & Permissions" replay, "Reload Current Page", and "All Machines Overview"
     - "Sign Out of Google Account" -> "Confirm Sign Out" (unmounts the WebView and wipes local cookies/cache)
     - In-app Privacy Policy, Terms of Service, and Open Source (MIT) links
  ```

### C. Ads
- **Does your app contain ads?**: `No, my app does not contain ads`

### D. Content Rating (IARC Questionnaire)
- **Email address**: `antigravity-remote@frictionventures.com`
- **Category**: `Utility, Productivity, Communication, or Other`
- **Violence / Sexuality / Profanity / Controlled Substances**: `No` to all
- **User-generated content / user-to-user sharing / location sharing**: `No` to all
- **Digital purchases**: `No`

### E. Target Audience and Content
- **Target age group**: Select **`18 and over`** only (never select under-13 age groups, which trigger Families Policy restrictions).
- **Appeal to children**: `No`

### F. Data Safety
- **Does your app collect or share any of the required user data types?**: **`No`**
  - *Rationale*: Friction Ventures GmbH operates no app backend servers, analytics SDKs, crash-reporting services, or advertising trackers. All session cookies and preferences stay strictly on the user's device (`app_webview` with Android Auto Backup and device transfer disabled). Signing out in-app deletes all local data; Google Account management is handled directly via Google (`myaccount.google.com`).

### G. Advertising ID
- **Does your app use advertising ID?**: **`No`** (verified absent from merged `AndroidManifest.xml`).

### H. Government Apps / Financial Features / Health Apps
- **Government app**: `No`
- **Financial features**: `My app doesn't provide any financial features`
- **Health features**: `My app does not have any health features`

### I. Foreground Service Permissions (`FOREGROUND_SERVICE_SPECIAL_USE`)
- **Foreground service type**: `specialUse`
- **Demo video URL**: Record a 45–90s continuous screen capture (Unlisted YouTube or public Google Drive link) showing: opting into a Background Keep-Alive timer (during the Intro Tour or in Settings) → backgrounding or locking the phone → pulling down the shade to show the ongoing **Keep-Alive Active** notification and **Stop Keep-Alive** button → an Action Notification card arriving → tapping to open the thread or stop keep-alive.
- **Use-case justification (Copy-Paste)**:
  ```text
  Remote Client for Antigravity connects the signed-in user's Android device to an active remote workstation CLI/IDE session on https://antigravity.google.com/r/<instance-id> over persistent HTTPS/WebSocket streams. Users routinely switch between the app and companion apps (2FA authenticators, password managers, documentation browsers, or team chat) or lock their phone while monitoring a live coding agent and waiting for time-sensitive command/question approval prompts. Standard FGS types (dataSync, connectedDevice, remoteMessaging, shortService) do not apply to interactive remote workstation streaming and bounded 5–60 minute approval monitoring without local Bluetooth/USB hardware or user-to-user messaging. Background keep-alive is Off by default and strictly opt-in during the Quick Intro Tour or in Settings (Off, 5m, 15m, 30m, or 60m), running only while an authenticated session is active. While enabled, a non-exported wall-clock-bounded foreground service keeps the workstation session and on-device attention checks alive across brief multitasking or screen locks, displays a silent ongoing notification with an immediate "Stop Keep-Alive" button, and stops automatically when the selected timer expires or the user taps Stop.
  ```
