import {useEffect, useMemo, useRef, useState} from 'react';
import {sanitizeExternalUrl} from '../lib/domain';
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

function buildFreshGifSrc(url: string, nonce: number): string {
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

  const freshSrc = useMemo(
    () => (safeBaseUrl ? buildFreshGifSrc(safeBaseUrl, nonce) : ''),
    [safeBaseUrl, nonce],
  );

  const [fading, setFading] = useState(false);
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

    if (!freshSrc) {
      onDoneRef.current();
      return;
    }

    // Safety timer so slow or stuck GIFs never linger indefinitely
    holdTimerRef.current = window.setTimeout(() => {
      startedFadeRef.current = true;
      setFading(true);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        onDoneRef.current();
      }, safeFadeMs + 40);
    }, 2400);

    return () => {
      clearTimers();
    };
  }, [freshSrc, nonce, safeFadeMs]);

  if (!freshSrc) return null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const handleImageLoad = () => {
    // Allow GIF to play cleanly before initiating fade out
    beginFadeOut(prefersReducedMotion ? 220 : 1000);
  };

  const handleImageError = () => {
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
      <img
        key={`${nonce}-${freshSrc}`}
        src={freshSrc}
        alt=""
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={handleImageLoad}
        onError={handleImageError}
        className="w-full h-full object-cover object-center block"
      />
    </div>
  );
}
