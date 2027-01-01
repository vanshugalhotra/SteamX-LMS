/** Splits wide tables, so each part fits the width of the paper. */
export function splitColumns<T>(columns: T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let start = 0; start < columns.length; start += size) {
    parts.push(columns.slice(start, start + size));
  }
  return parts;
}
