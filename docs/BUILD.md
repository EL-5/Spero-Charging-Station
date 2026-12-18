# Getting it onto a phone

Everything in SPERO Charge has been checked in Expo Go and in a browser at
390px. Two things cannot be: the surveyed plot, which needs the native MapLibre
renderer, and location, which Expo Go will do but a real sign-in flow should be
tested outside of. Both need a **development build** — the app, compiled with
its native modules, with the same live-reload loop as Expo Go.

This is also the build the store release comes from, so none of it is throwaway.

## What the app now needs natively

| Module | Why | In Expo Go? |
| --- | --- | --- |
| `@maplibre/maplibre-react-native` | The surveyed plot | **No** |
| `expo-location` | Distance and drive time | Yes |
| `expo-dev-client` | The development build itself | n/a |

The plot is loaded at run time rather than imported at the top of the file, so
**Expo Go keeps working everywhere else** — the map screen simply says the plot
needs a build. Nothing else about the app changes between the two.

## Once, to set the project up

```sh
cd app
npm install -g eas-cli          # if you do not have it
eas login                       # your Expo account
eas init                        # writes extra.eas.projectId into app.json — commit that
```

`eas.json` is already in the repository with four profiles:

* **development** — a dev client, internal distribution, APK on Android.
  This is the one you want now.
* **development-simulator** — the same, for an iOS simulator.
* **preview** — no dev client, an installable build to hand to someone else.
* **production** — an Android app bundle, auto-incrementing the version.

## The build itself

**Android is the shorter road** and needs no developer account:

```sh
eas build --profile development --platform android
```

It builds on EAS, gives you a URL, and you install the APK straight onto the
phone. Then:

```sh
npx expo start --dev-client
```

Scan the QR with the **development build** rather than Expo Go, and you are
back in the same loop you have been working in — except the plot draws.

**iOS** needs an Apple Developer account (99 USD a year) for a build that runs
on a real device, because Apple requires the device to be registered and the
build signed:

```sh
eas device:create          # register your iPhone — follow the link it prints
eas build --profile development --platform ios
```

For a quick look without paying, the simulator build runs on the Mac:

```sh
eas build --profile development-simulator --platform ios
```

## Before the first build, check two things

**The bundle identifier.** `app.json` says `com.verve.sperocharge` on both
platforms. That is the name the app will carry for ever on the stores, so if
Spero rather than Verve should own the listing, change it now — it is free
today and painful later.

**The iOS store id.** `splash.tsx` has `id0000000000` in the force-update
screen's one button, because the app has never been listed. Fill it in when it
is. Harmless until then: that screen only appears when operations raise the
floor in `app_releases`.

## The tiles, so the plot has something to draw

The plot renders nothing until `EXPO_PUBLIC_TILES_URL` is set, and says so
rather than showing a grey rectangle. The quickest route:

1. Sign up at <https://stadiamaps.com> and take the **Starter** plan — their
   free tier does not allow commercial use, so Starter is the real entry price
   at $20 a month.
2. Create a property and an API key.
3. Put the endpoint in `app/.env`:

   ```
   EXPO_PUBLIC_TILES_URL=https://tiles.stadiamaps.com/data/openmaptiles/{z}/{x}/{y}.pbf?api_key=YOUR_KEY
   ```

   The braces are literal — MapLibre substitutes them.
4. Restart the bundler. The plot draws.

`docs/MAP.md` has the self-hosted alternative, which is free and about two
hours of work, and why I would not do it first.

> **One honest warning.** The plot is the only screen in this product that has
> never been seen render. The style is generated from the theme and the
> component is written the same way as everything else, but nobody has looked
> at it. Expect to spend an hour on layer weights the first time it comes up,
> and treat `plot-style.ts` as a draft until then.

## Afterwards

* `npx expo start --dev-client` replaces `npx expo start` in your loop.
* A new native module means a new build. Pure JavaScript and style changes
  still reload instantly, exactly as now.
* The web preview at `localhost:8099` keeps working and is still the fastest
  way to check layout at 390px.
