import {createHash} from 'node:crypto';

export interface SyncDiscordAvatarRequestBody {
  profile_id?: unknown;
  discord_id?: unknown;
  force?: unknown;
}

export interface SyncDiscordAvatarResult {
  status: number;
  body: {
    ok: boolean;
    updated: boolean;
    skipped?: boolean;
    reason?: string;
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
  discord_id?: string | null;
  use_discord_avatar?: boolean | null;
  discord_avatar_decoration?: boolean | null;
  avatar_url?: string | null;
  avatar_decoration_url?: string | null;
  discord_sync_hash?: string | null;
  discord_synced_at?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISCORD_SNOWFLAKE_REGEX = /^\d{17,22}$/;
const SYNC_COOLDOWN_MS = 5 * 60 * 1000;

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
  if (cleanHash.startsWith('a_')) {
    return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(cleanHash)}.webp?size=512&animated=true`;
  }
  return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(cleanHash)}.webp?size=512`;
}

function buildDiscordDecorationCdnUrl(
  asset: string | null | undefined,
): string | null {
  const cleanAsset = normalizeNonEmptyString(asset);
  if (!cleanAsset) return null;
  return `https://cdn.discordapp.com/avatar-decoration-presets/${encodeURIComponent(cleanAsset)}.png?size=512`;
}

function computeDiscordSyncHash(input: {
  discordId: string;
  avatarHash: string | null;
  decorationAsset: string | null;
  avatarUrl: string | null;
  decorationUrl: string | null;
}): string {
  const serialized = JSON.stringify({
    discordId: input.discordId,
    avatarHash: input.avatarHash,
    decorationAsset: input.decorationAsset,
    avatarUrl: input.avatarUrl,
    decorationUrl: input.decorationUrl,
  });
  return createHash('sha256').update(serialized).digest('hex');
}

function getSupabaseServerConfig(): {
  supabaseUrl: string;
  serviceRoleKey: string;
} | null {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }
  return {supabaseUrl, serviceRoleKey};
}

