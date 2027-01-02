# What only the owner can do to submit

In order. The text to paste is in [`store-listing.md`](store-listing.md), the
privacy answers in [`app-privacy.md`](app-privacy.md).

Two dates fall soon. Apple wants the new age rating answers from every app by
**12 January 2027** (step 8). Google acts from **27 January 2027** against apps
with precise location and no declaration (step 17).

## Before either store

1. **Read the privacy policy and put it live.** Read "The phone app" and "Who we
   are" in `PRIVACY.md`. They name Aaron F. Anderson and
   `aaron+dorkroom@affords.art`, because Google asks for a contact; change the
   address there and in `privacy-page.tsx` if you want another one. Then deploy
   the website: merge with `[deploy]` in the subject. `https://dorkroom.art/privacy`
   must show it before you submit.
2. **Store the API key in EAS.** expo.dev, the Dorkroom project, Environment
   variables: name `EXPO_PUBLIC_DORKROOM_API_KEY`, environments `preview` and
   `production`, value your mobile key. A store build stops without it.
3. **Decide on three licenses** that may not fit the AGPL for other people who
   redistribute the app. See "License questions" below.

## App Store

4. **App ID and group.** developer.apple.com, Identifiers: `art.dorkroom.mobile`
   and `art.dorkroom.mobile.widgets`, both with the App Group
   `group.art.dorkroom.mobile`. The first interactive
   `eas build --platform ios --profile production` creates them.
5. **App record.** App Store Connect, My Apps, New App: platform iOS, name
   `Dorkroom`, language English (U.S.), bundle ID `art.dorkroom.mobile`, any SKU.
   Copy its Apple ID number into `eas.json`, under `submit.production`:
   `"ios": { "ascAppId": "<the number>" }`.
6. **Agreements and trader status.** App Store Connect, Business: accept the
   latest agreement, and say whether you are a trader under the EU Digital
   Services Act. A trader's address, phone and email appear on the store page.
7. **App Privacy.** App Store Connect, App Privacy: policy URL
   `https://dorkroom.art/privacy`; data collected: Yes; only Identifiers, Device
   ID; purpose App Functionality; not linked to the user; not used for tracking.
8. **Age rating.** App Information, Age Rating: None or No to every question,
   the new Shared Location, Dating and social media ones included. The app shows
   no one's location to anybody else.
9. **Price and rights.** Pricing and Availability: your price (Free is $0) and
   countries. Content Rights: whether you have the rights to the film and recipe
   data it shows.
10. **Listing.** The version page: paste every App Store field, the URLs and the
    review notes, add your name, phone and email as the review contact, and turn
    Sign-in required off. Upload 1 to 10 iPhone 6.9 inch screenshots.
11. **Build and submit.** `eas build --platform ios --profile production`, then
    `eas submit --platform ios --latest`. Try it from TestFlight on a real
    iPhone, then choose the build and press Add for Review. Encryption is already
    answered in the build.

## Google Play

12. **Developer account.** play.google.com/console: verify your identity, and for
    a personal account the phone. A personal account made after 13 November 2023
    needs a closed test with 12 testers opted in for 14 days in a row before it
    may publish, so start that first.
13. **Create the app.** Name `Dorkroom`, English (United States), App, and Free
    or Paid (a free app can never become paid).
14. **First build.** `eas build --platform android --profile production`, let EAS
    make the keystore, and keep a copy of it. Upload this first `.aab` by hand:
    Testing, Internal testing, Create release, and accept Play App Signing.
15. **Later uploads, optional.** For `eas submit --platform android`, make a
    Google Cloud service account, invite it in Play Console under Users and
    permissions, and give its JSON key to EAS (`eas credentials`). Never commit it.
16. **App content**, one by one:
    - Privacy policy: `https://dorkroom.art/privacy`
    - Ads: No
    - App access: All functionality is available without special access
    - Content rating: your email; category "All other app types"; No to every
      question
    - Target audience: 13 and over. Do not tick an age below 13, which brings in
      the Families rules
    - Data safety: the answers in `app-privacy.md`
    - Advertising ID: No
    - Government apps: No. Financial features: none. Health: none. News: No
17. **Two permission declarations**, same page, once a build is uploaded. Exact
    alarm: alarm or timer app, with the text `play-exact-alarm`. Location:
    precise, in the foreground, with the text `play-location`. Google may ask for
    a short video: open a roll, log a frame, tap Add location.
18. **Store listing.** Grow users, Store listings: paste every Google Play field,
    upload `store/play/icon.png`, `store/play/feature-graphic.png` and 2 to 8
    Android screenshots. Store settings: category Photography and a contact
    email, which is public.
19. **Release.** Closed testing if step 12 asks for it, then Production: choose
    countries and send for review.

## After the first upload, optional

20. **Website links that open the app.** Needs your Apple Team ID and the Play
    signing key's SHA-256: [`app-links/README.md`](app-links/README.md).

## License questions

Every library is listed in the app under Settings, Open-source licenses. Almost
all are MIT, BSD, ISC or Apache 2.0, which fit the AGPL. These are yours to
judge, if need be with advice:

- **Google Play services location** (Android, through `expo-location`) is
  proprietary. As the copyright holder you may ship it. Someone else who ships a
  changed version has only the AGPL, and `LICENSE-EXCEPTION` covers store terms,
  not linking to a closed library. A small module on Android's own
  `LocationManager` would remove the question.
- **MMKV** (both systems) is BSD, but its notice says it holds OpenSSL code under
  the old OpenSSL license, whose advertising clause does not fit the GPL family
  without an extra permission.
- **SDWebImage's and Skia's bundled codecs** and the other native libraries were
  listed by reading each package's build files. No build was taken apart to
  prove the list complete.
