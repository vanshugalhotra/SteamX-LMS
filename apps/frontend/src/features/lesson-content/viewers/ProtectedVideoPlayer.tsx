import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type Hls from 'hls.js';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api-client';
import {
  requestAssetAccess,
  useStableReference,
  type ProtectedMediaReference,
} from './protected-access';
import { Watermark, type WatermarkIdentity } from './Watermark';

interface PlaybackAccess {
  url: string;
  viewer?: WatermarkIdentity;
}

interface RenditionLevel {
  level: number;
  height: number;
}

type PlaybackState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'unavailable'; message: string }
  | { status: 'access-ended'; message: string }
  | { status: 'ready'; access: PlaybackAccess };

interface ProtectedVideoPlayerProps {
  reference: ProtectedMediaReference;
  title: string;
}

const HLS_MIME_TYPE = 'application/vnd.apple.mpegurl';

const VIDEO_FAILED_MESSAGE = "This video couldn't load. Check your connection and try again.";
const ACCESS_EXPIRED_MESSAGE = 'Your video access has expired. Try again to continue.';

function getAccessFailure(error: unknown): Exclude<PlaybackState, { status: 'loading' | 'ready' }> {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.code === 'SUBSCRIPTION_EXPIRED')
  ) {
    return {
      status: 'access-ended',
      message: 'Access to this course has ended.',
    };
  }
  if (
    error instanceof ApiError &&
    (error.status === 404 || error.code === 'VIDEO_PLAYBACK_UNAVAILABLE')
  ) {
    return {
      status: 'unavailable',
      message: 'This video is no longer available.',
    };
  }
  return { status: 'error', message: VIDEO_FAILED_MESSAGE };
}

function formatTime(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = String(safeSeconds % 60).padStart(2, '0');
  return `${String(minutes)}:${remainingSeconds}`;
}

function isSafariBrowser() {
  const userAgent = navigator.userAgent;
  return (
    /Safari/i.test(userAgent) && !/(Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS)/i.test(userAgent)
  );
}

