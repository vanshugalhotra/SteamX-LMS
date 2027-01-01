/** "79%". Rounded down: rounding up could show a percent that belongs to the next level. */
export function formatPercent(percent: number) {
  return `${String(Math.floor(percent))}%`;
}
