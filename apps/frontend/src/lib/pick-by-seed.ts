/** Always picks the same option for the same seed, so a record keeps its colour in every list. */
export function pickBySeed<T>(options: readonly T[], seed: string): T {
  let hash = 5381;
  for (const char of seed) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return options[hash % options.length];
}
