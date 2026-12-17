const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Android 11+ restricts package visibility. Expo Sharing queries share targets
 * before showing the chooser, so the app must declare that it looks for
 * ACTION_SEND activities to avoid an empty share sheet.
 */
module.exports = function withShareQueries(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const queryList = Array.isArray(manifest.manifest.queries)
      ? manifest.manifest.queries
      : manifest.manifest.queries
        ? [manifest.manifest.queries]
        : [];
    let queries = queryList[0];

    if (!queries) {
      queries = { intent: [] };
      queryList.push(queries);
    }

    const intents = Array.isArray(queries.intent) ? queries.intent : queries.intent ? [queries.intent] : [];
    const alreadyPresent = intents.some((intent) => {
      const actions = Array.isArray(intent.action) ? intent.action : [];
      const data = Array.isArray(intent.data) ? intent.data : [];
      return (
        actions.some((action) => action.$?.['android:name'] === 'android.intent.action.SEND') &&
        data.some((item) => item.$?.['android:mimeType'] === 'application/pdf')
      );
    });

    if (!alreadyPresent) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        data: [{ $: { 'android:mimeType': 'application/pdf' } }],
      });
    }

    queries.intent = intents;
    manifest.manifest.queries = queryList;
    return config;
  });
};
