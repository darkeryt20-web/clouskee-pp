import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {sanitizeExternalUrl} from './domain';
import {sanitizeHexColor, sanitizeText} from '../utils/security';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

export type SocialPresetKey =
  | 'github'
  | 'youtube'
  | 'discord'
  | 'x'
  | 'instagram'
  | 'tiktok'
  | 'twitch'
  | 'spotify'
  | 'steam'
  | 'linkedin'
  | 'globe'
  | 'custom';

export interface ProfileLinkItem {
  label: string;
  url: string;
  preset?: SocialPresetKey;
  customIconUrl?: string;
}

export type MusicCardPosition =
  | 'profile_card_on'
  | 'profile_card_bottom'
  | 'page_top_left'
  | 'page_top_right'
  | 'page_bottom_left'
  | 'page_bottom_right';

export type CustomCursorStyle =
  | 'dot_ring'
  | 'glow_orb'
  | 'crosshair'
  | 'custom_image';

export type PageTitleMode = 'username' | 'global_name';

export type GlobalNameEffect =
  | 'none'
  | 'gradient_shimmer'
  | 'neon_pulse'
  | 'typewriter_cursor'
  | 'floating_letter';

export interface CustomRoleBadge {
  name: string;
  color: string;
}

export interface DiscordActivityAssets {
  large_image?: string | null;
  large_text?: string | null;
  small_image?: string | null;
  small_text?: string | null;
}

export interface DiscordActivityTimestamps {
  start?: number | string | null;
  end?: number | string | null;
}

export interface DiscordActivityData {
  active?: boolean | null;
  name?: string | null;
  type?: number | string | null;
  details?: string | null;
  state?: string | null;
  application_id?: string | null;
  url?: string | null;
  emoji?:
    | {name?: string | null; id?: string | null; animated?: boolean | null}
    | string
    | null;
  assets?: DiscordActivityAssets | null;
  timestamps?: DiscordActivityTimestamps | null;
  updated_at?: string | null;
}

export const DISCORD_ACTIVITY_Z_MIN = 4000;
export const DISCORD_ACTIVITY_Z_MAX = 5000;
export const DISCORD_ACTIVITY_Z_DEFAULT = 4500;

export function clampDiscordActivityZIndex(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return DISCORD_ACTIVITY_Z_DEFAULT;
  return Math.min(
    DISCORD_ACTIVITY_Z_MAX,
    Math.max(DISCORD_ACTIVITY_Z_MIN, Math.round(numeric)),
  );
}

export function normalizeDiscordActivityPosition(
  pos: string | null | undefined,
): MusicCardPosition {
  if (pos === 'profile_top' || pos === 'profile_card_on') {
    return 'profile_card_on';
  }
  if (pos === 'profile_bottom' || pos === 'profile_card_bottom') {
    return 'profile_card_bottom';
  }
  if (
    pos === 'page_top_left' ||
    pos === 'page_top_right' ||
    pos === 'page_bottom_left' ||
    pos === 'page_bottom_right'
  ) {
    return pos;
  }
  return 'profile_card_bottom';
}

export const ENTRY_GIF_FADE_IN_MIN_MS = 0;
export const ENTRY_GIF_FADE_IN_MAX_MS = 3000;
export const ENTRY_GIF_FADE_IN_DEFAULT_MS = 400;
export const ENTRY_GIF_FADE_MIN_MS = 200;
export const ENTRY_GIF_FADE_MAX_MS = 3000;
export const ENTRY_GIF_FADE_DEFAULT_MS = 900;
export const ENTRY_GIF_DURATION_MIN_MS = 300;
export const ENTRY_GIF_DURATION_MAX_MS = 10000;
export const ENTRY_GIF_DURATION_DEFAULT_MS = 1800;
export const ENTRY_GIF_OPACITY_MIN = 0;
export const ENTRY_GIF_OPACITY_MAX = 100;
export const ENTRY_GIF_OPACITY_DEFAULT = 100;
export const ENTRY_GIF_CHROMA_TOLERANCE_MIN = 20;
export const ENTRY_GIF_CHROMA_TOLERANCE_MAX = 120;
export const ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT = 60;

export type CursorEffectType = 'none' | 'lightning' | 'snow';

export const DEFAULT_CURSOR_EFFECT: CursorEffectType = 'none';

export const SNOW_TRAIL_LENGTH_MIN = 40;
export const SNOW_TRAIL_LENGTH_MAX = 300;
export const SNOW_TRAIL_LENGTH_DEFAULT = 120;
export const SNOW_FLAKE_SIZE_MIN = 2;
export const SNOW_FLAKE_SIZE_MAX = 14;
export const SNOW_FLAKE_SIZE_DEFAULT = 6;
export const SNOW_BURST_COUNT_MIN = 6;
export const SNOW_BURST_COUNT_MAX = 40;
export const SNOW_BURST_COUNT_DEFAULT = 18;

export function sanitizeCursorEffect(value: unknown): CursorEffectType {
  if (value === 'lightning' || value === 'snow') {
    return value;
  }
  return 'none';
}

export interface EntryGifCustomization {
  entry_gif_enabled: boolean;
  entry_gif_url: string | null;
  entry_gif_fade_in_ms: number;
  entry_gif_fade_ms: number;
  entry_gif_duration_ms: number;
  entry_gif_opacity: number;
  entry_gif_remove_green: boolean;
  entry_gif_chroma_tolerance: number;
  entry_music_start_with_splash: boolean;
  cursor_effect: CursorEffectType;
  snow_trail_length: number;
  snow_flake_size: number;
  snow_burst_count: number;
  use_discord_avatar: boolean;
  discord_avatar_decoration: boolean;
  avatar_url: string | null;
  avatar_decoration_url: string | null;
  discord_sync_hash: string | null;
  discord_synced_at: string | null;
}

export const DEFAULT_ENTRY_GIF_CUSTOMIZATION: EntryGifCustomization = {
  entry_gif_enabled: false,
  entry_gif_url: null,
  entry_gif_fade_in_ms: ENTRY_GIF_FADE_IN_DEFAULT_MS,
  entry_gif_fade_ms: ENTRY_GIF_FADE_DEFAULT_MS,
  entry_gif_duration_ms: ENTRY_GIF_DURATION_DEFAULT_MS,
  entry_gif_opacity: ENTRY_GIF_OPACITY_DEFAULT,
  entry_gif_remove_green: false,
  entry_gif_chroma_tolerance: ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT,
  entry_music_start_with_splash: false,
  cursor_effect: DEFAULT_CURSOR_EFFECT,
  snow_trail_length: SNOW_TRAIL_LENGTH_DEFAULT,
  snow_flake_size: SNOW_FLAKE_SIZE_DEFAULT,
  snow_burst_count: SNOW_BURST_COUNT_DEFAULT,
  use_discord_avatar: false,
  discord_avatar_decoration: false,
  avatar_url: null,
  avatar_decoration_url: null,
  discord_sync_hash: null,
  discord_synced_at: null,
};

function coerceFiniteEntryNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  let numeric: number;
  if (typeof value === 'number') {
    numeric = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    numeric = trimmed === '' ? Number.NaN : Number(trimmed);
  } else {
    numeric = Number.NaN;
  }

  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  const clamped = Math.min(max, Math.max(min, Math.round(numeric)));
  return Number.isFinite(clamped) ? clamped : fallback;
}

export function clampEntryGifFadeInMs(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    ENTRY_GIF_FADE_IN_DEFAULT_MS,
    ENTRY_GIF_FADE_IN_MIN_MS,
    ENTRY_GIF_FADE_IN_MAX_MS,
  );
}

export function clampEntryGifFadeMs(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    ENTRY_GIF_FADE_DEFAULT_MS,
    ENTRY_GIF_FADE_MIN_MS,
    ENTRY_GIF_FADE_MAX_MS,
  );
}

export function clampEntryGifDurationMs(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    ENTRY_GIF_DURATION_DEFAULT_MS,
    ENTRY_GIF_DURATION_MIN_MS,
    ENTRY_GIF_DURATION_MAX_MS,
  );
}

export function clampEntryGifOpacity(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    ENTRY_GIF_OPACITY_DEFAULT,
    ENTRY_GIF_OPACITY_MIN,
    ENTRY_GIF_OPACITY_MAX,
  );
}

export function clampEntryGifChromaTolerance(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT,
    ENTRY_GIF_CHROMA_TOLERANCE_MIN,
    ENTRY_GIF_CHROMA_TOLERANCE_MAX,
  );
}

export function clampSnowTrailLength(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    SNOW_TRAIL_LENGTH_DEFAULT,
    SNOW_TRAIL_LENGTH_MIN,
    SNOW_TRAIL_LENGTH_MAX,
  );
}

export function clampSnowFlakeSize(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    SNOW_FLAKE_SIZE_DEFAULT,
    SNOW_FLAKE_SIZE_MIN,
    SNOW_FLAKE_SIZE_MAX,
  );
}

