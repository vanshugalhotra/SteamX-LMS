/**
 * The PDF and video viewers are large, so they load only when a page shows one. A failed download
 * (offline, or a deploy removed the old file) shows a message in the viewer's place. Without that
 * the whole page would be replaced, and the lesson editor would lose unsaved changes.
 */
import { lazy } from 'react';
import { ViewerLoadError } from './ViewerLoadError';

export const LazyProtectedPdfViewer = lazy(() =>
  import('./ProtectedPdfViewer').then(
    ({ ProtectedPdfViewer }) => ({ default: ProtectedPdfViewer }),
    () => ({ default: ViewerLoadError }),
  ),
);

export const LazyProtectedVideoPlayer = lazy(() =>
  import('./ProtectedVideoPlayer').then(
    ({ ProtectedVideoPlayer }) => ({ default: ProtectedVideoPlayer }),
    () => ({ default: ViewerLoadError }),
  ),
);
