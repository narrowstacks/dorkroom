# App Store Connect: App Privacy answers

Draft answers for the App Privacy questionnaire (App Store Connect, App Privacy).
The owner answers the questionnaire; this file is only the draft. The answers
come from the same facts as the iOS section of
[`PRIVACY.md`](../../../PRIVACY.md), which is the public policy at
https://dorkroom.art/privacy. If the app's behavior changes, change both.

Apple's definition of "collect" is data transmitted off the device in a way that
lets you and your partners access it for longer than needed to service the
request in real time. Data that stays on the device is not collected.

## Privacy Policy URL

https://dorkroom.art/privacy

## Do you or your third-party partners collect data from this app?

**Yes**, but only one item, an identifier for the install (see below). Declaring
it is the conservative choice. "No, we do not collect data" is defensible only if
you judge that the client ID is used purely for real-time rate limiting and is
not retained. Dorkroom's code does not log or store it, but the rate limiter
(Unkey) receives it, and how long Unkey keeps it cannot be checked from this
repo.

## Data types

| Category | Data type | Collected | Linked to the user | Used for tracking | Purpose |
| --- | --- | --- | --- | --- | --- |
| Identifiers | Device ID | Yes (see note) | No | No | App Functionality |
| Everything else | Contact info, health, financial, location, sensitive info, contacts, user content, browsing history, search history, purchases, usage data, diagnostics, other | No | n/a | n/a | n/a |

Note on **Device ID**: the app sends an `X-Client-Id` header on every API request.
It is made up by the app on first launch (a base-36 timestamp plus random
characters, `src/lib/client-id.ts`), stored in the app's local storage, and not
derived from the Apple Account, `identifierForVendor`, or the advertising
identifier. It is not linked to an account, name, or email. The API uses it only
to rate limit per install (`utils/withHandler.ts`,
`applyClientIdentityRateLimit`), sending it and the IP address to Unkey, and does
not write it to logs or a database. Apple's "Device ID" is the closest type; it
does not literally match, since this is not a hardware or advertising identifier.

## Why the other categories are "No"

- **Location.** Requested, but not collected. The app reads it only when the user
  taps "Add location" on a frame (when in use only), and saves it in the film log
  on the device. It leaves only in an export or backup the user shares. There is no reverse
  geocoding. The roll map uses Apple Maps, so iOS asks Apple for the tiles in
  view; the app and its API receive nothing from that.
- **Photos or Videos / User Content.** The camera, the photo picker, the film log
  (notes and places included), and the negative inverter all stay on the device
  unless the user shares an export or a film log backup. Nothing is uploaded.
- **Usage Data, Diagnostics.** The app has no analytics or crash reporting code.
- **Search History.** Searches in the app run against data already on the device.
  The API requests download the full lists and carry no search text.
- **Audio Data.** The app never records. See the microphone row below.
- **Contact Info, Contacts, Purchases, Financial, Health.** Not requested.

These stay on the device too, so they are not "collected": the Spotlight index
(rolls and recent recipes), what the widgets, Live Activity and Control Center
controls read from the App Group (`group.art.dorkroom.mobile`), and the Process
Timer's local notifications (no push token).

## Tracking

**No.** The app does not track: nothing is shared with data brokers or used for
advertising, and no data is linked with third-party data. Do not add
`NSUserTrackingUsageDescription`; the app does not use App Tracking Transparency.

## Permissions in the app's Info.plist

| Key | Used for |
| --- | --- |
| `NSCameraUsageDescription` | Light meter and negative inverter photos |
| `NSPhotoLibraryAddUsageDescription` | Save meter captures and converted negatives (add-only) |
| `NSPhotoLibraryUsageDescription` | Declared for the photo picker. The system picker needs no permission, so the app never asks for read access |
| `NSLocationWhenInUseUsageDescription` | "Add location" on a frame |
| `NSMicrophoneUsageDescription` | Nothing: the app never asks. `expo-audio` and `expo-image-picker` add it with a generic text |

Notifications have no Info.plist key. The app asks for them the first time a
Process Timer run starts.

## Privacy manifest

`ios.privacyManifests` in `app.json` declares the required-reason APIs for the
app target:

| API category | Reasons | Used by |
| --- | --- | --- |
| UserDefaults | CA92.1 | React Native, `expo-constants`, `expo-notifications` |
| UserDefaults | 1C8F.1 | The App Group suite: `modules/dorkroom-shared` and `expo-widgets` |
| FileTimestamp | C617.1, 0A2A.1, 3B52.1 | React Native, `expo-application`, `expo-file-system`, `expo-media-library` |
| SystemBootTime | 35F9.1 | React Native |
| DiskSpace | E174.1, 85F4.1 | `expo-file-system` |

`NSPrivacyTracking` is false and `NSPrivacyCollectedDataTypes` is empty (Expo's
defaults). If the answer above stays Yes, add a matching
`NSPrivacyCollectedDataTypes` entry (`NSPrivacyCollectedDataTypeDeviceID`, linked
false, tracking false, purpose
`NSPrivacyCollectedDataTypePurposeAppFunctionality`).

**Open: the widget extension has no privacy manifest.** `ios.privacyManifests`
covers the app target only. The extension (`ExpoWidgetsTarget`) also reads the App
Group's UserDefaults (`SafelightControl.swift` and `expo-widgets`), and neither
`expo-widgets` nor `plugins/with-widget-controls` gives it a `PrivacyInfo.xcprivacy`.
Check the first upload for a missing-reason notice (ITMS-91053) that names the
extension.
