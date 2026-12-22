import type {FFmpeg} from '@ffmpeg/ffmpeg';

export type MediaOptimizeMode = 'entry_splash' | 'background';

export interface OptimizeMediaOptions {
  mode: MediaOptimizeMode;
  stripAudio?: boolean;
  onStatus?: (status: string, progress?: number) => void;
}

export interface OptimizeMediaResult {
  file: File;
  optimizedWithFfmpeg: boolean;
  originalSize: number;
  outputSize: number;
  convertedToMp4: boolean;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i;
const CLOUDINARY_MP4_RE = /\/f_mp4(?:[,/]|$)/i;
const FFMPEG_CORE_BASE_URL =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
const MAX_CLIENT_TRANSCODE_BYTES = 80 * 1024 * 1024;
const LARGE_VIDEO_THRESHOLD_BYTES = 15 * 1024 * 1024;

let ffmpegInstancePromise: Promise<FFmpeg> | null = null;
let activeProgressListener: ((progress: number) => void) | null = null;

/**
 * Checks whether a sanitized URL points to a playable video asset (`.mp4`, `.webm`, `.mov`, or Cloudinary MP4 delivery).
 */
export function isVideoMediaUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (VIDEO_EXT_RE.test(trimmed)) return true;
  if (CLOUDINARY_MP4_RE.test(trimmed)) return true;
  if (trimmed.includes('res.cloudinary.com') && trimmed.includes('/video/upload/')) {
    return true;
  }
  return false;
}

/**
 * Detects whether a File is a GIF or supported video for optimization.
 */
export function isGifOrVideoFile(file: File): {
  isGif: boolean;
  isVideo: boolean;
  isSupported: boolean;
} {
  const mime = (file.type || '').toLowerCase();
  const name = file.name || '';
  const isGif = mime === 'image/gif' || /\.gif$/i.test(name);
  const isVideo =
    mime === 'video/mp4' ||
    mime === 'video/webm' ||
    mime === 'video/quicktime' ||
    /\.(mp4|webm|mov|m4v)$/i.test(name);

  return {
    isGif,
    isVideo,
    isSupported: isGif || isVideo,
  };
}

/**
 * Converts a Cloudinary image/GIF or video delivery URL into a streaming H.264 MP4 URL
 * as a server-side optimization fallback when client-side ffmpeg.wasm is unavailable.
 */
export function toOptimizedCloudinaryMp4Url(
  url: string,
  options?: {maxWidth?: number; stripAudio?: boolean},
): string {
  if (!url || typeof url !== 'string') return url;
  const trimmed = url.trim();
  if (!trimmed) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== 'res.cloudinary.com') {
      return trimmed;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 4) return trimmed;

    const [cloudName, resourceType, deliveryType, ...rest] = parts;
    if (
      deliveryType !== 'upload' ||
      (resourceType !== 'image' && resourceType !== 'video')
    ) {
      return trimmed;
    }

    const versionIdx = rest.findIndex((seg) => /^v\d+$/.test(seg));
    const publicParts = versionIdx >= 0 ? rest.slice(versionIdx) : rest;
    if (publicParts.length === 0) return trimmed;

    const lastIdx = publicParts.length - 1;
    publicParts[lastIdx] = publicParts[lastIdx].replace(
      /\.(gif|webp|png|jpe?g|mp4|webm|mov|m4v|avi|mkv|ogv)$/i,
      '.mp4',
    );
    if (!/\.mp4$/i.test(publicParts[lastIdx])) {
      publicParts[lastIdx] = `${publicParts[lastIdx]}.mp4`;
    }

    const transforms = ['f_mp4', 'vc_h264', 'q_auto:good'];
    if (options?.stripAudio !== false) {
      transforms.push('ac_none');
    }
    if (options?.maxWidth && options.maxWidth > 0) {
      transforms.push(`c_limit,w_${Math.round(options.maxWidth)}`);
    }

    parsed.pathname = `/${cloudName}/${resourceType}/upload/${transforms.join(',')}/${publicParts.join('/')}`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

async function loadFfmpegInstance(): Promise<FFmpeg> {
  if (ffmpegInstancePromise) {
    return ffmpegInstancePromise;
  }

  ffmpegInstancePromise = (async () => {
    const [{FFmpeg}, {toBlobURL}] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/util'),
    ]);

    const instance = new FFmpeg();
    instance.on('progress', ({progress}) => {
      if (activeProgressListener && Number.isFinite(progress)) {
        const pct = Math.min(99, Math.max(1, Math.round(progress * 100)));
        activeProgressListener(pct);
      }
    });

    const coreURL = await toBlobURL(
      `${FFMPEG_CORE_BASE_URL}/ffmpeg-core.js`,
      'text/javascript',
    );
    const wasmURL = await toBlobURL(
      `${FFMPEG_CORE_BASE_URL}/ffmpeg-core.wasm`,
      'application/wasm',
    );

    await instance.load({coreURL, wasmURL});
    return instance;
  })().catch((err) => {
    // Allow future retries if loading failed transiently
    ffmpegInstancePromise = null;
    throw err;
  });

  return ffmpegInstancePromise;
}

