import type {IncomingMessage, ServerResponse} from 'node:http';

export interface VercelRequestLike extends IncomingMessage {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

export interface VercelResponseLike extends ServerResponse {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
  end: (chunk?: unknown) => this;
}

export type SecurityErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'invalid_input'
  | 'server_error';

const MAX_BODY_BYTES = 50 * 1024; // 50 KB
const PROD_ALLOWED_ORIGIN = 'https://clouskee-pp.vercel.app';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISCORD_SNOWFLAKE_REGEX = /^\d{17,22}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Sliding-window in-memory fallback rate limiter (key = `${endpoint}:${ip}`)
const memoryRateWindows = new Map<string, number[]>();
const MAX_MEMORY_KEYS = 2000;

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const raw = headers[name.toLowerCase()] ?? headers[name];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' ? raw : undefined;
}

function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>([PROD_ALLOWED_ORIGIN]);

  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const vercelUrl = (process.env.VERCEL_URL || '').trim();
  if (vercelUrl) {
    const normalized = vercelUrl.startsWith('http')
      ? vercelUrl
      : `https://${vercelUrl}`;
    try {
      origins.add(new URL(normalized).origin);
    } catch {
      // Ignore malformed VERCEL_URL
    }
  }

  return origins;
}

export function isOriginAllowed(origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.origin === PROD_ALLOWED_ORIGIN) {
    return true;
  }

  if (getAllowedOrigins().has(parsed.origin)) {
    return true;
  }

  // Allow localhost / 127.0.0.1 in development or non-production environments
  const isProdRuntime =
    process.env.VERCEL_ENV === 'production' ||
    (process.env.NODE_ENV === 'production' && !process.env.APP_URL);
  if (
    !isProdRuntime &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
    (parsed.protocol === 'http:' || parsed.protocol === 'https:')
  ) {
    return true;
  }

  return false;
}

