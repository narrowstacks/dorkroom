# Mobile: privacy, location and sharing

- Location is foreground ("when in use") only, asked the first time the user taps
  "Add location", never at launch, never looked up when a sheet opens, never
  inherited by the next frame, never reverse geocoded (that sends coordinates to
  Apple), and never sent anywhere. The app has no film log server and no
  analytics. It leaves the device only in the user's own exports (JSON, CSV, GPX).
- Coordinates never go in route params, logs, widgets or Spotlight: the shot
  route is reachable by an outside link that could plant them. "More options..."
  hands the location to the shot form in memory (`frame-location-handoff.ts`),
  and the form ignores any `location` param.
- While a fix is pending, commits that would drop it are disabled; the 8 s
  timeout bounds the wait. VoiceOver hears "Location added", never coordinates.
  The Simulator reports a denied permission when Location Services are off, so
  services are checked first.
- `expo-location`'s plugin options write only `NSLocationWhenInUseUsageDescription`
  (the always/motion keys set `false`, no background mode);
  `app-plugin-order.test.ts` pins this.
- `expo-maps` is not in the `app.json` plugins (autolinking suffices and adds no
  Info.plist key). Pass `myLocationButtonEnabled: false` (default true, it would
  use the location permission) and `isMyLocationEnabled: false`, always pass a
  `cameraPosition` (it falls back to the user's location), and never call its
  permission functions. Importing it throws without the native module, so it is
  loaded only through `loadAppleMaps` after `requireOptionalNativeModule`.
- Map pins: expo-maps resolves a tapped marker by `MKMapItem` equality, so frames
  at one coordinate are grouped into one marker. Close calls
  `selectMarker(undefined)`, because MapKit keeps the marker selected and a
  second tap on it sends no event. The map keeps one height and never moves the
  camera after the opening fit; an earlier re-centring moved the camera away from
  the tapped pin.
- The roll page's map thumbnail is drawn, not a map view: a live map in a
  scrolling header would fetch tiles from Apple on every visit and cannot be
  dimmed.
- Sharing (JSON, CSV, GPX): the double-tap flag is cleared once `shareFile` has been
  called, never when it settles, because cancelling inside a share target
  settles neither callback. CSV is UTF-8 without a BOM and with no preamble, on
  purpose (EXIF tools want a clean header row).
