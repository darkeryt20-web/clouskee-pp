import {useCallback, useEffect, useRef} from 'react';
import {auth} from '../lib/firebase';

export interface DiscordAvatarSyncResponse {
  ok: boolean;
  updated: boolean;
  skipped?: boolean;
  status?: number;
  code?: string;
  reason?: string;
  missing?: string[];
  discord_status?: number;
  supabase_status?: number;
  avatar_url?: string | null;
  avatar_decoration_url?: string | null;
  discord_sync_hash?: string | null;
  discord_synced_at?: string | null;
  error?: string;
}

interface UseDiscordAvatarSyncOptions {
  profileId: string | null | undefined;
  userId?: string | null | undefined;
  discordId: string | null | undefined;
  useDiscordAvatar: boolean;
  discordAvatarDecoration: boolean;
  discordSyncedAt: string | null | undefined;
  onSynced?: (result: DiscordAvatarSyncResponse) => void;
  onError?: (result: DiscordAvatarSyncResponse) => void;
  cooldownMs?: number;
}

const DEFAULT_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const SESSION_SYNC_STORAGE_PREFIX = 'clouskee_discord_avatar_sync_at:';

const inFlightByProfile = new Map<string, Promise<DiscordAvatarSyncResponse | null>>();
const sessionLastAttemptByProfile = new Map<string, number>();

