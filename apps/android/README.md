# Android app (Expo + React Native + TypeScript)

Same API as the web client, same zod schemas from `packages/shared`.

## Status: code complete, not yet built

This app is **not installed or compiled yet**. `apps/android` is deliberately
outside the npm workspaces so the root install stays fast; it has its own
`node_modules`.

```bash
cd apps/android
npm install
npx expo install --fix     # aligns package versions with the installed SDK
```

## Running

```bash
# Emulator against a local API (10.0.2.2 is the emulator's alias for your machine)
npm run dev:api            # from the repo root
npx expo start --android

# Physical phone against a Vercel preview deployment
EXPO_PUBLIC_API_URL=https://your-preview-url.vercel.app npx expo start
```

Do not use a tunnel for the API. A preview deployment is a stable HTTPS URL on
the real network; a tunnel drops mid-test and cannot exercise push.

## Push notifications: off by default

`ENABLE_PUSH` in `app.json` (or `EXPO_PUBLIC_ENABLE_PUSH=1`) gates registration.

Before switching it on you need:

1. A Firebase project and `google-services.json` in this folder.
2. FCM credentials uploaded to Expo (`eas credentials`).
3. A **development build**. Since Expo SDK 53, remote push does not work in
   Expo Go on Android and `expo-notifications` throws there.

`src/push.ts` already registers the token with `POST /api/devices`; the server
side stores it, but FCM delivery is still a stub (see `docs/DECISIONS.md`).

## Screens

| Screen | Covers |
|---|---|
| `LoginScreen` | Email + password, bearer token in `expo-secure-store` |
| `BrowseScreen` | List, search, pull-to-refresh |
| `DetailScreen` | Item detail, submit claim with proof |
| `ReportScreen` | Post a lost or found item |
| `ClaimsScreen` | Claims you submitted |

Admin parity is planned (P7) but not written yet: the phone UI for admin is
stats plus approve/reject, not wide tables.

## Build

```bash
npx expo run:android     # local build, free and unlimited
eas build -p android     # cloud build: 15/month on the free plan
```

The free Expo plan allows 15 Android builds a month in a low-priority queue, so
build locally while iterating and spend cloud builds on milestones.