export function clampSnowBurstCount(value: unknown): number {
  return coerceFiniteEntryNumber(
    value,
    SNOW_BURST_COUNT_DEFAULT,
    SNOW_BURST_COUNT_MIN,
    SNOW_BURST_COUNT_MAX,
  );
}

export function sanitizeEntryGifCustomization(
  input: Partial<EntryGifCustomization> | null | undefined,
): EntryGifCustomization {
  let safeUrl: string | null = null;
  const rawUrl = input?.entry_gif_url;
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    const checked = sanitizeExternalUrl(rawUrl);
    if (!checked) {
      throw new Error(
        'Entry GIF URL must start with https:// or http://.',
      );
    }
    safeUrl = checked;
  }

  return {
    entry_gif_enabled: Boolean(input?.entry_gif_enabled),
    entry_gif_url: safeUrl,
    entry_gif_fade_in_ms: clampEntryGifFadeInMs(input?.entry_gif_fade_in_ms),
    entry_gif_fade_ms: clampEntryGifFadeMs(input?.entry_gif_fade_ms),
    entry_gif_duration_ms: clampEntryGifDurationMs(input?.entry_gif_duration_ms),
    entry_gif_opacity: clampEntryGifOpacity(input?.entry_gif_opacity),
    entry_gif_remove_green: Boolean(input?.entry_gif_remove_green),
    entry_gif_chroma_tolerance: clampEntryGifChromaTolerance(
      input?.entry_gif_chroma_tolerance,
    ),
    entry_music_start_with_splash: Boolean(
      input?.entry_music_start_with_splash,
    ),
    cursor_effect: sanitizeCursorEffect(input?.cursor_effect),
    snow_trail_length: clampSnowTrailLength(input?.snow_trail_length),
    snow_flake_size: clampSnowFlakeSize(input?.snow_flake_size),
    snow_burst_count: clampSnowBurstCount(input?.snow_burst_count),
    use_discord_avatar: Boolean(input?.use_discord_avatar),
    discord_avatar_decoration: Boolean(input?.discord_avatar_decoration),
    avatar_url:
      typeof input?.avatar_url === 'string' && input.avatar_url.trim()
        ? sanitizeExternalUrl(input.avatar_url)
        : null,
    avatar_decoration_url:
      typeof input?.avatar_decoration_url === 'string' &&
      input.avatar_decoration_url.trim()
        ? sanitizeExternalUrl(input.avatar_decoration_url)
        : null,
    discord_sync_hash:
      typeof input?.discord_sync_hash === 'string' &&
      input.discord_sync_hash.trim()
        ? input.discord_sync_hash.trim()
        : null,
    discord_synced_at:
      typeof input?.discord_synced_at === 'string' &&
      input.discord_synced_at.trim()
        ? input.discord_synced_at.trim()
        : null,
  };
}

export interface ProfileRecord {
  id: string;
  firebase_uid: string | null;
  email: string | null;
  username: string;
  global_name: string | null;
  global_name_typewriter: boolean | null;
  global_name_texts: string[] | null;
  global_name_effect: GlobalNameEffect | null;
  global_name_color: string | null;
  global_name_glow: boolean | null;
  page_title_mode: PageTitleMode | null;
  page_title_typewriter: boolean | null;
  page_title_texts: string[] | null;
  custom_cursor_enabled: boolean | null;
  custom_cursor_style: CustomCursorStyle | null;
  custom_cursor_url: string | null;
  lightning_cursor_enabled: boolean | null;
  lightning_cursor_color: string | null;
  lightning_trail_length: number | null;
  cursor_effect?: CursorEffectType | null;
  snow_trail_length?: number | null;
  snow_flake_size?: number | null;
  snow_burst_count?: number | null;
  avatar_url: string | null;
  avatar_decoration_url: string | null;
  discord_id: string | null;
  discord_username: string | null;
  discord_global_name: string | null;
  discord_avatar: string | null;
  discord_avatar_decoration: string | null;
  use_discord_avatar?: boolean | null;
  discord_avatar_decoration_enabled?: boolean | null;
  discord_sync_hash?: string | null;
  discord_synced_at?: string | null;
  synced_discord_avatar_url?: string | null;
  synced_discord_decoration_url?: string | null;
  discord_activity?: DiscordActivityData | string | null;
  discord_activity_enabled?: boolean | null;
  discord_activity_position?: MusicCardPosition | null;
  discord_activity_z_index?: number | null;
  bio: string | null;
  typewriter_enabled: boolean | null;
  typewriter_texts: string[] | null;
  click_to_enter_enabled: boolean | null;
  click_to_enter_text: string | null;
  entry_gif_enabled?: boolean | null;
  entry_gif_url?: string | null;
  entry_gif_fade_in_ms?: number | null;
  entry_gif_fade_ms?: number | null;
  entry_gif_duration_ms?: number | null;
  entry_gif_opacity?: number | null;
  entry_gif_remove_green?: boolean | null;
  entry_gif_chroma_tolerance?: number | null;
  entry_music_start_with_splash?: boolean | null;
  show_profile_link: boolean | null;
  show_views_count: boolean | null;
  bg_type: 'none' | 'image' | 'video' | null;
  bg_url: string | null;
  bg_public_id?: string | null;
  bg_opacity: number | null;
  bg_blur: number | null;
  card_opacity: number | null;
  card_blur: number | null;
  accent_color: string | null;
  theme_color: string | null;
  font_family: string | null;
  badges: string[] | null;
  links: ProfileLinkItem[] | null;
  music_card_enabled: boolean | null;
  music_title: string | null;
  music_artist: string | null;
  music_url: string | null;
  music_cover: string | null;
  music_autoplay: boolean | null;
  music_position: MusicCardPosition | null;
  music_style: number | null;
  music_show_cover: boolean | null;
  music_show_progress: boolean | null;
  music_show_countdown: boolean | null;
  music_show_controls: boolean | null;
  music_show_title: boolean | null;
  music_show_artist: boolean | null;
  views: number;
  monthly_views: number;
  plan: string | null;
  is_premium?: boolean | null;
  is_admin?: boolean | null;
  custom_roles?: (string | CustomRoleBadge)[] | null;
  created_at?: string;
}

export function hasPremiumAccess(
  profile:
    | (Pick<ProfileRecord, 'plan' | 'is_admin'> & {
        is_premium?: boolean | null;
        custom_roles?: (string | CustomRoleBadge)[] | null;
        badges?: string[] | null;
      })
    | null
    | undefined,
  verifiedIsAdmin = false,
): boolean {
  if (!profile) return false;
  const planLower =
    typeof profile.plan === 'string' ? profile.plan.trim().toLowerCase() : '';
  const hasPremiereRole = Array.isArray(profile.custom_roles)
    ? profile.custom_roles.some((role) => {
        const name = (typeof role === 'string' ? role : role?.name ?? '')
          .trim()
          .toLowerCase();
        return name === 'premiere' || name === 'premium';
      })
    : false;
  const hasPremiereBadge = Array.isArray(profile.badges)
    ? profile.badges.some((badge) => {
        const lower = String(badge ?? '').toLowerCase();
        return lower.includes('premiere') || lower.includes('premium');
      })
    : false;

  return (
    planLower === 'premium' ||
    planLower === 'premiere' ||
    profile.is_premium === true ||
    profile.is_admin === true ||
    verifiedIsAdmin === true ||
    hasPremiereRole ||
    hasPremiereBadge
  );
}

export interface SessionIdentity {
  firebaseUid?: string | null;
  discordId?: string | null;
}

const PROTECTED_PROFILE_KEYS = new Set<string>([
  'id',
  'is_admin',
  'is_premium',
  'plan',
  'custom_roles',
  'views',
  'monthly_views',
  'created_at',
  'firebase_uid',
  'discord_id',
  'discord_activity',
  // Entry GIF & cursor_effect settings live exclusively in `user_customizations`, never `profiles`
  'entry_gif_enabled',
  'entry_gif_url',
  'entry_gif_fade_in_ms',
  'entry_gif_fade_ms',
  'entry_gif_duration_ms',
  'entry_gif_opacity',
  'entry_gif_remove_green',
  'entry_gif_chroma_tolerance',
  'entry_music_start_with_splash',
  'cursor_effect',
  'snow_trail_length',
  'snow_flake_size',
  'snow_burst_count',
  'use_discord_avatar',
  'discord_avatar_decoration_enabled',
  'discord_sync_hash',
  'discord_synced_at',
  'synced_discord_avatar_url',
  'synced_discord_decoration_url',
]);

const URL_PROFILE_KEYS = [
  'avatar_url',
  'avatar_decoration_url',
  'bg_url',
  'music_url',
  'music_cover',
  'custom_cursor_url',
] as const;

