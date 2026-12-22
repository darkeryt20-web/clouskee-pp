import {AdvancedImage, AdvancedVideo} from '@cloudinary/react';
import type {VideoSources} from '@cloudinary/html';
import {videoCodec} from '@cloudinary/url-gen/actions/transcode';
import {auto} from '@cloudinary/url-gen/qualifiers/videoCodec';
import {CSSProperties, ReactNode, RefObject, useEffect, useMemo, useState} from 'react';
import {
  buildCloudinaryImage,
  buildCloudinaryVideo,
  parseCloudinaryAsset,
} from '../lib/cloudinaryUpload.js';
import {sanitizeExternalUrl} from '../lib/domain';

interface SmartImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
  width?: number;
  height?: number;
  maxWidth?: number;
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
  lowData = false,
  priority = false,
  ariaHidden,
  fallback = null,
  onErrorFallback,
}: SmartImageProps) {
  const safeSrc = sanitizeExternalUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [safeSrc]);

  const cldImg = useMemo(
    () =>
      safeSrc
        ? buildCloudinaryImage(safeSrc, {width, height, maxWidth, lowData})
        : null,
    [safeSrc, width, height, maxWidth, lowData],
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
        onError={handleError}
        className={className}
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
      onError={handleError}
      className={className}
      style={style}
    />
  );
}

interface SmartBackgroundVideoProps {
  src: string | null | undefined;
  videoRef: RefObject<HTMLVideoElement | null>;
  shouldPlay?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Renders strictly muted looping background videos via @cloudinary/react <AdvancedVideo>
 * for Cloudinary assets or standard <video> for external URLs. Always remains mounted
 * whenever a valid video URL exists, and respects `shouldPlay` so playback starts only
 * after the profile entry sequence completes.
 */
export function SmartBackgroundVideo({
  src,
  videoRef,
  shouldPlay = true,
  className,
  style,
}: SmartBackgroundVideoProps) {
  const safeSrc = sanitizeExternalUrl(src);

  const cldVid = useMemo(
    () => (safeSrc ? buildCloudinaryVideo(safeSrc) : null),
    [safeSrc],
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
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata is ready
      }
    }
  };

  useEffect(() => {
    if (!safeSrc) return;
    syncPlaybackState();
  }, [safeSrc, shouldPlay]);

  if (!safeSrc) {
    return null;
  }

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
        preload={shouldPlay ? 'auto' : 'metadata'}
        onLoadedMetadata={syncPlaybackState}
        onCanPlay={syncPlaybackState}
        className={className}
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
      preload={shouldPlay ? 'auto' : 'metadata'}
      onLoadedMetadata={syncPlaybackState}
      onCanPlay={syncPlaybackState}
      className={className}
      style={style}
    />
  );
}
