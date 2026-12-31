import {AdvancedImage, AdvancedVideo} from '@cloudinary/react';
import type {VideoSources} from '@cloudinary/html';
import {videoCodec} from '@cloudinary/url-gen/actions/transcode';
import {auto} from '@cloudinary/url-gen/qualifiers/videoCodec';
import {
  CSSProperties,
  DragEvent,
  memo,
  ReactNode,
  RefObject,
  SyntheticEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildCloudinaryImage,
  buildCloudinaryVideo,
  parseCloudinaryAsset,
} from '../lib/cloudinaryUpload.js';
import {sanitizeExternalUrl} from '../lib/domain';
import {optimizeImageUrl, optimizeVideoUrl} from '../utils/mediaOptimizer';

interface SmartImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
  width?: number;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
  lowData?: boolean;
  priority?: boolean;
  ariaHidden?: boolean;
  fallback?: ReactNode;
  onErrorFallback?: () => void;
}

/**
 * Renders Cloudinary images via @cloudinary/react <AdvancedImage> with f_auto,q_auto
 * and seamlessly falls back to standard <img> for external URLs or `fallback` on failure.
 */
export function SmartImage({
  src,
  alt,
  className,
  style,
  width,
  height,
  maxWidth,
  maxHeight,
  lowData = false,
  priority = false,
  ariaHidden,
  fallback = null,
  onErrorFallback,
}: SmartImageProps) {
  const sanitized = sanitizeExternalUrl(src);
  const capW = Math.min(1920, maxWidth ?? (width || 1920));
  const capH = Math.min(1080, maxHeight ?? (height || 1080));
  const safeSrc = sanitized ? optimizeImageUrl(sanitized, capW, capH) : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [safeSrc]);

  const cldImg = useMemo(
    () =>
      safeSrc
        ? buildCloudinaryImage(safeSrc, {
            width,
            height,
            maxWidth: capW,
            maxHeight: capH,
            lowData,
          })
        : null,
    [safeSrc, width, height, capW, capH, lowData],
  );

  if (!safeSrc || failedSrc === safeSrc) {
    return <>{fallback}</>;
  }

  const handleError = () => {
    setFailedSrc(safeSrc);
    onErrorFallback?.();
  };

  if (cldImg) {
    return (
      <AdvancedImage
        cldImg={cldImg}
        alt={alt}
        aria-hidden={ariaHidden}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onDragStart={(e: DragEvent<HTMLElement>) => e.preventDefault()}
        onError={handleError}
        className={`select-none ${className ?? ''}`.trim()}
        style={style}
      />
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      aria-hidden={ariaHidden}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onError={handleError}
      className={`select-none ${className ?? ''}`.trim()}
      style={style}
    />
  );
}

const WATCHDOG_INTERVAL_MS = 2000;
const STALL_THRESHOLD_MS = 2500;
const MAX_NO_SOURCE_RETRIES = 2;
const MAX_BUFFER_SWAPS = 2;
const NO_SOURCE_BACKOFF_MS = [1200, 2600] as const;

function getSanitizedMediaErrorCode(el: HTMLVideoElement | null): string {
  const code = el?.error?.code;
  switch (code) {
    case 1:
      return 'MEDIA_ERR_ABORTED';
    case 2:
      return 'MEDIA_ERR_NETWORK';
    case 3:
      return 'MEDIA_ERR_DECODE';
    case 4:
      return 'MEDIA_ERR_SRC_NOT_SUPPORTED';
    default:
      return 'MEDIA_ERR_UNKNOWN';
  }
}

function captureFrameToCanvas(
  video: HTMLVideoElement | null,
  canvas: HTMLCanvasElement | null,
): boolean {
  if (!video || !canvas || video.readyState < 2) return false;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;

  const maxW = 640;
  const scale = vw > maxW ? maxW / vw : 1;
  const targetW = Math.max(1, Math.round(vw * scale));
  const targetH = Math.max(1, Math.round(vh * scale));

  try {
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, targetW, targetH);
    return true;
  } catch {
    return false;
  }
}

