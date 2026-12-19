import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import pdfRendererUrl from 'pdfjs-dist/build/pdf.renderer.min.mjs?url';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { fetchSchool } from '@/features/admin/schools/api/api';
import { fetchAssetAccess } from '@/features/admin/assets/api/api';
import type { AssetAccess } from '@/features/admin/assets/model/types';
import { fetchSession } from '@/features/auth/api/api';
import { fetchStudentLessonAssetAccess } from '@/features/student/api/api';
import type { StudentLearningLessonAssetAccess } from '@/features/student/model/types';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { Watermark, type WatermarkIdentity } from './Watermark';

export type ProtectedPdfReference =
  | { kind: 'lesson'; deliveryId: string; lessonId: string; assetId: string }
  | { kind: 'asset'; assetId: string };

interface PdfAccess {
  expiresAt: string;
}

interface PdfDocumentState {
  status: 'ready';
  access: PdfAccess;
  document: PDFDocumentProxy;
  pageCount: number;
  pageAspectRatio: number;
  identity: WatermarkIdentity;
}

type ViewerState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'unavailable'; message: string }
  | { status: 'access-ended'; message: string }
  | PdfDocumentState;

interface ProtectedPdfViewerProps {
  reference: ProtectedPdfReference;
  title: string;
}

interface PdfPageProps {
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

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;

class MissingWatermarkIdentityError extends Error {}

function requestPdfAccess(
  reference: ProtectedPdfReference,
  signal: AbortSignal,
): Promise<StudentLearningLessonAssetAccess | AssetAccess> {
  if (reference.kind === 'lesson') {
    return fetchStudentLessonAssetAccess(
      reference.deliveryId,
      reference.lessonId,
      reference.assetId,
      signal,
    );
  }
  return fetchAssetAccess(reference.assetId, signal);
}

async function resolveWatermarkIdentity(
  access: StudentLearningLessonAssetAccess | AssetAccess,
  signal: AbortSignal,
): Promise<WatermarkIdentity> {
  if ('viewer' in access) return access.viewer;

  const session = await fetchSession(signal);
  if (!session) {
    throw new ApiError(401, 'Your session has expired.', { code: 'UNAUTHORIZED' });
  }
  if (!session.schoolId) {
    throw new MissingWatermarkIdentityError(
      'A school is not associated with your account, so this PDF cannot be watermarked.',
    );
  }

  const school = await fetchSchool(session.schoolId, signal);
  return {
    name: session.name,
    steamxId: session.steamxId,
    schoolName: school.name,
  };
}

function getErrorStatus(error: unknown) {
  if (error instanceof ApiError) return error.status;
  if (typeof error !== 'object' || error === null || !('status' in error)) return undefined;
  return typeof error.status === 'number' ? error.status : undefined;
}

function getViewerFailure(
  error: unknown,
): Exclude<ViewerState, PdfDocumentState | { status: 'loading' }> {
  if (error instanceof MissingWatermarkIdentityError) {
    return { status: 'error', message: error.message };
  }
  if (error instanceof ApiError && error.code === 'SUBSCRIPTION_EXPIRED') {
    return {
      status: 'access-ended',
      message: 'Your access to this course has ended. Contact your school to restore access.',
    };
  }

  const status = getErrorStatus(error);
  if (status === 401 || status === 403) {
    return {
      status: 'access-ended',
      message: 'Your access to this PDF has ended. Reload the lesson to request access again.',
    };
  }
  if (status === 404) {
    return { status: 'unavailable', message: 'This PDF is no longer available.' };
  }
  return { status: 'error', message: getErrorMessage(error) };
}

function isRenderCancelled(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'RenderingCancelledException'
  );
}

