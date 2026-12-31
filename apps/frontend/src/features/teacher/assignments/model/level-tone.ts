/** From red for a fail to green for the top. The level is always written as well. */
const BAND_TONES: Partial<Record<string, string>> = {
  R: 'bg-red-300',
  '1': 'bg-red-200',
  '2': 'bg-yellow-200',
  '3': 'bg-green-200',
  '4': 'bg-green-300',
};

export function levelTone(level: string) {
  return BAND_TONES[level.charAt(0)] ?? 'bg-neutral-200';
}
