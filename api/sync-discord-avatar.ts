import {createHash} from 'node:crypto';
import type {IncomingMessage, ServerResponse} from 'node:http';

export interface SyncDiscordAvatarRequestBody {
  profile_id?: unknown;
  user_id?: unknown;
  discord_id?: unknown;
  force?: unknown;
}

export type DiscordAvatarSyncErrorCode =
  | 'missing_env'
  | 'discord_401_403_404'
  | 'supabase_rls_or_schema'
  | 'row_not_found'
  | 'bad_request'
  | 'internal_error';

export interface SyncDiscordAvatarResult {
  status: number;
  body: {
    ok: boolean;
    updated: boolean;
    skipped?: boolean;
    code?: DiscordAvatarSyncErrorCode;
    reason?: string;
    missing?: string[];
    discord_status?: number;
    supabase_status?: number;
    profile_id?: string;
    discord_id?: string;
    avatar_url?: string | null;
    avatar_decoration_url?: string | null;
    discord_sync_hash?: string | null;
    discord_synced_at?: string | null;
    error?: string;
  };
}

interface DiscordUserApiResponse {
  id: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
  avatar_decoration_data?: {
    asset?: string | null;
    sku_id?: string | null;
  } | null;
}

interface SupabaseProfileRow {
  id: string;
  discord_id: string | null;
  firebase_uid: string | null;
}

interface SupabaseCustomizationRow {
  profile_id?: string | null;
  user_id?: string | null;
  discord_id?: string | null;
  use_discord_avatar?: boolean | null;
  discord_avatar_decoration?: boolean | null;
  avatar_url?: string | null;
  avatar_decoration_url?: string | null;
  discord_sync_hash?: string | null;
  discord_synced_at?: string | null;
}

interface VercelRequestLike extends IncomingMessage {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike extends ServerResponse {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISCORD_SNOWFLAKE_REGEX = /^\d{17,22}$/;
const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const FORCE_COOLDOWN_MS = 5 * 1000;

function normalizeNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'null' || lower === 'undefined') return null;
  return trimmed;
}

function buildDiscordAvatarCdnUrl(
  discordId: string,
  avatarHash: string | null | undefined,
): string | null {
  const cleanHash = normalizeNonEmptyString(avatarHash);
  if (!cleanHash) return null;
  const ext = cleanHash.startsWith('a_') ? 'gif' : 'webp';
  return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(cleanHash)}.${ext}?size=512`;
}

function buildDiscordDecorationCdnUrl(
  asset: string | null | undefined,
): string | null {
  const cleanAsset = normalizeNonEmptyString(asset);
  if (!cleanAsset) return null;
  return `https://cdn.discordapp.com/avatar-decoration-presets/${encodeURIComponent(cleanAsset)}.png?size=256&passthrough=true`;
}

function computeDiscordSyncHash(
  avatarHash: string | null,
  decorationAsset: string | null,
): string {
  return `${avatarHash ?? ''}:${decorationAsset ?? ''}`;
}

function getEnvConfig():
  | {
      ok: true;
      supabaseUrl: string;
      serviceKey: string;
      botToken: string;
    }
  | {
      ok: false;
      missing: string[];
    } {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();

  const missing: string[] = [];
  if (!supabaseUrl) missing.push('SUPABASE_URL');
  if (!serviceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!botToken) missing.push('DISCORD_BOT_TOKEN');

  if (missing.length > 0) {
    return {ok: false, missing};
  }
  return {ok: true, supabaseUrl, serviceKey, botToken};
}

function parsePostgrestError(rawText: string): {
  code: string | null;
  message: string;
} {
  if (!rawText) return {code: null, message: ''};
  try {
    const parsed = JSON.parse(rawText) as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    const code = typeof parsed.code === 'string' ? parsed.code : null;
    const msg =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.details === 'string'
          ? parsed.details
          : '';
    return {code, message: msg};
  } catch {
    return {code: null, message: rawText.slice(0, 200)};
  }
}

function isMissingColumnError(
  status: number,
  pgCode: string | null,
  pgMessage: string,
): boolean {
  if (pgCode === '42703' || pgCode === 'PGRST204') return true;
  const lower = pgMessage.toLowerCase();
  return (
    (status === 400 || status === 404) &&
    (lower.includes('column') || lower.includes('schema cache'))
  );
}

