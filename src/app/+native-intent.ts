type RedirectSystemPathOptions = {
  path: string;
  initial: boolean;
};

/**
 * Android sends a PDF's content:// URI as the launch URL. Do not let Expo Router
 * interpret that URI as an app route; hand it to the private-copy flow instead.
 */
export function redirectSystemPath({ path }: RedirectSystemPathOptions): string {
  if (/^(content|file):\/\//i.test(path)) {
    // Expo Router decodes route parameters while parsing and again for the local params hook.
    // Encode twice so percent-escaped SAF document IDs keep their original bytes.
    const encodedUri = encodeURIComponent(encodeURIComponent(path));
    return `/incoming-document?uri=${encodedUri}`;
  }

  return path;
}
