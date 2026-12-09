# Android app (Expo + React Native + TypeScript)

Same API and the same zod schemas as the web client, in `packages/shared`.

## Status

**Code complete and typechecking clean against real Expo/React Native types.
It has not been compiled to an APK yet** — that needs either a machine with
the Android SDK or an Expo account.

```bash
cd apps/android
npm install
npx expo install --fix      # aligns versions with the installed SDK
npx tsc --noEmit            # what I verified here
```

## Screens

| Screen | Covers |
|---|---|
| `LoginScreen` | Email + password; bearer token in `expo-secure-store` |
| `BrowseScreen` | List, search, pull-to-refresh |
| `DetailScreen` | Item detail, submit a claim with private proof, open the handover slip |
| `ReportScreen` | Post a lost or found item, using the signed-in email as contact |
| `ClaimsScreen` | Claims you submitted |
| `AdminScreen` | Counts, median days to return, and approve/reject on pending claims (admins only) |
| `ReceiptScreen` | Handover slip with the verification code and its public verify URL |

Admin appears in the tab bar only when the signed-in account has `role = 'admin'`.

## Pointing it at the API

`app.json → expo.extra.apiUrl` is set to the deployed site:

```
https://akshaykaushik-lost-and-found.netlify.app
```

Override at runtime for a preview deployment:

```bash
EXPO_PUBLIC_API_URL=https://<preview>.netlify.app npx expo start
```

For an emulator against a local API use `http://10.0.2.2:3000` — the emulator's
alias for your machine. Do not use a tunnel: it drops mid-test and cannot
exercise push.

## Building

```bash
npx expo run:android     # local build, free and unlimited, needs the Android SDK
eas build -p android     # cloud build: 15/month on the free plan
```

The free Expo plan allows 15 Android builds a month in a low-priority queue, so
build locally while iterating and spend cloud builds on milestones.

## Push notifications: off by default

`expo.extra.enablePush` gates registration. Before switching it on you need:

1. A Firebase project and `google-services.json` in this folder
2. FCM credentials uploaded to Expo (`eas credentials`)
3. A **development build** — since Expo SDK 53, remote push does not work in
   Expo Go on Android and `expo-notifications` throws there

`src/push.ts` registers the token with `POST /api/devices`; the server stores it,
but FCM delivery is still a stub (see `docs/DECISIONS.md`).
