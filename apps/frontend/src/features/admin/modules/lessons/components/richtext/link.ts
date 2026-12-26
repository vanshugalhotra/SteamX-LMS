import { MAX_LINK_LENGTH } from '@/components/lesson-content/content-options';

// Keep in sync with the link protocols in extensions.ts / tiptap-whitelist.ts
const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:'];

export function normalizeLinkUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const scheme = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value) ? 'mailto:' : 'https://';
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `${scheme}${value}`;
  try {
    const url = new URL(candidate);
    const href = url.toString();
    return ALLOWED_PROTOCOLS.includes(url.protocol) && href.length <= MAX_LINK_LENGTH ? href : null;
  } catch {
    return null;
  }
}