function getSafeInputExtension(file: File, isGif: boolean): string {
  if (isGif) return 'gif';
  const match = (file.name || '').toLowerCase().match(/\.(mp4|webm|mov|m4v)$/);
  if (match) return match[1];
  const mime = (file.type || '').toLowerCase();
  if (mime === 'video/webm') return 'webm';
  if (mime === 'video/quicktime') return 'mov';
  return 'mp4';
}

function buildMp4Filename(originalName: string): string {
  const base = (originalName || 'media')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'media'}-optimized.mp4`;
}

/**
 * Lazy-loads client-side ffmpeg.wasm to convert GIFs into muted looping H.264 MP4s
 * (yuv420p, +faststart) and compress/optimize MP4/WebM videos for fast web streaming.
 * Gracefully returns the original file if WASM transcoding is unavailable so the
 * caller can fall back to Cloudinary's server-side MP4 delivery pipeline.
 */
export async function optimizeMediaFile(
  file: File,
  options: OptimizeMediaOptions,
): Promise<OptimizeMediaResult> {
  const {isGif, isVideo} = isGifOrVideoFile(file);
  const originalSize = file.size;

  if ((!isGif && !isVideo) || originalSize === 0) {
    return {
      file,
      optimizedWithFfmpeg: false,
      originalSize,
      outputSize: originalSize,
      convertedToMp4: false,
    };
  }

  // Avoid exhausting browser memory on extremely large files
  if (originalSize > MAX_CLIENT_TRANSCODE_BYTES) {
    options.onStatus?.('Preparing upload...', 10);
    return {
      file,
      optimizedWithFfmpeg: false,
      originalSize,
      outputSize: originalSize,
      convertedToMp4: false,
    };
  }

  const jobId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const inputExt = getSafeInputExtension(file, isGif);
  const inputName = `in-${jobId}.${inputExt}`;
  const outputName = `out-${jobId}.mp4`;

  let ffmpeg: FFmpeg | null = null;

  try {
    options.onStatus?.('Loading media optimizer...', 5);
    ffmpeg = await loadFfmpegInstance();

    const {fetchFile} = await import('@ffmpeg/util');
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    const maxWidth = isGif
      ? 1280
      : originalSize > LARGE_VIDEO_THRESHOLD_BYTES
        ? 1280
        : options.mode === 'entry_splash'
          ? 1280
          : 1920;

    // Ensure strictly even dimensions for libx264 yuv420p compatibility
    const scaleFilter = `scale='min(${maxWidth},iw)':-2:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
    const stripAudio = isGif || options.stripAudio !== false;

    const statusLabel = isGif
      ? 'Converting GIF to MP4...'
      : 'Optimizing media...';
    options.onStatus?.(statusLabel, 8);

    activeProgressListener = (pct) => {
      options.onStatus?.(statusLabel, pct);
    };

    const args = isGif
      ? [
          '-i',
          inputName,
          '-movflags',
          '+faststart',
          '-pix_fmt',
          'yuv420p',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '26',
          '-vf',
          scaleFilter,
          '-an',
          '-vsync',
          'vfr',
          outputName,
        ]
      : [
          '-i',
          inputName,
          '-movflags',
          '+faststart',
          '-pix_fmt',
          'yuv420p',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          originalSize > LARGE_VIDEO_THRESHOLD_BYTES ? '30' : '27',
          '-vf',
          scaleFilter,
          ...(stripAudio ? ['-an'] : ['-c:a', 'aac', '-b:a', '128k']),
          outputName,
        ];

    const exitCode = await ffmpeg.exec(args);
    activeProgressListener = null;

    if (exitCode !== 0) {
      throw new Error(`FFmpeg exited with status ${exitCode}`);
    }

    const rawData = await ffmpeg.readFile(outputName);
    if (!(rawData instanceof Uint8Array) || rawData.byteLength === 0) {
      throw new Error('FFmpeg produced an empty output file.');
    }

    const safeBytes = new Uint8Array(rawData.byteLength);
    safeBytes.set(rawData);
    const optimizedBlob = new Blob([safeBytes.buffer], {type: 'video/mp4'});
    const optimizedFile = new File(
      [optimizedBlob],
      buildMp4Filename(file.name),
      {type: 'video/mp4', lastModified: Date.now()},
    );

    // If re-encoding an already tiny MP4 made it slightly larger, keep the original MP4
    if (!isGif && /\.mp4$/i.test(file.name) && optimizedFile.size >= originalSize * 1.05 && originalSize < 4 * 1024 * 1024) {
      return {
        file,
        optimizedWithFfmpeg: true,
        originalSize,
        outputSize: originalSize,
        convertedToMp4: true,
      };
    }

    return {
      file: optimizedFile,
      optimizedWithFfmpeg: true,
      originalSize,
      outputSize: optimizedFile.size,
      convertedToMp4: true,
    };
  } catch {
    activeProgressListener = null;
    return {
      file,
      optimizedWithFfmpeg: false,
      originalSize,
      outputSize: originalSize,
      convertedToMp4: false,
    };
  } finally {
    activeProgressListener = null;
    if (ffmpeg) {
      await ffmpeg.deleteFile(inputName).catch(() => {});
      await ffmpeg.deleteFile(outputName).catch(() => {});
    }
  }
}
