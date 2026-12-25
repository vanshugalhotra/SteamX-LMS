import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { formatWatermarkTimestamp } from './watermark-utils';

export interface WatermarkIdentity {
  name: string;
  steamxId: string;
  schoolName?: string;
}

interface WatermarkProps {
  identity?: WatermarkIdentity;
  children: ReactNode;
  className?: string;
  showWatermark?: boolean;
  showFullscreenButton?: boolean;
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
  showWatermark = true,
  showFullscreenButton = true,
  timestampIntervalMs = 60_000,
  driftIntervalMs = 25_000,
}: WatermarkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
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
    ? [identity.name, identity.steamxId, identity.schoolName, formatWatermarkTimestamp(now)]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <div
      ref={containerRef}
      className={`watermark-container relative ${className} ${
        expanded ? 'watermark-expanded' : ''
      }`}
    >
      <div className="watermark-content">{children}</div>
      {showWatermark && watermarkText && (
        <div
          className={`watermark-overlay watermark-position-${String(position)}`}
          aria-hidden="true"
        >
          {watermarkText}
        </div>
      )}
      {showFullscreenButton && identity && (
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
