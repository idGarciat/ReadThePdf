import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';

const GITHUB_REPO = 'idGarciat/ReadThePdf';
const LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
const LAST_CHECKED_KEY = 'readthepdf.update.lastCheckedAt';
const DISMISSED_VERSION_KEY = 'readthepdf.update.dismissedVersion';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

export type AppUpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string | null;
  apkUrl: string | null;
  releaseUrl: string;
  publishedAt: string | null;
};

type GithubAsset = {
  name?: string;
  browser_download_url?: string;
};

type GithubRelease = {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets?: GithubAsset[];
};

function normalizeVersion(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  if (!match) return null;
  return `${Number(match[1])}.${Number(match[2])}.${Number(match[3])}`;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((part) => Number(part));
  const pb = b.split('.').map((part) => Number(part));

  for (let index = 0; index < 3; index += 1) {
    const left = pa[index] ?? 0;
    const right = pb[index] ?? 0;
    if (left !== right) return left > right ? 1 : -1;
  }

  return 0;
}

export function getCurrentVersion(): string {
  const native = normalizeVersion(Application.nativeApplicationVersion);
  if (native) return native;

  const configVersion = normalizeVersion(Constants.expoConfig?.version);
  if (configVersion) return configVersion;

  return '0.0.0';
}

function pickApkUrl(assets: GithubAsset[] | undefined): string | null {
  if (!assets?.length) return null;

  const apks = assets.filter((asset) => {
    const name = asset.name?.toLowerCase() ?? '';
    return name.endsWith('.apk') && typeof asset.browser_download_url === 'string';
  });

  if (apks.length === 0) return null;

  const preferred =
    apks.find((asset) => /arm64|aarch64/i.test(asset.name ?? '')) ??
    apks.find((asset) => /universal/i.test(asset.name ?? '')) ??
    apks[0];

  return preferred.browser_download_url ?? null;
}

async function fetchLatestRelease(): Promise<GithubRelease | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `ReadThePDF/${getCurrentVersion()}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as unknown;
    if (typeof data !== 'object' || data === null) {
      return null;
    }

    return data as GithubRelease;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkForAppUpdate(options?: {
  force?: boolean;
}): Promise<AppUpdateInfo | null> {
  const force = options?.force === true;
  const currentVersion = getCurrentVersion();

  if (!force) {
    const [lastCheckedRaw, dismissedVersion] = await Promise.all([
      AsyncStorage.getItem(LAST_CHECKED_KEY),
      AsyncStorage.getItem(DISMISSED_VERSION_KEY),
    ]);

    const lastChecked = lastCheckedRaw ? Number(lastCheckedRaw) : 0;
    if (Number.isFinite(lastChecked) && Date.now() - lastChecked < CHECK_INTERVAL_MS) {
      // If we already know about a dismissed version, keep quiet. If a newer
      // version was never seen, the next scheduled check will pick it up.
      if (dismissedVersion) {
        return null;
      }
    }
  }

  const release = await fetchLatestRelease();
  await AsyncStorage.setItem(LAST_CHECKED_KEY, String(Date.now())).catch(() => undefined);

  if (!release || release.draft || release.prerelease) {
    return null;
  }

  const latestVersion = normalizeVersion(release.tag_name);
  if (!latestVersion) {
    return null;
  }

  if (compareVersions(latestVersion, currentVersion) <= 0) {
    // Clear an old dismissal when we're on the latest version.
    await AsyncStorage.removeItem(DISMISSED_VERSION_KEY).catch(() => undefined);
    return null;
  }

  const dismissedVersion = await AsyncStorage.getItem(DISMISSED_VERSION_KEY).catch(() => null);
  if (!force && dismissedVersion === latestVersion) {
    return null;
  }

  return {
    currentVersion,
    latestVersion,
    releaseName: release.name?.trim() || `v${latestVersion}`,
    releaseNotes: release.body?.trim() || null,
    apkUrl: pickApkUrl(release.assets),
    releaseUrl: release.html_url || RELEASES_PAGE_URL,
    publishedAt: release.published_at ?? null,
  };
}

export async function dismissAppUpdate(version: string): Promise<void> {
  await AsyncStorage.setItem(DISMISSED_VERSION_KEY, version).catch(() => undefined);
}

export async function clearDismissedAppUpdate(): Promise<void> {
  await AsyncStorage.removeItem(DISMISSED_VERSION_KEY).catch(() => undefined);
}