function PdfPage({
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
}: PdfPageProps) {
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

export function ProtectedPdfViewer({ reference, title }: ProtectedPdfViewerProps) {
  const [viewer, setViewer] = useState<ViewerState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [availableWidth, setAvailableWidth] = useState(320);
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const requestVersionRef = useRef(0);
  const pageRefs = useRef(new Map<number, HTMLDivElement>());
  const scrollFrameRef = useRef<number | null>(null);
  const referenceKind = reference.kind;
  const assetId = reference.assetId;
  const deliveryId = reference.kind === 'lesson' ? reference.deliveryId : undefined;
  const lessonId = reference.kind === 'lesson' ? reference.lessonId : undefined;
  const stableReference = useMemo<ProtectedPdfReference>(() => {
    if (referenceKind === 'lesson' && deliveryId !== undefined && lessonId !== undefined) {
      return { kind: 'lesson', deliveryId, lessonId, assetId };
    }
    return { kind: 'asset', assetId };
  }, [assetId, deliveryId, lessonId, referenceKind]);
  const requestAccess = useCallback(
    (signal: AbortSignal) => requestPdfAccess(stableReference, signal),
    [stableReference],
  );
  const destroyLoadingTask = useCallback(() => {
    const loadingTask = loadingTaskRef.current;
    if (!loadingTask) return;
    loadingTaskRef.current = null;
    void loadingTask.destroy();
  }, []);

  useEffect(() => {
    const requestVersion = requestVersionRef.current + 1;
    requestVersionRef.current = requestVersion;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    const controller = new AbortController();

    void (async () => {
      try {
        const accessResponse = await requestAccess(controller.signal);
        if (requestVersionRef.current !== requestVersion) return;
        if (accessResponse.type !== 'PDF') {
          setViewer({ status: 'unavailable', message: 'This PDF is no longer available.' });
          return;
        }

        const identity = await resolveWatermarkIdentity(accessResponse, controller.signal);
        if (requestVersionRef.current !== requestVersion) return;

        const pdfjs = await import('pdfjs-dist');
        if (requestVersionRef.current !== requestVersion) return;
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        pdfjs.GlobalWorkerOptions.rendererSrc = pdfRendererUrl;
        loadingTask = pdfjs.getDocument({
          url: accessResponse.url,
          withCredentials: true,
          disableAutoFetch: true,
        });
        loadingTaskRef.current = loadingTask;
        const pdfDocument = await loadingTask.promise;
        if (requestVersionRef.current !== requestVersion) return;
        const firstPage = await pdfDocument.getPage(1);
        if (requestVersionRef.current !== requestVersion) return;
        const viewport = firstPage.getViewport({ scale: 1 });

        setViewer({
          status: 'ready',
          access: { expiresAt: accessResponse.expiresAt },
          document: pdfDocument,
          pageCount: pdfDocument.numPages,
          pageAspectRatio: viewport.width / viewport.height,
          identity,
        });
      } catch (error: unknown) {
        if (requestVersionRef.current === requestVersion) setViewer(getViewerFailure(error));
      }
    })();

    return () => {
      requestVersionRef.current += 1;
      controller.abort();
      if (loadingTask && loadingTaskRef.current === loadingTask) {
        loadingTaskRef.current = null;
        void loadingTask.destroy();
      }
    };
  }, [attempt, requestAccess]);

  const accessExpiresAt = viewer.status === 'ready' ? viewer.access.expiresAt : undefined;
  useEffect(() => {
    if (!accessExpiresAt) return;
    const expiresAt = Date.parse(accessExpiresAt);
    if (!Number.isFinite(expiresAt)) return;
    const timeout = window.setTimeout(
      () => {
        setViewer({
          status: 'access-ended',
          message:
            'Your access to this PDF has expired. Reload the lesson to request access again.',
        });
        destroyLoadingTask();
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [accessExpiresAt, destroyLoadingTask]);

  useEffect(() => {
    if (!scrollRoot) return;
    const measure = () => {
      setAvailableWidth(Math.max(scrollRoot.clientWidth - 32, 240));
    };
    measure();
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resizeObserver?.observe(scrollRoot);
    window.addEventListener('resize', measure);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [scrollRoot]);

  const onPageRef = useCallback((pageNumber: number, element: HTMLDivElement | null) => {
    if (element) pageRefs.current.set(pageNumber, element);
    else pageRefs.current.delete(pageNumber);
  }, []);
  const onRenderError = useCallback(
    (error: unknown) => {
      setViewer(getViewerFailure(error));
      destroyLoadingTask();
    },
    [destroyLoadingTask],
  );

  const changePage = (nextPage: number) => {
    if (viewer.status !== 'ready') return;
    const boundedPage = Math.max(1, Math.min(viewer.pageCount, nextPage));
    setCurrentPage(boundedPage);
    pageRefs.current.get(boundedPage)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const onScroll = () => {
    if (scrollFrameRef.current !== null) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      const root = scrollRoot;
      if (!root) return;
      const center = root.getBoundingClientRect().top + root.clientHeight / 2;
      let nearestPage = currentPage;
      let nearestDistance = Number.POSITIVE_INFINITY;
      pageRefs.current.forEach((element, pageNumber) => {
        const rect = element.getBoundingClientRect();
        const distance =
          center < rect.top ? rect.top - center : center > rect.bottom ? center - rect.bottom : 0;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestPage = pageNumber;
        }
      });
      setCurrentPage(nearestPage);
    });
  };

  useEffect(
    () => () => {
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
      }
    },
    [],
  );

  if (viewer.status !== 'ready') {
    const message = viewer.status === 'loading' ? 'Loading protected PDF' : viewer.message;
    return (
      <div className="space-y-3">
        {viewer.status === 'loading' ? (
          <div
            className="grid min-h-64 place-items-center rounded-2xl bg-brand-side"
            role="status"
            aria-label={message}
          >
            <Spinner />
          </div>
        ) : (
          <Alert>{message}</Alert>
        )}
        {viewer.status === 'error' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setViewer({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </Button>
        )}
      </div>
    );
  }

  return (
    <Watermark identity={viewer.identity} showWatermark={false} className="protected-pdf-viewer">
      <div className="protected-pdf-shell" role="region" aria-label={title}>
        <div className="protected-pdf-toolbar" role="toolbar" aria-label="PDF controls">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() => {
                changePage(currentPage - 1);
              }}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="whitespace-nowrap text-sm tabular-nums" aria-live="polite">
              Page {String(currentPage)} of {String(viewer.pageCount)}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Next page"
              disabled={currentPage >= viewer.pageCount}
              onClick={() => {
                changePage(currentPage + 1);
              }}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Zoom out"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => {
                setZoom((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP));
              }}
            >
              <Minus aria-hidden="true" />
            </Button>
            <span className="min-w-12 text-center text-sm tabular-nums">
              {String(Math.round(zoom * 100))}%
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Zoom in"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => {
                setZoom((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP));
              }}
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div
          ref={setScrollRoot}
          className="protected-pdf-scroll"
          aria-label="PDF pages"
          onScroll={onScroll}
        >
          <div className="protected-pdf-pages" role="list">
            {Array.from({ length: viewer.pageCount }, (_, index) => (
              <PdfPage
                key={index + 1}
                document={viewer.document}
                pageNumber={index + 1}
                currentPage={currentPage}
                scale={zoom}
                availableWidth={availableWidth}
                aspectRatio={viewer.pageAspectRatio}
                scrollRoot={scrollRoot}
                identity={viewer.identity}
                onPageRef={onPageRef}
                onRenderError={onRenderError}
              />
            ))}
          </div>
        </div>
      </div>
    </Watermark>
  );
}