interface SmartBackgroundVideoProps {
  src: string | null | undefined;
  videoRef: RefObject<HTMLVideoElement | null>;
  shouldPlay?: boolean;
  preloadMode?: 'none' | 'metadata' | 'auto';
  maxWidth?: number;
  maxHeight?: number;
  wrapperClassName?: string;
  className?: string;
  style?: CSSProperties;
  onVideoError?: (errorCode: string) => void;
}

/**
 * Renders strictly muted seamlessly looping background videos with:
 * - Immediate `onEnded` restart (`currentTime = 0` + `play()`).
 * - Lightweight 2s stall/freeze watchdog with retry + secondary `<video>` buffer swap.
 * - Last-rendered frame `<canvas>` preservation so stalls never flash black.
 * - Full `onError`, `onStalled`, `onWaiting`, and `onAbort` handling with bounded retries.
 * - Memoized mount keyed strictly by the sanitized video URL.
 */
export const SmartBackgroundVideo = memo(function SmartBackgroundVideo({
  src,
  videoRef,
  shouldPlay = true,
  preloadMode = 'auto',
  maxWidth = 1920,
  maxHeight = 1080,
  wrapperClassName,
  className,
  style,
  onVideoError,
}: SmartBackgroundVideoProps) {
  const sanitized = sanitizeExternalUrl(src);
  const capW = Math.min(1920, maxWidth);
  const capH = Math.min(1080, maxHeight);
  const safeSrc = sanitized ? optimizeVideoUrl(sanitized, capW, capH) : null;

  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [backupMounted, setBackupMounted] = useState(false);
  const [hasSnapshot, setHasSnapshot] = useState(false);
  const [isRetryingNoSource, setIsRetryingNoSource] = useState(false);

  const primaryRef = useRef<HTMLVideoElement | null>(null);
  const secondaryRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeSlotRef = useRef<0 | 1>(0);
  const shouldPlayRef = useRef(shouldPlay);
  const lastTimeRef = useRef(0);
  const lastAdvanceAtRef = useRef(Date.now());
  const stuckRetryCountRef = useRef(0);
  const bufferSwapCountRef = useRef(0);
  const swappingRef = useRef(false);
  const noSourceRetriesRef = useRef(0);
  const noSourceTimerRef = useRef<number | null>(null);
  const abortTimerRef = useRef<number | null>(null);
  const loggedErrorSrcRef = useRef<string | null>(null);
  const onVideoErrorRef = useRef(onVideoError);

  useEffect(() => {
    activeSlotRef.current = activeSlot;
  }, [activeSlot]);

  useEffect(() => {
    shouldPlayRef.current = shouldPlay;
  }, [shouldPlay]);

  useEffect(() => {
    onVideoErrorRef.current = onVideoError;
  }, [onVideoError]);

  const getSlotRef = useCallback(
    (slot: 0 | 1) => (slot === 0 ? primaryRef : secondaryRef),
    [],
  );

  // Sync external `videoRef` to the active `<video>` slot
  useEffect(() => {
    videoRef.current = getSlotRef(activeSlot).current;
  }, [activeSlot, videoRef, getSlotRef]);

  const clearRetryTimers = useCallback(() => {
    if (noSourceTimerRef.current !== null) {
      window.clearTimeout(noSourceTimerRef.current);
      noSourceTimerRef.current = null;
    }
    if (abortTimerRef.current !== null) {
      window.clearTimeout(abortTimerRef.current);
      abortTimerRef.current = null;
    }
  }, []);

  // Reset state strictly when the video URL itself changes
  useEffect(() => {
    clearRetryTimers();
    setFailedSrc(null);
    setActiveSlot(0);
    activeSlotRef.current = 0;
    setBackupMounted(false);
    setHasSnapshot(false);
    setIsRetryingNoSource(false);
    lastTimeRef.current = 0;
    lastAdvanceAtRef.current = Date.now();
    stuckRetryCountRef.current = 0;
    bufferSwapCountRef.current = 0;
    swappingRef.current = false;
    noSourceRetriesRef.current = 0;
    loggedErrorSrcRef.current = null;
  }, [safeSrc, clearRetryTimers]);

  useEffect(() => clearRetryTimers, [clearRetryTimers]);

  const cldVid = useMemo(
    () =>
      safeSrc
        ? buildCloudinaryVideo(safeSrc, {maxWidth: capW, maxHeight: capH})
        : null,
    [safeSrc, capW, capH],
  );

  const videoSources: VideoSources = useMemo(() => {
    if (!safeSrc) return undefined;
    const asset = parseCloudinaryAsset(safeSrc);
    const transcodeAction = videoCodec(auto());
    if (asset?.extension === 'webm') {
      return [
        {
          type: 'webm',
          codecs: undefined as unknown as string[],
          transcode: transcodeAction,
        },
        {
          type: 'mp4',
          codecs: undefined as unknown as string[],
          transcode: transcodeAction,
        },
      ];
    }
    return [
      {
        type: 'mp4',
        codecs: undefined as unknown as string[],
        transcode: transcodeAction,
      },
    ];
  }, [safeSrc]);

  const ensureMutedPlay = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    if (shouldPlayRef.current) {
      el.play().catch(() => {});
    }
  }, []);

  const syncPlaybackState = useCallback(
    (slot: 0 | 1) => {
      const el = getSlotRef(slot).current;
      if (!el) return;
      el.defaultMuted = true;
      el.muted = true;
      el.loop = true;
      el.playsInline = true;

      if (slot !== activeSlotRef.current) {
        if (swappingRef.current && shouldPlayRef.current) {
          el.play().catch(() => {});
        }
        return;
      }

      videoRef.current = el;
      if (shouldPlayRef.current) {
        lastAdvanceAtRef.current = Date.now();
        el.play().catch(() => {});
      } else {
        el.pause();
        if (el.currentTime > 0) {
          try {
            el.currentTime = 0;
          } catch {
            // Ignore seek errors before metadata is ready
          }
        }
      }
    },
    [getSlotRef, videoRef],
  );

  useEffect(() => {
    if (!safeSrc || failedSrc === safeSrc) return;
    syncPlaybackState(activeSlot);
  }, [safeSrc, shouldPlay, failedSrc, activeSlot, syncPlaybackState]);

  // Lightweight 2s stall/freeze watchdog while active/visible
  useEffect(() => {
    if (!safeSrc || failedSrc === safeSrc || !shouldPlay) return;

    lastAdvanceAtRef.current = Date.now();
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const currentSlot = activeSlotRef.current;
      const el = getSlotRef(currentSlot).current;
      if (!el) return;

      const now = Date.now();
      const timeSinceAdvance = now - lastAdvanceAtRef.current;
      const isUnexpectedlyPaused = el.paused && !el.seeking;
      const isFrozen = timeSinceAdvance > STALL_THRESHOLD_MS;

      if (!isUnexpectedlyPaused && !isFrozen) {
        return;
      }

      // Preserve the last rendered frame behind the video before attempting recovery
      if (captureFrameToCanvas(el, canvasRef.current)) {
        setHasSnapshot(true);
      }

      // First retry: resume current element directly
      if (stuckRetryCountRef.current < 1) {
        stuckRetryCountRef.current += 1;
        if (el.ended) {
          try {
            el.currentTime = 0;
          } catch {
            // Ignore seek error
          }
        }
        ensureMutedPlay(el);
        return;
      }

      // Still stuck after retry: swap to secondary `<video>` buffer (bounded)
      if (!swappingRef.current && bufferSwapCountRef.current < MAX_BUFFER_SWAPS) {
        swappingRef.current = true;
        bufferSwapCountRef.current += 1;
        const nextSlot: 0 | 1 = currentSlot === 0 ? 1 : 0;
        if (nextSlot === 1 && !backupMounted) {
          setBackupMounted(true);
        } else {
          const standbyEl = getSlotRef(nextSlot).current;
          if (standbyEl) {
            try {
              standbyEl.currentTime = 0;
            } catch {
              // Ignore seek error
            }
            standbyEl.load();
            ensureMutedPlay(standbyEl);
          }
        }
      }
    }, WATCHDOG_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [safeSrc, failedSrc, shouldPlay, backupMounted, getSlotRef, ensureMutedPlay]);

  const handleEnded = useCallback(
    (slot: 0 | 1) => (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget;
      if (slot !== activeSlotRef.current) return;
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek error before ready
      }
      lastTimeRef.current = 0;
      lastAdvanceAtRef.current = Date.now();
      ensureMutedPlay(el);
    },
    [ensureMutedPlay],
  );

  const handleTimeUpdate = useCallback(
    (slot: 0 | 1) => (e: SyntheticEvent<HTMLVideoElement>) => {
      if (slot !== activeSlotRef.current) return;
      const current = e.currentTarget.currentTime;
      if (Math.abs(current - lastTimeRef.current) > 0.01) {
        lastTimeRef.current = current;
        lastAdvanceAtRef.current = Date.now();
        stuckRetryCountRef.current = 0;
        setIsRetryingNoSource(false);
      }
    },
    [],
  );

  const handleCanPlayOrPlaying = useCallback(
    (slot: 0 | 1) => (e: SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget;
      if (swappingRef.current && slot !== activeSlotRef.current) {
        // Promote the healthy secondary buffer without hiding the current frame first
        const prevEl = getSlotRef(activeSlotRef.current).current;
        if (prevEl && captureFrameToCanvas(prevEl, canvasRef.current)) {
          setHasSnapshot(true);
        }
        swappingRef.current = false;
        activeSlotRef.current = slot;
        videoRef.current = el;
        lastTimeRef.current = el.currentTime;
        lastAdvanceAtRef.current = Date.now();
        stuckRetryCountRef.current = 0;
        setActiveSlot(slot);
        setIsRetryingNoSource(false);
        ensureMutedPlay(el);
        return;
      }

      if (slot === activeSlotRef.current) {
        noSourceRetriesRef.current = 0;
        setIsRetryingNoSource(false);
        syncPlaybackState(slot);
      }
    },
    [ensureMutedPlay, getSlotRef, syncPlaybackState, videoRef],
  );

  const handleStalledOrWaiting = useCallback(
    (slot: 0 | 1) => (e: SyntheticEvent<HTMLVideoElement>) => {
      if (slot !== activeSlotRef.current) return;
      const el = e.currentTarget;

      // Never fade video opacity to 0; keep last rendered frame on canvas behind it
      if (captureFrameToCanvas(el, canvasRef.current)) {
        setHasSnapshot(true);
      }

      if (
        el.networkState === HTMLMediaElement.NETWORK_NO_SOURCE &&
        noSourceRetriesRef.current < MAX_NO_SOURCE_RETRIES &&
        noSourceTimerRef.current === null
      ) {
        const retryIdx = noSourceRetriesRef.current;
        const delay = NO_SOURCE_BACKOFF_MS[retryIdx] ?? 2600;
        noSourceRetriesRef.current += 1;
        setIsRetryingNoSource(true);

        noSourceTimerRef.current = window.setTimeout(() => {
          noSourceTimerRef.current = null;
          const activeEl = getSlotRef(activeSlotRef.current).current;
          if (!activeEl) return;
          try {
            activeEl.load();
          } catch {
            // Ignore reload exceptions
          }
          ensureMutedPlay(activeEl);
        }, delay);
      }
    },
    [ensureMutedPlay, getSlotRef],
  );

  const handleAbort = useCallback(
    (slot: 0 | 1) => (_e: SyntheticEvent<HTMLVideoElement>) => {
      if (slot !== activeSlotRef.current || !shouldPlayRef.current) return;
      if (abortTimerRef.current !== null) return;
      abortTimerRef.current = window.setTimeout(() => {
        abortTimerRef.current = null;
        const activeEl = getSlotRef(activeSlotRef.current).current;
        if (activeEl && activeEl.paused && shouldPlayRef.current) {
          ensureMutedPlay(activeEl);
        }
      }, 450);
    },
    [ensureMutedPlay, getSlotRef],
  );

  const handleVideoError = useCallback(
    (slot: 0 | 1) => (e: SyntheticEvent<HTMLVideoElement>) => {
      if (!safeSrc) return;
      const el = e.currentTarget;
      const errorCode = getSanitizedMediaErrorCode(el);

      // If backup buffer failed during swap, abort the swap and keep primary/snapshot visible
      if (slot !== activeSlotRef.current) {
        swappingRef.current = false;
        return;
      }

      if (loggedErrorSrcRef.current !== safeSrc) {
        loggedErrorSrcRef.current = safeSrc;
        try {
          console.error(`[bg-video] ${errorCode}`);
        } catch {
          // Ignore locked console environments
        }
      }

      clearRetryTimers();
      setIsRetryingNoSource(false);
      setFailedSrc(safeSrc);
      onVideoErrorRef.current?.(errorCode);
    },
    [safeSrc, clearRetryTimers],
  );

  if (!safeSrc || failedSrc === safeSrc) {
    return null;
  }

  const resolvedPreload = preloadMode ?? 'auto';
  const baseVideoClass =
    'absolute inset-0 w-full h-full object-cover object-center bg-transparent pointer-events-none select-none';

  const renderSlot = (slot: 0 | 1) => {
    const isActive = activeSlot === slot;
    const refObj = getSlotRef(slot);
    const slotStyle: CSSProperties = {
      opacity: isActive ? 1 : 0,
      zIndex: isActive ? 2 : 1,
    };
    const commonProps = {
      autoPlay: isActive ? shouldPlay : swappingRef.current && shouldPlay,
      loop: true,
      muted: true,
      playsInline: true,
      preload: resolvedPreload,
      draggable: false,
      onDragStart: (e: DragEvent<HTMLElement>) => e.preventDefault(),
      onLoadedMetadata: () => syncPlaybackState(slot),
      onCanPlay: handleCanPlayOrPlaying(slot),
      onPlaying: handleCanPlayOrPlaying(slot),
      onTimeUpdate: handleTimeUpdate(slot),
      onEnded: handleEnded(slot),
      onStalled: handleStalledOrWaiting(slot),
      onWaiting: handleStalledOrWaiting(slot),
      onAbort: handleAbort(slot),
      onError: handleVideoError(slot),
      className: baseVideoClass,
      style: slotStyle,
    };

    if (cldVid) {
      return (
        <AdvancedVideo
          key={`${safeSrc}-slot-${slot}`}
          cldVid={cldVid}
          sources={videoSources}
          innerRef={refObj}
          {...commonProps}
        />
      );
    }

    return (
      <video
        key={`${safeSrc}-slot-${slot}`}
        ref={refObj}
        src={safeSrc}
        {...commonProps}
      />
    );
  };

  return (
    <div
      aria-hidden="true"
      className={`${wrapperClassName ?? 'fixed inset-0 z-0'} bg-transparent overflow-hidden pointer-events-none select-none ${className ?? ''}`.trim()}
      style={style}
    >
      {/* Preserved last rendered frame canvas (prevents black flashes on stalls or buffer swaps) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover object-center bg-transparent pointer-events-none ${
          hasSnapshot ? 'opacity-100' : 'opacity-0'
        }`}
        style={{zIndex: 0}}
      />

      {renderSlot(0)}
      {backupMounted && renderSlot(1)}

      {isRetryingNoSource && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-40 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 px-3 py-1 text-[11px] font-medium text-zinc-200 pointer-events-none"
        >
          Reconnecting background…
        </div>
      )}
    </div>
  );
});
