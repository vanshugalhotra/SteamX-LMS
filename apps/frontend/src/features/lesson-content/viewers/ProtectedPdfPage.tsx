import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Spinner } from '@/components/ui/spinner';
import { blockContextMenu } from '../media';
import { Watermark, type WatermarkIdentity } from './Watermark';

interface ProtectedPdfPageProps {
  document: PDFDocumentProxy;
  pageNumber: number;
  currentPage: number;
  scale: number;
  availableWidth: number;
  aspectRatio: number;
  scrollRoot: HTMLDivElement | null;
  identity: WatermarkIdentity;
  onPageRef: (pageNumber: number, element: HTMLDivElement | null) => void;
  onRenderError: (error: unknown) => void;
}

function isRenderCancelled(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'RenderingCancelledException'
  );
}

export function ProtectedPdfPage({
  document,
  pageNumber,
  currentPage,
  scale,
  availableWidth,
  aspectRatio,
  scrollRoot,
  identity,
  onPageRef,
  onRenderError,
}: ProtectedPdfPageProps) {
  const [nearViewport, setNearViewport] = useState(false);
  const [renderedKey, setRenderedKey] = useState('');
  const [pageAspectRatio, setPageAspectRatio] = useState(aspectRatio);
  const pageElementRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const supportsIntersectionObserver = typeof IntersectionObserver !== 'undefined';
  const renderKey = `${String(scale)}:${String(availableWidth)}`;
  const renderPage = supportsIntersectionObserver
    ? nearViewport
    : Math.abs(currentPage - pageNumber) <= 1;
  const pageWidth = Math.max(240, availableWidth * scale);
  const slotWidth = Math.max(availableWidth, pageWidth);

  const setPageElement = useCallback(
    (element: HTMLDivElement | null) => {
      pageElementRef.current = element;
      onPageRef(pageNumber, element);
    },
    [onPageRef, pageNumber],
  );

  useEffect(() => {
    const element = pageElementRef.current;
    if (!element || !scrollRoot || !supportsIntersectionObserver) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setNearViewport(entry.isIntersecting);
      },
      { root: scrollRoot, rootMargin: '900px 0px', threshold: 0 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [pageNumber, scrollRoot, supportsIntersectionObserver]);

  useEffect(() => {
    if (!renderPage) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !context) {
      onRenderError(new Error('The PDF page could not be rendered.'));
      return;
    }

    void document
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const responsiveScale = pageWidth / baseViewport.width;
        const viewport = page.getViewport({ scale: responsiveScale });
        setPageAspectRatio(viewport.width / viewport.height);
        const outputScale = window.devicePixelRatio || 1;

        canvas.width = Math.ceil(viewport.width * outputScale);
        canvas.height = Math.ceil(viewport.height * outputScale);
        canvas.style.width = `${String(viewport.width)}px`;
        canvas.style.height = `${String(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        });
        renderTaskRef.current = renderTask;
        return renderTask.promise;
      })
      .then(() => {
        if (!cancelled) setRenderedKey(renderKey);
      })
      .catch((error: unknown) => {
        if (!cancelled && !isRenderCancelled(error)) onRenderError(error);
      });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      if (renderTaskRef.current === renderTask) renderTaskRef.current = null;
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [document, onRenderError, pageNumber, pageWidth, renderKey, renderPage, scale]);

  if (!renderPage) {
    return (
      <div
        ref={setPageElement}
        className="protected-pdf-page-placeholder"
        style={{ aspectRatio: String(pageAspectRatio), width: `${String(pageWidth)}px` }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      ref={setPageElement}
      className="protected-pdf-page-slot"
      style={{ width: `${String(slotWidth)}px` }}
      role="listitem"
    >
      <Watermark identity={identity} showFullscreenButton={false} className="protected-pdf-page">
        <div
          className="protected-pdf-page-stage"
          style={{
            aspectRatio: String(pageAspectRatio),
            width: `${String(pageWidth)}px`,
            maxWidth: 'none',
          }}
          onContextMenu={blockContextMenu}
        >
          <canvas
            ref={canvasRef}
            aria-label={`Page ${String(pageNumber)}`}
            className="protected-pdf-canvas"
          />
          {renderedKey !== renderKey && (
            <div className="protected-pdf-page-loading" role="status">
              <Spinner />
              <span className="sr-only">{`Rendering page ${String(pageNumber)}`}</span>
            </div>
          )}
        </div>
      </Watermark>
    </div>
  );
}