function readLastAttemptMs(profileId: string): number {
  const mem = sessionLastAttemptByProfile.get(profileId);
  if (typeof mem === 'number' && Number.isFinite(mem)) {
    return mem;
  }
  if (typeof window === 'undefined') return Number.NaN;
  try {
    const raw = window.sessionStorage.getItem(
      `${SESSION_SYNC_STORAGE_PREFIX}${profileId}`,
    );
    if (!raw) return Number.NaN;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

function writeLastAttemptMs(profileId: string, timestampMs: number): void {
  sessionLastAttemptByProfile.set(profileId, timestampMs);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_SYNC_STORAGE_PREFIX}${profileId}`,
      String(timestampMs),
    );
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function formatDiscordSyncFailureMessage(
  result: DiscordAvatarSyncResponse | null | undefined,
): string {
  if (!result) {
    return 'Discord auto-sync failed (network_error). Use Sync Now or Re-Link OAuth as fallback.';
  }
  const codePart = result.code || (result.status ? `http_${result.status}` : 'sync_error');
  const statusPart =
    result.status && !codePart.includes(String(result.status))
      ? `HTTP ${result.status}`
      : '';
  const missingPart =
    Array.isArray(result.missing) && result.missing.length > 0
      ? `Missing: ${result.missing.join(', ')}`
      : '';
  const detail = result.error || missingPart || '';
  const prefix = statusPart ? `${codePart} / ${statusPart}` : codePart;
  return detail
    ? `Discord auto-sync failed (${prefix}): ${detail}`
    : `Discord auto-sync failed (${prefix}).`;
}

export async function triggerDiscordAvatarSyncRequest(params: {
  profileId: string;
  userId?: string | null;
  discordId?: string | null;
  force?: boolean;
}): Promise<DiscordAvatarSyncResponse | null> {
  const cleanProfileId = params.profileId.trim();
  if (!cleanProfileId || cleanProfileId.startsWith('local-')) {
    return null;
  }

  const existingPromise = inFlightByProfile.get(cleanProfileId);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<DiscordAvatarSyncResponse | null> => {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const currentUser = auth?.currentUser;
      if (currentUser) {
        try {
          const idToken = await currentUser.getIdToken();
          if (idToken) {
            headers.Authorization = `Bearer ${idToken}`;
          }
        } catch {
          // Proceed without Firebase token (public profile / Discord-only session)
        }
      }

      const response = await fetch('/api/sync-discord-avatar', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          profile_id: cleanProfileId,
          ...(params.userId ? {user_id: params.userId} : {}),
          ...(params.discordId ? {discord_id: params.discordId} : {}),
          ...(params.force ? {force: true} : {}),
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const rawText = await response.text().catch(() => '');
      let parsed: DiscordAvatarSyncResponse | null = null;
      if (rawText && contentType.includes('application/json')) {
        try {
          parsed = JSON.parse(rawText) as DiscordAvatarSyncResponse;
        } catch {
          parsed = null;
        }
      } else if (rawText && rawText.trim().startsWith('{')) {
        try {
          parsed = JSON.parse(rawText) as DiscordAvatarSyncResponse;
        } catch {
          parsed = null;
        }
      }

      if (!parsed) {
        return {
          ok: false,
          updated: false,
          status: response.status,
          code: `http_${response.status}`,
          error:
            response.status === 404 || contentType.includes('text/html')
              ? 'API route returned HTML/404 instead of JSON. Verify Vercel /api routing.'
              : `Unexpected server response (${response.status}).`,
        };
      }

      const normalized: DiscordAvatarSyncResponse = {
        ...parsed,
        status: response.status,
      };

      if (!response.ok || !normalized.ok) {
        return {
          ...normalized,
          ok: false,
          updated: false,
          code: normalized.code || normalized.reason || `http_${response.status}`,
        };
      }

      if (normalized.discord_synced_at) {
        const parsedSynced = Date.parse(normalized.discord_synced_at);
        if (Number.isFinite(parsedSynced)) {
          writeLastAttemptMs(cleanProfileId, parsedSynced);
        }
      }
      return normalized;
    } catch {
      return {
        ok: false,
        updated: false,
        code: 'network_error',
        error: 'Unable to reach /api/sync-discord-avatar.',
      };
    } finally {
      inFlightByProfile.delete(cleanProfileId);
    }
  })();

  inFlightByProfile.set(cleanProfileId, task);
  return task;
}

/**
 * Throttled auto-sync trigger for Dashboard & `/[username]`.
 * Checks `discord_synced_at` on mount and on window focus whenever
 * `use_discord_avatar` or `discord_avatar_decoration` is enabled, calling
 * `/api/sync-discord-avatar` at most once per cooldown/session.
 */
export function useDiscordAvatarSync({
  profileId,
  userId,
  discordId,
  useDiscordAvatar,
  discordAvatarDecoration,
  discordSyncedAt,
  onSynced,
  onError,
  cooldownMs = DEFAULT_SYNC_COOLDOWN_MS,
}: UseDiscordAvatarSyncOptions): {
  syncNow: (force?: boolean) => Promise<DiscordAvatarSyncResponse | null>;
} {
  const inFlightRef = useRef(false);
  const onSyncedRef = useRef(onSynced);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const runSync = useCallback(
    async (force = false): Promise<DiscordAvatarSyncResponse | null> => {
      if (!profileId || profileId.startsWith('local-') || !discordId) {
        return null;
      }
      if (!force && !useDiscordAvatar && !discordAvatarDecoration) {
        return null;
      }
      if (inFlightRef.current) {
        return null;
      }

      const now = Date.now();
      if (!force) {
        const dbSyncedMs = discordSyncedAt
          ? Date.parse(discordSyncedAt)
          : Number.NaN;
        const dbFresh =
          Number.isFinite(dbSyncedMs) && now - dbSyncedMs < cooldownMs;
        if (dbFresh) {
          return null;
        }

        const sessionAttemptMs = readLastAttemptMs(profileId);
        const sessionFresh =
          Number.isFinite(sessionAttemptMs) &&
          now - sessionAttemptMs < cooldownMs;
        if (sessionFresh) {
          return null;
        }
      }

      inFlightRef.current = true;
      writeLastAttemptMs(profileId, now);

      try {
        const result = await triggerDiscordAvatarSyncRequest({
          profileId,
          userId,
          discordId,
          force,
        });
        if (result?.ok) {
          onSyncedRef.current?.(result);
        } else if (result) {
          onErrorRef.current?.(result);
        }
        return result;
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      profileId,
      userId,
      discordId,
      useDiscordAvatar,
      discordAvatarDecoration,
      discordSyncedAt,
      cooldownMs,
    ],
  );

  useEffect(() => {
    if (!profileId || profileId.startsWith('local-') || !discordId) return;
    if (!useDiscordAvatar && !discordAvatarDecoration) return;

    void runSync(false);

    const handleWindowFocus = () => {
      void runSync(false);
    };

    window.addEventListener('focus', handleWindowFocus);
    return () => {
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [
    profileId,
    discordId,
    useDiscordAvatar,
    discordAvatarDecoration,
    runSync,
  ]);

  return {syncNow: runSync};
}
