// Checked by hand, so no validation library is needed at startup.
function readUrl(name: string, value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!URL.canParse(url)) throw new Error(`${name} must be a valid URL`);
  return url;
}

export function parseEnv(source: Record<string, unknown>) {
  const marketingUrl = source.VITE_MARKETING_URL;
  return {
    VITE_API_URL: readUrl('VITE_API_URL', source.VITE_API_URL),
    VITE_MARKETING_URL:
      marketingUrl === undefined || marketingUrl === ''
        ? marketingUrl
        : readUrl('VITE_MARKETING_URL', marketingUrl),
  };
}

export const env = parseEnv(import.meta.env);