export function ProtectedVideoPlayer({ reference, title }: ProtectedVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const mediaErrorControllerRef = useRef<AbortController | null>(null);
  const [playback, setPlayback] = useState<PlaybackState>({ status: 'loading' });
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  // The frame takes the video's own shape once known, so portrait clips get no wide side bars.
  const [ratio, setRatio] = useState<number | null>(null);
  const [levels, setLevels] = useState<RenditionLevel[]>([]);
  const [selectedLevel, setSelectedLevel] = useState(-1);
  const [accessRequestId, setAccessRequestId] = useState(0);
  const stableReference = useStableReference(reference);
  const requestAccess = useCallback(
    (signal: AbortSignal) => requestAssetAccess(stableReference, signal),
    [stableReference],
  );

  useEffect(() => {
    const controller = new AbortController();
    void requestAccess(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.type !== 'VIDEO' || !response.url) {
          setPlayback({
            status: 'unavailable',
            message: 'This video is no longer available.',
          });
          return;
        }
        setPlayback({
          status: 'ready',
          access: {
            url: response.url,
            ...('viewer' in response ? { viewer: response.viewer } : {}),
          },
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setPlayback(getAccessFailure(error));
      });

    return () => {
      controller.abort();
    };
  }, [requestAccess, accessRequestId]);

  const accessUrl = playback.status === 'ready' ? playback.access.url : undefined;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !accessUrl) return;

    let cancelled = false;
    let hls: Hls | null = null;
    const failPlayback = (error: unknown) => {
      if (!cancelled) setPlayback(getAccessFailure(error));
    };
    const failFromStatus = (status: number) => {
      if (status === 401 || status === 403) {
        // The media cookies ran out. Trying again asks the API, which refuses if access has ended.
        if (!cancelled) setPlayback({ status: 'error', message: ACCESS_EXPIRED_MESSAGE });
      } else if (status === 404) {
        failPlayback(new ApiError(404, 'Video unavailable', { code: 'NOT_FOUND' }));
      } else {
        failPlayback(new ApiError(status || 500, 'Video playback failed'));
      }
    };

    const clearMedia = () => {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('crossorigin');
      video.load();
    };

    if (video.canPlayType(HLS_MIME_TYPE) && isSafariBrowser()) {
      video.crossOrigin = 'use-credentials';
      video.src = accessUrl;
    } else {
      void import('hls.js')
        .then(({ default: HlsClass }) => {
          if (cancelled) return;
          if (!HlsClass.isSupported()) {
            if (video.canPlayType(HLS_MIME_TYPE)) {
              video.crossOrigin = 'use-credentials';
              video.src = accessUrl;
            } else {
              failPlayback(new Error('HLS playback is not supported by this browser.'));
            }
            return;
          }

          hls = new HlsClass({
            xhrSetup: (xhr) => {
              xhr.withCredentials = true;
            },
          });
          hlsRef.current = hls;
          hls.on(HlsClass.Events.MANIFEST_PARSED, () => {
            if (cancelled || !hls) return;
            setLevels(
              hls.levels
                .map(({ height }, level) => ({ height, level }))
                .sort((left, right) => right.height - left.height),
            );
          });
          hls.on(HlsClass.Events.ERROR, (_event, data) => {
            if (!data.fatal || cancelled) return;
            failFromStatus(data.response?.code ?? 0);
          });
          hls.attachMedia(video);
          hls.loadSource(accessUrl);
        })
        .catch((error: unknown) => {
          if (video.canPlayType(HLS_MIME_TYPE)) {
            video.crossOrigin = 'use-credentials';
            video.src = accessUrl;
          } else {
            failPlayback(error);
          }
        });
    }

    return () => {
      cancelled = true;
      mediaErrorControllerRef.current?.abort();
      mediaErrorControllerRef.current = null;
      hls?.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
      clearMedia();
    };
  }, [accessUrl]);

  const onPlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        setPlayback({ status: 'error', message: VIDEO_FAILED_MESSAGE });
      });
    } else {
      video.pause();
    }
  };
  const onMediaError = () => {
    if (hlsRef.current) return;
    mediaErrorControllerRef.current?.abort();
    const controller = new AbortController();
    mediaErrorControllerRef.current = controller;
    void requestAccess(controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          setPlayback({
            status: 'error',
            message: VIDEO_FAILED_MESSAGE,
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setPlayback(getAccessFailure(error));
      });
  };

  if (playback.status !== 'ready') {
    const message = playback.status === 'loading' ? 'Loading protected video' : playback.message;
    return (
      <div className="space-y-3">
        {playback.status === 'loading' ? (
          <div
            className="protected-video protected-video-loading"
            role="status"
            aria-label={message}
          >
            <Spinner />
          </div>
        ) : (
          <Alert>{message}</Alert>
        )}
        {playback.status === 'error' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              // The next <video> starts from scratch, so forget what the old one reported.
              setPlaying(false);
              setCurrentTime(0);
              setDuration(0);
              setRatio(null);
              setLevels([]);
              setSelectedLevel(-1);
              setPlayback({ status: 'loading' });
              setAccessRequestId((current) => current + 1);
            }}
          >
            Try again
          </Button>
        )}
      </div>
    );
  }

  return (
    <div style={ratio ? ({ '--r': String(ratio) } as CSSProperties) : undefined}>
      <Watermark identity={playback.access.viewer} className="protected-video">
        <video
          ref={videoRef}
          aria-label={title}
          controls={false}
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
          disableRemotePlayback
          playsInline
          preload="metadata"
          muted={muted}
          onContextMenu={(event) => {
            event.preventDefault();
          }}
          onPlay={() => {
            setPlaying(true);
          }}
          onPause={() => {
            setPlaying(false);
          }}
          onEnded={() => {
            setPlaying(false);
          }}
          onTimeUpdate={() => {
            setCurrentTime(videoRef.current?.currentTime ?? 0);
          }}
          onDurationChange={() => {
            const nextDuration = videoRef.current?.duration;
            if (nextDuration !== undefined && Number.isFinite(nextDuration)) {
              setDuration(nextDuration);
            }
          }}
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth > 0 && videoHeight > 0) setRatio(videoWidth / videoHeight);
          }}
          onError={onMediaError}
        />
        <div className="watermark-video-controls">
          <button
            type="button"
            aria-label={playing ? 'Pause video' : 'Play video'}
            onClick={onPlayPause}
            className="grid size-8 shrink-0 place-items-center rounded-full text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
          >
            {playing ? (
              <Pause className="size-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="size-4 fill-current" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            aria-label="Seek video"
            aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            disabled={!duration}
            onChange={(event) => {
              const nextTime = Number(event.currentTarget.value);
              if (videoRef.current) videoRef.current.currentTime = nextTime;
              setCurrentTime(nextTime);
            }}
            className="min-w-0 flex-1 accent-primary disabled:opacity-50"
          />
          <span className="shrink-0 text-xs tabular-nums text-white" aria-live="off">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <button
            type="button"
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            onClick={() => {
              const nextMuted = !muted;
              if (videoRef.current) videoRef.current.muted = nextMuted;
              setMuted(nextMuted);
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
          >
            {muted ? (
              <VolumeX className="size-4" aria-hidden="true" />
            ) : (
              <Volume2 className="size-4" aria-hidden="true" />
            )}
          </button>
          {levels.length > 0 && (
            <label className="sr-only" htmlFor={`video-quality-${reference.assetId}`}>
              Video quality
            </label>
          )}
          {levels.length > 0 && (
            <select
              id={`video-quality-${reference.assetId}`}
              aria-label="Video quality"
              value={selectedLevel}
              onChange={(event) => {
                const level = Number(event.currentTarget.value);
                setSelectedLevel(level);
                if (hlsRef.current) hlsRef.current.currentLevel = level;
              }}
              className="max-w-20 rounded bg-black/70 px-1.5 py-1 text-xs text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <option value={-1}>Auto</option>
              {levels.map(({ height, level }) => (
                <option key={level} value={level}>
                  {`${String(height)}p`}
                </option>
              ))}
            </select>
          )}
        </div>
      </Watermark>
    </div>
  );
}
