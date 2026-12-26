# Mentality for the App Store and Google Play

This wraps the member app as an iPhone and Android app, using [Capacitor](https://capacitorjs.com). `../index.html` is still the only copy of the app. `build.mjs` takes it and swaps out what only makes sense in a browser. If a change to `index.html` breaks one of those swaps, the build stops and names it.

## Building it

You need Node 24 or newer, Android Studio for Android, and a Mac with Xcode for iPhone.

```
npm ci
npm run sync          # rebuild from index.html and copy into both apps
npx cap open ios      # or: npx cap open android
```

Every pull request that touches the app builds both versions. The Android job attaches a test app that you can install on a phone.

## Different from the web app

- There are no notifications yet. Store apps need Apple's and Google's own services, and `push-send` only speaks to browsers.
- New versions come through the stores. Club content still updates by itself.
- The organiser app and email password resets open on the website.
- Android's cloud backup is off, because check-in notes are promised to stay on the phone.

## Before it can go in a store

- [ ] Apple Developer and Google Play developer accounts, ideally in the club's name.
- [ ] Settle the app's ID, `uk.co.mentalitymensclub.app`. It can't be changed after the first upload.
- [ ] Release account deletion (Settings, Delete my account). Apple's guideline 5.1.1(v) requires it.
- [ ] A privacy policy page that covers accounts and chat messages.
- [ ] Notifications, or another phone-only feature. Apple's guideline 4.2 turns down repackaged websites.
- [ ] A 1024 x 1024 original of the icon. The current one is enlarged from 512.