export function applyStrictCorsAndMethod(
  req: VercelRequestLike,
  res: VercelResponseLike,
  allowedMethods: readonly ('GET' | 'POST')[],
): boolean {
  const origin = getHeaderValue(req.headers, 'origin')?.trim();
  const secFetchSite = getHeaderValue(req.headers, 'sec-fetch-site')?.trim();
  const host = (
    getHeaderValue(req.headers, 'x-forwarded-host') ||
    getHeaderValue(req.headers, 'host') ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      originHost = '';
    }
    const isSameHost = Boolean(host && originHost && originHost === host);
    if (!isOriginAllowed(origin) && !isSameHost) {
      res.status(403).json({
        ok: false,
        code: 'forbidden',
        error: 'Origin not allowed.',
      });
      return false;
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader(
      'Access-Control-Allow-Methods',
      `${allowedMethods.join(', ')}, OPTIONS`,
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    res.setHeader('Access-Control-Max-Age', '600');
  } else if (secFetchSite === 'cross-site') {
    res.status(403).json({
      ok: false,
      code: 'forbidden',
      error: 'Cross-site request without allowed origin is forbidden.',
    });
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }

  const method = (req.method || '').toUpperCase();
  if (!allowedMethods.includes(method as 'GET' | 'POST')) {
    res.setHeader('Allow', allowedMethods.join(', '));
    res.status(405).json({
      ok: false,
      code: 'invalid_input',
      error: 'Method not allowed.',
    });
    return false;
  }

  return true;
}

export function extractClientIp(req: VercelRequestLike): string {
  const xff = getHeaderValue(req.headers, 'x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first && first.length <= 64) return first;
  }
  const realIp = getHeaderValue(req.headers, 'x-real-ip')?.trim();
  if (realIp && realIp.length <= 64) return realIp;
  const socketIp = req.socket?.remoteAddress?.trim();
  if (socketIp && socketIp.length <= 64) return socketIp;
  return 'unknown';
}

async function checkUpstashSlidingWindow(
  redisUrl: string,
  redisToken: string,
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<{allowed: boolean; retryAfterSec: number} | null> {
  const now = Date.now();
  const windowStart = now - windowMs;
  const member = `${now}:${Math.random().toString(36).slice(2, 10)}`;

  try {
    const pipelineRes = await fetch(`${redisUrl.replace(/\/+$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['ZREMRANGEBYSCORE', key, '-inf', String(windowStart)],
        ['ZCARD', key],
        ['ZADD', key, String(now), member],
        ['PEXPIRE', key, String(windowMs)],
      ]),
    });
    if (!pipelineRes.ok) return null;
    const results = (await pipelineRes.json()) as Array<{result?: unknown}>;
    const currentCount = Number(results?.[1]?.result ?? 0);
    if (!Number.isFinite(currentCount)) return null;
    if (currentCount >= maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }
    return {allowed: true, retryAfterSec: 0};
  } catch {
    return null;
  }
}

export async function enforceRateLimit(
  req: VercelRequestLike,
  res: VercelResponseLike,
  options: {
    endpointKey: string;
    maxRequests: number;
    windowMs?: number;
  },
): Promise<boolean> {
  const windowMs = options.windowMs ?? 60_000;
  const ip = extractClientIp(req);
  const bucketKey = `rl:${options.endpointKey}:${ip}`;

  const upstashUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const upstashToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

  if (upstashUrl && upstashToken) {
    const upstashResult = await checkUpstashSlidingWindow(
      upstashUrl,
      upstashToken,
      bucketKey,
      options.maxRequests,
      windowMs,
    );
    if (upstashResult) {
      if (!upstashResult.allowed) {
        res.setHeader('Retry-After', String(upstashResult.retryAfterSec));
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          error: 'Too many requests. Please slow down and try again shortly.',
        });
        return false;
      }
      return true;
    }
  }

  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = memoryRateWindows.get(bucketKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= options.maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    memoryRateWindows.set(bucketKey, active);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      ok: false,
      code: 'rate_limited',
      error: 'Too many requests. Please slow down and try again shortly.',
    });
    return false;
  }

  active.push(now);
  memoryRateWindows.set(bucketKey, active);

  // Prevent unbounded memory growth across many unique IPs
  if (memoryRateWindows.size > MAX_MEMORY_KEYS) {
    for (const [key, timestamps] of memoryRateWindows) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        memoryRateWindows.delete(key);
      } else {
        memoryRateWindows.set(key, fresh);
      }
      if (memoryRateWindows.size <= MAX_MEMORY_KEYS * 0.75) break;
    }
  }

  return true;
}

const PRIVILEGED_CLIENT_KEYS = new Set([
  'is_admin',
  'is_premium',
  'plan',
  'badges',
  'custom_roles',
  'role',
  'roles',
]);

export function parseValidatedJsonBody(
  req: VercelRequestLike,
  res: VercelResponseLike,
  maxBytes = MAX_BODY_BYTES,
): Record<string, unknown> | null {
  const contentLengthHeader = getHeaderValue(req.headers, 'content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      res.status(413).json({
        ok: false,
        code: 'invalid_input',
        error: 'Request payload exceeds 50KB limit.',
      });
      return null;
    }
  }

  let parsedObj: Record<string, unknown> = {};

  if (req.body === undefined || req.body === null || req.body === '') {
    return {};
  }

  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
      res.status(413).json({
        ok: false,
        code: 'invalid_input',
        error: 'Request payload exceeds 50KB limit.',
      });
      return null;
    }
    try {
      const json = JSON.parse(req.body) as unknown;
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        res.status(400).json({
          ok: false,
          code: 'invalid_input',
          error: 'JSON body must be a plain object.',
        });
        return null;
      }
      parsedObj = json as Record<string, unknown>;
    } catch {
      res.status(400).json({
        ok: false,
        code: 'invalid_input',
        error: 'Invalid JSON body.',
      });
      return null;
    }
  } else if (typeof req.body === 'object' && !Array.isArray(req.body)) {
    const serializedSize = Buffer.byteLength(
      JSON.stringify(req.body),
      'utf8',
    );
    if (serializedSize > maxBytes) {
      res.status(413).json({
        ok: false,
        code: 'invalid_input',
        error: 'Request payload exceeds 50KB limit.',
      });
      return null;
    }
    parsedObj = req.body as Record<string, unknown>;
  } else {
    res.status(400).json({
      ok: false,
      code: 'invalid_input',
      error: 'Unsupported request body format.',
    });
    return null;
  }

  // Strip untrusted privileged fields if sent by a client
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsedObj)) {
    if (!PRIVILEGED_CLIENT_KEYS.has(key.toLowerCase())) {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidDiscordId(value: unknown): value is string {
  return typeof value === 'string' && DISCORD_SNOWFLAKE_REGEX.test(value.trim());
}

export function sanitizeServerText(input: unknown, maxLen = 256): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeServerUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.replace(CONTROL_CHARS_REGEX, '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isProd = process.env.VERCEL_ENV === 'production';
    if (parsed.protocol === 'https:') return parsed.toString();
    if (!isProd && parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function sanitizeServerHexColor(
  input: unknown,
  fallback = '#8b5cf6',
): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}
