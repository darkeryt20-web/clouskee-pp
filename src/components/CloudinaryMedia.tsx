import {AdvancedImage, AdvancedVideo} from '@cloudinary/react';
import type {VideoSources} from '@cloudinary/html';
import {videoCodec} from '@cloudinary/url-gen/actions/transcode';
import {auto} from '@cloudinary/url-gen/qualifiers/videoCodec';
import {CSSProperties, DragEvent, ReactNode, RefObject, useEffect, useMemo, useState} from 'react';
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

interface SmartBackgroundVideoProps {
  src: string | null | undefined;
  videoRef: RefObject<HTMLVideoElement | null>;
  shouldPlay?: boolean;
  preloadMode?: 'none' | 'metadata' | 'auto';
  maxWidth?: number;
  maxHeight?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Renders strictly muted looping background videos via @cloudinary/react <AdvancedVideo>
 * for Cloudinary assets or standard <video> for external URLs. Always remains mounted
 * whenever a valid video URL exists, and respects `shouldPlay` so playback starts cleanly
 * when crossfading from the entry sequence.
 */
export function SmartBackgroundVideo({
  src,
  videoRef,
  shouldPlay = true,
  preloadMode,
  maxWidth = 1920,
  maxHeight = 1080,
  className,
  style,
}: SmartBackgroundVideoProps) {
  const sanitized = sanitizeExternalUrl(src);
  const capW = Math.min(1920, maxWidth);
  const capH = Math.min(1080, maxHeight);
  const safeSrc = sanitized ? optimizeVideoUrl(sanitized, capW, capH) : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [safeSrc]);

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

  const syncPlaybackState = () => {
    const el = videoRef.current;
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    if (shouldPlay) {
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
  };

  useEffect(() => {
    if (!safeSrc || failedSrc === safeSrc) return;
    syncPlaybackState();
  }, [safeSrc, shouldPlay, failedSrc]);

  if (!safeSrc || failedSrc === safeSrc) {
    return null;
  }

  const resolvedPreload = preloadMode ?? (shouldPlay ? 'auto' : 'metadata');
  const handleVideoError = () => {
    setFailedSrc(safeSrc);
  };

  if (cldVid) {
    return (
      <AdvancedVideo
        cldVid={cldVid}
        sources={videoSources}
        innerRef={videoRef}
        autoPlay={shouldPlay}
        loop
        muted
        playsInline
        preload={resolvedPreload}
        draggable={false}
        onDragStart={(e: DragEvent<HTMLElement>) => e.preventDefault()}
        onError={handleVideoError}
        onLoadedMetadata={syncPlaybackState}
        onCanPlay={syncPlaybackState}
        className={`select-none ${className ?? ''}`.trim()}
        style={style}
      />
    );
  }

  return (
    <video
      ref={videoRef}
      src={safeSrc}
      autoPlay={shouldPlay}
      loop
      muted
      playsInline
      preload={resolvedPreload}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onError={handleVideoError}
      onLoadedMetadata={syncPlaybackState}
      onCanPlay={syncPlaybackState}
      className={`select-none ${className ?? ''}`.trim()}
      style={style}
    />
  );
}
