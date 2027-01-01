// Media framing shared by the lesson editor and the student view: media keeps its real shape,
// is never enlarged past its real size, and is capped in height (see .lx-mf in lesson-content.css).
import { useState, type CSSProperties } from 'react';
import { MEDIA_SIZES } from './content-options';

export type MediaSize = (typeof MEDIA_SIZES)[number];

export const MEDIA_SIZE_WIDTH: Record<MediaSize, string> = {
  small: '35%',
  medium: '65%',
  full: '100%',
};

const DEFAULT_RATIO = 16 / 9;

/** Stops the browser's "Save as" menu (right-click, or long-press on Android) on lesson media. */
export function blockContextMenu(event: { preventDefault: () => void }) {
  event.preventDefault();
}

interface NaturalSize {
  width: number;
  height: number;
}

export function frameStyle(size: MediaSize, natural: NaturalSize | null): CSSProperties {
  const style: Record<string, string> = { '--sz': MEDIA_SIZE_WIDTH[size] };
  style['--r'] = String(natural ? natural.width / natural.height : DEFAULT_RATIO);
  if (natural) style['--nw'] = `${String(natural.width)}px`;
  return style;
}

/** Tracks an image's natural size once it loads, for frameStyle. */
export function useNaturalSize() {
  const [natural, setNatural] = useState<NaturalSize | null>(null);
  const onLoad = (event: { currentTarget: HTMLImageElement }) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      setNatural({ width: naturalWidth, height: naturalHeight });
    }
  };
  return { natural, onLoad };
}
