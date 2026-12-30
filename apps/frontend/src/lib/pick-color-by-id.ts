/**
 * Gives a record its colour. The same id always gets the same one, so a record looks the same on
 * every page. Use this for every colour that only tells records apart, never for a status.
 */
export function pickColorById<T>(colors: readonly T[], id: string): T {
  let hash = 5381;
  for (const char of id) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}
