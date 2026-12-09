export const VIDEO_RENDITION_PRESETS = {
  1080: { maxBitrate: 5_000_000 },
  720: { maxBitrate: 2_500_000 },
  480: { maxBitrate: 1_000_000 },
  360: { maxBitrate: 600_000 },
} as const;

export type VideoRenditionHeight = keyof typeof VIDEO_RENDITION_PRESETS;

export function isVideoRenditionHeight(value: number): value is VideoRenditionHeight {
  return Object.prototype.hasOwnProperty.call(VIDEO_RENDITION_PRESETS, value);
}
