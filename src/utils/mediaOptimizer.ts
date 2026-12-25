const CLOUDINARY_HOST = 'res.cloudinary.com';
const NON_TRANSFORMABLE_EXT_RE = /\.(svg|cur|ani|ico)(?:[?#]|$)/i;
const CLOUDINARY_VERSION_SEG_RE = /^v\d+$/;
const CLOUDINARY_TRANSFORM_PREFIX_RE =
  /^(?:c|w|h|f|q|vc|ac|e|g|ar|dpr|fl|l|o|r|bo|b|t|u|a|dl|dn|du|eo|fps|ki|so|sp|vs|br)_/i;

const RASTER_IMAGE_EXT_RE = /\.(png|jpe?g|webp|avif|bmp|tiff?)(?:[?#]|$)/i;
const UNSUPPORTED_CANVAS_EXT_RE = /\.(gif|svg|cur|ani|ico|mp4|webm|mov|m4v|mp3|wav|ogg|m4a)(?:[?#]|$)/i;

function clampDim(value: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(1, Math.round(num));
}

function hasExistingCloudinaryTransforms(segmentAfterUpload: string | undefined): boolean {
  if (!segmentAfterUpload) return false;
  if (CLOUDINARY_VERSION_SEG_RE.test(segmentAfterUpload)) {
    return false;
  }
  if (segmentAfterUpload.includes(',')) {
    return true;
  }
  return CLOUDINARY_TRANSFORM_PREFIX_RE.test(segmentAfterUpload);
}

function injectCloudinaryLimitTransform(
  url: string | null | undefined,
  maxW: number,
  maxH: number,
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return '';
  }

  // Leave non-Cloudinary URLs (e.g., Supabase Storage, Discord CDN) untouched
  if (parsed.hostname !== CLOUDINARY_HOST) {
    return trimmed;
  }

  // Leave cursors/vector assets untouched
  if (NON_TRANSFORMABLE_EXT_RE.test(parsed.pathname)) {
    return trimmed;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const uploadIdx = segments.indexOf('upload');
  if (uploadIdx === -1) {
    return trimmed;
  }

  const nextSeg = segments[uploadIdx + 1];
  if (hasExistingCloudinaryTransforms(nextSeg)) {
    return trimmed;
  }

  const w = clampDim(maxW, 1920);
  const h = clampDim(maxH, 1080);
  const transformSegment = `c_limit,w_${w},h_${h},f_auto,q_auto`;

  const updatedSegments = [
    ...segments.slice(0, uploadIdx + 1),
    transformSegment,
    ...segments.slice(uploadIdx + 1),
  ];
  parsed.pathname = `/${updatedSegments.join('/')}`;
  return parsed.toString();
}

/**
 * Optimizes image URLs with Cloudinary `c_limit,w_${maxW},h_${maxH},f_auto,q_auto`
 * when no transformations are already present. Leaves non-Cloudinary URLs untouched.
 */
export function optimizeImageUrl(
  url: string | null | undefined,
  maxW = 1920,
  maxH = 1080,
): string {
  return injectCloudinaryLimitTransform(url, maxW, maxH);
}

/**
 * Optimizes video URLs with Cloudinary `c_limit,w_${maxW},h_${maxH},f_auto,q_auto`
 * when no transformations are already present. Leaves non-Cloudinary URLs untouched.
 */
export function optimizeVideoUrl(
  url: string | null | undefined,
  maxW = 1920,
  maxH = 1080,
): string {
  return injectCloudinaryLimitTransform(url, maxW, maxH);
}

function isCompressibleRasterImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  if (UNSUPPORTED_CANVAS_EXT_RE.test(name)) {
    return false;
  }
  if (
    mime === 'image/gif' ||
    mime === 'image/svg+xml' ||
    mime.includes('icon') ||
    mime.startsWith('video/') ||
    mime.startsWith('audio/')
  ) {
    return false;
  }
  if (mime.startsWith('image/')) {
    return true;
  }
  return RASTER_IMAGE_EXT_RE.test(name);
}

function buildWebpFilename(originalName: string): string {
  const base = (originalName || 'image')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return `${base || 'image'}.webp`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image for compression.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Decodes any static raster image via canvas, proportionally caps dimensions within
 * maxW × maxH (default 1920×1080, c_limit style), and exports as compressed WebP (quality 0.82).
 * Animated GIFs, SVGs, cursors, videos, and audio files pass through untouched.
 */
export async function compressImageToWebp1080p(
  file: File,
  options?: {maxW?: number; maxH?: number; quality?: number},
): Promise<File> {
  if (!file || file.size === 0 || !isCompressibleRasterImageFile(file)) {
    return file;
  }

  if (typeof document === 'undefined') {
    return file;
  }

  const maxW = clampDim(options?.maxW ?? 1920, 1920);
  const maxH = clampDim(options?.maxH ?? 1080, 1080);
  const quality = Math.min(1, Math.max(0.1, options?.quality ?? 0.82));

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      imgEl = await loadImageElement(file);
      sourceWidth = imgEl.naturalWidth || imgEl.width;
      sourceHeight = imgEl.naturalHeight || imgEl.height;
    }

    if (sourceWidth <= 0 || sourceHeight <= 0) {
      return file;
    }

    const scale = Math.min(1, maxW / sourceWidth, maxH / sourceHeight);
    const targetW = Math.max(1, Math.round(sourceWidth * scale));
    const targetH = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    } else if (imgEl) {
      ctx.drawImage(imgEl, 0, 0, targetW, targetH);
    }

    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
    });

    if (!webpBlob || webpBlob.size === 0) {
      return file;
    }

    // If input was already a small WebP within 1080p bounds and re-encoding grew it, keep original
    if (
      file.type === 'image/webp' &&
      scale === 1 &&
      webpBlob.size >= file.size
    ) {
      return file;
    }

    return new File([webpBlob], buildWebpFilename(file.name), {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
  }
}
