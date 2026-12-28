const URL_PATTERN = /(https?:\/\/[^\s<>"]+)/;
const END_PUNCTUATION = new Set('.,;:!?)]');
const OPENING: Record<string, string> = { ')': '(', ']': '[' };

/** Splits "https://x.org/a)." into the address and the punctuation of the sentence around it. */
function splitUrl(text: string) {
  let end = text.length;
  while (END_PUNCTUATION.has(text[end - 1])) {
    const last = text[end - 1];
    // A bracket that closes one inside the address belongs to it.
    const url = text.slice(0, end);
    if (last in OPENING && url.split(OPENING[last]).length >= url.split(last).length) break;
    end -= 1;
  }
  return [text.slice(0, end), text.slice(end)];
}

/** Plain text with its http(s) addresses as links. The text itself is never read as HTML. */
export function TextWithLinks({ text }: { text: string }) {
  // Splitting on a group puts the addresses at the odd places.
  return text.split(URL_PATTERN).map((part, index) => {
    if (index % 2 === 0) return part;
    const [url, rest] = splitUrl(part);
    return (
      <span key={index}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-brand-navy underline underline-offset-4 outline-none wrap-anywhere focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          {url}
        </a>
        {rest}
      </span>
    );
  });
}
