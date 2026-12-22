import {useEffect, useMemo, useRef, useState} from 'react';
import {sanitizeExternalUrl} from '../lib/domain';
import {isVideoMediaUrl} from '../lib/mediaOptimizer';
import {
  clampEntryGifFadeMs,
  clampEntryGifOpacity,
} from '../lib/supabase';

interface EntryGifOverlayProps {
  src: string | null | undefined;
  opacity?: number | null;
  fadeMs?: number | null;
  nonce: number;
  onDone: () => void;
}

function buildFreshMediaSrc(url: string, nonce: number, isVideo: boolean): string {
  if (isVideo) {
    // Video elements restart deterministically via currentTime = 0; avoid busting CDN cache unnecessarily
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

export function EntryGifOverlay({
  src,
  opacity,
  fadeMs,
  nonce,
  onDone,
}: EntryGifOverlayProps) {
  const safeBaseUrl = sanitizeExternalUrl(src);
  const safeFadeMs = clampEntryGifFadeMs(fadeMs);
  const safeOpacityRatio = clampEntryGifOpacity(opacity) / 100;
  const isVideo = isVideoMediaUrl(safeBaseUrl);

  const mediaSrc = useMemo(
    () => (safeBaseUrl ? buildFreshMediaSrc(safeBaseUrl, nonce, isVideo) : ''),
    [safeBaseUrl, nonce, isVideo],
  );

  const [fading, setFading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const startedFadeRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const clearTimers = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  };

  const beginFadeOut = (delayMs: number) => {
    if (startedFadeRef.current) return;
    startedFadeRef.current = true;

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      setFading(true);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        onDoneRef.current();
      }, safeFadeMs + 40);
    }, delayMs);
  };

  useEffect(() => {
    startedFadeRef.current = false;
    setFading(false);

    if (!mediaSrc) {
      onDoneRef.current();
      return;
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

    // Safety timer so slow or stalled media never lingers indefinitely
    holdTimerRef.current = window.setTimeout(() => {
      startedFadeRef.current = true;
      setFading(true);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        onDoneRef.current();
      }, safeFadeMs + 40);
    }, 2800);

    return () => {
      clearTimers();
    };
  }, [mediaSrc, nonce, safeFadeMs, isVideo]);

  if (!mediaSrc) return null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const handleReadyToPlay = () => {
    if (isVideo && videoRef.current) {
      const el = videoRef.current;
      el.defaultMuted = true;
      el.muted = true;
      el.play().catch(() => {});
    }
    beginFadeOut(prefersReducedMotion ? 220 : 1050);
  };

  const handleMediaError = () => {
    clearTimers();
    onDoneRef.current();
  };

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[60] w-screen h-[100dvh] pointer-events-none overflow-hidden select-none"
      style={{
        opacity: fading ? 0 : safeOpacityRatio,
        transform: fading ? 'scale(1.03)' : 'scale(1)',
        transition: `opacity ${safeFadeMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${safeFadeMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        willChange: 'opacity, transform',
      }}
    >
      {isVideo ? (
        <video
          ref={videoRef}
          key={`${nonce}-${mediaSrc}`}
          src={mediaSrc}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onLoadedData={handleReadyToPlay}
          onCanPlay={handleReadyToPlay}
          onError={handleMediaError}
          className="w-full h-full object-cover object-center block"
        />
      ) : (
        <img
          key={`${nonce}-${mediaSrc}`}
          src={mediaSrc}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleReadyToPlay}
          onError={handleMediaError}
          className="w-full h-full object-cover object-center block"
        />
      )}
    </div>
  );
}
