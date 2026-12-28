const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DUPLICATE_VIDEO_EXT_RE =
  /(\.(?:mp4|webm|mov|m4v|ogv))(?:\.(?:mp4|webm|mov|m4v|ogv))+$/i;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const DANGEROUS_SCHEME_RE = /^(?:javascript|data|vbscript):/i;

/**
 * Allows only safe https: URLs (and http: in local dev / localhost),
 * blocking javascript:, data:, vbscript:, and control characters.
 */
export function sanitizeUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.replace(CONTROL_CHARS_REGEX, '').trim();
  if (!trimmed || DANGEROUS_SCHEME_RE.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    const isDevOrLocal =
      import.meta.env.DEV ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1';

    if (parsed.protocol === 'https:') {
      parsed.pathname = parsed.pathname.replace(DUPLICATE_VIDEO_EXT_RE, '$1');
      return parsed.toString();
    }
    if (isDevOrLocal && parsed.protocol === 'http:') {
      parsed.pathname = parsed.pathname.replace(DUPLICATE_VIDEO_EXT_RE, '$1');
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Strips control characters, HTML angle brackets / script vectors,
 * and caps string length cleanly for user-generated bios, titles, and labels.
 */
export function sanitizeText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  const cleaned = input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(/<[^>]*>?/g, '')
    .replace(/[<>]/g, '')
    .trim();
  if (maxLen > 0 && cleaned.length > maxLen) {
    return cleaned.slice(0, maxLen);
  }
  return cleaned;
}

/**
 * Enforces strict hex color format `/^#[0-9a-fA-F]{3,8}$/`.
 */
export function sanitizeHexColor(
  val: unknown,
  fallback = '#8b5cf6',
): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}
