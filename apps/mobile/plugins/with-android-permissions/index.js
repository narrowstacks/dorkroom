const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

// Trims what libraries add to the Android manifest and the app does not use.
// Every one of these needs a declaration or a reason in Play Console. Most are
// listed under `android.blockedPermissions` in app.json; this does the two
// things that list cannot:
//
// - expo-audio declares a media playback service for background audio. The app
//   plays two short beeps while it is open, so the service goes, as does its
//   foreground service permission (app.json).
// - Saving a photo needs WRITE_EXTERNAL_STORAGE on Android 10 and older, and
//   nothing from Android 11 on. The libraries ask for it up to 12.
//
// Android only. Mods run in reverse plugin order, so this must be listed BEFORE
// expo-audio in app.json.
const WRITE_STORAGE = 'android.permission.WRITE_EXTERNAL_STORAGE';
const AUDIO_SERVICE = 'expo.modules.audio.service.AudioControlsService';

module.exports = function withAndroidPermissions(config) {
  return withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(
      mod.modResults
    );
    application.service = (application.service ?? []).filter(
      (service) => service.$['android:name'] !== AUDIO_SERVICE
    );

    AndroidConfig.Manifest.ensureToolsAvailable(mod.modResults);
    manifest['uses-permission'] = [
      ...(manifest['uses-permission'] ?? []).filter(
        (permission) => permission.$['android:name'] !== WRITE_STORAGE
      ),
      {
        $: {
          'android:name': WRITE_STORAGE,
          'android:maxSdkVersion': '29',
          'tools:replace': 'android:maxSdkVersion',
        },
      },
    ];
    return mod;
  });
};
