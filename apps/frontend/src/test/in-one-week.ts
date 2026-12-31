/** The end of the day a week from now: what the "In 1 week" shortcut picks. */
export function inOneWeek() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(23, 59, 0, 0);
  return date.toISOString();
}
