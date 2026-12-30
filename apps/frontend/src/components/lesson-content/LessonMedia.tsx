// Zoomable lesson image shared by the lesson editor and the student view.
import { useRef, useState, type ReactNode } from 'react';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { LessonIcon } from './lesson-icons';
import { blockContextMenu, frameStyle, useNaturalSize, type MediaSize } from './media';

/** An image students can tap to see full screen. */
export function LessonImage({
  url,
  alt,
  label,
  caption,
  size,
  onError,
  children,
}: {
  url: string;
  alt: string;
  /** Accessible name for the enlarge button and the lightbox. */
  label: string;
  caption: string;
  size: MediaSize;
  onError?: () => void;
  children?: ReactNode;
}) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useNativeDialog(dialogRef, zoomOpen);
  const { natural, onLoad } = useNaturalSize();

  return (
    <figure className="lx-figure">
      <button
        type="button"
        aria-label={`Enlarge image: ${label}`}
        className="lx-mf"
        style={frameStyle(size, natural)}
        onClick={() => {
          setZoomOpen(true);
        }}
      >
        <img
          src={url}
          alt={alt}
          loading="lazy"
          draggable={false}
          onContextMenu={blockContextMenu}
          onLoad={onLoad}
          onError={onError}
        />
      </button>
      <figcaption>{caption}</figcaption>
      {children}
      <dialog
        ref={dialogRef}
        aria-label={`Enlarged image: ${label}`}
        className="lx-zoom"
        onClose={() => {
          setZoomOpen(false);
        }}
        onClick={(event) => {
          // A click anywhere except on the image itself closes the lightbox.
          if (!(event.target instanceof HTMLImageElement)) dialogRef.current?.close();
        }}
      >
        <button type="button" className="lx-zoom-close" aria-label="Close enlarged image">
          <LessonIcon name="close" />
        </button>
        {zoomOpen && (
          <>
            <div className="lx-zoom-stage">
              <img src={url} alt={alt} draggable={false} onContextMenu={blockContextMenu} />
            </div>
            <p className="lx-zoom-caption">{caption}</p>
          </>
        )}
      </dialog>
    </figure>
  );
}
