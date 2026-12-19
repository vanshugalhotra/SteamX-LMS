import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { formatWatermarkTimestamp } from './watermark-utils';

export interface WatermarkIdentity {
  name: string;
  steamxId: string;
  schoolName: string;
}

interface WatermarkProps {
  identity?: WatermarkIdentity;
  children: ReactNode;
  className?: string;
  timestampIntervalMs?: number;
  driftIntervalMs?: number;
}

const WATERMARK_POSITIONS = 4;

function isIOSFullscreenFallback() {
  return (
    /iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function Watermark({
  identity,
  children,
  className = '',
  timestampIntervalMs = 60_000,
  driftIntervalMs = 25_000,
}: WatermarkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [position, setPosition] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, timestampIntervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [timestampIntervalMs]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPosition((current) => (current + 1) % WATERMARK_POSITIONS);
    }, driftIntervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [driftIntervalMs]);

  useEffect(() => {
    const container = containerRef.current;
    const overlay = overlayRef.current;
    if (!container || !overlay || !identity) return;

    const observer = new MutationObserver(() => {
      if (!container.contains(overlay)) container.append(overlay);
      const expectedClassName = `watermark-overlay watermark-position-${String(position)}`;
      if (overlay.className !== expectedClassName) overlay.className = expectedClassName;
      if (overlay.hasAttribute('hidden')) overlay.removeAttribute('hidden');

      const style = window.getComputedStyle(overlay);
      if (style.display === 'none') overlay.style.setProperty('display', 'block', 'important');
      if (style.visibility === 'hidden') {
        overlay.style.setProperty('visibility', 'visible', 'important');
      }
      if (style.opacity === '0') overlay.style.setProperty('opacity', '0.62', 'important');
    });

    observer.observe(container, {
      attributes: true,
      attributeFilter: ['class', 'hidden', 'style'],
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
    };
  }, [identity, position]);

  useEffect(() => {
    const syncFullscreenState = () => {
      setNativeFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
    };
  }, []);

  const toggleExpanded = async () => {
    const container = containerRef.current;
    if (!container) return;

    if (expanded) {
      setExpanded(false);
      return;
    }

    if (isIOSFullscreenFallback() || typeof container.requestFullscreen !== 'function') {
      setExpanded(true);
      return;
    }

    if (document.fullscreenElement === container) {
      await document.exitFullscreen();
      return;
    }

    try {
      await container.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  };

  const isExpanded = expanded || nativeFullscreen;
  const watermarkText = identity
    ? `${identity.name} · ${identity.steamxId} · ${identity.schoolName} · ${formatWatermarkTimestamp(now)}`
    : null;

  return (
    <div
      ref={containerRef}
      className={`watermark-container relative ${className} ${
        expanded ? 'watermark-expanded' : ''
      }`}
    >
      <div className="watermark-content">{children}</div>
      {watermarkText && (
        <div
          ref={overlayRef}
          className={`watermark-overlay watermark-position-${String(position)}`}
          aria-hidden="true"
        >
          {watermarkText}
        </div>
      )}
      {identity && (
        <button
          type="button"
          className="watermark-fullscreen-button"
          aria-label={isExpanded ? 'Exit expanded view' : 'Expand media'}
          onClick={() => {
            void toggleExpanded();
          }}
        >
          {isExpanded ? (
            <Minimize className="size-4" aria-hidden="true" />
          ) : (
            <Maximize className="size-4" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