export function sanitizeUserProfilePayload(
  updates: Partial<ProfileRecord>,
): Partial<ProfileRecord> {
  const safe: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(updates)) {
    if (PROTECTED_PROFILE_KEYS.has(key)) continue;
    safe[key] = value;
  }

  for (const urlKey of URL_PROFILE_KEYS) {
    if (urlKey in safe) {
      const raw = safe[urlKey] as string | null | undefined;
      if (raw && typeof raw === 'string' && raw.trim()) {
        const cleaned = sanitizeExternalUrl(raw);
        if (!cleaned) {
          throw new Error(
            `Blocked unsafe URL in ${urlKey}. Only https:// and http:// URLs are allowed.`,
          );
        }
        safe[urlKey] = cleaned;
      } else {
        safe[urlKey] = null;
      }
    }
  }

  if (Array.isArray(safe.links)) {
    const cleanLinks: ProfileLinkItem[] = [];
    for (const rawItem of safe.links as ProfileLinkItem[]) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const safeUrl = sanitizeExternalUrl(rawItem.url);
      if (!safeUrl) {
        throw new Error(
          `Blocked unsafe link URL "${rawItem.label || rawItem.url}". Only https:// and http:// URLs are allowed.`,
        );
      }
      let safeIcon: string | undefined;
      if (rawItem.customIconUrl && rawItem.customIconUrl.trim()) {
        const checkedIcon = sanitizeExternalUrl(rawItem.customIconUrl);
        if (!checkedIcon) {
          throw new Error(
            'Blocked unsafe custom link icon URL. Only https:// and http:// URLs are allowed.',
          );
        }
        safeIcon = checkedIcon;
      }
      cleanLinks.push({
        label: sanitizeText(rawItem.label, 64),
        url: safeUrl,
        ...(rawItem.preset ? {preset: rawItem.preset} : {}),
        ...(safeIcon ? {customIconUrl: safeIcon} : {}),
      });
    }
    safe.links = cleanLinks;
  }

  if ('bio' in safe) {
    safe.bio = sanitizeText(safe.bio, 500);
  }
  if ('global_name' in safe) {
    safe.global_name = sanitizeText(safe.global_name, 80);
  }
  if ('click_to_enter_text' in safe) {
    safe.click_to_enter_text =
      sanitizeText(safe.click_to_enter_text, 64) || 'Click to Enter';
  }
  if ('music_title' in safe) {
    safe.music_title = sanitizeText(safe.music_title, 120) || null;
  }
  if ('music_artist' in safe) {
    safe.music_artist = sanitizeText(safe.music_artist, 120) || null;
  }
  if ('accent_color' in safe) {
    safe.accent_color = sanitizeHexColor(safe.accent_color, '#8b5cf6');
  }
  if ('theme_color' in safe) {
    safe.theme_color = sanitizeHexColor(safe.theme_color, '#8b5cf6');
  }
  if ('global_name_color' in safe) {
    safe.global_name_color = sanitizeHexColor(safe.global_name_color, '#ffffff');
  }
  if ('lightning_cursor_color' in safe) {
    safe.lightning_cursor_color = sanitizeHexColor(
      safe.lightning_cursor_color,
      '#a855f7',
    );
  }

  if ('discord_activity_enabled' in safe) {
    safe.discord_activity_enabled = Boolean(safe.discord_activity_enabled);
  }

  if ('discord_activity_position' in safe) {
    safe.discord_activity_position = normalizeDiscordActivityPosition(
      safe.discord_activity_position as string | null | undefined,
    );
  }

  if ('discord_activity_z_index' in safe) {
    safe.discord_activity_z_index = clampDiscordActivityZIndex(
      safe.discord_activity_z_index,
    );
  }

  return safe as Partial<ProfileRecord>;
}

export async function isUsernameAvailableInSupabase(
  username: string,
  excludeProfileId?: string,
): Promise<{available: boolean; error?: string}> {
  if (!supabase) {
    return {
      available: true,
    };
  }

  let query = supabase
    .from('profiles')
    .select('id, username')
    .ilike('username', username);

  if (excludeProfileId && !excludeProfileId.startsWith('local-')) {
    query = query.neq('id', excludeProfileId);
  }

  const {data, error} = await query.maybeSingle();

  if (error) {
    return {
      available: false,
      error: error.message || 'Failed to verify username availability.',
    };
  }

  if (data) {
    return {
      available: false,
      error: 'Username is already taken',
    };
  }

  return {available: true};
}

export async function getProfileByUsername(
  username: string,
): Promise<{data: ProfileRecord | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const {data, error} = await supabase
    .from('profiles')
    .select('*')
    .ilike('username', username)
    .maybeSingle();

  if (error) {
    return {data: null, error: error.message};
  }

  return {data: (data as ProfileRecord) ?? null};
}

export async function getProfileByFirebaseOrEmail(
  firebaseUid: string,
  email: string | null,
): Promise<{data: ProfileRecord | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const {data: byUid, error: uidErr} = await supabase
    .from('profiles')
    .select('*')
    .eq('firebase_uid', firebaseUid)
    .maybeSingle();

  if (uidErr) {
    return {data: null, error: uidErr.message};
  }
  if (byUid) {
    return {data: byUid as ProfileRecord};
  }

  if (email) {
    const {data: byEmail, error: emailErr} = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', email)
      .maybeSingle();

    if (emailErr) {
      return {data: null, error: emailErr.message};
    }
    if (byEmail) {
      return {data: byEmail as ProfileRecord};
    }
  }

  return {data: null};
}

export async function getProfileByDiscordId(
  discordId: string,
): Promise<{data: ProfileRecord | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const {data, error} = await supabase
    .from('profiles')
    .select('*')
    .eq('discord_id', discordId)
    .maybeSingle();

  if (error) {
    return {data: null, error: error.message};
  }

  return {data: (data as ProfileRecord) ?? null};
}

