/** The PDF and video viewers are large, so they load only when a page shows one. */
import { lazy } from 'react';

export const LazyProtectedPdfViewer = lazy(() =>
  import('./ProtectedPdfViewer').then(({ ProtectedPdfViewer }) => ({
    default: ProtectedPdfViewer,
  })),
);

export const LazyProtectedVideoPlayer = lazy(() =>
  import('./ProtectedVideoPlayer').then(({ ProtectedVideoPlayer }) => ({
    default: ProtectedVideoPlayer,
  })),
);
