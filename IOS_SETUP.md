# Running App-Zoho as an iPhone app (Capacitor)

This branch wraps the existing React (Create React App) web app in a native iOS
shell using [Capacitor](https://capacitorjs.com/). It produces a real iOS app you
can build and install on your own iPhone from Xcode.

> **Heads up — Zoho data won't load standalone.** This app is a Zoho CRM *embedded
> widget*: `public/index.html` loads `ZohoEmbededAppSDK.min.js` and the code calls
> `window.ZOHO.CRM.API.*`. Those APIs only return data when the app runs inside the
> Zoho CRM iframe (which supplies auth/host context). Run standalone on an iPhone,
> the UI shell loads but CRM contacts will be empty. Getting real data standalone
> requires switching to Zoho OAuth + REST APIs — see "Follow-up" at the bottom.

## Cost / requirements

- **A Mac with Xcode** — required to build and sign iOS apps.
- **Apple ID** — a **free** Apple ID works for installing on your *own* device
  (the app expires after 7 days; just re-run from Xcode to refresh). **$0.**
- The **$99/yr Apple Developer Program** is only needed for no-expiry installs,
  TestFlight, or the public App Store. Not required for personal-device testing.

## One-time setup (on your Mac)

```bash
# 1. Install dependencies (includes Capacitor)
yarn install

# 2. Build the web app and sync it into Capacitor
yarn ios:sync

# 3. Generate the native iOS Xcode project (first time only)
npx cap add ios

# 4. Sync again so the web build + native plugins are copied/installed
npx cap sync ios
```

`npx cap add ios` requires macOS, Xcode, and CocoaPods (`sudo gem install cocoapods`
if you don't have it). This is why it runs on your Mac, not in CI.

## Build & install on your iPhone

```bash
yarn ios:open   # opens the project in Xcode
```

In Xcode:

1. Select the **App** target → **Signing & Capabilities**.
2. Set **Team** to your personal Apple ID (add it under Xcode → Settings →
   Accounts if needed). If Xcode complains the bundle ID is taken, change it to
   something unique (e.g. `br.com.reune.appzoho.<yourname>`).
3. Plug in your iPhone via USB and **trust** the computer on the phone.
4. Pick your iPhone as the run destination and press **▶ Run**.
5. On the iPhone: **Settings → General → VPN & Device Management** → trust your
   developer certificate, then open the app.

## Day-to-day workflow

After changing any web code, re-sync before running in Xcode:

```bash
yarn ios:sync
```

This rebuilds the React app and copies it into the iOS project.

## Follow-up: make CRM data load standalone (optional, larger task)

Replace the embedded-SDK data path in `src/hooks/useGetModules.js` (and the
PageLoad init in `src/index.js`) with **Zoho OAuth + REST API** calls: register a
self-client / OAuth app in the Zoho API console, perform the OAuth flow, and store
+ refresh the access token in the app. This decouples the app from the CRM iframe
so it can fetch data on its own.