export async function createProfileRecord(
  payload: Partial<ProfileRecord> & {username: string},
): Promise<{data: ProfileRecord | null; error?: string}> {
  const defaultProfile: ProfileRecord = {
    id: `local-${Date.now()}`,
    firebase_uid: payload.firebase_uid ?? null,
    email: payload.email ?? null,
    username: payload.username.toLowerCase(),
    global_name: payload.global_name ?? payload.username,
    global_name_typewriter: payload.global_name_typewriter ?? false,
    global_name_texts: payload.global_name_texts ?? [],
    global_name_effect: payload.global_name_effect ?? 'none',
    global_name_color: payload.global_name_color ?? '#ffffff',
    global_name_glow: payload.global_name_glow ?? false,
    page_title_mode: payload.page_title_mode ?? 'global_name',
    page_title_typewriter: payload.page_title_typewriter ?? false,
    page_title_texts: payload.page_title_texts ?? [],
    custom_cursor_enabled: payload.custom_cursor_enabled ?? false,
    custom_cursor_style: payload.custom_cursor_style ?? 'dot_ring',
    custom_cursor_url: payload.custom_cursor_url ?? null,
    lightning_cursor_enabled: payload.lightning_cursor_enabled ?? false,
    lightning_cursor_color: payload.lightning_cursor_color ?? '#f43f5e',
    lightning_trail_length: payload.lightning_trail_length ?? 120,
    avatar_url: payload.avatar_url ?? null,
    avatar_decoration_url: payload.avatar_decoration_url ?? null,
    discord_id: payload.discord_id ?? null,
    discord_username: payload.discord_username ?? null,
    discord_global_name: payload.discord_global_name ?? null,
    discord_avatar: payload.discord_avatar ?? null,
    discord_avatar_decoration: payload.discord_avatar_decoration ?? null,
    discord_activity: payload.discord_activity ?? null,
    discord_activity_enabled: payload.discord_activity_enabled ?? true,
    discord_activity_position: normalizeDiscordActivityPosition(
      payload.discord_activity_position,
    ),
    discord_activity_z_index: clampDiscordActivityZIndex(
      payload.discord_activity_z_index,
    ),
    bio: payload.bio ?? '',
    typewriter_enabled: payload.typewriter_enabled ?? false,
    typewriter_texts: payload.typewriter_texts ?? [],
    click_to_enter_enabled: payload.click_to_enter_enabled ?? true,
    click_to_enter_text: payload.click_to_enter_text ?? 'Click to Enter',
    show_profile_link: payload.show_profile_link ?? false,
    show_views_count: payload.show_views_count ?? true,
    bg_type: payload.bg_type ?? 'none',
    bg_url: payload.bg_url ?? null,
    bg_opacity: payload.bg_opacity ?? 55,
    bg_blur: payload.bg_blur ?? 0,
    card_opacity: payload.card_opacity ?? 88,
    card_blur: payload.card_blur ?? 16,
    accent_color: payload.accent_color ?? payload.theme_color ?? '#8b5cf6',
    theme_color: payload.theme_color ?? payload.accent_color ?? '#8b5cf6',
    font_family: payload.font_family ?? 'Plus Jakarta Sans',
    badges: payload.badges ?? [],
    links: payload.links ?? [],
    music_card_enabled: payload.music_card_enabled ?? true,
    music_title: payload.music_title ?? null,
    music_artist: payload.music_artist ?? null,
    music_url: payload.music_url ?? null,
    music_cover: payload.music_cover ?? null,
    music_autoplay: payload.music_autoplay ?? false,
    music_position: payload.music_position ?? 'profile_card_on',
    music_style: payload.music_style ?? 1,
    music_show_cover: payload.music_show_cover ?? true,
    music_show_progress: payload.music_show_progress ?? true,
    music_show_countdown: payload.music_show_countdown ?? true,
    music_show_controls: payload.music_show_controls ?? true,
    music_show_title: payload.music_show_title ?? true,
    music_show_artist: payload.music_show_artist ?? true,
    views: payload.views ?? 0,
    monthly_views: payload.monthly_views ?? 0,
    plan: payload.plan ?? 'free',
    is_admin: false,
    custom_roles: [],
  };

  if (!supabase) {
    return {data: defaultProfile};
  }

  const insertPayload = {
    firebase_uid: defaultProfile.firebase_uid,
    email: defaultProfile.email,
    username: defaultProfile.username,
    global_name: defaultProfile.global_name,
    global_name_typewriter: defaultProfile.global_name_typewriter,
    global_name_texts: defaultProfile.global_name_texts,
    global_name_effect: defaultProfile.global_name_effect,
    global_name_color: defaultProfile.global_name_color,
    global_name_glow: defaultProfile.global_name_glow,
    page_title_mode: defaultProfile.page_title_mode,
    page_title_typewriter: defaultProfile.page_title_typewriter,
    page_title_texts: defaultProfile.page_title_texts,
    custom_cursor_enabled: defaultProfile.custom_cursor_enabled,
    custom_cursor_style: defaultProfile.custom_cursor_style,
    custom_cursor_url: defaultProfile.custom_cursor_url,
    lightning_cursor_enabled: defaultProfile.lightning_cursor_enabled,
    lightning_cursor_color: defaultProfile.lightning_cursor_color,
    lightning_trail_length: defaultProfile.lightning_trail_length,
    avatar_url: defaultProfile.avatar_url,
    avatar_decoration_url: defaultProfile.avatar_decoration_url,
    discord_id: defaultProfile.discord_id,
    discord_username: defaultProfile.discord_username,
    discord_global_name: defaultProfile.discord_global_name,
    discord_avatar: defaultProfile.discord_avatar,
    discord_avatar_decoration: defaultProfile.discord_avatar_decoration,
    discord_activity_enabled: defaultProfile.discord_activity_enabled,
    discord_activity_position: defaultProfile.discord_activity_position,
    discord_activity_z_index: defaultProfile.discord_activity_z_index,
    bio: defaultProfile.bio,
    typewriter_enabled: defaultProfile.typewriter_enabled,
    typewriter_texts: defaultProfile.typewriter_texts,
    click_to_enter_enabled: defaultProfile.click_to_enter_enabled,
    click_to_enter_text: defaultProfile.click_to_enter_text,
    show_profile_link: defaultProfile.show_profile_link,
    show_views_count: defaultProfile.show_views_count,
    bg_type: defaultProfile.bg_type,
    bg_url: defaultProfile.bg_url,
    bg_opacity: defaultProfile.bg_opacity,
    bg_blur: defaultProfile.bg_blur,
    card_opacity: defaultProfile.card_opacity,
    card_blur: defaultProfile.card_blur,
    accent_color: defaultProfile.accent_color,
    theme_color: defaultProfile.theme_color,
    font_family: defaultProfile.font_family,
    badges: defaultProfile.badges,
    links: defaultProfile.links,
    music_card_enabled: defaultProfile.music_card_enabled,
    music_title: defaultProfile.music_title,
    music_artist: defaultProfile.music_artist,
    music_url: defaultProfile.music_url,
    music_cover: defaultProfile.music_cover,
    music_autoplay: defaultProfile.music_autoplay,
    music_position: defaultProfile.music_position,
    music_style: defaultProfile.music_style,
    music_show_cover: defaultProfile.music_show_cover,
    music_show_progress: defaultProfile.music_show_progress,
    music_show_countdown: defaultProfile.music_show_countdown,
    music_show_controls: defaultProfile.music_show_controls,
    music_show_title: defaultProfile.music_show_title,
    music_show_artist: defaultProfile.music_show_artist,
    views: defaultProfile.views,
    monthly_views: defaultProfile.monthly_views,
    plan: defaultProfile.plan,
  };

  const {data, error} = await supabase
    .from('profiles')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error) {
    if (error.message.toLowerCase().includes('discord_activity')) {
      const {
        discord_activity_enabled: _e,
        discord_activity_position: _p,
        discord_activity_z_index: _z,
        ...fallbackInsert
      } = insertPayload;
      const retry = await supabase
        .from('profiles')
        .insert(fallbackInsert)
        .select('*')
        .single();
      if (!retry.error) {
        return {data: retry.data as ProfileRecord};
      }
      return {data: null, error: retry.error.message};
    }
    return {data: null, error: error.message};
  }

  return {data: data as ProfileRecord};
}

export async function updateProfileRecord(
  id: string,
  updates: Partial<ProfileRecord>,
): Promise<{data: ProfileRecord | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const {data, error} = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return {data: null, error: error.message};
  }

  return {data: data as ProfileRecord};
}

export async function updateOwnedProfileRecord(
  profileId: string,
  updates: Partial<ProfileRecord>,
  session: SessionIdentity,
): Promise<{data: ProfileRecord | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const firebaseUid = session.firebaseUid?.trim() || null;
  const discordId = session.discordId?.trim() || null;
  if (!firebaseUid && !discordId) {
    return {
      data: null,
      error: 'Authentication required before saving profile changes.',
    };
  }

  let safeUpdates: Partial<ProfileRecord>;
  try {
    safeUpdates = sanitizeUserProfilePayload(updates);
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Invalid profile payload.',
    };
  }

  // Verify the target profile row belongs to the authenticated user session
  const {data: targetRow, error: lookupError} = await supabase
    .from('profiles')
    .select('id, firebase_uid, discord_id')
    .eq('id', profileId)
    .maybeSingle();

  if (lookupError || !targetRow) {
    return {
      data: null,
      error: lookupError?.message || 'Target profile could not be verified.',
    };
  }

  const ownsViaFirebase = Boolean(
    firebaseUid && targetRow.firebase_uid === firebaseUid,
  );
  const ownsViaDiscord = Boolean(
    discordId && targetRow.discord_id === discordId,
  );

  if (!ownsViaFirebase && !ownsViaDiscord) {
    return {
      data: null,
      error: 'Unauthorized: profile ownership check failed.',
    };
  }

  let query = supabase.from('profiles').update(safeUpdates).eq('id', profileId);
  if (ownsViaFirebase && firebaseUid) {
    query = query.eq('firebase_uid', firebaseUid);
  } else if (ownsViaDiscord && discordId) {
    query = query.eq('discord_id', discordId);
  }

  const {data, error} = await query.select('*').single();

  if (error) {
    if (
      'bg_public_id' in safeUpdates &&
      error.message.toLowerCase().includes('bg_public_id')
    ) {
      const {bg_public_id: _omitted, ...fallbackUpdates} = safeUpdates;
      let retryQuery = supabase
        .from('profiles')
        .update(fallbackUpdates)
        .eq('id', profileId);
      if (ownsViaFirebase && firebaseUid) {
        retryQuery = retryQuery.eq('firebase_uid', firebaseUid);
      } else if (ownsViaDiscord && discordId) {
        retryQuery = retryQuery.eq('discord_id', discordId);
      }
      const retry = await retryQuery.select('*').single();
      if (!retry.error) {
        return {data: retry.data as ProfileRecord};
      }
      return {data: null, error: retry.error.message};
    }
    return {data: null, error: error.message};
  }

  return {data: data as ProfileRecord};
}

export async function verifyAdminAccessInSupabase(
  session: SessionIdentity,
): Promise<{isAdmin: boolean; profileId?: string; username?: string}> {
  if (!supabase) {
    return {isAdmin: false};
  }

  const firebaseUid = session.firebaseUid?.trim() || null;
  const discordId = session.discordId?.trim() || null;
  if (!firebaseUid && !discordId) {
    return {isAdmin: false};
  }

  if (firebaseUid) {
    const {data, error} = await supabase
      .from('profiles')
      .select('id, is_admin, username')
      .eq('firebase_uid', firebaseUid)
      .maybeSingle();

    if (!error && data && data.is_admin === true) {
      return {
        isAdmin: true,
        profileId: String(data.id),
        username: String(data.username ?? ''),
      };
    }
  }

  if (discordId) {
    const {data, error} = await supabase
      .from('profiles')
      .select('id, is_admin, username')
      .eq('discord_id', discordId)
      .maybeSingle();

    if (!error && data && data.is_admin === true) {
      return {
        isAdmin: true,
        profileId: String(data.id),
        username: String(data.username ?? ''),
      };
    }
  }

  return {isAdmin: false};
}

