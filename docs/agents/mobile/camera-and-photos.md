# Mobile: camera, meter and photos

- **Exposure values.** iOS: vision-camera's controller (`exposureDuration`,
  `iso`) with an assumed f/1.8 that every stored calibration includes. Android:
  vision-camera 5.1 returns 0 for both, so `modules/dorkroom-camera` listens to
  the capture results of the session it opened (`CameraInfoInternal`, a
  restricted CameraX API) and gives exposure time, sensitivity, boost and the
  lens's real aperture. Its CameraX version must equal vision-camera's; a test
  compares them. When updating vision-camera, check that the meter still reads.
- **Never a default.** A missing value makes the sample `unreported` and the EV
  null (`meter-reading.ts`); the screen says so. A solved setting without an EV is
  not written to a frame.
- **A metered spot** is lost on Android when the session stops, so it is locked
  again when the preview restarts. iOS keeps it.
- **Exposure bias** is in EV on iOS and in whole compensation steps on Android,
  in the controller and in the device's limits. Convert with
  `exposureBiasScale`.
- **Live inverter.** Frames go to Skia as a hardware buffer. That code is only
  compiled for `minSdkVersion` 26 and up (set in `app.json`) and needs Android 9
  at run time. Android asks for the `native` pixel format: a `yuv` stream there is
  for CPU reading.
- **Picked photos on Android** are the originals: HEIC, which Skia cannot decode,
  or up to 200 MP. `prepareSourcePhoto` turns them into a JPEG within
  `workingPixelLimit` (24 MP on 4 GB phones). The inverter edits and exports that
  copy, and the export sheet says so.
- **Saving to the library** goes through `saveToLibrary`. iOS asks for add-only
  access. Android 10 and later needs no permission; older versions would need
  access to all storage, so they are told to share instead. `app.json` blocks
  every media permission, which Google Play restricts: do not use
  `expo-media-library` on Android.
- **Sharing a file** always goes through `shareFile`: React Native's `Share`
  ignores a file's URL on Android.