async function supabaseRestFetch<T>(
  config: {supabaseUrl: string; serviceKey: string},
  pathAndQuery: string,
  init: {
    method?: string;
    body?: unknown;
    prefer?: string;
  } = {},
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  pgCode: string | null;
  errorText: string;
}> {
  const headers: Record<string, string> = {
    apikey: config.serviceKey,
    Authorization: `Bearer ${config.serviceKey}`,
    'Content-Type': 'application/json',
  };
  if (init.prefer) {
    headers.Prefer = init.prefer;
  }

  const response = await fetch(`${config.supabaseUrl}/rest/v1/${pathAndQuery}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  if (!response.ok) {
    const rawText = await response.text().catch(() => '');
    const parsed = parsePostgrestError(rawText);
    return {
      ok: false,
      status: response.status,
      data: null,
      pgCode: parsed.code,
      errorText: parsed.message || response.statusText,
    };
  }

  const text = await response.text().catch(() => '');
  if (!text) {
    return {ok: true, status: response.status, data: null, pgCode: null, errorText: ''};
  }
  try {
    return {
      ok: true,
      status: response.status,
      data: JSON.parse(text) as T,
      pgCode: null,
      errorText: '',
    };
  } catch {
    return {ok: true, status: response.status, data: null, pgCode: null, errorText: ''};
  }
}

async function verifyOptionalFirebaseToken(
  authHeader: string | undefined,
): Promise<string | null> {
  const token = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const apiKey = (
    process.env.FIREBASE_WEB_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    ''
  ).trim();
  if (!token || !apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({idToken: token}),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {users?: Array<{localId?: string}>};
    return json.users?.[0]?.localId ?? null;
  } catch {
    return null;
  }
}

function buildSupabaseErrorResult(
  res: {status: number; pgCode: string | null; errorText: string},
  context: string,
): SyncDiscordAvatarResult {
  const isAuthOrRls =
    res.status === 401 || res.status === 403 || res.pgCode === '42501';
  return {
    status: isAuthOrRls ? res.status : 502,
    body: {
      ok: false,
      updated: false,
      code: 'supabase_rls_or_schema',
      reason: 'supabase_rls_or_schema',
      supabase_status: res.status,
      error: `${context} (Supabase ${res.status}${res.pgCode ? ` / ${res.pgCode}` : ''}${res.errorText ? `: ${res.errorText}` : ''}).`,
    },
  };
}

const CUSTOMIZATION_SELECT_BASE =
  'profile_id,discord_id,use_discord_avatar,discord_avatar_decoration,avatar_url,avatar_decoration_url,discord_sync_hash,discord_synced_at';
const CUSTOMIZATION_SELECT_WITH_USER_ID = `user_id,${CUSTOMIZATION_SELECT_BASE}`;

export async function processDiscordAvatarSync(
  rawBody: SyncDiscordAvatarRequestBody | null | undefined,
  authorizationHeader?: string,
): Promise<SyncDiscordAvatarResult> {
  const requestedProfileId = normalizeNonEmptyString(rawBody?.profile_id);
  const requestedUserId = normalizeNonEmptyString(rawBody?.user_id);
  const requestedDiscordId = normalizeNonEmptyString(rawBody?.discord_id);
  const forceRequested = rawBody?.force === true;

  if (!requestedProfileId && !requestedUserId && !requestedDiscordId) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'bad_request',
        reason: 'bad_request',
        error: 'Either profile_id, user_id, or discord_id is required.',
      },
    };
  }

  if (requestedProfileId && !UUID_REGEX.test(requestedProfileId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'bad_request',
        reason: 'bad_request',
        error: 'Invalid profile_id format.',
      },
    };
  }

  if (requestedDiscordId && !DISCORD_SNOWFLAKE_REGEX.test(requestedDiscordId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'bad_request',
        reason: 'bad_request',
        error: 'Invalid discord_id format.',
      },
    };
  }

  const env = getEnvConfig();
  if (!env.ok) {
    return {
      status: 500,
      body: {
        ok: false,
        updated: false,
        code: 'missing_env',
        reason: 'missing_env',
        missing: env.missing,
        error: `Missing server environment variable(s): ${env.missing.join(', ')}.`,
      },
    };
  }

  const supabaseConfig = {
    supabaseUrl: env.supabaseUrl,
    serviceKey: env.serviceKey,
  };

  // 1. Lookup target row in `profiles` (primary by profile_id, fallback by user_id or discord_id)
  let profileRow: SupabaseProfileRow | null = null;

  if (requestedProfileId) {
    const profileRes = await supabaseRestFetch<SupabaseProfileRow[]>(
      supabaseConfig,
      `profiles?select=id,discord_id,firebase_uid&id=eq.${encodeURIComponent(requestedProfileId)}&limit=1`,
    );
    if (!profileRes.ok) {
      return buildSupabaseErrorResult(profileRes, 'Failed to read profiles');
    }
    profileRow = profileRes.data?.[0] ?? null;
  }

  if (!profileRow && requestedUserId) {
    if (UUID_REGEX.test(requestedUserId)) {
      const profileByIdRes = await supabaseRestFetch<SupabaseProfileRow[]>(
        supabaseConfig,
        `profiles?select=id,discord_id,firebase_uid&id=eq.${encodeURIComponent(requestedUserId)}&limit=1`,
      );
      if (!profileByIdRes.ok) {
        return buildSupabaseErrorResult(profileByIdRes, 'Failed to read profiles');
      }
      profileRow = profileByIdRes.data?.[0] ?? null;
    }

    if (!profileRow) {
      const profileByUidRes = await supabaseRestFetch<SupabaseProfileRow[]>(
        supabaseConfig,
        `profiles?select=id,discord_id,firebase_uid&firebase_uid=eq.${encodeURIComponent(requestedUserId)}&limit=1`,
      );
      if (!profileByUidRes.ok && !isMissingColumnError(profileByUidRes.status, profileByUidRes.pgCode, profileByUidRes.errorText)) {
        return buildSupabaseErrorResult(profileByUidRes, 'Failed to read profiles');
      }
      profileRow = profileByUidRes.data?.[0] ?? null;
    }
  }

  if (!profileRow && requestedDiscordId) {
    const profileByDiscordRes = await supabaseRestFetch<SupabaseProfileRow[]>(
      supabaseConfig,
      `profiles?select=id,discord_id,firebase_uid&discord_id=eq.${encodeURIComponent(requestedDiscordId)}&limit=1`,
    );
    if (!profileByDiscordRes.ok) {
      return buildSupabaseErrorResult(profileByDiscordRes, 'Failed to read profiles');
    }
    profileRow = profileByDiscordRes.data?.[0] ?? null;
  }

  // 2. Lookup `user_customizations` row (primary by profile_id, fallback by user_id)
  let existingRow: SupabaseCustomizationRow | null = null;
  let matchedByColumn: 'profile_id' | 'user_id' | null = null;
  let matchedKeyValue: string | null = null;

  const candidateProfileId = profileRow?.id ?? requestedProfileId;
  if (candidateProfileId) {
    const customRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
      supabaseConfig,
      `user_customizations?select=${CUSTOMIZATION_SELECT_BASE}&profile_id=eq.${encodeURIComponent(candidateProfileId)}&limit=1`,
    );
    if (!customRes.ok) {
      return buildSupabaseErrorResult(
        customRes,
        'Failed to query user_customizations',
      );
    }
    if (customRes.data?.[0]) {
      existingRow = customRes.data[0];
      matchedByColumn = 'profile_id';
      matchedKeyValue = candidateProfileId;
    }
  }

  // Fallback lookup by `user_id` if `profile_id` did not match a row
  const fallbackUserId = requestedUserId ?? requestedProfileId;
  if (!existingRow && fallbackUserId) {
    const byUserIdRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
      supabaseConfig,
      `user_customizations?select=${CUSTOMIZATION_SELECT_WITH_USER_ID}&user_id=eq.${encodeURIComponent(fallbackUserId)}&limit=1`,
    );
    if (byUserIdRes.ok) {
      if (byUserIdRes.data?.[0]) {
        existingRow = byUserIdRes.data[0];
        matchedByColumn = 'user_id';
        matchedKeyValue = fallbackUserId;
      }
    } else if (
      !isMissingColumnError(
        byUserIdRes.status,
        byUserIdRes.pgCode,
        byUserIdRes.errorText,
      )
    ) {
      return buildSupabaseErrorResult(
        byUserIdRes,
        'Failed to query user_customizations by user_id',
      );
    }
  }

  // Also fallback lookup by `discord_id` on `user_customizations` if still no row
  if (!existingRow && requestedDiscordId) {
    const byDiscordCustomRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
      supabaseConfig,
      `user_customizations?select=${CUSTOMIZATION_SELECT_BASE}&discord_id=eq.${encodeURIComponent(requestedDiscordId)}&limit=1`,
    );
    if (byDiscordCustomRes.ok && byDiscordCustomRes.data?.[0]?.profile_id) {
      existingRow = byDiscordCustomRes.data[0];
      matchedByColumn = 'profile_id';
      matchedKeyValue = byDiscordCustomRes.data[0].profile_id;
    }
  }

  if (!profileRow && !existingRow) {
    return {
      status: 404,
      body: {
        ok: false,
        updated: false,
        code: 'row_not_found',
        reason: 'row_not_found',
        error: 'No matching profile or user_customizations row found.',
      },
    };
  }

  const verifiedProfileId =
    normalizeNonEmptyString(existingRow?.profile_id) ??
    normalizeNonEmptyString(profileRow?.id) ??
    requestedProfileId;
  const verifiedDiscordId =
    normalizeNonEmptyString(profileRow?.discord_id) ??
    normalizeNonEmptyString(existingRow?.discord_id) ??
    requestedDiscordId;

  if (!verifiedDiscordId) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'row_not_found',
        reason: 'discord_not_linked',
        error: 'Target profile does not have a linked Discord ID.',
      },
    };
  }

  if (
    requestedDiscordId &&
    profileRow?.discord_id &&
    requestedDiscordId !== profileRow.discord_id
  ) {
    return {
      status: 403,
      body: {
        ok: false,
        updated: false,
        code: 'bad_request',
        reason: 'discord_id_mismatch',
        error: 'discord_id does not match the stored profile.',
      },
    };
  }

  const authedFirebaseUid = await verifyOptionalFirebaseToken(authorizationHeader);
  const isVerifiedOwner = Boolean(
    authedFirebaseUid &&
      profileRow?.firebase_uid &&
      authedFirebaseUid === profileRow.firebase_uid,
  );

  // 3. Enforce cooldown (5 minutes for automatic syncs; short burst guard on forced clicks)
  const lastSyncedMs = existingRow?.discord_synced_at
    ? Date.parse(existingRow.discord_synced_at)
    : Number.NaN;
  const elapsedSinceSync = Number.isFinite(lastSyncedMs)
    ? Date.now() - lastSyncedMs
    : Number.POSITIVE_INFINITY;

  const shouldSkipCooldown = forceRequested
    ? isVerifiedOwner
      ? false
      : elapsedSinceSync < FORCE_COOLDOWN_MS
    : elapsedSinceSync < SYNC_COOLDOWN_MS;

  if (shouldSkipCooldown) {
    return {
      status: 200,
      body: {
        ok: true,
        updated: false,
        skipped: true,
        reason: 'cooldown',
        profile_id: verifiedProfileId ?? undefined,
        discord_id: verifiedDiscordId,
        avatar_url: existingRow?.avatar_url ?? null,
        avatar_decoration_url: existingRow?.avatar_decoration_url ?? null,
        discord_sync_hash: existingRow?.discord_sync_hash ?? null,
        discord_synced_at: existingRow?.discord_synced_at ?? null,
      },
    };
  }

  // 4. Fetch latest Discord user data using server-side bot token
  let discordUser: DiscordUserApiResponse;
  try {
    const discordRes = await fetch(
      `https://discord.com/api/v10/users/${encodeURIComponent(verifiedDiscordId)}`,
      {
        headers: {
          Authorization: `Bot ${env.botToken}`,
          'User-Agent': 'ClouskeePP (https://clouskee-pp.vercel.app, 1.0)',
        },
      },
    );

    if (!discordRes.ok) {
      const isAuthOrMissing =
        discordRes.status === 401 ||
        discordRes.status === 403 ||
        discordRes.status === 404;
      return {
        status: isAuthOrMissing
          ? discordRes.status
          : discordRes.status === 429
            ? 429
            : 502,
        body: {
          ok: false,
          updated: false,
          code: isAuthOrMissing ? 'discord_401_403_404' : 'internal_error',
          reason: isAuthOrMissing ? 'discord_401_403_404' : 'discord_api_error',
          discord_status: discordRes.status,
          error: isAuthOrMissing
            ? `Discord API returned ${discordRes.status} (discord_401_403_404). Verify DISCORD_BOT_TOKEN and discord_id.`
            : `Discord API returned status ${discordRes.status}.`,
        },
      };
    }

    discordUser = (await discordRes.json()) as DiscordUserApiResponse;
  } catch {
    return {
      status: 502,
      body: {
        ok: false,
        updated: false,
        code: 'internal_error',
        reason: 'discord_network_error',
        error: 'Failed to reach Discord API.',
      },
    };
  }

  // 5. Compute CDN URLs (strict DB-only: null if absent) & `${avatar}:${asset}` sync hash
  const avatarHash = normalizeNonEmptyString(discordUser.avatar);
  const decorationAsset = normalizeNonEmptyString(
    discordUser.avatar_decoration_data?.asset,
  );
  const nextAvatarUrl = buildDiscordAvatarCdnUrl(verifiedDiscordId, avatarHash);
  const nextDecorationUrl = buildDiscordDecorationCdnUrl(decorationAsset);
  const nextHash = computeDiscordSyncHash(avatarHash, decorationAsset);
  const hashDigest = createHash('sha256').update(nextHash).digest('hex');
  void hashDigest;

  const nowIso = new Date().toISOString();
  const hasChanged =
    !existingRow ||
    existingRow.discord_sync_hash !== nextHash ||
    (existingRow.avatar_url ?? null) !== nextAvatarUrl ||
    (existingRow.avatar_decoration_url ?? null) !== nextDecorationUrl;

  if (existingRow && matchedByColumn && matchedKeyValue) {
    const updatePayload = hasChanged
      ? {
          discord_id: verifiedDiscordId,
          avatar_url: nextAvatarUrl,
          avatar_decoration_url: nextDecorationUrl,
          discord_sync_hash: nextHash,
          discord_synced_at: nowIso,
        }
      : {
          discord_synced_at: nowIso,
        };

    const writeRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
      supabaseConfig,
      `user_customizations?${matchedByColumn}=eq.${encodeURIComponent(matchedKeyValue)}`,
      {
        method: 'PATCH',
        body: updatePayload,
        prefer: 'return=representation',
      },
    );

    if (!writeRes.ok) {
      return buildSupabaseErrorResult(
        writeRes,
        'Failed to update user_customizations',
      );
    }

    const updatedRow = writeRes.data?.[0];
    if (!updatedRow) {
      return {
        status: 404,
        body: {
          ok: false,
          updated: false,
          code: 'row_not_found',
          reason: 'row_not_found',
          error: 'Target user_customizations row not found during update.',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        updated: hasChanged,
        profile_id: updatedRow.profile_id ?? verifiedProfileId ?? undefined,
        discord_id: verifiedDiscordId,
        avatar_url: updatedRow.avatar_url ?? nextAvatarUrl,
        avatar_decoration_url:
          updatedRow.avatar_decoration_url ?? nextDecorationUrl,
        discord_sync_hash: updatedRow.discord_sync_hash ?? nextHash,
        discord_synced_at: updatedRow.discord_synced_at ?? nowIso,
      },
    };
  }

  if (!verifiedProfileId) {
    return {
      status: 404,
      body: {
        ok: false,
        updated: false,
        code: 'row_not_found',
        reason: 'row_not_found',
        error: 'No matching profile_id or user_customizations row found.',
      },
    };
  }

  // Profile exists in `profiles` but has no `user_customizations` row yet -> upsert on profile_id
  const upsertRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
    supabaseConfig,
    'user_customizations?on_conflict=profile_id',
    {
      method: 'POST',
      body: {
        profile_id: verifiedProfileId,
        discord_id: verifiedDiscordId,
        avatar_url: nextAvatarUrl,
        avatar_decoration_url: nextDecorationUrl,
        discord_sync_hash: nextHash,
        discord_synced_at: nowIso,
      },
      prefer: 'resolution=merge-duplicates,return=representation',
    },
  );

  if (!upsertRes.ok) {
    return buildSupabaseErrorResult(
      upsertRes,
      'Failed to upsert user_customizations',
    );
  }

  const savedRow = upsertRes.data?.[0];
  return {
    status: 200,
    body: {
      ok: true,
      updated: true,
      profile_id: savedRow?.profile_id ?? verifiedProfileId,
      discord_id: verifiedDiscordId,
      avatar_url: savedRow?.avatar_url ?? nextAvatarUrl,
      avatar_decoration_url:
        savedRow?.avatar_decoration_url ?? nextDecorationUrl,
      discord_sync_hash: savedRow?.discord_sync_hash ?? nextHash,
      discord_synced_at: savedRow?.discord_synced_at ?? nowIso,
    },
  };
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      ok: false,
      updated: false,
      code: 'bad_request',
      error: 'Method not allowed',
    });
    return;
  }

  let bodyObj: Record<string, unknown> = {};
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    bodyObj = req.body as Record<string, unknown>;
  } else if (typeof req.body === 'string' && req.body.trim()) {
    try {
      bodyObj = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({
        ok: false,
        updated: false,
        code: 'bad_request',
        error: 'Invalid JSON body.',
      });
      return;
    }
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

  try {
    const result = await processDiscordAvatarSync(bodyObj, authHeader);
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({
      ok: false,
      updated: false,
      code: 'internal_error',
      error: 'Unexpected error syncing Discord avatar.',
    });
  }
}
