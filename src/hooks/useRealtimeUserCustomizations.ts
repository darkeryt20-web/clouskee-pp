import {useEffect, useRef} from 'react';
import {sanitizeExternalUrl} from '../lib/domain';
import {
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

export interface UserCustomizationsRealtimePatch {
  use_discord_avatar?: boolean;
  discord_avatar_decoration?: boolean;
  avatar_url?: string | null;
  avatar_decoration_url?: string | null;
  discord_sync_hash?: string | null;
  discord_synced_at?: string | null;
}

interface UseRealtimeUserCustomizationsOptions {
  profileId: string | null | undefined;
  onUpdate: (patch: UserCustomizationsRealtimePatch) => void;
}

/**
 * Subscribes to Supabase Realtime UPDATE events on `public.user_customizations`
 * filtered by `profile_id` so synced Discord avatars and decorations appear
 * immediately without requiring a manual reload.
 */
export function useRealtimeUserCustomizations({
  profileId,
  onUpdate,
}: UseRealtimeUserCustomizationsOptions): void {
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    const client = supabase;
    if (
      !client ||
      !isSupabaseConfigured ||
      !profileId ||
      profileId.startsWith('local-')
    ) {
      return;
    }

    let disposed = false;

    const handleRowChange = (nextRow: Record<string, unknown>) => {
      if (disposed) return;
      const patch: UserCustomizationsRealtimePatch = {};

      if ('use_discord_avatar' in nextRow) {
        patch.use_discord_avatar = nextRow.use_discord_avatar === true;
      }
      if ('discord_avatar_decoration' in nextRow) {
        patch.discord_avatar_decoration =
          nextRow.discord_avatar_decoration === true;
      }
      if ('avatar_url' in nextRow) {
        patch.avatar_url =
          typeof nextRow.avatar_url === 'string' && nextRow.avatar_url.trim()
            ? sanitizeExternalUrl(nextRow.avatar_url)
            : null;
      }
      if ('avatar_decoration_url' in nextRow) {
        patch.avatar_decoration_url =
          typeof nextRow.avatar_decoration_url === 'string' &&
          nextRow.avatar_decoration_url.trim()
            ? sanitizeExternalUrl(nextRow.avatar_decoration_url)
            : null;
      }
      if ('discord_sync_hash' in nextRow) {
        patch.discord_sync_hash =
          typeof nextRow.discord_sync_hash === 'string' &&
          nextRow.discord_sync_hash.trim()
            ? nextRow.discord_sync_hash.trim()
            : null;
      }
      if ('discord_synced_at' in nextRow) {
        patch.discord_synced_at =
          typeof nextRow.discord_synced_at === 'string' &&
          nextRow.discord_synced_at.trim()
            ? nextRow.discord_synced_at.trim()
            : null;
      }

      if (Object.keys(patch).length > 0) {
        onUpdateRef.current(patch);
      }
    };

    const channel = client
      .channel(`user-customizations:${profileId}:${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_customizations',
          filter: `profile_id=eq.${profileId}`,
        },
        (payload) => {
          handleRowChange((payload.new ?? {}) as Record<string, unknown>);
        },
      )
      .subscribe();

    return () => {
      disposed = true;
      void client.removeChannel(channel);
    };
  }, [profileId]);
}
