const { withGradleProperties } = require('expo/config-plugins');

/**
 * Keep release APKs small.
 *
 * The default Expo template builds every ABI into one universal APK. Realtime
 * users only need arm64-v8a (x86/x86_64 are emulator-only), and keeping those
 * libraries out of the app roughly cuts the download from ~119 MB to ~30 MB.
 * Resource shrinking removes resources left unreferenced after bundling.
 *
 * android/ is generated (and gitignored), so these settings belong in app.json
 * via a config plugin instead of being edited by hand.
 */
module.exports = function withAndroidReleaseSize(config) {
  return withGradleProperties(config, (config) => {
    const properties = config.modResults;

    const setProperty = (key, value) => {
      const existing = properties.find(
        (item) => item.type === 'property' && item.key === key
      );
      if (existing) {
        existing.value = value;
      } else {
        properties.push({ type: 'property', key, value });
      }
    };

    setProperty('reactNativeArchitectures', 'arm64-v8a');
    setProperty('android.enableShrinkResourcesInReleaseBuilds', 'true');
    // The UI is built entirely from Views and local PNG assets; the app never
    // renders GIF/WebP through React Native's Image component.
    setProperty('expo.gif.enabled', 'false');
    setProperty('expo.webp.enabled', 'false');

    return config;
  });
};