export interface AdminProfileSummary {
  id: string;
  username: string;
  global_name: string | null;
  avatar_url: string | null;
  email: string | null;
  discord_username: string | null;
  plan: string | null;
  views: number;
  monthly_views: number;
  is_admin: boolean | null;
  custom_roles: (string | CustomRoleBadge)[] | null;
  created_at?: string;
}

export interface DailySiteVisitRow {
  visit_date: string;
  total_visits: number;
  unique_visitors: number;
}

export async function fetchAdminProfilesList(
  session: SessionIdentity,
): Promise<{data: AdminProfileSummary[]; error?: string}> {
  const adminCheck = await verifyAdminAccessInSupabase(session);
  if (!adminCheck.isAdmin || !supabase) {
    return {data: [], error: 'Administrator access denied.'};
  }

  const {data, error} = await supabase
    .from('profiles')
    .select(
      'id, username, global_name, avatar_url, email, discord_username, plan, views, monthly_views, is_admin, custom_roles, created_at',
    )
    .order('created_at', {ascending: false})
    .limit(200);

  if (error) {
    return {data: [], error: error.message};
  }

  return {data: (data as AdminProfileSummary[]) ?? []};
}

export async function fetchDailySiteVisits(
  session: SessionIdentity,
): Promise<{data: DailySiteVisitRow[]; error?: string}> {
  const adminCheck = await verifyAdminAccessInSupabase(session);
  if (!adminCheck.isAdmin || !supabase) {
    return {data: [], error: 'Administrator access denied.'};
  }

  const {data, error} = await supabase
    .from('daily_site_visits')
    .select('visit_date, total_visits, unique_visitors')
    .order('visit_date', {ascending: false})
    .limit(30);

  if (error) {
    return {data: [], error: error.message};
  }

  return {data: (data as DailySiteVisitRow[]) ?? []};
}

export async function adminUpdateUserAccess(
  session: SessionIdentity,
  targetProfileId: string,
  updates: {
    plan?: string | null;
    is_admin?: boolean | null;
    custom_roles?: (string | CustomRoleBadge)[] | null;
  },
): Promise<{data: AdminProfileSummary | null; error?: string}> {
  const adminCheck = await verifyAdminAccessInSupabase(session);
  if (!adminCheck.isAdmin || !adminCheck.profileId || !supabase) {
    return {data: null, error: 'Administrator access denied.'};
  }

  const normalizedRoles: CustomRoleBadge[] = Array.isArray(updates.custom_roles)
    ? updates.custom_roles
        .map((r) =>
          typeof r === 'string'
            ? {name: r.trim().slice(0, 32), color: '#8b5cf6'}
            : {
                name: String(r?.name ?? '').trim().slice(0, 32),
                color: /^#[0-9a-fA-F]{6}$/.test(String(r?.color ?? '').trim())
                  ? String(r.color).trim()
                  : '#8b5cf6',
              },
        )
        .filter((r) => r.name.length > 0)
    : [];

  const nextPlan = updates.plan === 'premium' ? 'premium' : 'free';
  const nextIsAdmin =
    typeof updates.is_admin === 'boolean'
      ? updates.is_admin
      : Boolean(updates.is_admin);

  const {data, error} = await supabase.rpc('admin_update_user_access', {
    admin_profile_id: String(adminCheck.profileId),
    target_profile_id: String(targetProfileId),
    new_plan: nextPlan,
    new_is_admin: nextIsAdmin,
    new_roles: normalizedRoles,
  });

  if (error) {
    const details = [error.code, error.message, error.details, error.hint]
      .filter(Boolean)
      .join(' — ');
    return {
      data: null,
      error: details || 'Failed to update user access via admin_update_user_access.',
    };
  }

  const updatedRow = Array.isArray(data) ? data[0] : data;
  return {
    data: (updatedRow as AdminProfileSummary) ?? {
      id: targetProfileId,
      username: '',
      global_name: null,
      avatar_url: null,
      email: null,
      discord_username: null,
      plan: nextPlan,
      views: 0,
      monthly_views: 0,
      is_admin: nextIsAdmin,
      custom_roles: normalizedRoles,
    },
  };
}

async function detectVisitorIp(): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {ip?: string};
      if (json.ip && typeof json.ip === 'string') {
        return json.ip.trim();
      }
    }
  } catch {
    // Blocked by adblocker or network timeout
  }

  const nav = typeof navigator !== 'undefined' ? navigator.userAgent : 'web';
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'utc'
      : 'utc';
  return `fallback-${tz}-${nav.length}`;
}

export async function recordUniqueProfileView(
  username: string,
): Promise<{counted: boolean}> {
  if (!supabase || typeof window === 'undefined') {
    return {counted: false};
  }

  const cleanUsername = username.trim().toLowerCase();
  const storageKey = `clouskee_viewed_${cleanUsername}`;

  try {
    if (window.localStorage.getItem(storageKey) === '1') {
      return {counted: false};
    }
  } catch {
    // Ignore localStorage read restrictions
  }

  try {
    const clientIp = await detectVisitorIp();
    const {data, error} = await supabase.rpc('record_unique_profile_view', {
      target_username: cleanUsername,
      client_ip: clientIp,
    });

    if (error) {
      return {counted: false};
    }

    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Ignore localStorage write restrictions
    }

    return {counted: data !== false};
  } catch {
    return {counted: false};
  }
}

export async function recordDailySiteVisitOncePerSession(): Promise<void> {
  if (!supabase || typeof window === 'undefined') return;
  const sessionKey = 'clouskee_daily_site_visit_recorded';

  try {
    if (window.sessionStorage.getItem(sessionKey) === '1') {
      return;
    }
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Ignore sessionStorage restrictions
  }

  try {
    const clientIp = await detectVisitorIp();
    await supabase.rpc('record_daily_site_visit', {
      client_ip: clientIp,
    });
  } catch {
    // Ignore network or RPC restrictions silently
  }
}

export async function fetchLeaderboardProfiles(
  timeframe: 'all' | 'month',
): Promise<{data: ProfileRecord[]; error?: string}> {
  if (!supabase) {
    return {data: [], error: 'Supabase is not configured.'};
  }

  const orderColumn = timeframe === 'all' ? 'views' : 'monthly_views';

  const {data, error} = await supabase
    .from('profiles')
    .select('*')
    .order(orderColumn, {ascending: false})
    .limit(50);

  if (error) {
    return {data: [], error: error.message};
  }

  return {data: (data as ProfileRecord[]) ?? []};
}

export interface DiscordActivitySnapshot {
  discord_activity?: DiscordActivityData | string | null;
  discord_activity_enabled?: boolean | null;
  discord_activity_position?: MusicCardPosition | null;
  discord_activity_z_index?: number | null;
}

export async function fetchDiscordActivitySnapshot(
  profileId: string,
): Promise<DiscordActivitySnapshot | null> {
  if (!supabase || !profileId || profileId.startsWith('local-')) {
    return null;
  }

  const {data, error} = await supabase
    .from('profiles')
    .select(
      'discord_activity, discord_activity_enabled, discord_activity_position, discord_activity_z_index',
    )
    .eq('id', profileId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const row = data as Record<string, unknown>;
  return {
    discord_activity:
      (row.discord_activity as DiscordActivityData | string | null) ?? null,
    discord_activity_enabled:
      typeof row.discord_activity_enabled === 'boolean'
        ? row.discord_activity_enabled
        : null,
    discord_activity_position:
      typeof row.discord_activity_position === 'string'
        ? normalizeDiscordActivityPosition(row.discord_activity_position)
        : null,
    discord_activity_z_index:
      typeof row.discord_activity_z_index === 'number'
        ? clampDiscordActivityZIndex(row.discord_activity_z_index)
        : null,
  };
}

const ENTRY_GIF_BASE_COLUMN_LIST = [
  'entry_gif_enabled',
  'entry_gif_url',
  'entry_gif_fade_ms',
  'entry_gif_opacity',
] as const;

const ENTRY_GIF_EXTENDED_ONLY_COLUMN_SET = new Set<string>([
  'entry_gif_fade_in_ms',
  'entry_gif_duration_ms',
  'entry_gif_remove_green',
  'entry_gif_chroma_tolerance',
  'entry_music_start_with_splash',
  'cursor_effect',
  'snow_trail_length',
  'snow_flake_size',
  'snow_burst_count',
  'use_discord_avatar',
  'discord_avatar_decoration',
  'avatar_url',
  'avatar_decoration_url',
  'discord_sync_hash',
  'discord_synced_at',
]);

const ENTRY_GIF_SELECT_COLUMN_LIST = [
  'entry_gif_enabled',
  'entry_gif_url',
  'entry_gif_fade_in_ms',
  'entry_gif_fade_ms',
  'entry_gif_duration_ms',
  'entry_gif_opacity',
  'entry_gif_remove_green',
  'entry_gif_chroma_tolerance',
  'entry_music_start_with_splash',
  'cursor_effect',
  'snow_trail_length',
  'snow_flake_size',
  'snow_burst_count',
  'use_discord_avatar',
  'discord_avatar_decoration',
  'avatar_url',
  'avatar_decoration_url',
  'discord_sync_hash',
  'discord_synced_at',
] as const;

function dedupeSelectColumns(cols: readonly string[] | string): string {
  const list =
    typeof cols === 'string'
      ? cols
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
      : cols;
  return Array.from(new Set(list.map((col) => col.trim()).filter(Boolean))).join(
    ', ',
  );
}

function isMissingColumnError(error: {
  code?: string;
  message?: string;
}): boolean {
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && msg.includes('does not exist')) ||
    msg.includes('could not find the')
  );
}

