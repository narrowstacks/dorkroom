const { withAndroidManifest } = require('@expo/config-plugins');

// Removes the location foreground service that expo-location always declares.
//
// WHY: the app reads the location once, while it is open (Add location on a
// frame), and never starts that service. Left in, a store review sees a service
// of type "location" and asks for a foreground service declaration.
const SERVICE = 'expo.modules.location.services.LocationTaskService';

/** Adds a `tools:node="remove"` entry for the service, once. */
function removeLocationService(androidManifest) {
  const { manifest } = androidManifest;
  manifest.$['xmlns:tools'] ??= 'http://schemas.android.com/tools';
  const [application] = manifest.application;
  const others = (application.service ?? []).filter(
    (service) => service.$['android:name'] !== SERVICE
  );
  application.service = [
    ...others,
    { $: { 'android:name': SERVICE, 'tools:node': 'remove' } },
  ];
  return androidManifest;
}

module.exports = function withAndroidForegroundOnly(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = removeLocationService(mod.modResults);
    return mod;
  });
};
