import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type Hls from 'hls.js';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { fetchAssetAccess } from '@/features/admin/assets/api/api';
import type { AssetAccess } from '@/features/admin/assets/model/types';
import { fetchStudentLessonAssetAccess } from '@/features/student/api/api';
import type { StudentLearningLessonAssetAccess } from '@/features/student/model/types';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { Watermark, type WatermarkIdentity } from './Watermark';

export type ProtectedVideoReference =
  | { kind: 'lesson'; deliveryId: string; lessonId: string; assetId: string }
  | { kind: 'asset'; assetId: string };

export interface VideoRendition {
  height: number;
  label: string;
}

interface PlaybackAccess {
  url: string;
  mimeType: string;
  expiresAt: string;
  viewer?: WatermarkIdentity;
}

interface RenditionLevel {
  level: number;
  height: number;
}

interface HlsLevelInfo {
  height: number;
  url: string[];
}

type PlaybackState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'unavailable'; message: string }
  | { status: 'access-ended'; message: string }
  | { status: 'ready'; access: PlaybackAccess };

interface ProtectedVideoPlayerProps {
  reference: ProtectedVideoReference;
  title: string;
  renditionOptions?: readonly VideoRendition[];
}

const HLS_MIME_TYPE = 'application/vnd.apple.mpegurl';
const HLS_MIME_TYPES = new Set([HLS_MIME_TYPE, 'application/x-mpegurl']);
const ACCESS_REVALIDATION_INTERVAL_MS = 60_000;
const DEFAULT_RENDITIONS: readonly VideoRendition[] = [
  { height: 1080, label: '1080p' },
  { height: 720, label: '720p' },
  { height: 480, label: '480p' },
];