function extractMissingColumnName(error: {
  message?: string;
  details?: string | null;
  hint?: string | null;
}): string | null {
  const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`;
  const pgMatch = text.match(
    /column\s+(?:[a-z0-9_"]+\.)?"?([a-z0-9_]+)"?\s+(?:of\s+relation\s+"?[^"]+"?\s+)?does\s+not\s+exist/i,
  );
  if (pgMatch?.[1]) return pgMatch[1];

  const pgrstMatch = text.match(/could\s+not\s+find\s+the\s+'([a-z0-9_]+)'\s+column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  return null;
}

function formatMissingColumnError(error: {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}): string {
  const missingColumn = extractMissingColumnName(error);
  const details = formatSupabaseEntryGifError(error);
  if (missingColumn) {
    return `Missing database column "${missingColumn}" on user_customizations (${details}).`;
  }
  return `Missing database column on user_customizations (${details}).`;
}

function parseEntryGifRow(input: unknown): EntryGifCustomization {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {...DEFAULT_ENTRY_GIF_CUSTOMIZATION};
  }
  const row = input as Record<string, unknown>;

  const rawUrl =
    typeof row.entry_gif_url === 'string' && row.entry_gif_url.trim()
      ? sanitizeExternalUrl(row.entry_gif_url)
      : null;

  const rawSyncedAvatarUrl =
    typeof row.avatar_url === 'string' && row.avatar_url.trim()
      ? sanitizeExternalUrl(row.avatar_url)
      : null;
  const rawSyncedDecoUrl =
    typeof row.avatar_decoration_url === 'string' &&
    row.avatar_decoration_url.trim()
      ? sanitizeExternalUrl(row.avatar_decoration_url)
      : null;

  return {
    entry_gif_enabled: row.entry_gif_enabled === true,
    entry_gif_url: rawUrl,
    entry_gif_fade_in_ms: clampEntryGifFadeInMs(row.entry_gif_fade_in_ms),
    entry_gif_fade_ms: clampEntryGifFadeMs(row.entry_gif_fade_ms),
    entry_gif_duration_ms: clampEntryGifDurationMs(row.entry_gif_duration_ms),
    entry_gif_opacity: clampEntryGifOpacity(row.entry_gif_opacity),
    entry_gif_remove_green: row.entry_gif_remove_green === true,
    entry_gif_chroma_tolerance: clampEntryGifChromaTolerance(
      row.entry_gif_chroma_tolerance,
    ),
    entry_music_start_with_splash: row.entry_music_start_with_splash === true,
    cursor_effect: sanitizeCursorEffect(row.cursor_effect),
    snow_trail_length: clampSnowTrailLength(row.snow_trail_length),
    snow_flake_size: clampSnowFlakeSize(row.snow_flake_size),
    snow_burst_count: clampSnowBurstCount(row.snow_burst_count),
    use_discord_avatar: row.use_discord_avatar === true,
    discord_avatar_decoration: row.discord_avatar_decoration === true,
    avatar_url: rawSyncedAvatarUrl,
    avatar_decoration_url: rawSyncedDecoUrl,
    discord_sync_hash:
      typeof row.discord_sync_hash === 'string' && row.discord_sync_hash.trim()
        ? row.discord_sync_hash.trim()
        : null,
    discord_synced_at:
      typeof row.discord_synced_at === 'string' && row.discord_synced_at.trim()
        ? row.discord_synced_at.trim()
        : null,
  };
}

export function mergeCustomizationIntoProfile(
  profile: ProfileRecord,
  customization: EntryGifCustomization,
): ProfileRecord {
  const {
    avatar_url: syncedAvatarUrl,
    avatar_decoration_url: syncedDecorationUrl,
    discord_avatar_decoration: useDiscordDecoration,
    use_discord_avatar: useDiscordAvatar,
    discord_sync_hash: discordSyncHash,
    discord_synced_at: discordSyncedAt,
    ...entryAndCursorFields
  } = customization;

  const hasBeenSynced = Boolean(discordSyncedAt);
  const resolvedAvatarUrl = useDiscordAvatar
    ? hasBeenSynced || syncedAvatarUrl !== null
      ? syncedAvatarUrl
      : profile.discord_avatar ?? profile.avatar_url ?? null
    : profile.avatar_url;

  const resolvedDecorationUrl = useDiscordDecoration
    ? hasBeenSynced || syncedDecorationUrl !== null
      ? syncedDecorationUrl
      : profile.discord_avatar_decoration ?? profile.avatar_decoration_url ?? null
    : profile.avatar_decoration_url;

  return {
    ...profile,
    ...entryAndCursorFields,
    use_discord_avatar: useDiscordAvatar,
    discord_avatar_decoration_enabled: useDiscordDecoration,
    discord_sync_hash: discordSyncHash,
    discord_synced_at: discordSyncedAt,
    synced_discord_avatar_url: syncedAvatarUrl,
    synced_discord_decoration_url: syncedDecorationUrl,
    avatar_url: resolvedAvatarUrl,
    avatar_decoration_url: resolvedDecorationUrl,
  };
}

function isMissingSchemaObjectError(error: {
  code?: string;
  message?: string;
}): boolean {
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

function logSupabaseEntryGifError(
  operation: string,
  error: {
    code?: string;
    message?: string;
    details?: string | null;
    hint?: string | null;
  },
) {
  console.error(`[user_customizations] ${operation} failed`, {
    code: error.code ?? null,
    message: error.message ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
    error,
  });
}

function stripUndefinedKeys<T extends Record<string, unknown>>(
  payload: T,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

function logEntryGifPayloadSchema(
  operation: string,
  payload: Record<string, unknown>,
) {
  const fieldTypes: Record<string, string> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === null) {
      fieldTypes[key] = 'null';
    } else if (typeof value === 'number') {
      fieldTypes[key] = Number.isFinite(value) ? 'number' : 'number(NaN)';
    } else {
      fieldTypes[key] = typeof value;
    }
  }
  console.info(`[user_customizations] ${operation} payload`, {
    keys: Object.keys(payload),
    types: fieldTypes,
  });
}

function formatSupabaseEntryGifError(error: {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}): string {
  return [error.code, error.message, error.details, error.hint]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' — ');
}

function normalizeNonEmptyId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'null' || lower === 'undefined') return null;
  return trimmed;
}

function isMissingUniqueConstraintError(error: {
  code?: string;
  message?: string;
  details?: string | null;
}): boolean {
  const code = error.code ?? '';
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return (
    code === '42P10' ||
    combined.includes('no unique or exclusion constraint') ||
    combined.includes('on conflict')
  );
}

function isProfileIdColumnMissingError(error: {
  code?: string;
  message?: string;
}): boolean {
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    (code === '42703' || code === 'PGRST204') && msg.includes('profile_id')
  );
}

function isDiscordIdNotNullError(error: {
  code?: string;
  message?: string;
  details?: string | null;
}): boolean {
  const code = error.code ?? '';
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return code === '23502' && combined.includes('discord_id');
}

export async function fetchEntryGifCustomization(
  profileId: string | null | undefined,
  discordId?: string | null,
): Promise<{
  data: EntryGifCustomization;
  found: boolean;
  schemaMissing?: boolean;
  error?: string;
}> {
  const cleanProfileId = normalizeNonEmptyId(profileId);
  const cleanDiscordId = normalizeNonEmptyId(discordId);

  if (!supabase || (!cleanProfileId && !cleanDiscordId)) {
    return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
  }
  if (cleanProfileId?.startsWith('local-')) {
    return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
  }

  const queryByColumn = async (
    column: 'profile_id' | 'discord_id',
    value: string,
    cols: readonly string[],
  ) => {
    const cleanValue = normalizeNonEmptyId(value);
    if (!supabase || !cleanValue) {
      return {data: null, error: null};
    }
    const selectString = dedupeSelectColumns(cols);
    return supabase
      .from('user_customizations')
      .select(selectString)
      .eq(column, cleanValue)
      .limit(1);
  };

  const fetchWithOptionalColumnFallback = async (
    column: 'profile_id' | 'discord_id',
    value: string,
  ) => {
    let activeCols: string[] = Array.from(new Set(ENTRY_GIF_SELECT_COLUMN_LIST));
    let res = await queryByColumn(column, value, activeCols);

    // If an optional extended column hasn't been added yet, drop only that missing column and retry
    const maxAttempts = ENTRY_GIF_EXTENDED_ONLY_COLUMN_SET.size + 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (!res.error || !isMissingColumnError(res.error)) break;
      const missingCol = extractMissingColumnName(res.error);
      if (
        !missingCol ||
        !ENTRY_GIF_EXTENDED_ONLY_COLUMN_SET.has(missingCol) ||
        !activeCols.includes(missingCol)
      ) {
        break;
      }
      logSupabaseEntryGifError(
        `fetch optional column "${missingCol}" missing (retrying without it)`,
        res.error,
      );
      activeCols = Array.from(
        new Set(activeCols.filter((col) => col !== missingCol)),
      );
      if (activeCols.length === 0) break;
      res = await queryByColumn(column, value, activeCols);
    }

    return res;
  };

  if (cleanProfileId) {
    const {data, error} = await fetchWithOptionalColumnFallback(
      'profile_id',
      cleanProfileId,
    );

    if (!error) {
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
      }
      return {
        data: parseEntryGifRow(row),
        found: true,
      };
    }

    logSupabaseEntryGifError('fetch by profile_id', error);

    if (isProfileIdColumnMissingError(error) && cleanDiscordId) {
      const retry = await fetchWithOptionalColumnFallback(
        'discord_id',
        cleanDiscordId,
      );

      if (!retry.error) {
        const retryRow = Array.isArray(retry.data) ? retry.data[0] : retry.data;
        if (!retryRow) {
          return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
        }
        return {
          data: parseEntryGifRow(retryRow),
          found: true,
        };
      }
      logSupabaseEntryGifError('fetch by discord_id', retry.error);
      return {
        data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION},
        found: false,
        schemaMissing: isMissingSchemaObjectError(retry.error),
        error: isMissingColumnError(retry.error)
          ? formatMissingColumnError(retry.error)
          : formatSupabaseEntryGifError(retry.error),
      };
    }

    return {
      data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION},
      found: false,
      schemaMissing: isMissingSchemaObjectError(error),
      error: isMissingColumnError(error)
        ? formatMissingColumnError(error)
        : formatSupabaseEntryGifError(error),
    };
  }

  if (cleanDiscordId) {
    const {data, error} = await fetchWithOptionalColumnFallback(
      'discord_id',
      cleanDiscordId,
    );

    if (error) {
      logSupabaseEntryGifError('fetch by discord_id', error);
      return {
        data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION},
        found: false,
        schemaMissing: isMissingSchemaObjectError(error),
        error: isMissingColumnError(error)
          ? formatMissingColumnError(error)
          : formatSupabaseEntryGifError(error),
      };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
    }
    return {
      data: parseEntryGifRow(row),
      found: true,
    };
  }

  return {data: {...DEFAULT_ENTRY_GIF_CUSTOMIZATION}, found: false};
}

export async function saveEntryGifCustomization(
  profileId: string | null | undefined,
  updates: Partial<EntryGifCustomization>,
  session: SessionIdentity,
): Promise<{data: EntryGifCustomization | null; error?: string}> {
  if (!supabase) {
    return {data: null, error: 'Supabase is not configured.'};
  }

  const cleanProfileId = normalizeNonEmptyId(profileId);
  if (!cleanProfileId) {
    console.error(
      '[user_customizations] Refused Entry GIF upsert: profile_id is null, undefined, or empty.',
    );
    return {
      data: null,
      error: 'Cannot save Entry GIF settings: missing valid profile_id.',
    };
  }

  if (cleanProfileId.startsWith('local-')) {
    try {
      return {data: sanitizeEntryGifCustomization(updates)};
    } catch (err: unknown) {
      return {
        data: null,
        error:
          err instanceof Error ? err.message : 'Invalid Entry GIF settings.',
      };
    }
  }

  const firebaseUid = normalizeNonEmptyId(session.firebaseUid);
  const sessionDiscordId = normalizeNonEmptyId(session.discordId);
  if (!firebaseUid && !sessionDiscordId) {
    return {
      data: null,
      error: 'Authentication required before saving Entry GIF settings.',
    };
  }

  let safePayload: EntryGifCustomization;
  try {
    safePayload = sanitizeEntryGifCustomization(updates);
  } catch (err: unknown) {
    return {
      data: null,
      error:
        err instanceof Error ? err.message : 'Invalid Entry GIF settings.',
    };
  }

  // Verify the target profile exists and belongs to the authenticated user session
  const {data: targetRow, error: lookupError} = await supabase
    .from('profiles')
    .select('id, firebase_uid, discord_id, plan, is_admin, custom_roles')
    .eq('id', cleanProfileId)
    .maybeSingle();

  if (lookupError || !targetRow) {
    if (lookupError) {
      logSupabaseEntryGifError('verify profile ownership', lookupError);
    }
    return {
      data: null,
      error: lookupError
        ? formatSupabaseEntryGifError(lookupError)
        : 'Target profile could not be verified.',
    };
  }

  const verifiedProfileId = normalizeNonEmptyId(targetRow.id);
  if (!verifiedProfileId) {
    console.error(
      '[user_customizations] Refused Entry GIF upsert: verified profile_id is empty.',
    );
    return {
      data: null,
      error: 'Cannot save Entry GIF settings: verified profile_id is empty.',
    };
  }

  const verifiedDiscordId =
    normalizeNonEmptyId(targetRow.discord_id) ?? sessionDiscordId;

  const ownsViaFirebase = Boolean(
    firebaseUid && targetRow.firebase_uid === firebaseUid,
  );
  const ownsViaDiscord = Boolean(
    sessionDiscordId && targetRow.discord_id === sessionDiscordId,
  );

  if (!ownsViaFirebase && !ownsViaDiscord) {
    return {
      data: null,
      error: 'Unauthorized: profile ownership check failed.',
    };
  }

  const targetHasPremiere = hasPremiumAccess(
    targetRow as Pick<ProfileRecord, 'plan' | 'is_admin' | 'custom_roles'>,
  );
  const requestedCursorEffect = sanitizeCursorEffect(safePayload.cursor_effect);
  if (
    !targetHasPremiere &&
    (requestedCursorEffect === 'lightning' || requestedCursorEffect === 'snow')
  ) {
    return {
      data: null,
      error:
        'Premiere access is required to save Lightning or Snow cursor effects.',
    };
  }

  // Strict Entry GIF fields only (never default/mock URLs), numeric values strictly coerced
  const baseEntryGifFields = stripUndefinedKeys({
    entry_gif_enabled: Boolean(safePayload.entry_gif_enabled),
    entry_gif_url: safePayload.entry_gif_url ?? null,
    entry_gif_fade_ms: clampEntryGifFadeMs(safePayload.entry_gif_fade_ms),
    entry_gif_opacity: clampEntryGifOpacity(safePayload.entry_gif_opacity),
  });
  const extendedEntryGifFields = stripUndefinedKeys({
    ...baseEntryGifFields,
    entry_gif_fade_in_ms: clampEntryGifFadeInMs(
      safePayload.entry_gif_fade_in_ms,
    ),
    entry_gif_duration_ms: clampEntryGifDurationMs(
      safePayload.entry_gif_duration_ms,
    ),
    entry_gif_remove_green: Boolean(safePayload.entry_gif_remove_green),
    entry_gif_chroma_tolerance: clampEntryGifChromaTolerance(
      safePayload.entry_gif_chroma_tolerance,
    ),
    entry_music_start_with_splash: Boolean(
      safePayload.entry_music_start_with_splash,
    ),
    cursor_effect: targetHasPremiere ? requestedCursorEffect : 'none',
    snow_trail_length: clampSnowTrailLength(safePayload.snow_trail_length),
    snow_flake_size: clampSnowFlakeSize(safePayload.snow_flake_size),
    snow_burst_count: clampSnowBurstCount(safePayload.snow_burst_count),
    use_discord_avatar: Boolean(safePayload.use_discord_avatar),
    discord_avatar_decoration: Boolean(safePayload.discord_avatar_decoration),
  });

  let activeFields: Record<string, unknown> = extendedEntryGifFields;
  let activeSelectColumns = dedupeSelectColumns(ENTRY_GIF_SELECT_COLUMN_LIST);

  // Guard non-empty profile_id and strip undefined keys before calling upsert
  let primaryPayload = stripUndefinedKeys({
    profile_id: verifiedProfileId,
    ...activeFields,
  });
  if (!normalizeNonEmptyId(primaryPayload.profile_id)) {
    console.error(
      '[user_customizations] Aborted upsert: profile_id missing after sanitization.',
    );
    return {
      data: null,
      error: 'Cannot save Entry GIF settings: missing valid profile_id.',
    };
  }

  logEntryGifPayloadSchema('upsert (onConflict: profile_id)', primaryPayload);

  let primaryRes = await supabase
    .from('user_customizations')
    .upsert(primaryPayload, {onConflict: 'profile_id'})
    .select(activeSelectColumns)
    .single();

  // If an extended column is missing in DB (`42703`/`PGRST204`), only fall back silently if
  // that column is still at its default value; if the user actively customized it (or a core column
  // is missing), surface the exact missing column name in the UI error toast.
  const maxAttempts = ENTRY_GIF_EXTENDED_ONLY_COLUMN_SET.size + 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (!primaryRes.error || !isMissingColumnError(primaryRes.error)) break;
    const missingCol = extractMissingColumnName(primaryRes.error);
    const isOptionalExtended = Boolean(
      missingCol && ENTRY_GIF_EXTENDED_ONLY_COLUMN_SET.has(missingCol),
    );
    if (!missingCol || !isOptionalExtended) break;

    const attemptedValue = activeFields[missingCol];
    const defaultValue =
      DEFAULT_ENTRY_GIF_CUSTOMIZATION[
        missingCol as keyof EntryGifCustomization
      ];
    if (attemptedValue !== defaultValue) {
      // User explicitly modified a setting whose DB column does not exist yet — surface exact column name!
      break;
    }

    logSupabaseEntryGifError(
      `upsert missing optional default column "${missingCol}" (retrying without it)`,
      primaryRes.error,
    );

    const nextFields = {...activeFields};
    delete nextFields[missingCol];
    activeFields = stripUndefinedKeys(nextFields);
    activeSelectColumns = dedupeSelectColumns(
      activeSelectColumns
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c && c !== missingCol),
    );
    primaryPayload = stripUndefinedKeys({
      profile_id: verifiedProfileId,
      ...activeFields,
    });
    if (!normalizeNonEmptyId(primaryPayload.profile_id)) {
      return {
        data: null,
        error: 'Cannot save Entry GIF settings: missing valid profile_id.',
      };
    }
    logEntryGifPayloadSchema(
      `upsert retry without "${missingCol}" (onConflict: profile_id)`,
      primaryPayload,
    );
    primaryRes = await supabase
      .from('user_customizations')
      .upsert(primaryPayload, {onConflict: 'profile_id'})
      .select(activeSelectColumns || dedupeSelectColumns(ENTRY_GIF_BASE_COLUMN_LIST))
      .single();
  }

  if (!primaryRes.error) {
    return {
      data: parseEntryGifRow(primaryRes.data),
    };
  }

  // Always log full Supabase error details rather than silently swallowing
  logSupabaseEntryGifError('upsert (onConflict: profile_id)', primaryRes.error);

  if (isMissingColumnError(primaryRes.error) && !isProfileIdColumnMissingError(primaryRes.error)) {
    return {
      data: null,
      error: formatMissingColumnError(primaryRes.error),
    };
  }

  // Fallback A: When 42P10 occurs (missing non-partial UNIQUE constraint on profile_id),
  // explicitly log code & message and fall back to duplicate-safe select -> update/insert by profile_id
  if (
    isMissingUniqueConstraintError(primaryRes.error) &&
    !isProfileIdColumnMissingError(primaryRes.error)
  ) {
    console.warn(
      `[user_customizations] 42P10 fallback active (${primaryRes.error.code ?? 'unknown'}: ${primaryRes.error.message ?? 'no message'}). Ensure public.user_customizations(profile_id) has a non-partial UNIQUE constraint (not WHERE profile_id IS NOT NULL).`,
    );

    const existing = await supabase
      .from('user_customizations')
      .select('profile_id')
      .eq('profile_id', verifiedProfileId)
      .limit(1);

    if (!existing.error) {
      const hasRow = Array.isArray(existing.data) && existing.data.length > 0;
      if (hasRow) {
        const cleanUpdateFields = stripUndefinedKeys(activeFields);
        logEntryGifPayloadSchema(
          'fallback update by profile_id',
          cleanUpdateFields,
        );
        const updateRes = await supabase
          .from('user_customizations')
          .update(cleanUpdateFields)
          .eq('profile_id', verifiedProfileId)
          .select(activeSelectColumns)
          .limit(1);

        if (!updateRes.error && updateRes.data?.[0]) {
          return {
            data: parseEntryGifRow(updateRes.data[0]),
          };
        }
        if (updateRes.error) {
          logSupabaseEntryGifError(
            'fallback update by profile_id',
            updateRes.error,
          );
          return {
            data: null,
            error: isMissingColumnError(updateRes.error)
              ? formatMissingColumnError(updateRes.error)
              : formatSupabaseEntryGifError(updateRes.error),
          };
        }
      } else {
        logEntryGifPayloadSchema(
          'fallback insert by profile_id',
          primaryPayload,
        );
        const insertRes = await supabase
          .from('user_customizations')
          .insert(primaryPayload)
          .select(activeSelectColumns)
          .single();

        if (!insertRes.error) {
          return {
            data: parseEntryGifRow(insertRes.data),
          };
        }

        logSupabaseEntryGifError(
          'fallback insert by profile_id',
          insertRes.error,
        );

        // If discord_id is NOT NULL on insert and we have a verified discord_id, retry insert once with both keys
        if (isDiscordIdNotNullError(insertRes.error) && verifiedDiscordId) {
          const insertBothPayload = stripUndefinedKeys({
            profile_id: verifiedProfileId,
            discord_id: verifiedDiscordId,
            ...activeFields,
          });
          logEntryGifPayloadSchema(
            'fallback insert (profile_id + discord_id)',
            insertBothPayload,
          );
          const insertBothRes = await supabase
            .from('user_customizations')
            .insert(insertBothPayload)
            .select(activeSelectColumns)
            .single();

          if (!insertBothRes.error) {
            return {
              data: parseEntryGifRow(insertBothRes.data),
            };
          }
          logSupabaseEntryGifError(
            'fallback insert (profile_id + discord_id)',
            insertBothRes.error,
          );
          return {
            data: null,
            error: isMissingColumnError(insertBothRes.error)
              ? formatMissingColumnError(insertBothRes.error)
              : formatSupabaseEntryGifError(insertBothRes.error),
          };
        }

        return {
          data: null,
          error: isMissingColumnError(insertRes.error)
            ? formatMissingColumnError(insertRes.error)
            : formatSupabaseEntryGifError(insertRes.error),
        };
      }
    } else {
      logSupabaseEntryGifError('fallback select by profile_id', existing.error);
    }
  }

  // Fallback B: If profile_id column is missing or discord_id is NOT NULL, try discord_id upsert
  if (
    verifiedDiscordId &&
    (isProfileIdColumnMissingError(primaryRes.error) ||
      isDiscordIdNotNullError(primaryRes.error))
  ) {
    const discordPayload = stripUndefinedKeys(
      isProfileIdColumnMissingError(primaryRes.error)
        ? {discord_id: verifiedDiscordId, ...activeFields}
        : {
            profile_id: verifiedProfileId,
            discord_id: verifiedDiscordId,
            ...activeFields,
          },
    );

    logEntryGifPayloadSchema('upsert (onConflict: discord_id)', discordPayload);

    const discordRes = await supabase
      .from('user_customizations')
      .upsert(discordPayload, {onConflict: 'discord_id'})
      .select(activeSelectColumns)
      .single();

    if (!discordRes.error) {
      return {
        data: parseEntryGifRow(discordRes.data),
      };
    }

    logSupabaseEntryGifError(
      'upsert (onConflict: discord_id)',
      discordRes.error,
    );
    if (isMissingColumnError(discordRes.error)) {
      return {
        data: null,
        error: formatMissingColumnError(discordRes.error),
      };
    }
  }

  if (isMissingColumnError(primaryRes.error)) {
    return {
      data: null,
      error: formatMissingColumnError(primaryRes.error),
    };
  }

  return {
    data: null,
    error:
      isMissingSchemaObjectError(primaryRes.error) ||
      isMissingUniqueConstraintError(primaryRes.error)
        ? `Unable to save Entry GIF settings (${formatSupabaseEntryGifError(primaryRes.error)}). Ensure public.user_customizations(profile_id) has a non-partial UNIQUE constraint and required Entry GIF columns.`
        : formatSupabaseEntryGifError(primaryRes.error),
  };
}
