// react-native-keyboard-controller is used on Android only (the keyboard
// adapters in `*.android.ts(x)`), so the iOS build does not link it.
module.exports = {
  dependencies: {
    'react-native-keyboard-controller': { platforms: { ios: null } },
  },
};