async function supabaseRestFetch<T>(
  config: {supabaseUrl: string; serviceRoleKey: string},
  pathAndQuery: string,
  init: {
    method?: string;
    body?: unknown;
    prefer?: string;
  } = {},
): Promise<{ok: boolean; status: number; data: T | null; errorText?: string}> {
  const headers: Record<string, string> = {
    apikey: config.serviceRoleKey,
    Authorization: `Bearer ${config.serviceRoleKey}`,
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
    const errorText = await response.text().catch(() => '');
    return {
      ok: false,
      status: response.status,
      data: null,
      errorText: errorText || response.statusText,
    };
  }

  const text = await response.text().catch(() => '');
  if (!text) {
    return {ok: true, status: response.status, data: null};
  }
  try {
    return {ok: true, status: response.status, data: JSON.parse(text) as T};
  } catch {
    return {ok: true, status: response.status, data: null};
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

export async function processDiscordAvatarSync(
  rawBody: SyncDiscordAvatarRequestBody | null | undefined,
  authorizationHeader?: string,
): Promise<SyncDiscordAvatarResult> {
  const requestedProfileId = normalizeNonEmptyString(rawBody?.profile_id);
  const requestedDiscordId = normalizeNonEmptyString(rawBody?.discord_id);
  const forceRequested = rawBody?.force === true;

  if (!requestedProfileId && !requestedDiscordId) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        error: 'Either profile_id or discord_id is required.',
      },
    };
  }

  if (requestedProfileId && !UUID_REGEX.test(requestedProfileId)) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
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
        error: 'Invalid discord_id format.',
      },
    };
  }

  const supabaseConfig = getSupabaseServerConfig();
  if (!supabaseConfig) {
    return {
      status: 503,
      body: {
        ok: false,
        updated: false,
        skipped: true,
        reason: 'server_not_configured',
        error:
          'Server Supabase credentials (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      },
    };
  }

  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  if (!botToken) {
    return {
      status: 503,
      body: {
        ok: false,
        updated: false,
        skipped: true,
        reason: 'discord_bot_token_missing',
        error: 'Server DISCORD_BOT_TOKEN is not configured.',
      },
    };
  }

  // 1. Verify profile row exists in Supabase and resolve canonical profile_id + discord_id
  const profileQuery = requestedProfileId
    ? `profiles?select=id,discord_id,firebase_uid&id=eq.${encodeURIComponent(requestedProfileId)}&limit=1`
    : `profiles?select=id,discord_id,firebase_uid&discord_id=eq.${encodeURIComponent(requestedDiscordId!)}&limit=1`;

  const profileRes = await supabaseRestFetch<SupabaseProfileRow[]>(
    supabaseConfig,
    profileQuery,
  );
  if (!profileRes.ok) {
    return {
      status: 502,
      body: {
        ok: false,
        updated: false,
        error: 'Failed to look up target profile.',
      },
    };
  }

  const profileRow = profileRes.data?.[0];
  if (!profileRow) {
    return {
      status: 404,
      body: {
        ok: false,
        updated: false,
        error: 'Target profile not found.',
      },
    };
  }

  const verifiedProfileId = normalizeNonEmptyString(profileRow.id);
  const verifiedDiscordId = normalizeNonEmptyString(profileRow.discord_id);

  if (!verifiedProfileId || !verifiedDiscordId) {
    return {
      status: 400,
      body: {
        ok: false,
        updated: false,
        skipped: true,
        reason: 'discord_not_linked',
        error: 'Target profile does not have a linked Discord ID.',
      },
    };
  }

  if (requestedDiscordId && requestedDiscordId !== verifiedDiscordId) {
    return {
      status: 403,
      body: {
        ok: false,
        updated: false,
        error: 'discord_id does not match the verified profile.',
      },
    };
  }

  // 2. Read current user_customizations state
  const customRes = await supabaseRestFetch<SupabaseCustomizationRow[]>(
    supabaseConfig,
    `user_customizations?select=profile_id,discord_id,use_discord_avatar,discord_avatar_decoration,avatar_url,avatar_decoration_url,discord_sync_hash,discord_synced_at&profile_id=eq.${encodeURIComponent(verifiedProfileId)}&limit=1`,
  );

  if (!customRes.ok) {
    return {
      status: 502,
      body: {
        ok: false,
        updated: false,
        error: customRes.errorText || 'Failed to read user_customizations.',
      },
    };
  }

  const existingRow = customRes.data?.[0] ?? null;

  const authedFirebaseUid = await verifyOptionalFirebaseToken(authorizationHeader);
  const isVerifiedOwner = Boolean(
    authedFirebaseUid &&
      profileRow.firebase_uid &&
      authedFirebaseUid === profileRow.firebase_uid,
  );

  const syncEnabled =
    existingRow?.use_discord_avatar === true ||
    existingRow?.discord_avatar_decoration === true;

  if (!syncEnabled && !isVerifiedOwner) {
    return {
      status: 403,
      body: {
        ok: false,
        updated: false,
        skipped: true,
        reason: 'sync_disabled',
        error: 'Discord avatar/decoration auto-sync is not enabled for this profile.',
      },
    };
  }

  // 3. Enforce 5-minute server-side cooldown unless verified owner passes force: true
  const lastSyncedMs = existingRow?.discord_synced_at
    ? Date.parse(existingRow.discord_synced_at)
    : Number.NaN;
  const withinCooldown =
    Number.isFinite(lastSyncedMs) &&
    Date.now() - lastSyncedMs < SYNC_COOLDOWN_MS;

  if (withinCooldown && !(forceRequested && isVerifiedOwner)) {
    return {
      status: 200,
      body: {
        ok: true,
        updated: false,
        skipped: true,
        reason: 'cooldown',
        profile_id: verifiedProfileId,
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
          Authorization: `Bot ${botToken}`,
          'User-Agent': 'ClouskeePP (https://clouskee-pp.vercel.app, 1.0)',
        },
      },
    );

    if (!discordRes.ok) {
      return {
        status: discordRes.status === 429 ? 429 : 502,
        body: {
          ok: false,
          updated: false,
          error: `Discord API returned status ${discordRes.status}.`,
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
        error: 'Failed to reach Discord API.',
      },
    };
  }

  // 5. Compute CDN URLs (null if none, strictly DB-only) and sync hash
  const avatarHash = normalizeNonEmptyString(discordUser.avatar);
  const decorationAsset = normalizeNonEmptyString(
    discordUser.avatar_decoration_data?.asset,
  );
  const nextAvatarUrl = buildDiscordAvatarCdnUrl(verifiedDiscordId, avatarHash);
  const nextDecorationUrl = buildDiscordDecorationCdnUrl(decorationAsset);

  const nextHash = computeDiscordSyncHash({
    discordId: verifiedDiscordId,
    avatarHash,
    decorationAsset,
    avatarUrl: nextAvatarUrl,
    decorationUrl: nextDecorationUrl,
  });

  const nowIso = new Date().toISOString();
  const hasChanged =
    !existingRow ||
    existingRow.discord_sync_hash !== nextHash ||
    (existingRow.avatar_url ?? null) !== nextAvatarUrl ||
    (existingRow.avatar_decoration_url ?? null) !== nextDecorationUrl;

  if (existingRow) {
    // Only write avatar/decoration/hash fields when changed; always update discord_synced_at
    const updatePayload = hasChanged
      ? {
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
      `user_customizations?profile_id=eq.${encodeURIComponent(verifiedProfileId)}`,
      {
        method: 'PATCH',
        body: updatePayload,
        prefer: 'return=representation',
      },
    );

    if (!writeRes.ok) {
      return {
        status: 502,
        body: {
          ok: false,
          updated: false,
          error: writeRes.errorText || 'Failed to update user_customizations.',
        },
      };
    }

    const updatedRow = writeRes.data?.[0];
    return {
      status: 200,
      body: {
        ok: true,
        updated: hasChanged,
        profile_id: verifiedProfileId,
        discord_id: verifiedDiscordId,
        avatar_url: updatedRow?.avatar_url ?? nextAvatarUrl,
        avatar_decoration_url:
          updatedRow?.avatar_decoration_url ?? nextDecorationUrl,
        discord_sync_hash: updatedRow?.discord_sync_hash ?? nextHash,
        discord_synced_at: updatedRow?.discord_synced_at ?? nowIso,
      },
    };
  }

  // Row did not exist yet — insert/upsert on profile_id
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
    return {
      status: 502,
      body: {
        ok: false,
        updated: false,
        error: upsertRes.errorText || 'Failed to save user_customizations.',
      },
    };
  }

  const savedRow = upsertRes.data?.[0];
  return {
    status: 200,
    body: {
      ok: true,
      updated: true,
      profile_id: verifiedProfileId,
      discord_id: verifiedDiscordId,
      avatar_url: savedRow?.avatar_url ?? nextAvatarUrl,
      avatar_decoration_url:
        savedRow?.avatar_decoration_url ?? nextDecorationUrl,
      discord_sync_hash: savedRow?.discord_sync_hash ?? nextHash,
      discord_synced_at: savedRow?.discord_synced_at ?? nowIso,
    },
  };
}
