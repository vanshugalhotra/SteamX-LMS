/** Moves one item to another index. An impossible move returns the same array. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const isIndex = (index: number) => index >= 0 && index < items.length;
  if (!isIndex(from) || !isIndex(to) || from === to) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
