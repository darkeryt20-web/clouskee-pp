import {useEffect, useMemo, useRef, useState} from 'react';
import {sanitizeExternalUrl} from '../lib/domain';
import {isVideoMediaUrl} from '../lib/mediaOptimizer';
import {
  clampEntryGifChromaTolerance,
  clampEntryGifDurationMs,
  clampEntryGifFadeInMs,
  clampEntryGifFadeMs,
  clampEntryGifOpacity,
} from '../lib/supabase';

export type EntryLifecyclePhase = 'idle' | 'entering' | 'exiting' | 'completed';

interface EntryGifOverlayProps {
  src: string | null | undefined;
  opacity?: number | null;
  fadeInMs?: number | null;
  fadeOutMs?: number | null;
  durationMs?: number | null;
  removeGreen?: boolean | null;
  chromaTolerance?: number | null;
  nonce: number;
  onPhaseChange?: (phase: 'entering' | 'exiting') => void;
  onDone: () => void;
}

const CHROMA_MAX_WIDTH = 1280;
const CHROMA_MAX_HEIGHT = 720;

function buildFreshMediaSrc(
  url: string,
  nonce: number,
  isVideo: boolean,
): string {
  if (isVideo) {
    // Video elements restart deterministically via currentTime = 0 without busting CDN cache
    return url;
  }
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('entry', String(nonce));
    return parsed.toString();
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}entry=${nonce}`;
  }
}

function getScaledCanvasSize(
  sourceWidth: number,
  sourceHeight: number,
): {width: number; height: number} {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return {width: 0, height: 0};
  }
  const scale = Math.min(
    1,
    CHROMA_MAX_WIDTH / sourceWidth,
    CHROMA_MAX_HEIGHT / sourceHeight,
  );
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

/**
 * Removes green-dominant pixels with soft edge feathering and subtle green-spill
 * reduction so foreground silhouettes blend cleanly over the profile behind them.
 */
function applyGreenChromaKey(
  imageData: ImageData,
  tolerance: number,
): void {
  const data = imageData.data;
  const domHard = 20;
  const domSoft = 10;
  const featherRange = 16;
  const softMinG = Math.max(0, tolerance - featherRange);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a === 0) continue;

    const maxRB = r > b ? r : b;
    const greenDiff = g - maxRB;

    if (greenDiff > domHard && g > tolerance) {
      data[i + 3] = 0;
    } else if (greenDiff > domSoft && g > softMinG) {
      const domStrength = Math.min(1, (greenDiff - domSoft) / (domHard - domSoft));
      const lumStrength = Math.min(1, (g - softMinG) / (featherRange + 4));
      const strength = domStrength * lumStrength;
      data[i + 3] = Math.round(a * (1 - strength));
      // Despill edge pixels to prevent neon green halos
      data[i + 1] = Math.min(
        g,
        Math.round(maxRB + greenDiff * (1 - strength * 0.85)),
      );
    }
  }
}

export function EntryGifOverlay({
  src,
  opacity,
  fadeInMs,
  fadeOutMs,
  durationMs,
  removeGreen = false,
  chromaTolerance,
  nonce,
  onPhaseChange,
  onDone,
}: EntryGifOverlayProps) {
  const safeBaseUrl = sanitizeExternalUrl(src);
  const safeFadeInMs = clampEntryGifFadeInMs(fadeInMs);
  const safeFadeOutMs = clampEntryGifFadeMs(fadeOutMs);
  const safeDurationMs = clampEntryGifDurationMs(durationMs);
  const safeOpacityRatio = clampEntryGifOpacity(opacity) / 100;
  const safeChromaTolerance = clampEntryGifChromaTolerance(chromaTolerance);
  const isVideo = isVideoMediaUrl(safeBaseUrl);

  const mediaSrc = useMemo(
    () => (safeBaseUrl ? buildFreshMediaSrc(safeBaseUrl, nonce, isVideo) : ''),
    [safeBaseUrl, nonce, isVideo],
  );

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const effectiveFadeInMs = prefersReducedMotion
    ? Math.min(safeFadeInMs, 150)
    : safeFadeInMs;
  const effectiveFadeOutMs = prefersReducedMotion
    ? Math.min(safeFadeOutMs, 220)
    : safeFadeOutMs;
  const effectiveDurationMs = prefersReducedMotion
    ? Math.min(safeDurationMs, 360)
    : Math.max(safeDurationMs, effectiveFadeInMs + 100);

  const [phase, setPhase] = useState<'entering' | 'exiting'>('entering');
  const [visualOpacity, setVisualOpacity] = useState<number>(
    effectiveFadeInMs === 0 ? safeOpacityRatio : 0,
  );
  const [corsFallback, setCorsFallback] = useState(false);

  const useChromaCanvas = Boolean(removeGreen) && !corsFallback;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startedFadeOutRef = useRef(false);
  const startedPlaybackRef = useRef(false);
  const rafOneRef = useRef<number | null>(null);
  const rafTwoRef = useRef<number | null>(null);
  const chromaRafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const onDoneRef = useRef(onDone);
  const onPhaseChangeRef = useRef(onPhaseChange);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
  }, [onPhaseChange]);

  useEffect(() => {
    setCorsFallback(false);
  }, [mediaSrc, nonce, removeGreen]);

  const stopChromaLoop = () => {
    if (chromaRafRef.current !== null) {
      window.cancelAnimationFrame(chromaRafRef.current);
      chromaRafRef.current = null;
    }
  };

  const clearTimers = () => {
    stopChromaLoop();
    if (rafOneRef.current !== null) {
      window.cancelAnimationFrame(rafOneRef.current);
      rafOneRef.current = null;
    }
    if (rafTwoRef.current !== null) {
      window.cancelAnimationFrame(rafTwoRef.current);
      rafTwoRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  };

  const triggerFadeOut = () => {
    if (startedFadeOutRef.current) return;
    startedFadeOutRef.current = true;

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    setPhase('exiting');
    setVisualOpacity(0);
    onPhaseChangeRef.current?.('exiting');

    unmountTimerRef.current = window.setTimeout(() => {
      unmountTimerRef.current = null;
      stopChromaLoop();
      onDoneRef.current();
    }, effectiveFadeOutMs + 40);
  };

  const scheduleFadeOutAfter = (delayMs: number) => {
    if (startedFadeOutRef.current) return;
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      triggerFadeOut();
    }, delayMs);
  };

  useEffect(() => {
    clearTimers();
    startedFadeOutRef.current = false;
    startedPlaybackRef.current = false;
    setPhase('entering');

    if (!mediaSrc) {
      onDoneRef.current();
      return;
    }

    onPhaseChangeRef.current?.('entering');

    if (effectiveFadeInMs === 0) {
      setVisualOpacity(safeOpacityRatio);
    } else {
      setVisualOpacity(0);
      rafOneRef.current = window.requestAnimationFrame(() => {
        rafOneRef.current = null;
        rafTwoRef.current = window.requestAnimationFrame(() => {
          rafTwoRef.current = null;
          if (!startedFadeOutRef.current) {
            setVisualOpacity(safeOpacityRatio);
          }
        });
      });
    }

    if (isVideo && videoRef.current) {
      const el = videoRef.current;
      el.defaultMuted = true;
      el.muted = true;
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata is ready
      }
      el.play().catch(() => {});
    }

    // Safety cap so slow or stalled media never lingers indefinitely
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      triggerFadeOut();
    }, effectiveDurationMs + 2500);

    return () => {
      clearTimers();
    };
  }, [
    mediaSrc,
    nonce,
    effectiveFadeInMs,
    effectiveFadeOutMs,
    effectiveDurationMs,
    safeOpacityRatio,
    isVideo,
  ]);

  // Real-time Canvas Chroma Key loop (stops immediately on unmount, fallback, or completion)
  useEffect(() => {
    if (!useChromaCanvas || !mediaSrc) {
      stopChromaLoop();
      return;
    }

    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) {
      setCorsFallback(true);
      return;
    }

    const renderFrame = () => {
      if (cancelled) return;

      const sourceEl = isVideo ? videoRef.current : imgRef.current;
      if (sourceEl) {
        const ready = isVideo
          ? (sourceEl as HTMLVideoElement).readyState >= 2 &&
            !(sourceEl as HTMLVideoElement).ended
          : (sourceEl as HTMLImageElement).complete &&
            (sourceEl as HTMLImageElement).naturalWidth > 0;

        if (ready) {
          const rawWidth = isVideo
            ? (sourceEl as HTMLVideoElement).videoWidth
            : (sourceEl as HTMLImageElement).naturalWidth;
          const rawHeight = isVideo
            ? (sourceEl as HTMLVideoElement).videoHeight
            : (sourceEl as HTMLImageElement).naturalHeight;
          const {width, height} = getScaledCanvasSize(rawWidth, rawHeight);

          if (width > 0 && height > 0) {
            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width;
              canvas.height = height;
            }

            try {
              ctx.clearRect(0, 0, width, height);
              ctx.drawImage(sourceEl, 0, 0, width, height);
              const frame = ctx.getImageData(0, 0, width, height);
              applyGreenChromaKey(frame, safeChromaTolerance);
              ctx.putImageData(frame, 0, 0);
            } catch (err) {
              console.warn(
                '[EntryGifOverlay] Chroma key disabled due to CORS/canvas security restriction; falling back to standard media rendering.',
                err,
              );
              cancelled = true;
              stopChromaLoop();
              setCorsFallback(true);
              return;
            }
          }
        }
      }

      chromaRafRef.current = window.requestAnimationFrame(renderFrame);
    };

    chromaRafRef.current = window.requestAnimationFrame(renderFrame);

    return () => {
      cancelled = true;
      stopChromaLoop();
    };
  }, [useChromaCanvas, mediaSrc, isVideo, safeChromaTolerance, nonce]);

  if (!mediaSrc) return null;

  const handleReadyToPlay = () => {
    if (startedPlaybackRef.current) return;
    startedPlaybackRef.current = true;

    if (isVideo && videoRef.current) {
      const el = videoRef.current;
      el.defaultMuted = true;
      el.muted = true;
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors if already ready
      }
      el.play().catch(() => {});
    }

    scheduleFadeOutAfter(effectiveDurationMs);
  };

  const handleVideoEnded = () => {
    triggerFadeOut();
  };

  const handleMediaError = () => {
    // If CORS headers prevented loading in chroma-key mode, fall back to normal media rendering
    if (useChromaCanvas) {
      console.warn(
        '[EntryGifOverlay] Media failed to load with crossOrigin="anonymous"; falling back to standard rendering without chroma key.',
      );
      stopChromaLoop();
      startedPlaybackRef.current = false;
      setCorsFallback(true);
      return;
    }
    clearTimers();
    onDoneRef.current();
  };

  const transitionMs =
    phase === 'exiting' ? effectiveFadeOutMs : effectiveFadeInMs;

  return (
    <div
      aria-hidden="true"
      data-entry-phase={phase}
      className="fixed inset-0 z-[60] w-screen h-[100dvh] pointer-events-none overflow-hidden select-none"
      style={{
        opacity: visualOpacity,
        transform: phase === 'exiting' ? 'scale(1.03)' : 'scale(1)',
        transition:
          transitionMs > 0
            ? `opacity ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
            : 'none',
        willChange: 'opacity, transform',
      }}
    >
      {useChromaCanvas && (
        <canvas
          ref={canvasRef}
          className="w-full h-full object-cover object-center block"
        />
      )}

      {isVideo ? (
        <video
          ref={videoRef}
          key={`${nonce}-${mediaSrc}-${useChromaCanvas ? 'cors' : 'std'}`}
          src={mediaSrc}
          crossOrigin={useChromaCanvas ? 'anonymous' : undefined}
          autoPlay
          muted
          playsInline
          preload="auto"
          onLoadedData={handleReadyToPlay}
          onCanPlay={handleReadyToPlay}
          onEnded={handleVideoEnded}
          onError={handleMediaError}
          className={
            useChromaCanvas
              ? 'hidden'
              : 'w-full h-full object-cover object-center block'
          }
        />
      ) : (
        <img
          ref={imgRef}
          key={`${nonce}-${mediaSrc}-${useChromaCanvas ? 'cors' : 'std'}`}
          src={mediaSrc}
          crossOrigin={useChromaCanvas ? 'anonymous' : undefined}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleReadyToPlay}
          onError={handleMediaError}
          className={
            useChromaCanvas
              ? 'hidden'
              : 'w-full h-full object-cover object-center block'
          }
        />
      )}
    </div>
  );
}
