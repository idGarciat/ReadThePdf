const { withAppBuildGradle } = require('expo/config-plugins');

const CMAKE_VERSION = '3.31.4';

/**
 * Pins the CMake version used by the app module.
 *
 * On Windows, the CMake that ships with the Android SDK defaults to ninja
 * 1.10.x, which still enforces the 260-character MAX_PATH limit and breaks
 * codegen builds for react-native-gesture-handler. CMake 3.31.4 ships with a
 * newer ninja that handles long paths (see scripts/fix-windows-build.ps1).
 */
module.exports = function withCmakeVersion(config) {
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') {
      return config;
    }

    const contents = config.modResults.contents;

    if (contents.includes('externalNativeBuild {')) {
      return config;
    }

    const block = [
      '    externalNativeBuild {',
      '        cmake {',
      `            version "${CMAKE_VERSION}"`,
      '        }',
      '    }',
      '',
    ].join('\n');

    const anchor = /(\n    androidResources \{[^}]*\}\n)/;

    if (!anchor.test(contents)) {
      throw new Error(
        '[with-cmake-version] Could not find the androidResources block in android/app/build.gradle. ' +
          'Update the plugin to match the current Expo template.'
      );
    }

    config.modResults.contents = contents.replace(anchor, `$1${block}`);

    return config;
  });
};
