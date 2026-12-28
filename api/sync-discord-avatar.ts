import {
  applyStrictCorsAndMethod,
  enforceRateLimit,
  getHeaderValue,
  isValidDiscordId,
  isValidUuid,
  parseValidatedJsonBody,
  type VercelRequestLike,
  type VercelResponseLike,
} from './_security.ts';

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
  | 'invalid_input'
  | 'forbidden'
  | 'rate_limited'
  | 'server_error';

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

const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const FORCE_COOLDOWN_MS = 5 * 1000;

function normalizeNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 128) return null;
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

function parsePostgrestCode(rawText: string): {
  code: string | null;
  message: string;
} {
  if (!rawText) return {code: null, message: ''};
  try {
    const parsed = JSON.parse(rawText) as {
      code?: unknown;
      message?: unknown;
    };
    return {
      code: typeof parsed.code === 'string' ? parsed.code : null,
      message: typeof parsed.message === 'string' ? parsed.message : '',
    };
  } catch {
    return {code: null, message: ''};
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
  pgMessage: string;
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
    const parsed = parsePostgrestCode(rawText);
    return {
      ok: false,
      status: response.status,
      data: null,
      pgCode: parsed.code,
      pgMessage: parsed.message,
    };
  }

  const text = await response.text().catch(() => '');
  if (!text) {
    return {ok: true, status: response.status, data: null, pgCode: null, pgMessage: ''};
  }
  try {
    return {
      ok: true,
      status: response.status,
      data: JSON.parse(text) as T,
      pgCode: null,
      pgMessage: '',
    };
  } catch {
    return {ok: true, status: response.status, data: null, pgCode: null, pgMessage: ''};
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
  if (!token || token.length > 8192 || !apiKey) return null;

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

function buildSupabaseErrorResult(res: {
  status: number;
  pgCode: string | null;
}): SyncDiscordAvatarResult {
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
      error: `Database access error (status ${res.status}${res.pgCode ? ` / ${res.pgCode}` : ''}).`,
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
        code: 'invalid_input',
        reason: 'invalid_input',
        error: 'Either profile_id, user_id, or discord_id is required.',
      },
    };
  }

  if (requestedProfileId && !isValidUuid(requestedProfileId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'invalid_input',
        reason: 'invalid_input',
        error: 'Invalid profile_id format.',
      },
    };
  }

  if (requestedUserId && !/^[a-zA-Z0-9_-]{6,128}$/.test(requestedUserId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'invalid_input',
        reason: 'invalid_input',
        error: 'Invalid user_id format.',
      },
    };
  }

  if (requestedDiscordId && !isValidDiscordId(requestedDiscordId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        code: 'invalid_input',
        reason: 'invalid_input',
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
        error: `Missing server configuration (${env.missing.join(', ')}).`,
      },
    };
  }

  const supabaseConfig = {
    supabaseUrl: env.supabaseUrl,
    serviceKey: env.serviceKey,
  };

  // 1. Lookup target row in `profiles`
  let profileRow: SupabaseProfileRow | null = null;

  if (requestedProfileId) {
    const profileRes = await supabaseRestFetch<SupabaseProfileRow[]>(
      supabaseConfig,
      `profiles?select=id,discord_id,firebase_uid&id=eq.${encodeURIComponent(requestedProfileId)}&limit=1`,
    );
    if (!profileRes.ok) {
      return buildSupabaseErrorResult(profileRes);
    }
    profileRow = profileRes.data?.[0] ?? null;
  }

  if (!profileRow && requestedUserId) {
    if (isValidUuid(requestedUserId)) {
      const profileByIdRes = await supabaseRestFetch<SupabaseProfileRow[]>(
        supabaseConfig,
        `profiles?select=id,discord_id,firebase_uid&id=eq.${encodeURIComponent(requestedUserId)}&limit=1`,
      );
      if (!profileByIdRes.ok) {
        return buildSupabaseErrorResult(profileByIdRes);
      }
      profileRow = profileByIdRes.data?.[0] ?? null;
    }

    if (!profileRow) {
      const profileByUidRes = await supabaseRestFetch<SupabaseProfileRow[]>(
        supabaseConfig,
        `profiles?select=id,discord_id,firebase_uid&firebase_uid=eq.${encodeURIComponent(requestedUserId)}&limit=1`,
      );
      if (
        !profileByUidRes.ok &&
        !isMissingColumnError(
          profileByUidRes.status,
          profileByUidRes.pgCode,
          profileByUidRes.pgMessage,
        )
      ) {
        return buildSupabaseErrorResult(profileByUidRes);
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
      return buildSupabaseErrorResult(profileByDiscordRes);
    }
    profileRow = profileByDiscordRes.data?.[0] ?? null;
  }

  // 2. Lookup `user_customizations` row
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
      return buildSupabaseErrorResult(customRes);
    }
    if (customRes.data?.[0]) {
      existingRow = customRes.data[0];
      matchedByColumn = 'profile_id';
      matchedKeyValue = candidateProfileId;
    }
  }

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
        byUserIdRes.pgMessage,
      )
    ) {
      return buildSupabaseErrorResult(byUserIdRes);
    }
  }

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
        error: 'No matching profile or customization row found.',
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
        code: 'forbidden',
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

  // 3. Enforce 5-minute cooldown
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
          code: isAuthOrMissing ? 'discord_401_403_404' : 'server_error',
          reason: isAuthOrMissing ? 'discord_401_403_404' : 'discord_api_error',
          discord_status: discordRes.status,
          error: isAuthOrMissing
            ? `Discord API returned status ${discordRes.status}.`
            : 'Upstream Discord lookup failed.',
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
        code: 'server_error',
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
      return buildSupabaseErrorResult(writeRes);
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
          error: 'Target customization row not found during update.',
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
        error: 'No matching profile_id or customization row found.',
      },
    };
  }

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
    return buildSupabaseErrorResult(upsertRes);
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
  if (!applyStrictCorsAndMethod(req, res, ['POST'])) {
    return;
  }

  const allowedRate = await enforceRateLimit(req, res, {
    endpointKey: 'sync-discord-avatar',
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!allowedRate) {
    return;
  }

  const bodyObj = parseValidatedJsonBody(req, res);
  if (!bodyObj) {
    return;
  }

  const authHeader = getHeaderValue(req.headers, 'authorization');

  try {
    const result = await processDiscordAvatarSync(bodyObj, authHeader);
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({
      ok: false,
      updated: false,
      code: 'server_error',
      error: 'Unexpected error syncing Discord avatar.',
    });
  }
}