function requestVideoAccess(
  reference: ProtectedVideoReference,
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

function toPlaybackAccess(access: StudentLearningLessonAssetAccess | AssetAccess): PlaybackAccess {
  return {
    url: access.url,
    mimeType: access.mimeType,
    expiresAt: access.expiresAt,
    ...('viewer' in access ? { viewer: access.viewer } : {}),
  };
}

function getAccessFailure(error: unknown): Exclude<PlaybackState, { status: 'loading' | 'ready' }> {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.code === 'SUBSCRIPTION_EXPIRED')
  ) {
    return {
      status: 'access-ended',
      message: 'Your access to this course has ended. Contact your school to restore access.',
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
  return { status: 'error', message: getErrorMessage(error) };
}

function formatTime(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = String(safeSeconds % 60).padStart(2, '0');
  return `${String(minutes)}:${remainingSeconds}`;
}

function isHls(mimeType: string, url: string) {
  const normalizedMimeType = mimeType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  const urlPath = url.toLowerCase().split(/[?#]/, 1)[0] ?? '';
  return HLS_MIME_TYPES.has(normalizedMimeType) || urlPath.endsWith('.m3u8');
}

function isSafariBrowser() {
  const userAgent = navigator.userAgent;
  return (
    /Safari/i.test(userAgent) && !/(Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS)/i.test(userAgent)
  );
}

function getConfiguredRenditionHeight(
  level: HlsLevelInfo,
  renditionOptions: readonly VideoRendition[],
) {
  if (level.height > 0) {
    return renditionOptions.some((option) => option.height === level.height)
      ? level.height
      : undefined;
  }

  const urlTokens = level.url.flatMap((url) =>
    (url.toLowerCase().split(/[?#]/, 1)[0] ?? '').split(/[^a-z0-9]+/),
  );
  return renditionOptions.find((option) => urlTokens.includes(`${String(option.height)}p`))?.height;
}

export function ProtectedVideoPlayer({
  reference,
  title,
  renditionOptions = DEFAULT_RENDITIONS,
}: ProtectedVideoPlayerProps) {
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
  const referenceKind = reference.kind;
  const referenceAssetId = reference.assetId;
  const deliveryId = reference.kind === 'lesson' ? reference.deliveryId : undefined;
  const lessonId = reference.kind === 'lesson' ? reference.lessonId : undefined;
  const stableReference = useMemo<ProtectedVideoReference>(() => {
    if (referenceKind === 'lesson' && deliveryId !== undefined && lessonId !== undefined) {
      return {
        kind: 'lesson',
        deliveryId,
        lessonId,
        assetId: referenceAssetId,
      };
    }
    return { kind: 'asset', assetId: referenceAssetId };
  }, [deliveryId, lessonId, referenceAssetId, referenceKind]);
  const requestAccess = useCallback(
    (signal: AbortSignal) => requestVideoAccess(stableReference, signal),
    [stableReference],
  );

  useEffect(() => {
    const controller = new AbortController();
    void requestAccess(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        const access = toPlaybackAccess(response);
        if (response.type !== 'VIDEO' || !access.url) {
          setPlayback({
            status: 'unavailable',
            message: 'This video is no longer available.',
          });
          return;
        }
        setPlayback({ status: 'ready', access });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setPlayback(getAccessFailure(error));
      });

    return () => {
      controller.abort();
    };
  }, [requestAccess, accessRequestId]);

  const access = playback.status === 'ready' ? playback.access : null;
  const accessExpiresAt = access?.expiresAt;
  const accessUrl = access?.url;
  const accessMimeType = access?.mimeType;

  useEffect(() => {
    if (!accessExpiresAt) return;
    const expiresAt = Date.parse(accessExpiresAt);
    if (!Number.isFinite(expiresAt)) return;

    const timeout = window.setTimeout(
      () => {
        setPlayback({
          status: 'access-ended',
          message: 'Your video access has expired. Reload the lesson to request access again.',
        });
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [accessExpiresAt]);

  useEffect(() => {
    if (!accessUrl) return;
    const controller = new AbortController();
    let refreshing = false;

    const refreshAccess = () => {
      if (document.visibilityState !== 'visible' || refreshing) return;
      refreshing = true;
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
          setPlayback({ status: 'ready', access: toPlaybackAccess(response) });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setPlayback(getAccessFailure(error));
        })
        .finally(() => {
          refreshing = false;
        });
    };

    const interval = window.setInterval(refreshAccess, ACCESS_REVALIDATION_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshAccess);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshAccess);
    };
  }, [accessUrl, requestAccess]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !accessUrl || !accessMimeType) return;

    let cancelled = false;
    let hls: Hls | null = null;
    const failPlayback = (error: unknown) => {
      if (!cancelled) setPlayback(getAccessFailure(error));
    };
    const failFromStatus = (status: number) => {
      if (status === 401 || status === 403) {
        failPlayback(new ApiError(403, 'Access ended', { code: 'SUBSCRIPTION_EXPIRED' }));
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

    if (!isHls(accessMimeType, accessUrl)) {
      video.src = accessUrl;
    } else if (video.canPlayType(HLS_MIME_TYPE) && isSafariBrowser()) {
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
            const availableLevels = new Map<number, number>();
            hls.levels.forEach((level, index) => {
              const height = getConfiguredRenditionHeight(level, renditionOptions);
              if (height !== undefined && !availableLevels.has(height)) {
                availableLevels.set(height, index);
              }
            });
            setLevels(
              [...availableLevels.entries()]
                .map(([height, level]) => ({ height, level }))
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
  }, [accessUrl, accessMimeType, renditionOptions]);

  const onPlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        setPlayback({ status: 'error', message: 'The video could not be played.' });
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
            message: 'Video playback failed. Check your connection and try again.',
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
              setPlayback({ status: 'loading' });
              setAccessRequestId((current) => current + 1);
            }}
          >
            Retry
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
            className="min-w-0 flex-1 accent-brand-coral disabled:opacity-50"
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
              {levels.map(({ height, level }) => {
                const option = renditionOptions.find((rendition) => rendition.height === height);
                return (
                  <option key={height} value={level}>
                    {option?.label ?? `${String(height)}p`}
                  </option>
                );
              })}
            </select>
          )}
        </div>
      </Watermark>
    </div>
  );
}
