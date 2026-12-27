import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Link, Navigate} from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  MousePointer2,
  Music,
  Palette,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trash2,
  Upload,
  User,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {auth} from '../lib/firebase';
import {
  clampDiscordActivityZIndex,
  clampEntryGifChromaTolerance,
  clampEntryGifDurationMs,
  clampEntryGifFadeMs,
  clampEntryGifOpacity,
  clampSnowBurstCount,
  clampSnowFlakeSize,
  clampSnowTrailLength,
  CursorEffectType,
  CustomCursorStyle,
  DEFAULT_CURSOR_EFFECT,
  DISCORD_ACTIVITY_Z_DEFAULT,
  DISCORD_ACTIVITY_Z_MAX,
  DISCORD_ACTIVITY_Z_MIN,
  DiscordActivitySnapshot,
  ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT,
  ENTRY_GIF_CHROMA_TOLERANCE_MAX,
  ENTRY_GIF_CHROMA_TOLERANCE_MIN,
  ENTRY_GIF_DURATION_DEFAULT_MS,
  ENTRY_GIF_DURATION_MAX_MS,
  ENTRY_GIF_DURATION_MIN_MS,
  ENTRY_GIF_FADE_DEFAULT_MS,
  ENTRY_GIF_FADE_MAX_MS,
  ENTRY_GIF_FADE_MIN_MS,
  ENTRY_GIF_OPACITY_DEFAULT,
  ENTRY_GIF_OPACITY_MAX,
  ENTRY_GIF_OPACITY_MIN,
  fetchEntryGifCustomization,
  GlobalNameEffect,
  hasPremiumAccess,
  MusicCardPosition,
  normalizeDiscordActivityPosition,
  PageTitleMode,
  ProfileLinkItem,
  ProfileRecord,
  sanitizeCursorEffect,
  saveEntryGifCustomization,
  SNOW_BURST_COUNT_DEFAULT,
  SNOW_BURST_COUNT_MAX,
  SNOW_BURST_COUNT_MIN,
  SNOW_FLAKE_SIZE_DEFAULT,
  SNOW_FLAKE_SIZE_MAX,
  SNOW_FLAKE_SIZE_MIN,
  SNOW_TRAIL_LENGTH_DEFAULT,
  SNOW_TRAIL_LENGTH_MAX,
  SNOW_TRAIL_LENGTH_MIN,
  SocialPresetKey,
  verifyAdminAccessInSupabase,
} from '../lib/supabase';
import {uploadToCloudinary} from '../lib/cloudinaryUpload.js';
import {
  isGifOrVideoFile,
  isVideoMediaUrl,
  optimizeMediaFile,
  toOptimizedCloudinaryMp4Url,
} from '../lib/mediaOptimizer';
import {
  compressImageToWebp1080p,
  optimizeImageUrl,
  optimizeVideoUrl,
} from '../utils/mediaOptimizer';
import {sanitizeExternalUrl} from '../lib/domain';
import {SmartImage} from '../components/CloudinaryMedia';
import {EntryGifOverlay} from '../components/EntryGifOverlay';
import {LoadingSpinner} from '../components/LoadingSpinner';
import {
  ALLOWED_PROFILE_FONTS,
  GLOBAL_NAME_EFFECTS,
  ProfileView,
  sanitizeFontFamily,
  sanitizeHexColor,
  useAnimatedPageTitle,
} from '../components/ProfileView';
import {
  MUSIC_POSITIONS,
  MUSIC_STYLES,
  normalizeMusicPosition,
} from '../components/MusicPlayerCard';
import {
  DISCORD_ACTIVITY_POSITIONS,
  parseDiscordActivity,
} from '../components/DiscordActivityCard';
import {useRealtimeDiscordActivity} from '../hooks/useRealtimeDiscordActivity';
import {
  UserCustomizationsRealtimePatch,
  useRealtimeUserCustomizations,
} from '../hooks/useRealtimeUserCustomizations';
import {
  DiscordAvatarSyncResponse,
  formatDiscordSyncFailureMessage,
  useDiscordAvatarSync,
} from '../hooks/useDiscordAvatarSync';
import {CURSOR_STYLES} from '../components/CustomCursorLayer';
import {
  getPresetMeta,
  inferPresetFromLink,
  SOCIAL_PRESETS,
  SocialPresetIcon,
} from '../components/SocialPresetIcons';
import {
  checkUsernameAvailability,
  sanitizeHandle,
} from '../utils/usernameRegistry';

type DashboardTab =
  | 'general'
  | 'appearance'
  | 'audio'
  | 'links'
  | 'discord'
  | 'connections';

function GoogleBadgeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-4 h-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.05 3.02l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.49 0-.72-.06-1.41-.19-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.31-2.57c-.91.61-2.08.98-3.44.98-2.64 0-4.88-1.78-5.68-4.18H2.9v2.64A10 10 0 0 0 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.32 13.77A5.99 5.99 0 0 1 6 12c0-.61.11-1.21.32-1.77V7.59H2.9A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.41l3.24-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.02 14.74 2 12 2a10 10 0 0 0-9.1 5.59l3.42 2.64c.8-2.4 3.04-4.18 5.68-4.18z"
      />
    </svg>
  );
}

const TABS: {id: DashboardTab; label: string; icon: typeof User}[] = [
  {id: 'general', label: 'General', icon: User},
  {id: 'appearance', label: 'Appearance', icon: Palette},
  {id: 'audio', label: 'Audio', icon: Music},
  {id: 'links', label: 'Links', icon: Link2},
  {id: 'discord', label: 'Discord Activity', icon: MessageCircle},
  {id: 'connections', label: 'Connections', icon: ShieldCheck},
];

function LiveTabTitleBadge({profile}: {profile: ProfileRecord}) {
  const title = useAnimatedPageTitle(profile);
  return (
    <span
      title={`Browser Tab Title: ${title}`}
      className="hidden sm:inline-block max-w-[115px] truncate rounded bg-[#160b29] border border-purple-500/20 px-2 py-0.5 font-mono text-[10px] text-slate-300"
    >
      {title}
    </span>
  );
}

export function DashboardPage() {
  const {
    activeProfile,
    firebaseUser,
    loading,
    startDiscordOAuth,
    linkGoogleAccount,
    changeUsername,
    updateOwnProfile,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<DashboardTab>('general');

  // General & Account state
  const [draftUsername, setDraftUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken';
    message?: string;
  }>({state: 'idle'});
  const [updatingUsername, setUpdatingUsername] = useState(false);

  const [globalName, setGlobalName] = useState('');
  const [globalNameTypewriter, setGlobalNameTypewriter] = useState(false);
  const [globalNameTexts, setGlobalNameTexts] = useState<string[]>([]);
  const [globalNameEffect, setGlobalNameEffect] =
    useState<GlobalNameEffect>('none');
  const [globalNameColor, setGlobalNameColor] = useState('#ffffff');
  const [globalNameGlow, setGlobalNameGlow] = useState(false);

  const [pageTitleMode, setPageTitleMode] =
    useState<PageTitleMode>('global_name');
  const [pageTitleTypewriter, setPageTitleTypewriter] = useState(false);
  const [pageTitleTexts, setPageTitleTexts] = useState<string[]>([]);

  const [avatarUrl, setAvatarUrl] = useState('');
  const [bio, setBio] = useState('');
  const [typewriterEnabled, setTypewriterEnabled] = useState(false);
  const [typewriterTexts, setTypewriterTexts] = useState<string[]>([]);
  const [clickToEnterEnabled, setClickToEnterEnabled] = useState(true);
  const [clickToEnterText, setClickToEnterText] = useState('Click to Enter');
  const [entryGifEnabled, setEntryGifEnabled] = useState(false);
  const [entryGifUrl, setEntryGifUrl] = useState('');
  const [entryGifFadeMs, setEntryGifFadeMs] = useState(
    ENTRY_GIF_FADE_DEFAULT_MS,
  );
  const [entryGifDurationMs, setEntryGifDurationMs] = useState(
    ENTRY_GIF_DURATION_DEFAULT_MS,
  );
  const [entryGifOpacity, setEntryGifOpacity] = useState(
    ENTRY_GIF_OPACITY_DEFAULT,
  );
  const [entryGifRemoveGreen, setEntryGifRemoveGreen] = useState(false);
  const [entryGifChromaTolerance, setEntryGifChromaTolerance] = useState(
    ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT,
  );
  const [entryMusicStartWithSplash, setEntryMusicStartWithSplash] =
    useState(false);
  const [entryGifPreviewNonce, setEntryGifPreviewNonce] = useState<
    number | null
  >(null);
  const [showViewsCount, setShowViewsCount] = useState(true);

  // Appearance & Background + Custom Cursor state
  const [bgType, setBgType] = useState<'none' | 'image' | 'video'>('none');
  const [bgUrl, setBgUrl] = useState('');
  const [bgPublicId, setBgPublicId] = useState('');
  const [bgOpacity, setBgOpacity] = useState(55);
  const [bgBlur, setBgBlur] = useState(0);
  const [cardOpacity, setCardOpacity] = useState(88);
  const [cardBlur, setCardBlur] = useState(16);
  const [accentColor, setAccentColor] = useState('#8b5cf6');
  const [fontFamily, setFontFamily] = useState<string>('Plus Jakarta Sans');
  const [customCursorEnabled, setCustomCursorEnabled] = useState(false);
  const [customCursorStyle, setCustomCursorStyle] =
    useState<CustomCursorStyle>('dot_ring');
  const [customCursorUrl, setCustomCursorUrl] = useState('');
  const [cursorEffect, setCursorEffect] = useState<CursorEffectType>(
    DEFAULT_CURSOR_EFFECT,
  );
  const [lightningCursorColor, setLightningCursorColor] = useState('#f43f5e');
  const [lightningTrailLength, setLightningTrailLength] = useState(120);
  const [snowTrailLength, setSnowTrailLength] = useState(
    SNOW_TRAIL_LENGTH_DEFAULT,
  );
  const [snowFlakeSize, setSnowFlakeSize] = useState(SNOW_FLAKE_SIZE_DEFAULT);
  const [snowBurstCount, setSnowBurstCount] = useState(
    SNOW_BURST_COUNT_DEFAULT,
  );

  // Audio state
  const [musicCardEnabled, setMusicCardEnabled] = useState(true);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [musicUrl, setMusicUrl] = useState('');
  const [musicCover, setMusicCover] = useState('');
  const [musicAutoplay, setMusicAutoplay] = useState(false);
  const [musicPosition, setMusicPosition] =
    useState<MusicCardPosition>('profile_card_on');
  const [musicStyle, setMusicStyle] = useState<number>(1);
  const [musicShowCover, setMusicShowCover] = useState(true);
  const [musicShowProgress, setMusicShowProgress] = useState(true);
  const [musicShowCountdown, setMusicShowCountdown] = useState(true);
  const [musicShowControls, setMusicShowControls] = useState(true);
  const [musicShowTitle, setMusicShowTitle] = useState(true);
  const [musicShowArtist, setMusicShowArtist] = useState(true);

  // Links state
  const [links, setLinks] = useState<ProfileLinkItem[]>([]);

  // Discord Activity state
  const [discordActivity, setDiscordActivity] =
    useState<ProfileRecord['discord_activity']>(null);
  const [discordActivityEnabled, setDiscordActivityEnabled] = useState(true);
  const [discordActivityPosition, setDiscordActivityPosition] =
    useState<MusicCardPosition>('profile_card_bottom');
  const [discordActivityZIndex, setDiscordActivityZIndex] = useState<number>(
    DISCORD_ACTIVITY_Z_DEFAULT,
  );

  // UI feedback states
  const [uploadingField, setUploadingField] = useState<
    'bg' | 'audio' | 'cover' | 'avatar' | 'cursor' | 'entry_gif' | null
  >(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [uploadingLinkIconIdx, setUploadingLinkIconIdx] = useState<
    number | null
  >(null);
  const [linkIconProgress, setLinkIconProgress] = useState<number | null>(null);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [verifiedIsAdmin, setVerifiedIsAdmin] = useState(false);
  const [showCursorUpgradePrompt, setShowCursorUpgradePrompt] = useState(false);
  const [useDiscordAvatar, setUseDiscordAvatar] = useState(false);
  const [discordAvatarDecoration, setDiscordAvatarDecoration] =
    useState(false);
  const [syncedDiscordAvatarUrl, setSyncedDiscordAvatarUrl] = useState<
    string | null
  >(null);
  const [syncedDiscordDecorationUrl, setSyncedDiscordDecorationUrl] = useState<
    string | null
  >(null);
  const [discordSyncedAt, setDiscordSyncedAt] = useState<string | null>(null);
  const [syncingDiscordAvatar, setSyncingDiscordAvatar] = useState(false);
  const [discordSyncError, setDiscordSyncError] = useState<string>('');
  const hydratedProfileIdRef = useRef<string | null>(null);
  const lastSavedEntryGifRef = useRef<{
    entry_gif_enabled: boolean;
    entry_gif_url: string;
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
  }>({
    entry_gif_enabled: false,
    entry_gif_url: '',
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
  });

  useEffect(() => {
    if (!activeProfile) {
      hydratedProfileIdRef.current = null;
      return;
    }
    if (hydratedProfileIdRef.current === activeProfile.id) {
      return;
    }
    hydratedProfileIdRef.current = activeProfile.id;
    setDraftUsername(activeProfile.username);
    setUsernameStatus({state: 'idle'});
    setGlobalName(activeProfile.global_name ?? activeProfile.username);
    setGlobalNameTypewriter(Boolean(activeProfile.global_name_typewriter));
    setGlobalNameTexts(
      Array.isArray(activeProfile.global_name_texts)
        ? [...activeProfile.global_name_texts]
        : [],
    );
    setGlobalNameEffect(activeProfile.global_name_effect ?? 'none');
    setGlobalNameColor(
      sanitizeHexColor(activeProfile.global_name_color, '#ffffff'),
    );
    setGlobalNameGlow(Boolean(activeProfile.global_name_glow));

    setPageTitleMode(
      activeProfile.page_title_mode === 'username' ? 'username' : 'global_name',
    );
    setPageTitleTypewriter(Boolean(activeProfile.page_title_typewriter));
    setPageTitleTexts(
      Array.isArray(activeProfile.page_title_texts)
        ? [...activeProfile.page_title_texts]
        : [],
    );

    setAvatarUrl(activeProfile.avatar_url ?? '');
    setBio(activeProfile.bio ?? '');
    setTypewriterEnabled(Boolean(activeProfile.typewriter_enabled));
    setTypewriterTexts(
      Array.isArray(activeProfile.typewriter_texts)
        ? [...activeProfile.typewriter_texts]
        : [],
    );
    setClickToEnterEnabled(activeProfile.click_to_enter_enabled !== false);
    setClickToEnterText(
      activeProfile.click_to_enter_text?.trim() || 'Click to Enter',
    );
    setShowViewsCount(activeProfile.show_views_count !== false);

    setBgType(activeProfile.bg_type ?? 'none');
    setBgUrl(activeProfile.bg_url ?? '');
    setBgPublicId(activeProfile.bg_public_id ?? '');
    setBgOpacity(activeProfile.bg_opacity ?? 55);
    setBgBlur(activeProfile.bg_blur ?? 0);
    setCardOpacity(activeProfile.card_opacity ?? 88);
    setCardBlur(activeProfile.card_blur ?? 16);
    setAccentColor(
      sanitizeHexColor(
        activeProfile.accent_color || activeProfile.theme_color,
      ),
    );
    setFontFamily(sanitizeFontFamily(activeProfile.font_family));
    setCustomCursorEnabled(Boolean(activeProfile.custom_cursor_enabled));
    setCustomCursorStyle(activeProfile.custom_cursor_style ?? 'dot_ring');
    setCustomCursorUrl(activeProfile.custom_cursor_url ?? '');
    setLightningCursorColor(
      sanitizeHexColor(activeProfile.lightning_cursor_color, '#f43f5e'),
    );
    setLightningTrailLength(
      Math.min(
        300,
        Math.max(
          30,
          Math.round(Number(activeProfile.lightning_trail_length ?? 120) || 120),
        ),
      ),
    );

    setMusicCardEnabled(activeProfile.music_card_enabled !== false);
    setMusicTitle(activeProfile.music_title ?? '');
    setMusicArtist(activeProfile.music_artist ?? '');
    setMusicUrl(activeProfile.music_url ?? '');
    setMusicCover(activeProfile.music_cover ?? '');
    setMusicAutoplay(Boolean(activeProfile.music_autoplay));
    setMusicPosition(normalizeMusicPosition(activeProfile.music_position));
    setMusicStyle(Math.min(5, Math.max(1, Number(activeProfile.music_style || 1))));
    setMusicShowCover(activeProfile.music_show_cover !== false);
    setMusicShowProgress(activeProfile.music_show_progress !== false);
    setMusicShowCountdown(activeProfile.music_show_countdown !== false);
    setMusicShowControls(activeProfile.music_show_controls !== false);
    setMusicShowTitle(activeProfile.music_show_title !== false);
    setMusicShowArtist(activeProfile.music_show_artist !== false);

    setLinks(
      Array.isArray(activeProfile.links)
        ? activeProfile.links.map((item) => ({
            ...item,
            preset: inferPresetFromLink(item),
          }))
        : [],
    );

    setDiscordActivity(activeProfile.discord_activity ?? null);
    setDiscordActivityEnabled(activeProfile.discord_activity_enabled !== false);
    setDiscordActivityPosition(
      normalizeDiscordActivityPosition(activeProfile.discord_activity_position),
    );
    setDiscordActivityZIndex(
      clampDiscordActivityZIndex(activeProfile.discord_activity_z_index),
    );
  }, [activeProfile]);

  useEffect(() => {
    if (!activeProfile) return;
    setDiscordActivity(activeProfile.discord_activity ?? null);
  }, [activeProfile, activeProfile?.discord_activity]);

  // Load Entry GIF & Cursor Effect settings exclusively from `user_customizations`
  // Load Entry GIF, Cursor Effect & Discord Avatar Auto-Sync settings from `user_customizations`
  useEffect(() => {
    if (!activeProfile?.id) {
      setEntryGifEnabled(false);
      setEntryGifUrl('');
      setEntryGifFadeMs(ENTRY_GIF_FADE_DEFAULT_MS);
      setEntryGifDurationMs(ENTRY_GIF_DURATION_DEFAULT_MS);
      setEntryGifOpacity(ENTRY_GIF_OPACITY_DEFAULT);
      setEntryGifRemoveGreen(false);
      setEntryGifChromaTolerance(ENTRY_GIF_CHROMA_TOLERANCE_DEFAULT);
      setEntryMusicStartWithSplash(false);
      setCursorEffect(DEFAULT_CURSOR_EFFECT);
      setSnowTrailLength(SNOW_TRAIL_LENGTH_DEFAULT);
      setSnowFlakeSize(SNOW_FLAKE_SIZE_DEFAULT);
      setSnowBurstCount(SNOW_BURST_COUNT_DEFAULT);
      setUseDiscordAvatar(false);
      setDiscordAvatarDecoration(false);
      setSyncedDiscordAvatarUrl(null);
      setSyncedDiscordDecorationUrl(null);
      setDiscordSyncedAt(null);
      lastSavedEntryGifRef.current = {
        entry_gif_enabled: false,
        entry_gif_url: '',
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
      };
      return;
    }

    let cancelled = false;
    fetchEntryGifCustomization(activeProfile.id, activeProfile.discord_id).then(
      (res) => {
        if (cancelled) return;
        if (res.error) {
          setErrorMessage(res.error);
        }
        const nextEnabled = res.data.entry_gif_enabled === true;
        const nextUrl = res.data.entry_gif_url ?? '';
        const nextFadeMs = clampEntryGifFadeMs(res.data.entry_gif_fade_ms);
        const nextDurationMs = clampEntryGifDurationMs(
          res.data.entry_gif_duration_ms,
        );
        const nextOpacity = clampEntryGifOpacity(res.data.entry_gif_opacity);
        const nextRemoveGreen = res.data.entry_gif_remove_green === true;
        const nextChromaTolerance = clampEntryGifChromaTolerance(
          res.data.entry_gif_chroma_tolerance,
        );
        const nextStartMusicWithSplash =
          res.data.entry_music_start_with_splash === true;
        const nextCursorEffect = sanitizeCursorEffect(res.data.cursor_effect);
        const nextSnowTrailLength = clampSnowTrailLength(
          res.data.snow_trail_length,
        );
        const nextSnowFlakeSize = clampSnowFlakeSize(res.data.snow_flake_size);
        const nextSnowBurstCount = clampSnowBurstCount(
          res.data.snow_burst_count,
        );
        const nextUseDiscordAvatar = res.data.use_discord_avatar === true;
        const nextDiscordAvatarDecoration =
          res.data.discord_avatar_decoration === true;

        setEntryGifEnabled(nextEnabled);
        setEntryGifUrl(nextUrl);
        setEntryGifFadeMs(nextFadeMs);
        setEntryGifDurationMs(nextDurationMs);
        setEntryGifOpacity(nextOpacity);
        setEntryGifRemoveGreen(nextRemoveGreen);
        setEntryGifChromaTolerance(nextChromaTolerance);
        setEntryMusicStartWithSplash(nextStartMusicWithSplash);
        setCursorEffect(nextCursorEffect);
        setSnowTrailLength(nextSnowTrailLength);
        setSnowFlakeSize(nextSnowFlakeSize);
        setSnowBurstCount(nextSnowBurstCount);
        setUseDiscordAvatar(nextUseDiscordAvatar);
        setDiscordAvatarDecoration(nextDiscordAvatarDecoration);
        setSyncedDiscordAvatarUrl(res.data.avatar_url ?? null);
        setSyncedDiscordDecorationUrl(res.data.avatar_decoration_url ?? null);
        setDiscordSyncedAt(res.data.discord_synced_at ?? null);
        lastSavedEntryGifRef.current = {
          entry_gif_enabled: nextEnabled,
          entry_gif_url: nextUrl,
          entry_gif_fade_ms: nextFadeMs,
          entry_gif_duration_ms: nextDurationMs,
          entry_gif_opacity: nextOpacity,
          entry_gif_remove_green: nextRemoveGreen,
          entry_gif_chroma_tolerance: nextChromaTolerance,
          entry_music_start_with_splash: nextStartMusicWithSplash,
          cursor_effect: nextCursorEffect,
          snow_trail_length: nextSnowTrailLength,
          snow_flake_size: nextSnowFlakeSize,
          snow_burst_count: nextSnowBurstCount,
          use_discord_avatar: nextUseDiscordAvatar,
          discord_avatar_decoration: nextDiscordAvatarDecoration,
        };
      },
    );

    return () => {
      cancelled = true;
    };
  }, [activeProfile?.id, activeProfile?.discord_id]);

  const handleRealtimeCustomizationPatch = useCallback(
    (patch: UserCustomizationsRealtimePatch) => {
      if ('avatar_url' in patch) {
        setSyncedDiscordAvatarUrl(patch.avatar_url ?? null);
      }
      if ('avatar_decoration_url' in patch) {
        setSyncedDiscordDecorationUrl(patch.avatar_decoration_url ?? null);
      }
      if (patch.discord_synced_at !== undefined) {
        setDiscordSyncedAt(patch.discord_synced_at);
      }
    },
    [],
  );

  useRealtimeUserCustomizations({
    profileId: activeProfile?.id ?? null,
    onUpdate: handleRealtimeCustomizationPatch,
  });

  const handleDiscordAvatarSynced = useCallback(
    (result: DiscordAvatarSyncResponse) => {
      if (!result.ok) return;
      setDiscordSyncError('');
      if (result.updated) {
        if (result.avatar_url !== undefined) {
          setSyncedDiscordAvatarUrl(result.avatar_url);
        }
        if (result.avatar_decoration_url !== undefined) {
          setSyncedDiscordDecorationUrl(result.avatar_decoration_url);
        }
      }
      if (result.discord_synced_at !== undefined) {
        setDiscordSyncedAt(result.discord_synced_at);
      }
    },
    [],
  );

  const handleDiscordAvatarSyncError = useCallback(
    (result: DiscordAvatarSyncResponse) => {
      const code = result.code || '';
      const isImportantFailure =
        code === 'missing_env' ||
        code === 'discord_401_403_404' ||
        code === 'supabase_rls_or_schema' ||
        code === 'row_not_found' ||
        result.status === 401 ||
        result.status === 403;
      if (!isImportantFailure) return;
      const msg = formatDiscordSyncFailureMessage(result);
      setDiscordSyncError(msg);
      setErrorMessage(msg);
    },
    [],
  );

  const {syncNow: syncDiscordAvatarNow} = useDiscordAvatarSync({
    profileId: activeProfile?.id ?? null,
    userId: activeProfile?.firebase_uid ?? null,
    discordId: activeProfile?.discord_id ?? null,
    useDiscordAvatar,
    discordAvatarDecoration,
    discordSyncedAt,
    onSynced: handleDiscordAvatarSynced,
    onError: handleDiscordAvatarSyncError,
  });

  // Re-verify Admin permission directly against Supabase profiles
  useEffect(() => {
    if (!activeProfile) {
      setVerifiedIsAdmin(false);
      return;
    }

    const verifiedFirebaseUid =
      auth?.currentUser?.uid ??
      firebaseUser?.uid ??
      activeProfile.firebase_uid ??
      null;
    const verifiedDiscordId = activeProfile.discord_id ?? null;

    if (!verifiedFirebaseUid && !verifiedDiscordId) {
      setVerifiedIsAdmin(false);
      return;
    }

    let cancelled = false;
    verifyAdminAccessInSupabase({
      firebaseUid: verifiedFirebaseUid,
      discordId: verifiedDiscordId,
    })
      .then((res) => {
        if (!cancelled) {
          setVerifiedIsAdmin(res.isAdmin === true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedIsAdmin(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeProfile,
    activeProfile?.firebase_uid,
    activeProfile?.discord_id,
    firebaseUser?.uid,
  ]);

  // Real-time debounced username availability check (excluding own profile ID)
  useEffect(() => {
    if (!activeProfile) return;
    const cleaned = sanitizeHandle(draftUsername);
    if (!cleaned || cleaned === activeProfile.username.toLowerCase()) {
      setUsernameStatus({state: 'idle'});
      return;
    }

    setUsernameStatus({state: 'checking'});
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(cleaned, activeProfile.id);
      if (cancelled) return;
      if (res.available) {
        setUsernameStatus({
          state: 'available',
          message: 'Available to claim',
        });
      } else {
        setUsernameStatus({
          state: 'taken',
          message: res.message || 'Already taken',
        });
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draftUsername, activeProfile]);

  const canUsePremiereCursor = hasPremiumAccess(
    activeProfile,
    verifiedIsAdmin,
  );

  const liveDraftProfile: ProfileRecord | null = useMemo(() => {
    if (!activeProfile) return null;
    const canUsePremium = hasPremiumAccess(activeProfile, verifiedIsAdmin);
    const activePreviewCursorEffect: CursorEffectType = canUsePremium
      ? sanitizeCursorEffect(cursorEffect)
      : 'none';
    return {
      ...activeProfile,
      is_admin: verifiedIsAdmin || Boolean(activeProfile.is_admin),
      username: sanitizeHandle(draftUsername) || activeProfile.username,
      global_name: globalName.trim() || activeProfile.username,
      global_name_typewriter: globalNameTypewriter,
      global_name_texts: globalNameTexts,
      global_name_effect: globalNameEffect,
      global_name_color: globalNameColor,
      global_name_glow: globalNameGlow,
      page_title_mode: pageTitleMode,
      page_title_typewriter: pageTitleTypewriter,
      page_title_texts: pageTitleTexts,
      custom_cursor_enabled: customCursorEnabled,
      custom_cursor_style: customCursorStyle,
      custom_cursor_url: customCursorUrl.trim() || null,
      cursor_effect: activePreviewCursorEffect,
      snow_trail_length: clampSnowTrailLength(snowTrailLength),
      snow_flake_size: clampSnowFlakeSize(snowFlakeSize),
      snow_burst_count: clampSnowBurstCount(snowBurstCount),
      lightning_cursor_enabled: activePreviewCursorEffect === 'lightning',
      lightning_cursor_color: lightningCursorColor,
      lightning_trail_length: lightningTrailLength,
      avatar_url: useDiscordAvatar
        ? discordSyncedAt || syncedDiscordAvatarUrl !== null
          ? syncedDiscordAvatarUrl
          : (activeProfile.discord_avatar ?? (avatarUrl.trim() || null))
        : (avatarUrl.trim() || null),
      avatar_decoration_url: discordAvatarDecoration
        ? discordSyncedAt || syncedDiscordDecorationUrl !== null
          ? syncedDiscordDecorationUrl
          : (activeProfile.discord_avatar_decoration ??
            activeProfile.avatar_decoration_url ??
            null)
        : activeProfile.avatar_decoration_url,
      use_discord_avatar: useDiscordAvatar,
      discord_avatar_decoration_enabled: discordAvatarDecoration,
      discord_synced_at: discordSyncedAt,
      bio,
      typewriter_enabled: typewriterEnabled,
      typewriter_texts: typewriterTexts,
      click_to_enter_enabled: clickToEnterEnabled,
      click_to_enter_text: clickToEnterText.trim() || 'Click to Enter',
      entry_gif_enabled: entryGifEnabled,
      entry_gif_url: entryGifUrl.trim() || null,
      entry_gif_fade_ms: clampEntryGifFadeMs(entryGifFadeMs),
      entry_gif_opacity: clampEntryGifOpacity(entryGifOpacity),
      show_profile_link: false,
      show_views_count: showViewsCount,
      bg_type: bgType,
      bg_url: bgType === 'none' ? null : bgUrl.trim() || null,
      bg_public_id: bgType === 'none' ? null : bgPublicId.trim() || null,
      bg_opacity: bgOpacity,
      bg_blur: bgBlur,
      card_opacity: cardOpacity,
      card_blur: cardBlur,
      accent_color: accentColor,
      theme_color: accentColor,
      font_family: fontFamily,
      music_card_enabled: musicCardEnabled,
      music_title: musicTitle.trim() || null,
      music_artist: musicArtist.trim() || null,
      music_url: musicUrl.trim() || null,
      music_cover: musicCover.trim() || null,
      music_autoplay: musicAutoplay,
      music_position: musicPosition,
      music_style: musicStyle,
      music_show_cover: musicShowCover,
      music_show_progress: musicShowProgress,
      music_show_countdown: musicShowCountdown,
      music_show_controls: musicShowControls,
      music_show_title: musicShowTitle,
      music_show_artist: musicShowArtist,
      discord_activity: discordActivity,
      discord_activity_enabled: discordActivityEnabled,
      discord_activity_position: discordActivityPosition,
      discord_activity_z_index: clampDiscordActivityZIndex(
        discordActivityZIndex,
      ),
      links,
    };
  }, [
    activeProfile,
    verifiedIsAdmin,
    draftUsername,
    globalName,
    globalNameTypewriter,
    globalNameTexts,
    globalNameEffect,
    globalNameColor,
    globalNameGlow,
    pageTitleMode,
    pageTitleTypewriter,
    pageTitleTexts,
    customCursorEnabled,
    customCursorStyle,
    customCursorUrl,
    cursorEffect,
    snowTrailLength,
    snowFlakeSize,
    snowBurstCount,
    lightningCursorColor,
    lightningTrailLength,
    avatarUrl,
    useDiscordAvatar,
    discordAvatarDecoration,
    syncedDiscordAvatarUrl,
    syncedDiscordDecorationUrl,
    discordSyncedAt,
    bio,
    typewriterEnabled,
    typewriterTexts,
    clickToEnterEnabled,
    clickToEnterText,
    entryGifEnabled,
    entryGifUrl,
    entryGifFadeMs,
    entryGifOpacity,
    showViewsCount,
    bgType,
    bgUrl,
    bgPublicId,
    bgOpacity,
    bgBlur,
    cardOpacity,
    cardBlur,
    accentColor,
    fontFamily,
    musicCardEnabled,
    musicTitle,
    musicArtist,
    musicUrl,
    musicCover,
    musicAutoplay,
    musicPosition,
    musicStyle,
    musicShowCover,
    musicShowProgress,
    musicShowCountdown,
    musicShowControls,
    musicShowTitle,
    musicShowArtist,
    discordActivity,
    discordActivityEnabled,
    discordActivityPosition,
    discordActivityZIndex,
    links,
  ]);

  const lastBaselineDiscordRef = useRef<{
    enabled: boolean;
    position: MusicCardPosition;
    zIndex: number;
  }>({
    enabled: true,
    position: 'profile_card_bottom',
    zIndex: DISCORD_ACTIVITY_Z_DEFAULT,
  });

  useEffect(() => {
    if (!activeProfile) return;
    lastBaselineDiscordRef.current = {
      enabled: activeProfile.discord_activity_enabled !== false,
      position: normalizeDiscordActivityPosition(
        activeProfile.discord_activity_position,
      ),
      zIndex: clampDiscordActivityZIndex(activeProfile.discord_activity_z_index),
    };
  }, [
    activeProfile,
    activeProfile?.discord_activity_enabled,
    activeProfile?.discord_activity_position,
    activeProfile?.discord_activity_z_index,
  ]);

  const handleRealtimeDiscordUpdate = useCallback(
    (patch: DiscordActivitySnapshot) => {
      if ('discord_activity' in patch) {
        setDiscordActivity(patch.discord_activity ?? null);
      }
      if ('discord_activity_enabled' in patch) {
        const nextEnabled = patch.discord_activity_enabled !== false;
        if (nextEnabled !== lastBaselineDiscordRef.current.enabled) {
          lastBaselineDiscordRef.current.enabled = nextEnabled;
          setDiscordActivityEnabled(nextEnabled);
        }
      }
      if ('discord_activity_position' in patch) {
        const nextPosition = normalizeDiscordActivityPosition(
          patch.discord_activity_position,
        );
        if (nextPosition !== lastBaselineDiscordRef.current.position) {
          lastBaselineDiscordRef.current.position = nextPosition;
          setDiscordActivityPosition(nextPosition);
        }
      }
      if ('discord_activity_z_index' in patch) {
        const nextZIndex = clampDiscordActivityZIndex(
          patch.discord_activity_z_index,
        );
        if (nextZIndex !== lastBaselineDiscordRef.current.zIndex) {
          lastBaselineDiscordRef.current.zIndex = nextZIndex;
          setDiscordActivityZIndex(nextZIndex);
        }
      }
    },
    [],
  );

  useRealtimeDiscordActivity({
    profileId: activeProfile?.id ?? null,
    onUpdate: handleRealtimeDiscordUpdate,
  });

  const liveBotActivity = useMemo(
    () => parseDiscordActivity(discordActivity),
    [discordActivity],
  );

  if (loading) {
    return <LoadingSpinner label="Loading your dashboard..." />;
  }

  if (!activeProfile || !liveDraftProfile) {
    return <Navigate to="/login" replace />;
  }

  const profilePath = `/${encodeURIComponent(activeProfile.username)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/${activeProfile.username}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleUpdateUsername = async () => {
    setErrorMessage('');
    setSaveMessage('');
    const cleaned = sanitizeHandle(draftUsername);
    if (cleaned === activeProfile.username.toLowerCase()) return;

    setUpdatingUsername(true);
    try {
      const updated = await changeUsername(cleaned);
      setSaveMessage(`Username updated to clouskee.pp/${updated.username}.`);
      setUsernameStatus({state: 'idle'});
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to update username.',
      );
    } finally {
      setUpdatingUsername(false);
    }
  };

  const getSessionIdentity = () => ({
    firebaseUid:
      auth?.currentUser?.uid ??
      firebaseUser?.uid ??
      activeProfile.firebase_uid ??
      null,
    discordId: activeProfile.discord_id ?? null,
  });

  const clearMediaInDraftAndDb = async (
    target: 'bg' | 'audio' | 'cover' | 'avatar' | 'cursor' | 'entry_gif',
    nextBgType?: 'none' | 'image' | 'video',
  ) => {
    if (target === 'bg') {
      setBgUrl('');
      setBgPublicId('');
      if (nextBgType) {
        setBgType(nextBgType);
      }
      await updateOwnProfile({
        ...(nextBgType ? {bg_type: nextBgType} : {}),
        bg_url: null,
        bg_public_id: null,
      });
    } else if (target === 'avatar') {
      setAvatarUrl('');
      await updateOwnProfile({avatar_url: null});
    } else if (target === 'cursor') {
      setCustomCursorUrl('');
      await updateOwnProfile({custom_cursor_url: null});
    } else if (target === 'cover') {
      setMusicCover('');
      await updateOwnProfile({music_cover: null});
    } else if (target === 'audio') {
      setMusicUrl('');
      await updateOwnProfile({music_url: null});
    } else if (target === 'entry_gif') {
      setEntryGifUrl('');
      const nextFadeMs = clampEntryGifFadeMs(entryGifFadeMs);
      const nextDurationMs = clampEntryGifDurationMs(entryGifDurationMs);
      const nextOpacity = clampEntryGifOpacity(entryGifOpacity);
      const nextChromaTolerance = clampEntryGifChromaTolerance(
        entryGifChromaTolerance,
      );
      const effectiveCursorEffect: CursorEffectType = canUsePremiereCursor
        ? sanitizeCursorEffect(cursorEffect)
        : 'none';
      const nextSnowTrailLength = clampSnowTrailLength(snowTrailLength);
      const nextSnowFlakeSize = clampSnowFlakeSize(snowFlakeSize);
      const nextSnowBurstCount = clampSnowBurstCount(snowBurstCount);
      const res = await saveEntryGifCustomization(
        activeProfile.id,
        {
          entry_gif_enabled: entryGifEnabled,
          entry_gif_url: null,
          entry_gif_fade_in_ms: 0,
          entry_gif_fade_ms: nextFadeMs,
          entry_gif_duration_ms: nextDurationMs,
          entry_gif_opacity: nextOpacity,
          entry_gif_remove_green: entryGifRemoveGreen,
          entry_gif_chroma_tolerance: nextChromaTolerance,
          entry_music_start_with_splash: entryMusicStartWithSplash,
          cursor_effect: effectiveCursorEffect,
          snow_trail_length: nextSnowTrailLength,
          snow_flake_size: nextSnowFlakeSize,
          snow_burst_count: nextSnowBurstCount,
          use_discord_avatar: useDiscordAvatar,
          discord_avatar_decoration: discordAvatarDecoration,
        },
        getSessionIdentity(),
      );
      if (res.error) {
        throw new Error(res.error);
      }
      lastSavedEntryGifRef.current = {
        entry_gif_enabled: entryGifEnabled,
        entry_gif_url: '',
        entry_gif_fade_ms: nextFadeMs,
        entry_gif_duration_ms: nextDurationMs,
        entry_gif_opacity: nextOpacity,
        entry_gif_remove_green: entryGifRemoveGreen,
        entry_gif_chroma_tolerance: nextChromaTolerance,
        entry_music_start_with_splash: entryMusicStartWithSplash,
        cursor_effect: effectiveCursorEffect,
        snow_trail_length: nextSnowTrailLength,
        snow_flake_size: nextSnowFlakeSize,
        snow_burst_count: nextSnowBurstCount,
        use_discord_avatar: useDiscordAvatar,
        discord_avatar_decoration: discordAvatarDecoration,
      };
    }
  };

  const handleChangeBgType = async (nextType: 'none' | 'image' | 'video') => {
    if (nextType === bgType) return;
    setErrorMessage('');
    setSaveMessage('');
    try {
      await clearMediaInDraftAndDb('bg', nextType);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to clear previous background media.',
      );
    }
  };

  const handleRemoveMedia = async (
    target: 'bg' | 'audio' | 'cover' | 'avatar' | 'cursor' | 'entry_gif',
  ) => {
    setErrorMessage('');
    setSaveMessage('');
    try {
      await clearMediaInDraftAndDb(target);
      setSaveMessage('Previous media removed from your profile.');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to remove media.',
      );
    }
  };

  const handleMediaUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'bg' | 'audio' | 'cover' | 'avatar' | 'cursor' | 'entry_gif',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mediaInfo = isGifOrVideoFile(file);
    if (target === 'entry_gif' && !mediaInfo.isSupported) {
      setErrorMessage(
        'Please choose a valid .gif, .mp4, or .webm file for your entry splash.',
      );
      return;
    }

    setErrorMessage('');
    setSaveMessage('');
    setUploadingField(target);
    setUploadProgress(0);
    setUploadStatus('');
    try {
      const folderMap: Record<typeof target, string> = {
        bg: 'clouskee/backgrounds',
        avatar: 'clouskee/avatars',
        cursor: 'clouskee/cursors',
        cover: 'clouskee/covers',
        audio: 'clouskee/audio',
        entry_gif: 'clouskee/entry-gifs',
      };

      const shouldOptimizeVideoOrGif =
        (target === 'entry_gif' || target === 'bg') && mediaInfo.isSupported;
      const shouldCompressPhoto =
        target === 'avatar' ||
        target === 'cover' ||
        (target === 'bg' && !mediaInfo.isSupported);

      let fileToUpload: File = file;
      let optimizedWithFfmpeg = false;
      let compressedImageToWebp = false;
      let convertedToMp4 = false;
      let originalBytes = file.size;
      let outputBytes = file.size;

      if (shouldOptimizeVideoOrGif) {
        const result = await optimizeMediaFile(file, {
          mode: target === 'entry_gif' ? 'entry_splash' : 'background',
          stripAudio: true,
          onStatus: (status, pct) => {
            setUploadStatus(status);
            if (typeof pct === 'number') {
              setUploadProgress(pct);
            }
          },
        });
        fileToUpload = result.file;
        optimizedWithFfmpeg = result.optimizedWithFfmpeg;
        convertedToMp4 = result.convertedToMp4;
        originalBytes = result.originalSize;
        outputBytes = result.outputSize;
      } else if (shouldCompressPhoto) {
        setUploadStatus('Optimizing image (1080p WebP)...');
        fileToUpload = await compressImageToWebp1080p(file, {
          maxW: 1920,
          maxH: 1080,
          quality: 0.82,
        });
        compressedImageToWebp =
          fileToUpload !== file && fileToUpload.size < originalBytes;
        outputBytes = fileToUpload.size;
      }

      setUploadStatus('Uploading...');
      setUploadProgress(0);

      const uploadAsVideo =
        convertedToMp4 ||
        fileToUpload.type.startsWith('video/') ||
        (target === 'bg' && mediaInfo.isVideo);

      const resourceType =
        target === 'audio'
          ? 'auto'
          : uploadAsVideo
            ? 'video'
            : target === 'entry_gif'
              ? 'image'
              : undefined;

      const uploaded = await uploadToCloudinary(fileToUpload, {
        folder: folderMap[target],
        resourceType,
        onProgress: (pct) => setUploadProgress(pct),
      });

      let secureUrl = uploaded.secure_url;
      if (!secureUrl) {
        setErrorMessage('Upload failed to return a valid media asset.');
        return;
      }

      // If client-side ffmpeg.wasm was skipped/unavailable, deliver via Cloudinary optimized H.264 MP4
      if (shouldOptimizeVideoOrGif && !optimizedWithFfmpeg) {
        secureUrl = toOptimizedCloudinaryMp4Url(secureUrl, {
          maxWidth: target === 'entry_gif' ? 1280 : 1920,
          stripAudio: true,
        });
        convertedToMp4 = isVideoMediaUrl(secureUrl);
      }

      const formatSizeMb = (bytes: number) =>
        `${(bytes / (1024 * 1024)).toFixed(bytes < 1024 * 1024 ? 2 : 1)} MB`;
      const optimizationNote =
        (shouldOptimizeVideoOrGif &&
          optimizedWithFfmpeg &&
          outputBytes < originalBytes) ||
        (compressedImageToWebp && outputBytes < originalBytes)
          ? ` (${formatSizeMb(originalBytes)} → ${formatSizeMb(outputBytes)})`
          : '';

      if (target === 'bg') {
        const nextBgType =
          convertedToMp4 ||
          uploaded.resource_type === 'video' ||
          isVideoMediaUrl(secureUrl)
            ? 'video'
            : 'image';
        const nextPublicId = uploaded.public_id || '';
        setBgType(nextBgType);
        setBgUrl(secureUrl);
        setBgPublicId(nextPublicId);
        await updateOwnProfile({
          bg_type: nextBgType,
          bg_url: secureUrl,
          bg_public_id: nextPublicId || null,
        });
      } else if (target === 'audio') {
        setMusicUrl(secureUrl);
        await updateOwnProfile({music_url: secureUrl});
      } else if (target === 'cover') {
        setMusicCover(secureUrl);
        await updateOwnProfile({music_cover: secureUrl});
      } else if (target === 'avatar') {
        setAvatarUrl(secureUrl);
        setUseDiscordAvatar(false);
        await updateOwnProfile({avatar_url: secureUrl});
      } else if (target === 'cursor') {
        setCustomCursorUrl(secureUrl);
        setCustomCursorStyle('custom_image');
        await updateOwnProfile({
          custom_cursor_url: secureUrl,
          custom_cursor_style: 'custom_image',
        });
      } else if (target === 'entry_gif') {
        setEntryGifUrl(secureUrl);
        const nextFadeMs = clampEntryGifFadeMs(entryGifFadeMs);
        const nextDurationMs = clampEntryGifDurationMs(entryGifDurationMs);
        const nextOpacity = clampEntryGifOpacity(entryGifOpacity);
        const nextChromaTolerance = clampEntryGifChromaTolerance(
          entryGifChromaTolerance,
        );
        const effectiveCursorEffect: CursorEffectType = canUsePremiereCursor
          ? sanitizeCursorEffect(cursorEffect)
          : 'none';
        const nextSnowTrailLength = clampSnowTrailLength(snowTrailLength);
        const nextSnowFlakeSize = clampSnowFlakeSize(snowFlakeSize);
        const nextSnowBurstCount = clampSnowBurstCount(snowBurstCount);
        const res = await saveEntryGifCustomization(
          activeProfile.id,
          {
            entry_gif_enabled: entryGifEnabled,
            entry_gif_url: secureUrl,
            entry_gif_fade_in_ms: 0,
            entry_gif_fade_ms: nextFadeMs,
            entry_gif_duration_ms: nextDurationMs,
            entry_gif_opacity: nextOpacity,
            entry_gif_remove_green: entryGifRemoveGreen,
            entry_gif_chroma_tolerance: nextChromaTolerance,
            entry_music_start_with_splash: entryMusicStartWithSplash,
            cursor_effect: effectiveCursorEffect,
            snow_trail_length: nextSnowTrailLength,
            snow_flake_size: nextSnowFlakeSize,
            snow_burst_count: nextSnowBurstCount,
            use_discord_avatar: useDiscordAvatar,
            discord_avatar_decoration: discordAvatarDecoration,
          },
          getSessionIdentity(),
        );
        if (res.error) {
          throw new Error(res.error);
        }
        lastSavedEntryGifRef.current = {
          entry_gif_enabled: entryGifEnabled,
          entry_gif_url: secureUrl,
          entry_gif_fade_ms: nextFadeMs,
          entry_gif_duration_ms: nextDurationMs,
          entry_gif_opacity: nextOpacity,
          entry_gif_remove_green: entryGifRemoveGreen,
          entry_gif_chroma_tolerance: nextChromaTolerance,
          entry_music_start_with_splash: entryMusicStartWithSplash,
          cursor_effect: effectiveCursorEffect,
          snow_trail_length: nextSnowTrailLength,
          snow_flake_size: nextSnowFlakeSize,
          snow_burst_count: nextSnowBurstCount,
          use_discord_avatar: useDiscordAvatar,
          discord_avatar_decoration: discordAvatarDecoration,
        };
      }
      setSaveMessage(
        shouldOptimizeVideoOrGif
          ? `Optimized MP4 uploaded & synced${optimizationNote}.`
          : compressedImageToWebp
            ? `Compressed WebP uploaded & synced${optimizationNote}.`
            : 'Media uploaded & synced to your profile.',
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Upload failed. Please try selecting a different file.',
      );
    } finally {
      setUploadingField(null);
      setUploadProgress(null);
      setUploadStatus('');
    }
  };

  const handleSyncDiscord = () => {
    setErrorMessage('');
    setSaveMessage('');
    try {
      startDiscordOAuth({intent: 'link'});
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start Discord sync.',
      );
    }
  };

  const handleManualAvatarSync = async () => {
    if (!activeProfile?.discord_id) {
      handleSyncDiscord();
      return;
    }
    setErrorMessage('');
    setSaveMessage('');
    setDiscordSyncError('');
    setSyncingDiscordAvatar(true);
    try {
      const res = await syncDiscordAvatarNow(true);
      if (!res?.ok) {
        const msg = formatDiscordSyncFailureMessage(res);
        setDiscordSyncError(msg);
        setErrorMessage(msg);
        return;
      }
      setSaveMessage(
        res.updated
          ? 'Synced latest Discord avatar and decoration.'
          : 'Discord avatar and decoration are already up to date.',
      );
    } finally {
      setSyncingDiscordAvatar(false);
    }
  };

  const handleLinkGoogle = async () => {
    setErrorMessage('');
    setSaveMessage('');
    setLinkingGoogle(true);
    try {
      const linked = await linkGoogleAccount();
      if (!avatarUrl && linked.avatar_url) {
        setAvatarUrl(linked.avatar_url);
      }
      setSaveMessage('Google account linked to your Clouskee PP profile.');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to link Google account.',
      );
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleUploadLinkIcon = async (
    e: ChangeEvent<HTMLInputElement>,
    idx: number,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage('');
    setSaveMessage('');
    setUploadingLinkIconIdx(idx);
    setLinkIconProgress(0);
    try {
      const compressedIcon = await compressImageToWebp1080p(file, {
        maxW: 400,
        maxH: 400,
        quality: 0.82,
      });
      const uploaded = await uploadToCloudinary(compressedIcon, {
        folder: 'clouskee/icons',
        onProgress: (pct) => setLinkIconProgress(pct),
      });
      if (!uploaded.secure_url) {
        setErrorMessage('Cloudinary did not return a secure image URL.');
        return;
      }
      setLinks((prev) =>
        prev.map((l, i) =>
          i === idx
            ? {...l, preset: 'custom', customIconUrl: uploaded.secure_url}
            : l,
        ),
      );
      setSaveMessage(
        'Custom logo uploaded. Click Save Changes to publish.',
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Custom logo upload failed. Please try again.',
      );
    } finally {
      setUploadingLinkIconIdx(null);
      setLinkIconProgress(null);
    }
  };

  const handleMoveLink = (idx: number, direction: -1 | 1) => {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= links.length) return;
    setLinks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSaveMessage('');

    const cleanAccent = accentColor.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(cleanAccent)) {
      setErrorMessage(
        'Accent color must be a valid 6-digit hex code (e.g. #8b5cf6).',
      );
      return;
    }

    let safeAvatar: string | null = null;
    if (avatarUrl.trim()) {
      const checked = sanitizeExternalUrl(avatarUrl);
      if (!checked) {
        setErrorMessage('Avatar URL must start with https:// or http://.');
        return;
      }
      safeAvatar = checked;
    }

    let safeBg: string | null = null;
    let safeBgPublicId: string | null = null;
    if (bgType !== 'none' && bgUrl.trim()) {
      const checked = sanitizeExternalUrl(bgUrl);
      if (!checked) {
        setErrorMessage('Invalid background media asset.');
        return;
      }
      safeBg = checked;
      safeBgPublicId = bgPublicId.trim() || null;
    }

    let safeMusic: string | null = null;
    if (musicUrl.trim()) {
      const checked = sanitizeExternalUrl(musicUrl);
      if (!checked) {
        setErrorMessage('Music URL must start with https:// or http://.');
        return;
      }
      safeMusic = checked;
    }

    let safeCover: string | null = null;
    if (musicCover.trim()) {
      const checked = sanitizeExternalUrl(musicCover);
      if (!checked) {
        setErrorMessage('Music cover URL must start with https:// or http://.');
        return;
      }
      safeCover = checked;
    }

    const sanitizedLinks: ProfileLinkItem[] = [];
    for (const item of links) {
      const preset = inferPresetFromLink(item);
      const presetMeta = getPresetMeta(preset);
      const label = item.label.trim();
      const url = item.url.trim();
      if (!label && !url && !item.customIconUrl?.trim()) continue;
      const safeUrl = sanitizeExternalUrl(url);
      if (!safeUrl) {
        setErrorMessage(
          `Link "${label || presetMeta.label || url}" must start with https:// or http://.`,
        );
        return;
      }

      let safeCustomIconUrl: string | undefined;
      if (preset === 'custom' && item.customIconUrl?.trim()) {
        const checkedIcon = sanitizeExternalUrl(item.customIconUrl);
        if (!checkedIcon) {
          setErrorMessage(
            `Custom logo URL for "${label || safeUrl}" must start with https:// or http://.`,
          );
          return;
        }
        safeCustomIconUrl = checkedIcon;
      }

      sanitizedLinks.push({
        label: label || presetMeta.label,
        url: safeUrl,
        preset,
        ...(safeCustomIconUrl ? {customIconUrl: safeCustomIconUrl} : {}),
      });
    }

    const cleanNameColor = globalNameColor.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(cleanNameColor)) {
      setErrorMessage(
        'Global Name color must be a valid 6-digit hex code (e.g. #ffffff).',
      );
      return;
    }

    const cleanLightningColor = lightningCursorColor.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(cleanLightningColor)) {
      setErrorMessage(
        'Lightning Cursor color must be a valid 6-digit hex code (e.g. #f43f5e).',
      );
      return;
    }

    let safeCursorUrl: string | null = null;
    if (customCursorUrl.trim()) {
      const checked = sanitizeExternalUrl(customCursorUrl);
      if (!checked) {
        setErrorMessage(
          'Custom cursor image URL must start with https:// or http://.',
        );
        return;
      }
      safeCursorUrl = checked;
    }

    const cleanedTypewriterLines = typewriterTexts
      .map((line) => line.trim())
      .filter(Boolean);
    const cleanedGlobalNameLines = globalNameTexts
      .map((line) => line.trim())
      .filter(Boolean);
    const cleanedPageTitleLines = pageTitleTexts
      .map((line) => line.trim())
      .filter(Boolean);

    let safeEntryGifUrl: string | null = null;
    if (entryGifUrl.trim()) {
      const checked = sanitizeExternalUrl(entryGifUrl);
      if (!checked) {
        setErrorMessage(
          'Entry GIF URL must start with https:// or http://.',
        );
        return;
      }
      safeEntryGifUrl = checked;
    }

    const requestedCursorEffect = sanitizeCursorEffect(cursorEffect);
    if (
      !canUsePremiereCursor &&
      (requestedCursorEffect === 'lightning' ||
        requestedCursorEffect === 'snow')
    ) {
      setErrorMessage(
        'Premiere access is required to save Lightning or Snow cursor effects.',
      );
      return;
    }
    const nextCursorEffect: CursorEffectType = canUsePremiereCursor
      ? requestedCursorEffect
      : 'none';

    const nextEntryGifFadeMs = clampEntryGifFadeMs(entryGifFadeMs);
    const nextEntryGifDurationMs = clampEntryGifDurationMs(entryGifDurationMs);
    const nextEntryGifOpacity = clampEntryGifOpacity(entryGifOpacity);
    const nextEntryGifChromaTolerance = clampEntryGifChromaTolerance(
      entryGifChromaTolerance,
    );
    const nextSnowTrailLength = clampSnowTrailLength(snowTrailLength);
    const nextSnowFlakeSize = clampSnowFlakeSize(snowFlakeSize);
    const nextSnowBurstCount = clampSnowBurstCount(snowBurstCount);
    const entryGifChanged =
      entryGifEnabled !== lastSavedEntryGifRef.current.entry_gif_enabled ||
      (safeEntryGifUrl ?? '') !== lastSavedEntryGifRef.current.entry_gif_url ||
      nextEntryGifFadeMs !== lastSavedEntryGifRef.current.entry_gif_fade_ms ||
      nextEntryGifDurationMs !==
        lastSavedEntryGifRef.current.entry_gif_duration_ms ||
      nextEntryGifOpacity !== lastSavedEntryGifRef.current.entry_gif_opacity ||
      entryGifRemoveGreen !==
        lastSavedEntryGifRef.current.entry_gif_remove_green ||
      nextEntryGifChromaTolerance !==
        lastSavedEntryGifRef.current.entry_gif_chroma_tolerance ||
      entryMusicStartWithSplash !==
        lastSavedEntryGifRef.current.entry_music_start_with_splash ||
      nextCursorEffect !== lastSavedEntryGifRef.current.cursor_effect ||
      nextSnowTrailLength !== lastSavedEntryGifRef.current.snow_trail_length ||
      nextSnowFlakeSize !== lastSavedEntryGifRef.current.snow_flake_size ||
      nextSnowBurstCount !== lastSavedEntryGifRef.current.snow_burst_count ||
      useDiscordAvatar !== lastSavedEntryGifRef.current.use_discord_avatar ||
      discordAvatarDecoration !==
        lastSavedEntryGifRef.current.discord_avatar_decoration;

    const disabledDecorationSinceLastSave =
      lastSavedEntryGifRef.current.discord_avatar_decoration &&
      !discordAvatarDecoration;

    setSaving(true);
    try {
      await updateOwnProfile({
        global_name: globalName.trim() || activeProfile.username,
        global_name_typewriter: globalNameTypewriter,
        global_name_texts: cleanedGlobalNameLines,
        global_name_effect: globalNameEffect,
        global_name_color: cleanNameColor,
        global_name_glow: globalNameGlow,
        page_title_mode: pageTitleMode,
        page_title_typewriter: pageTitleTypewriter,
        page_title_texts: cleanedPageTitleLines,
        custom_cursor_enabled: customCursorEnabled,
        custom_cursor_style: customCursorStyle,
        custom_cursor_url: safeCursorUrl,
        lightning_cursor_enabled:
          canUsePremiereCursor && nextCursorEffect === 'lightning',
        lightning_cursor_color: cleanLightningColor,
        lightning_trail_length: lightningTrailLength,
        avatar_url: safeAvatar,
        ...(disabledDecorationSinceLastSave
          ? {avatar_decoration_url: null}
          : {}),
        bio: bio.trim(),
        typewriter_enabled: typewriterEnabled,
        typewriter_texts: cleanedTypewriterLines,
        click_to_enter_enabled: clickToEnterEnabled,
        click_to_enter_text: clickToEnterText.trim() || 'Click to Enter',
        show_profile_link: false,
        show_views_count: showViewsCount,
        bg_type: bgType,
        bg_url: safeBg,
        bg_public_id: safeBgPublicId,
        bg_opacity: bgOpacity,
        bg_blur: bgBlur,
        card_opacity: cardOpacity,
        card_blur: cardBlur,
        accent_color: cleanAccent,
        theme_color: cleanAccent,
        font_family: sanitizeFontFamily(fontFamily),
        music_card_enabled: musicCardEnabled,
        music_title: musicTitle.trim() || null,
        music_artist: musicArtist.trim() || null,
        music_url: safeMusic,
        music_cover: safeCover,
        music_autoplay: musicAutoplay,
        music_position: musicPosition,
        music_style: musicStyle,
        music_show_cover: musicShowCover,
        music_show_progress: musicShowProgress,
        music_show_countdown: musicShowCountdown,
        music_show_controls: musicShowControls,
        music_show_title: musicShowTitle,
        music_show_artist: musicShowArtist,
        discord_activity_enabled: discordActivityEnabled,
        discord_activity_position: discordActivityPosition,
        discord_activity_z_index: clampDiscordActivityZIndex(
          discordActivityZIndex,
        ),
        links: sanitizedLinks,
      });

      if (entryGifChanged) {
        const entryGifRes = await saveEntryGifCustomization(
          activeProfile.id,
          {
            entry_gif_enabled: entryGifEnabled,
            entry_gif_url: safeEntryGifUrl,
            entry_gif_fade_in_ms: 0,
            entry_gif_fade_ms: nextEntryGifFadeMs,
            entry_gif_duration_ms: nextEntryGifDurationMs,
            entry_gif_opacity: nextEntryGifOpacity,
            entry_gif_remove_green: entryGifRemoveGreen,
            entry_gif_chroma_tolerance: nextEntryGifChromaTolerance,
            entry_music_start_with_splash: entryMusicStartWithSplash,
            cursor_effect: nextCursorEffect,
            snow_trail_length: nextSnowTrailLength,
            snow_flake_size: nextSnowFlakeSize,
            snow_burst_count: nextSnowBurstCount,
            use_discord_avatar: useDiscordAvatar,
            discord_avatar_decoration: discordAvatarDecoration,
          },
          getSessionIdentity(),
        );
        if (entryGifRes.error) {
          throw new Error(entryGifRes.error);
        }
        lastSavedEntryGifRef.current = {
          entry_gif_enabled: entryGifEnabled,
          entry_gif_url: safeEntryGifUrl ?? '',
          entry_gif_fade_ms: nextEntryGifFadeMs,
          entry_gif_duration_ms: nextEntryGifDurationMs,
          entry_gif_opacity: nextEntryGifOpacity,
          entry_gif_remove_green: entryGifRemoveGreen,
          entry_gif_chroma_tolerance: nextEntryGifChromaTolerance,
          entry_music_start_with_splash: entryMusicStartWithSplash,
          cursor_effect: nextCursorEffect,
          snow_trail_length: nextSnowTrailLength,
          snow_flake_size: nextSnowFlakeSize,
          snow_burst_count: nextSnowBurstCount,
          use_discord_avatar: useDiscordAvatar,
          discord_avatar_decoration: discordAvatarDecoration,
        };
      }

      if (
        (useDiscordAvatar || discordAvatarDecoration) &&
        activeProfile.discord_id
      ) {
        void syncDiscordAvatarNow(false);
      }

      setSaveMessage('All profile changes saved and published.');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save changes.',
      );
    } finally {
      setSaving(false);
    }
  };

  const hasGoogleLinked = Boolean(
    activeProfile.firebase_uid || firebaseUser?.uid,
  );
  const hasDiscordLinked = Boolean(activeProfile.discord_id);
  const isUsernameDirty =
    sanitizeHandle(draftUsername) !== activeProfile.username.toLowerCase();

  return (
    <div className="min-h-screen bg-[#07030d] px-4 sm:px-6 pt-28 sm:pt-32 pb-24 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] rounded-full blur-[130px] opacity-55"
        style={{
          background:
            'radial-gradient(circle, rgba(124, 58, 237, 0.22) 0%, rgba(7, 3, 13, 0) 72%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto space-y-6">
        {/* Top Header Summary Strip */}
        <div className="rounded-2xl bg-[#0d0718]/95 border border-purple-500/25 px-5 py-4 sm:px-7 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_18px_50px_rgba(4,2,10,0.65)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
              <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">
                Creator Studio &amp; Live Sync
              </h1>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
              <span className="text-purple-300">
                clouskee.pp/{activeProfile.username}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-purple-400" />
                <span>
                  {(activeProfile.views ?? 0).toLocaleString()} unique views
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="uppercase text-purple-300 font-semibold">
                {activeProfile.plan || 'free'} plan
              </span>
              {verifiedIsAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200 hover:text-white"
                  >
                    <ShieldCheck className="w-3 h-3 text-amber-400" />
                    <span>Admin</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3.5 py-2 text-xs font-semibold text-purple-100 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
            <a
              href={profilePath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6] hover:brightness-110 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] transition-all"
            >
              <span>Open Live Profile</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Split-Screen Grid: Left ~60% Controls / Right ~40% Sticky Live Sync Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Categorized Controls */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-7 rounded-2xl bg-[#0b0615]/95 border border-purple-500/20 overflow-hidden shadow-[0_18px_50px_rgba(4,2,10,0.65)]"
          >
            {/* Category Tabs */}
            <div className="border-b border-purple-500/15 px-3 sm:px-5 pt-3 flex items-center gap-1.5 overflow-x-auto">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-purple-400 text-white bg-purple-950/30 rounded-t-lg'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              {/* TAB 1: GENERAL & ACCOUNT */}
              {activeTab === 'general' && (
                <div className="space-y-5">
                  {/* Change Username */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="dash-username"
                        className="text-xs font-semibold text-white"
                      >
                        Profile Username (Handle)
                      </label>
                      {usernameStatus.state === 'checking' && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-purple-300">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Checking...</span>
                        </span>
                      )}
                      {usernameStatus.state === 'available' && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{usernameStatus.message}</span>
                        </span>
                      )}
                      {usernameStatus.state === 'taken' && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-rose-400 font-medium">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{usernameStatus.message}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="flex-1 flex items-center rounded-xl bg-[#0b0615] border border-purple-500/25 focus-within:border-purple-400 px-3.5 py-2.5">
                        <span className="font-mono text-xs text-purple-400 select-none shrink-0">
                          clouskee.pp/
                        </span>
                        <input
                          id="dash-username"
                          type="text"
                          value={draftUsername}
                          onChange={(e) =>
                            setDraftUsername(sanitizeHandle(e.target.value))
                          }
                          spellCheck={false}
                          autoComplete="off"
                          className="w-full min-w-0 bg-transparent pl-1 font-mono text-sm text-white focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={
                          !isUsernameDirty ||
                          updatingUsername ||
                          usernameStatus.state === 'taken' ||
                          usernameStatus.state === 'checking'
                        }
                        onClick={handleUpdateUsername}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6d28d9] hover:bg-[#7c3aed] disabled:opacity-45 px-4 py-2.5 text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer"
                      >
                        {updatingUsername ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Updating...</span>
                          </>
                        ) : (
                          <span>Update Username</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Display Name + Avatar URL */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="dash-global-name"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Display Name (Global Name)
                      </label>
                      <input
                        id="dash-global-name"
                        type="text"
                        value={globalName}
                        onChange={(e) => setGlobalName(e.target.value)}
                        placeholder="Your display name"
                        className="w-full rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-300 mb-1.5">
                        Avatar Image
                      </span>
                      <div className="flex items-center justify-between gap-2.5 rounded-xl bg-[#07030d] border border-purple-500/25 px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SmartImage
                            src={
                              useDiscordAvatar
                                ? (liveDraftProfile?.avatar_url ?? '')
                                : avatarUrl
                            }
                            alt="Avatar preview"
                            width={64}
                            height={64}
                            className="w-8 h-8 rounded-full object-cover border border-purple-500/35 shrink-0"
                            fallback={
                              <div className="w-8 h-8 rounded-full bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                                <User className="w-4 h-4 text-purple-300" />
                              </div>
                            }
                          />
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {useDiscordAvatar
                              ? liveDraftProfile?.avatar_url
                                ? 'Discord avatar synced'
                                : 'No Discord avatar in DB'
                              : avatarUrl.trim()
                                ? 'Image uploaded'
                                : 'No file selected'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-2.5 py-1.5 text-xs font-semibold text-purple-200 cursor-pointer shrink-0">
                            {uploadingField === 'avatar' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span className="font-mono tabular-nums">
                                  {uploadProgress ?? 0}%
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {avatarUrl.trim() ? 'Change' : 'Upload'}
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingField !== null}
                              onChange={(e) => handleMediaUpload(e, 'avatar')}
                              className="hidden"
                            />
                          </label>
                          {avatarUrl.trim() && uploadingField !== 'avatar' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMedia('avatar')}
                              aria-label="Remove avatar"
                              className="p-1.5 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {uploadingField === 'avatar' && (
                        <div className="mt-2 h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                            style={{width: `${uploadProgress ?? 0}%`}}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Discord Avatar & Decoration Auto-Sync Toggles */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Auto-Sync Discord Avatar
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {hasDiscordLinked
                            ? 'Automatically keep your profile avatar synced from your linked Discord account.'
                            : 'Link Discord in Settings first to enable automatic avatar syncing.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={useDiscordAvatar}
                        aria-label="Auto-sync Discord avatar"
                        disabled={!hasDiscordLinked}
                        onClick={() => setUseDiscordAvatar((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                          !hasDiscordLinked
                            ? 'bg-slate-800 opacity-50 cursor-not-allowed'
                            : useDiscordAvatar
                              ? 'bg-indigo-500 cursor-pointer'
                              : 'bg-slate-700 cursor-pointer'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            useDiscordAvatar ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="pt-2.5 border-t border-purple-500/15 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Auto-Sync Discord Avatar Decoration
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {hasDiscordLinked
                            ? 'Automatically sync your Nitro / Discord avatar decoration ring.'
                            : 'Link Discord in Settings first to enable decoration syncing.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={discordAvatarDecoration}
                        aria-label="Auto-sync Discord avatar decoration"
                        disabled={!hasDiscordLinked}
                        onClick={() => setDiscordAvatarDecoration((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                          !hasDiscordLinked
                            ? 'bg-slate-800 opacity-50 cursor-not-allowed'
                            : discordAvatarDecoration
                              ? 'bg-indigo-500 cursor-pointer'
                              : 'bg-slate-700 cursor-pointer'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            discordAvatarDecoration
                              ? 'translate-x-5'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {discordSyncError && (
                      <p className="text-[11px] font-medium text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3 py-2">
                        {discordSyncError}
                      </p>
                    )}
                  </div>

                  {/* Bio */}
                  <div>
                    <label
                      htmlFor="dash-bio"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Profile Bio
                    </label>
                    <textarea
                      id="dash-bio"
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Full-Stack Architect & Digital Creator..."
                      className="w-full rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 text-sm text-white focus:outline-none"
                    />
                  </div>

                  {/* Typewriter Animation Toggle & Lines */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Typewriter Bio Animation
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Cycle through animated typing lines below your handle.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={typewriterEnabled}
                        onClick={() => setTypewriterEnabled((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                          typewriterEnabled ? 'bg-purple-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            typewriterEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {typewriterEnabled && (
                      <div className="space-y-2 pt-2 border-t border-purple-500/15">
                        {typewriterTexts.map((line, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={line}
                              onChange={(e) =>
                                setTypewriterTexts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? e.target.value : item,
                                  ),
                                )
                              }
                              placeholder={`Typewriter line #${idx + 1}`}
                              className="flex-1 rounded-xl bg-[#0b0615] border border-purple-500/25 px-3 py-2 font-mono text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setTypewriterTexts((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              aria-label="Remove typewriter line"
                              className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setTypewriterTexts((prev) => [...prev, ''])
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-purple-950/60 border border-purple-500/30 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Typing Line</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Global Name Typewriter & Effects */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Global Name Typewriter &amp; Styling
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Animate and style your main display name with effects and glow.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={globalNameTypewriter}
                        onClick={() => setGlobalNameTypewriter((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          globalNameTypewriter
                            ? 'bg-purple-600'
                            : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            globalNameTypewriter
                              ? 'translate-x-5'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {globalNameTypewriter && (
                      <div className="space-y-2 pt-2 border-t border-purple-500/15">
                        <p className="text-[11px] text-slate-400">
                          Optional extra rotating names (cycles with your Global Name):
                        </p>
                        {globalNameTexts.map((line, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={line}
                              onChange={(e) =>
                                setGlobalNameTexts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? e.target.value : item,
                                  ),
                                )
                              }
                              placeholder={`Alternate name #${idx + 1}`}
                              className="flex-1 rounded-xl bg-[#0b0615] border border-purple-500/25 px-3 py-2 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setGlobalNameTexts((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              aria-label="Remove alternate name"
                              className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setGlobalNameTexts((prev) => [...prev, ''])
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-purple-950/60 border border-purple-500/30 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Rotating Name</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-purple-500/15">
                      <div>
                        <label
                          htmlFor="dash-name-effect"
                          className="block text-[11px] font-medium text-slate-300 mb-1.5"
                        >
                          Global Name Effect
                        </label>
                        <select
                          id="dash-name-effect"
                          value={globalNameEffect}
                          onChange={(e) =>
                            setGlobalNameEffect(
                              e.target.value as GlobalNameEffect,
                            )
                          }
                          className="w-full rounded-xl bg-[#0b0615] border border-purple-500/25 px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                        >
                          {GLOBAL_NAME_EFFECTS.map((ef) => (
                            <option key={ef.id} value={ef.id}>
                              {ef.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="dash-name-color"
                          className="block text-[11px] font-medium text-slate-300 mb-1.5"
                        >
                          Global Name Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Pick global name color"
                            value={sanitizeHexColor(globalNameColor, '#ffffff')}
                            onChange={(e) => setGlobalNameColor(e.target.value)}
                            className="w-9 h-9 rounded-lg bg-[#0b0615] border border-purple-500/25 p-0.5 cursor-pointer"
                          />
                          <input
                            id="dash-name-color"
                            type="text"
                            value={globalNameColor}
                            onChange={(e) => setGlobalNameColor(e.target.value)}
                            placeholder="#ffffff"
                            className="flex-1 min-w-0 rounded-xl bg-[#0b0615] border border-purple-500/25 px-3 py-2 font-mono text-xs text-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-purple-500/15">
                      <span className="text-xs text-slate-200">
                        Global Name Glow
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={globalNameGlow}
                        onClick={() => setGlobalNameGlow((p) => !p)}
                        className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          globalNameGlow ? 'bg-purple-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                            globalNameGlow ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Browser Tab Title (document.title) + Two Typewriter Mode Buttons */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Browser Tab Title
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Choose the browser tab title source and toggle tab typewriter animation.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setPageTitleMode('username')}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                          pageTitleMode === 'username'
                            ? 'bg-purple-600/25 border-purple-400 text-white'
                            : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Username
                      </button>
                      <button
                        type="button"
                        onClick={() => setPageTitleMode('global_name')}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                          pageTitleMode === 'global_name'
                            ? 'bg-purple-600/25 border-purple-400 text-white'
                            : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Global Name
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pageTitleTypewriter}
                        onClick={() => setPageTitleTypewriter((p) => !p)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                          pageTitleTypewriter
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Typewriter: {pageTitleTypewriter ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    {pageTitleTypewriter && (
                      <div className="space-y-2 pt-2 border-t border-purple-500/15">
                        <p className="text-[11px] text-slate-400">
                          Optional extra tab title lines:
                        </p>
                        {pageTitleTexts.map((line, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={line}
                              onChange={(e) =>
                                setPageTitleTexts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? e.target.value : item,
                                  ),
                                )
                              }
                              placeholder={`Extra tab title #${idx + 1}`}
                              className="flex-1 rounded-xl bg-[#0b0615] border border-purple-500/25 px-3 py-1.5 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPageTitleTexts((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              aria-label="Remove tab title line"
                              className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setPageTitleTexts((prev) => [...prev, ''])
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-purple-950/60 border border-purple-500/30 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Tab Title Line</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Click to Enter Overlay & Views Counter Controls */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Click to Enter Gate Overlay
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Show clean centered text before revealing your page &amp; starting audio.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={clickToEnterEnabled}
                        onClick={() => setClickToEnterEnabled((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          clickToEnterEnabled ? 'bg-purple-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            clickToEnterEnabled
                              ? 'translate-x-5'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {clickToEnterEnabled && (
                      <div>
                        <label
                          htmlFor="dash-enter-text"
                          className="block text-[11px] font-medium text-slate-300 mb-1.5"
                        >
                          Entry Overlay Plain Text
                        </label>
                        <input
                          id="dash-enter-text"
                          type="text"
                          value={clickToEnterText}
                          onChange={(e) => setClickToEnterText(e.target.value)}
                          placeholder="Click to Enter"
                          className="w-full rounded-xl bg-[#0b0615] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Entry GIF / Splash Transition */}
                    <div className="pt-3 border-t border-purple-500/15 space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Entry GIF / Splash Transition
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Play a full-screen animated GIF once when visitors click to enter, then fade smoothly into your profile.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={entryGifEnabled}
                          onClick={() => setEntryGifEnabled((p) => !p)}
                          className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                            entryGifEnabled ? 'bg-purple-600' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                              entryGifEnabled
                                ? 'translate-x-5'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {entryGifEnabled && (
                        <div className="space-y-3">
                          {!clickToEnterEnabled && (
                            <p className="text-[11px] text-amber-200/90">
                              Turn on Click to Enter above so visitors can trigger your Entry GIF splash transition.
                            </p>
                          )}

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {sanitizeExternalUrl(entryGifUrl) ? (
                                isVideoMediaUrl(entryGifUrl) ? (
                                  <video
                                    src={optimizeVideoUrl(
                                      sanitizeExternalUrl(entryGifUrl),
                                      400,
                                      400,
                                    )}
                                    autoPlay
                                    muted
                                    loop
                                    playsInline
                                    preload="metadata"
                                    className="w-10 h-10 rounded-lg object-cover border border-purple-500/30 shrink-0 bg-black"
                                  />
                                ) : (
                                  <img
                                    src={optimizeImageUrl(
                                      sanitizeExternalUrl(entryGifUrl),
                                      400,
                                      400,
                                    )}
                                    alt="Entry splash thumbnail"
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 rounded-lg object-cover border border-purple-500/30 shrink-0"
                                  />
                                )
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                                  <Video className="w-4 h-4 text-purple-300" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">
                                  {entryGifUrl.trim()
                                    ? isVideoMediaUrl(entryGifUrl)
                                      ? 'Optimized MP4 splash ready'
                                      : 'Animated GIF configured'
                                    : 'No splash media uploaded yet'}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  Accepts .gif, .mp4, .webm (auto-optimized to MP4)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <label className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3.5 py-2 text-xs font-semibold text-purple-100 cursor-pointer shrink-0">
                                {uploadingField === 'entry_gif' ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span className="font-mono tabular-nums">
                                      {uploadProgress ?? 0}%
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>
                                      {entryGifUrl.trim()
                                        ? 'Replace Media'
                                        : 'Upload GIF / MP4'}
                                    </span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/gif,video/mp4,video/webm"
                                  disabled={uploadingField !== null}
                                  onChange={(e) =>
                                    handleMediaUpload(e, 'entry_gif')
                                  }
                                  className="hidden"
                                />
                              </label>

                              {entryGifUrl.trim() &&
                                uploadingField !== 'entry_gif' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveMedia('entry_gif')
                                    }
                                    aria-label="Remove entry splash media"
                                    className="inline-flex items-center gap-1 rounded-xl bg-[#0b0615] hover:bg-rose-950/50 border border-purple-500/20 hover:border-rose-500/40 px-3 py-2 text-xs font-medium text-slate-300 hover:text-rose-200 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </button>
                                )}
                            </div>
                          </div>

                          {uploadingField === 'entry_gif' && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono text-purple-200 tabular-nums">
                                <span>
                                  {uploadStatus || 'Uploading...'}
                                </span>
                                <span>{uploadProgress ?? 0}%</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                                  style={{width: `${uploadProgress ?? 0}%`}}
                                />
                              </div>
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="dash-entry-gif-url"
                              className="block text-[11px] font-medium text-slate-300 mb-1.5"
                            >
                              Or paste direct MP4 / GIF URL
                            </label>
                            <input
                              id="dash-entry-gif-url"
                              type="url"
                              value={entryGifUrl}
                              onChange={(e) => setEntryGifUrl(e.target.value)}
                              placeholder="https://example.com/splash.mp4"
                              className="w-full rounded-xl bg-[#0b0615] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2 text-xs text-white focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="rounded-xl bg-[#0b0615] border border-purple-500/20 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <label
                                  htmlFor="dash-entry-gif-fade"
                                  className="text-slate-300"
                                >
                                  Fade Out Time
                                </label>
                                <span className="font-mono text-purple-300 tabular-nums">
                                  {entryGifFadeMs}ms
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <input
                                  id="dash-entry-gif-fade"
                                  type="range"
                                  min={ENTRY_GIF_FADE_MIN_MS}
                                  max={ENTRY_GIF_FADE_MAX_MS}
                                  step={50}
                                  value={entryGifFadeMs}
                                  onChange={(e) =>
                                    setEntryGifFadeMs(
                                      clampEntryGifFadeMs(e.target.value),
                                    )
                                  }
                                  className="flex-1 accent-purple-500 cursor-pointer"
                                />
                                <input
                                  type="number"
                                  min={ENTRY_GIF_FADE_MIN_MS}
                                  max={ENTRY_GIF_FADE_MAX_MS}
                                  step={50}
                                  aria-label="Fade out time in milliseconds"
                                  value={entryGifFadeMs}
                                  onChange={(e) =>
                                    setEntryGifFadeMs(
                                      clampEntryGifFadeMs(e.target.value),
                                    )
                                  }
                                  className="w-20 rounded-lg bg-[#07030d] border border-purple-500/25 px-2 py-1 text-right font-mono text-xs text-white tabular-nums focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="rounded-xl bg-[#0b0615] border border-purple-500/20 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <label
                                  htmlFor="dash-entry-gif-duration"
                                  className="text-slate-300"
                                >
                                  Entry Duration / Max Hold
                                </label>
                                <span className="font-mono text-purple-300 tabular-nums">
                                  {entryGifDurationMs}ms
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <input
                                  id="dash-entry-gif-duration"
                                  type="range"
                                  min={ENTRY_GIF_DURATION_MIN_MS}
                                  max={ENTRY_GIF_DURATION_MAX_MS}
                                  step={100}
                                  value={entryGifDurationMs}
                                  onChange={(e) =>
                                    setEntryGifDurationMs(
                                      clampEntryGifDurationMs(e.target.value),
                                    )
                                  }
                                  className="flex-1 accent-purple-500 cursor-pointer"
                                />
                                <input
                                  type="number"
                                  min={ENTRY_GIF_DURATION_MIN_MS}
                                  max={ENTRY_GIF_DURATION_MAX_MS}
                                  step={100}
                                  aria-label="Entry duration max hold in milliseconds"
                                  value={entryGifDurationMs}
                                  onChange={(e) =>
                                    setEntryGifDurationMs(
                                      clampEntryGifDurationMs(e.target.value),
                                    )
                                  }
                                  className="w-20 rounded-lg bg-[#07030d] border border-purple-500/25 px-2 py-1 text-right font-mono text-xs text-white tabular-nums focus:outline-none"
                                />
                              </div>
                              <p className="text-[10px] text-slate-400">
                                Max time before fade-out (ensures looping GIFs/MP4s finish cleanly)
                              </p>
                            </div>

                            <div className="sm:col-span-2 rounded-xl bg-[#0b0615] border border-purple-500/20 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <label
                                  htmlFor="dash-entry-gif-opacity"
                                  className="text-slate-300"
                                >
                                  Overlay Opacity
                                </label>
                                <span className="font-mono text-purple-300 tabular-nums">
                                  {entryGifOpacity}%
                                </span>
                              </div>
                              <input
                                id="dash-entry-gif-opacity"
                                type="range"
                                min={ENTRY_GIF_OPACITY_MIN}
                                max={ENTRY_GIF_OPACITY_MAX}
                                step={1}
                                value={entryGifOpacity}
                                onChange={(e) =>
                                  setEntryGifOpacity(
                                    clampEntryGifOpacity(e.target.value),
                                  )
                                }
                                className="w-full accent-purple-500 cursor-pointer"
                              />
                              <p className="text-[10px] text-slate-400">
                                0% transparent — 100% solid
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#0b0615] border border-purple-500/20 p-3 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-xs font-semibold text-white">
                                  Remove Green Background (Chroma Key)
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  Automatically keys out green-screen backgrounds in real time using Canvas with soft edge feathering.
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={entryGifRemoveGreen}
                                aria-label="Remove green background (chroma key)"
                                onClick={() =>
                                  setEntryGifRemoveGreen((p) => !p)
                                }
                                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                                  entryGifRemoveGreen
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                                    entryGifRemoveGreen
                                      ? 'translate-x-5'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>

                            {entryGifRemoveGreen && (
                              <div className="pt-2.5 border-t border-purple-500/15 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <label
                                    htmlFor="dash-entry-gif-chroma-tolerance"
                                    className="text-slate-300"
                                  >
                                    Green Key Tolerance / Sensitivity
                                  </label>
                                  <span className="font-mono text-emerald-300 tabular-nums">
                                    {entryGifChromaTolerance}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2.5">
                                  <input
                                    id="dash-entry-gif-chroma-tolerance"
                                    type="range"
                                    min={ENTRY_GIF_CHROMA_TOLERANCE_MIN}
                                    max={ENTRY_GIF_CHROMA_TOLERANCE_MAX}
                                    step={1}
                                    value={entryGifChromaTolerance}
                                    onChange={(e) =>
                                      setEntryGifChromaTolerance(
                                        clampEntryGifChromaTolerance(
                                          e.target.value,
                                        ),
                                      )
                                    }
                                    className="flex-1 accent-emerald-500 cursor-pointer"
                                  />
                                  <input
                                    type="number"
                                    min={ENTRY_GIF_CHROMA_TOLERANCE_MIN}
                                    max={ENTRY_GIF_CHROMA_TOLERANCE_MAX}
                                    step={1}
                                    aria-label="Green key tolerance value"
                                    value={entryGifChromaTolerance}
                                    onChange={(e) =>
                                      setEntryGifChromaTolerance(
                                        clampEntryGifChromaTolerance(
                                          e.target.value,
                                        ),
                                      )
                                    }
                                    className="w-16 rounded-lg bg-[#07030d] border border-purple-500/25 px-2 py-1 text-right font-mono text-xs text-white tabular-nums focus:outline-none"
                                  />
                                </div>
                                <p className="text-[10px] text-slate-400">
                                  Lower removes darker greens too — higher preserves subtle shadows. Falls back safely if CORS blocks pixel access.
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl bg-[#0b0615] border border-purple-500/20 p-3 flex items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold text-white">
                                Play Music During Entry Splash
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {entryMusicStartWithSplash
                                  ? 'ON: Music starts playing immediately when the visitor clicks to trigger the entry splash video/GIF.'
                                  : 'OFF: Music waits until the entry splash finishes and fades out before starting.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={entryMusicStartWithSplash}
                              aria-label="Play music during entry splash"
                              onClick={() =>
                                setEntryMusicStartWithSplash((p) => !p)
                              }
                              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                                entryMusicStartWithSplash
                                  ? 'bg-purple-600'
                                  : 'bg-slate-700'
                              }`}
                            >
                              <span
                                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                                  entryMusicStartWithSplash
                                    ? 'translate-x-5'
                                    : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>

                          {sanitizeExternalUrl(entryGifUrl) && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setEntryGifPreviewNonce(Date.now())
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/35 px-3.5 py-2 text-xs font-semibold text-purple-100 cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview Transition</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-purple-500/15 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Show Views Count (Bottom-Left)
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Display the eye icon &amp; unique view count at the bottom-left of your card.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showViewsCount}
                        onClick={() => setShowViewsCount((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          showViewsCount ? 'bg-purple-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            showViewsCount ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: APPEARANCE & BACKGROUND MEDIA */}
              {activeTab === 'appearance' && (
                <div className="space-y-5">
                  {/* Background Type Selector */}
                  <div>
                    <p className="text-xs font-medium text-slate-300 mb-2">
                      Background Media Type
                    </p>
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          {id: 'none', label: 'None (Glow)', icon: Sparkles},
                          {id: 'image', label: 'Image / GIF', icon: ImageIcon},
                          {id: 'video', label: 'Video Loop', icon: Video},
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const selected = bgType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={uploadingField === 'bg'}
                            onClick={() => handleChangeBgType(opt.id)}
                            className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                              selected
                                ? 'bg-purple-600/25 border-purple-400 text-white'
                                : 'bg-[#07030d] border-purple-500/20 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Background File Upload (File Upload Only — No Raw URLs) */}
                  {bgType !== 'none' && (
                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                            {bgType === 'video' ? (
                              <Video className="w-4 h-4 text-purple-300" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-purple-300" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">
                              {bgType === 'video'
                                ? 'Background Video (.mp4 / .webm / .mov)'
                                : 'Background Image / GIF'}
                            </p>
                            <p className="text-[11px] flex items-center gap-1.5 mt-0.5">
                              {bgUrl.trim() ? (
                                <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {bgType === 'video'
                                      ? 'Video uploaded'
                                      : 'Image uploaded'}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  No file selected
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-4 py-2 text-xs font-semibold text-purple-100 cursor-pointer shrink-0">
                            {uploadingField === 'bg' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span className="font-mono tabular-nums">
                                  Uploading {uploadProgress ?? 0}%
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {bgUrl.trim()
                                    ? 'Change File'
                                    : bgType === 'video'
                                      ? 'Upload Video'
                                      : 'Upload Image'}
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept={
                                bgType === 'video'
                                  ? 'image/gif,video/mp4,video/webm'
                                  : 'image/*'
                              }
                              disabled={uploadingField !== null}
                              onChange={(e) => handleMediaUpload(e, 'bg')}
                              className="hidden"
                            />
                          </label>

                          {bgUrl.trim() && uploadingField !== 'bg' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMedia('bg')}
                              aria-label="Remove background media"
                              className="inline-flex items-center gap-1 rounded-xl bg-[#0b0615] hover:bg-rose-950/50 border border-purple-500/20 hover:border-rose-500/40 px-3 py-2 text-xs font-medium text-slate-300 hover:text-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {uploadingField === 'bg' && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono text-purple-200 tabular-nums">
                            <span>
                              {uploadStatus || 'Uploading background media...'}
                            </span>
                            <span>{uploadProgress ?? 0}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                              style={{width: `${uploadProgress ?? 0}%`}}
                            />
                          </div>
                        </div>
                      )}
                      {bgType === 'video' && (
                        <p className="text-[11px] text-slate-400">
                          GIF, MP4, and WebM uploads are automatically optimized into muted streaming MP4s. Uploading a new file replaces the previous background automatically.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5">
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-slate-300">
                          Background Overlay
                        </span>
                        <span className="font-mono text-purple-300">
                          {bgOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={95}
                        value={bgOpacity}
                        onChange={(e) => setBgOpacity(Number(e.target.value))}
                        className="w-full accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5">
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-slate-300">Background Blur</span>
                        <span className="font-mono text-purple-300">
                          {bgBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        value={bgBlur}
                        onChange={(e) => setBgBlur(Number(e.target.value))}
                        className="w-full accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5">
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-slate-300">Card Opacity</span>
                        <span className="font-mono text-purple-300">
                          {cardOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        value={cardOpacity}
                        onChange={(e) => setCardOpacity(Number(e.target.value))}
                        className="w-full accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5">
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-slate-300">Card Glass Blur</span>
                        <span className="font-mono text-purple-300">
                          {cardBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={32}
                        value={cardBlur}
                        onChange={(e) => setCardBlur(Number(e.target.value))}
                        className="w-full accent-purple-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Accent Color + Font Family */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="dash-accent-color"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Accent &amp; Glow Color
                      </label>
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          aria-label="Pick accent color"
                          value={sanitizeHexColor(accentColor)}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="w-11 h-10 rounded-lg bg-[#07030d] border border-purple-500/25 p-1 cursor-pointer"
                        />
                        <input
                          id="dash-accent-color"
                          type="text"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          placeholder="#8b5cf6"
                          className="flex-1 rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 font-mono text-sm text-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="dash-font-family"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Profile Typography
                      </label>
                      <select
                        id="dash-font-family"
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        className="w-full rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 text-sm text-white focus:outline-none cursor-pointer"
                      >
                        {ALLOWED_PROFILE_FONTS.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Custom Cursor Controls */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <MousePointer2 className="w-4 h-4 text-purple-400 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Custom Profile Cursor
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Applies inside Live Preview and on your public page (desktop pointer).
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={customCursorEnabled}
                        onClick={() => setCustomCursorEnabled((p) => !p)}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          customCursorEnabled ? 'bg-purple-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            customCursorEnabled
                              ? 'translate-x-5'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {customCursorEnabled && (
                      <div className="space-y-3 pt-2 border-t border-purple-500/15">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {CURSOR_STYLES.map((st) => {
                            const selected = customCursorStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setCustomCursorStyle(st.id)}
                                className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-purple-600/25 border-purple-400 text-white'
                                    : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {st.label}
                              </button>
                            );
                          })}
                        </div>

                        {customCursorStyle === 'custom_image' && (
                          <div className="space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-[#0b0615] border border-purple-500/25 px-3.5 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <SmartImage
                                  src={customCursorUrl}
                                  alt="Custom cursor preview"
                                  className="w-6 h-6 object-contain shrink-0"
                                  fallback={
                                    <div className="w-6 h-6 rounded-md bg-purple-950/50 border border-purple-500/30 flex items-center justify-center shrink-0">
                                      <MousePointer2 className="w-3.5 h-3.5 text-purple-300" />
                                    </div>
                                  }
                                />
                                <span className="text-xs font-medium text-slate-200 truncate">
                                  {customCursorUrl.trim()
                                    ? 'Cursor image uploaded'
                                    : 'No file selected (.png, .svg, .cur)'}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <label className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3.5 py-1.5 text-xs font-semibold text-purple-100 cursor-pointer shrink-0">
                                  {uploadingField === 'cursor' ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span className="font-mono tabular-nums">
                                        {uploadProgress ?? 0}%
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Upload className="w-3.5 h-3.5" />
                                      <span>
                                        {customCursorUrl.trim()
                                          ? 'Change File'
                                          : 'Upload Cursor'}
                                      </span>
                                    </>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*,.cur,.ani"
                                    disabled={uploadingField !== null}
                                    onChange={(e) =>
                                      handleMediaUpload(e, 'cursor')
                                    }
                                    className="hidden"
                                  />
                                </label>

                                {customCursorUrl.trim() &&
                                  uploadingField !== 'cursor' && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMedia('cursor')}
                                      aria-label="Remove custom cursor"
                                      className="p-1.5 rounded-lg bg-[#07030d] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                              </div>
                            </div>
                            {uploadingField === 'cursor' && (
                              <div className="h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                                  style={{width: `${uploadProgress ?? 0}%`}}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Premiere Cursor Effect Selector (None | Lightning | Snow) */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4 text-purple-300" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-white">
                              Cursor Effect
                            </p>
                            {!canUsePremiereCursor && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                                <Crown className="w-2.5 h-2.5 text-amber-400" />
                                <span>Premiere</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Choose an animated cursor trail and click burst effect for your public profile.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Cursor Effect"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      {(
                        [
                          {
                            id: 'none' as const,
                            label: 'None',
                            description: 'Default (Off)',
                            premiereOnly: false,
                          },
                          {
                            id: 'lightning' as const,
                            label: 'Lightning',
                            description: 'Electric trail & burst',
                            premiereOnly: true,
                          },
                          {
                            id: 'snow' as const,
                            label: 'Snow',
                            description: 'Snowflakes & frost ring',
                            premiereOnly: true,
                          },
                        ] as const
                      ).map((option) => {
                        const isLocked =
                          option.premiereOnly && !canUsePremiereCursor;
                        const effectiveSelected = canUsePremiereCursor
                          ? cursorEffect === option.id
                          : option.id === 'none';

                        const activeClasses =
                          option.id === 'lightning'
                            ? 'bg-rose-500/18 border-rose-400/60 text-white shadow-[0_0_18px_rgba(244,63,94,0.22)]'
                            : option.id === 'snow'
                              ? 'bg-sky-500/18 border-sky-400/60 text-white shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                              : 'bg-purple-600/22 border-purple-400/60 text-white';

                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={effectiveSelected}
                            aria-disabled={isLocked}
                            onClick={() => {
                              if (isLocked) {
                                setShowCursorUpgradePrompt(true);
                                return;
                              }
                              setShowCursorUpgradePrompt(false);
                              setCursorEffect(option.id);
                            }}
                            className={`relative flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all ${
                              isLocked
                                ? 'bg-[#0b0615]/70 border-amber-500/25 text-slate-400 cursor-not-allowed opacity-85 hover:border-amber-400/45'
                                : effectiveSelected
                                  ? `${activeClasses} cursor-pointer`
                                  : 'bg-[#0b0615] border-purple-500/20 text-slate-300 hover:border-purple-400/45 hover:text-white cursor-pointer'
                            }`}
                          >
                            <div className="w-full flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                                {option.id === 'none' && (
                                  <Ban className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {option.id === 'lightning' && (
                                  <Zap
                                    className={`w-3.5 h-3.5 ${
                                      effectiveSelected
                                        ? 'text-rose-400'
                                        : 'text-rose-300/80'
                                    }`}
                                  />
                                )}
                                {option.id === 'snow' && (
                                  <Snowflake
                                    className={`w-3.5 h-3.5 ${
                                      effectiveSelected
                                        ? 'text-sky-300'
                                        : 'text-sky-300/80'
                                    }`}
                                  />
                                )}
                                <span>{option.label}</span>
                              </span>

                              {isLocked ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200">
                                  <Lock className="w-2.5 h-2.5 text-amber-300" />
                                  <span>Premiere</span>
                                </span>
                              ) : effectiveSelected ? (
                                <Check className="w-3.5 h-3.5 text-white shrink-0" />
                              ) : null}
                            </div>
                            <span className="text-[11px] text-slate-400 leading-tight">
                              {option.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!canUsePremiereCursor && (
                      <div className="rounded-xl bg-amber-950/30 border border-amber-400/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-amber-100">
                          <span className="font-semibold text-white">
                            {showCursorUpgradePrompt
                              ? 'Premiere Locked:'
                              : 'Premiere Required:'}
                          </span>{' '}
                          Upgrade to{' '}
                          <span className="font-semibold text-amber-200">
                            Premiere
                          </span>{' '}
                          to unlock and save the Lightning and Snow cursor effects.
                        </div>
                        <Link
                          to="/pricing"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 px-3.5 py-1.5 text-xs font-bold text-white shrink-0 transition-all"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>Upgrade Now</span>
                        </Link>
                      </div>
                    )}

                    {canUsePremiereCursor && cursorEffect === 'snow' && (
                      <div className="space-y-3 pt-3 border-t border-purple-500/15">
                        {/* Snow Trail Length Slider (40 - 300) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor="dash-snow-trail-length"
                              className="font-medium text-slate-300"
                            >
                              Snow Trail Length
                            </label>
                            <span className="font-mono text-sky-300 tabular-nums">
                              {snowTrailLength}px
                            </span>
                          </div>
                          <input
                            id="dash-snow-trail-length"
                            type="range"
                            min={SNOW_TRAIL_LENGTH_MIN}
                            max={SNOW_TRAIL_LENGTH_MAX}
                            step={5}
                            value={snowTrailLength}
                            onChange={(e) =>
                              setSnowTrailLength(
                                clampSnowTrailLength(Number(e.target.value)),
                              )
                            }
                            className="w-full accent-sky-400 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-slate-500">
                            <span>40px (Tight)</span>
                            <span>120px (Default)</span>
                            <span>300px (Long)</span>
                          </div>
                        </div>

                        {/* Snowflake Size Slider (2 - 14) */}
                        <div className="pt-2 border-t border-purple-500/15 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor="dash-snow-flake-size"
                              className="font-medium text-slate-300"
                            >
                              Snowflake Size
                            </label>
                            <span className="font-mono text-sky-300 tabular-nums">
                              {snowFlakeSize}px
                            </span>
                          </div>
                          <input
                            id="dash-snow-flake-size"
                            type="range"
                            min={SNOW_FLAKE_SIZE_MIN}
                            max={SNOW_FLAKE_SIZE_MAX}
                            step={1}
                            value={snowFlakeSize}
                            onChange={(e) =>
                              setSnowFlakeSize(
                                clampSnowFlakeSize(Number(e.target.value)),
                              )
                            }
                            className="w-full accent-sky-400 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-slate-500">
                            <span>2px (Fine)</span>
                            <span>6px (Default)</span>
                            <span>14px (Large)</span>
                          </div>
                        </div>

                        {/* Click Burst Amount Slider (6 - 40) */}
                        <div className="pt-2 border-t border-purple-500/15 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor="dash-snow-burst-count"
                              className="font-medium text-slate-300"
                            >
                              Click Burst Amount
                            </label>
                            <span className="font-mono text-sky-300 tabular-nums">
                              {snowBurstCount}
                            </span>
                          </div>
                          <input
                            id="dash-snow-burst-count"
                            type="range"
                            min={SNOW_BURST_COUNT_MIN}
                            max={SNOW_BURST_COUNT_MAX}
                            step={1}
                            value={snowBurstCount}
                            onChange={(e) =>
                              setSnowBurstCount(
                                clampSnowBurstCount(Number(e.target.value)),
                              )
                            }
                            className="w-full accent-sky-400 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-slate-500">
                            <span>6 (Light)</span>
                            <span>18 (Default)</span>
                            <span>40 (Heavy)</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {canUsePremiereCursor && cursorEffect === 'lightning' && (
                      <div className="space-y-3 pt-3 border-t border-purple-500/15">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <label
                            htmlFor="dash-lightning-color"
                            className="text-xs font-medium text-slate-300"
                          >
                            Lightning Bolt Color
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              {label: 'Crimson', hex: '#f43f5e'},
                              {label: 'Violet', hex: '#8b5cf6'},
                              {label: 'Cyan', hex: '#06b6d4'},
                              {label: 'Amber', hex: '#f59e0b'},
                            ].map((preset) => (
                              <button
                                key={preset.hex}
                                type="button"
                                onClick={() =>
                                  setLightningCursorColor(preset.hex)
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                  lightningCursorColor.toLowerCase() ===
                                  preset.hex
                                    ? 'bg-white/10 border-white/40 text-white'
                                    : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-white'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{backgroundColor: preset.hex}}
                                />
                                <span>{preset.label}</span>
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                setLightningCursorColor(
                                  sanitizeHexColor(accentColor, '#8b5cf6'),
                                )
                              }
                              className="rounded-lg bg-purple-950/60 border border-purple-500/30 px-2 py-1 text-[11px] font-medium text-purple-200 hover:text-white cursor-pointer"
                            >
                              Match Accent
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <input
                            type="color"
                            aria-label="Pick lightning cursor color"
                            value={sanitizeHexColor(
                              lightningCursorColor,
                              '#f43f5e',
                            )}
                            onChange={(e) =>
                              setLightningCursorColor(e.target.value)
                            }
                            className="w-10 h-9 rounded-lg bg-[#0b0615] border border-purple-500/25 p-0.5 cursor-pointer"
                          />
                          <input
                            id="dash-lightning-color"
                            type="text"
                            value={lightningCursorColor}
                            onChange={(e) =>
                              setLightningCursorColor(e.target.value)
                            }
                            placeholder="#f43f5e"
                            className="flex-1 rounded-xl bg-[#0b0615] border border-purple-500/25 focus:border-purple-400 px-3 py-2 font-mono text-xs text-white focus:outline-none"
                          />
                        </div>

                        {/* Lightning Trail Length Slider (30 - 300) */}
                        <div className="pt-2 border-t border-purple-500/15 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor="dash-lightning-trail-length"
                              className="font-medium text-slate-300"
                            >
                              Lightning Trail Length
                            </label>
                            <span className="font-mono text-rose-300 tabular-nums">
                              {lightningTrailLength}px
                            </span>
                          </div>
                          <input
                            id="dash-lightning-trail-length"
                            type="range"
                            min={30}
                            max={300}
                            step={5}
                            value={lightningTrailLength}
                            onChange={(e) =>
                              setLightningTrailLength(Number(e.target.value))
                            }
                            className="w-full accent-rose-500 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-slate-500">
                            <span>30px (Tight)</span>
                            <span>120px (Default)</span>
                            <span>300px (Long)</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: AUDIO & MUSIC PLAYER */}
              {activeTab === 'audio' && (
                <div className="space-y-4">
                  {/* Music Card Visibility Toggle */}
                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Show Music Card Widget
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Turn OFF to hide the music player UI while still playing your audio track invisibly in the background.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={musicCardEnabled}
                      onClick={() => setMusicCardEnabled((p) => !p)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                        musicCardEnabled ? 'bg-purple-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          musicCardEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="dash-music-title"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Track Title
                      </label>
                      <input
                        id="dash-music-title"
                        type="text"
                        value={musicTitle}
                        onChange={(e) => setMusicTitle(e.target.value)}
                        placeholder="Starlight Odyssey"
                        className="w-full rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="dash-music-artist"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Artist
                      </label>
                      <input
                        id="dash-music-artist"
                        type="text"
                        value={musicArtist}
                        onChange={(e) => setMusicArtist(e.target.value)}
                        placeholder="KSLV Noh & Clouskee"
                        className="w-full rounded-xl bg-[#07030d] border border-purple-500/25 focus:border-purple-400 px-3.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5 space-y-2.5">
                      <span className="block text-xs font-medium text-slate-300">
                        Audio Track (.mp3 / .wav / .ogg)
                      </span>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                            <Music className="w-4 h-4 text-purple-300" />
                          </div>
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {musicUrl.trim()
                              ? 'Audio uploaded'
                              : 'No file selected'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3 py-1.5 text-xs font-semibold text-purple-100 cursor-pointer shrink-0">
                            {uploadingField === 'audio' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span className="font-mono tabular-nums">
                                  {uploadProgress ?? 0}%
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {musicUrl.trim() ? 'Change' : 'Upload'}
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="audio/*"
                              disabled={uploadingField !== null}
                              onChange={(e) => handleMediaUpload(e, 'audio')}
                              className="hidden"
                            />
                          </label>
                          {musicUrl.trim() && uploadingField !== 'audio' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMedia('audio')}
                              aria-label="Remove audio track"
                              className="p-1.5 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {uploadingField === 'audio' && (
                        <div className="h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                            style={{width: `${uploadProgress ?? 0}%`}}
                          />
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-3.5 space-y-2.5">
                      <span className="block text-xs font-medium text-slate-300">
                        Album Cover Art (Optional)
                      </span>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <SmartImage
                            src={musicCover}
                            alt="Album cover preview"
                            width={64}
                            height={64}
                            className="w-8 h-8 rounded-lg object-cover border border-purple-500/35 shrink-0"
                            fallback={
                              <div className="w-8 h-8 rounded-lg bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                                <ImageIcon className="w-4 h-4 text-purple-300" />
                              </div>
                            }
                          />
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {musicCover.trim()
                              ? 'Cover uploaded'
                              : 'No file selected'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3 py-1.5 text-xs font-semibold text-purple-100 cursor-pointer shrink-0">
                            {uploadingField === 'cover' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span className="font-mono tabular-nums">
                                  {uploadProgress ?? 0}%
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {musicCover.trim() ? 'Change' : 'Upload'}
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingField !== null}
                              onChange={(e) => handleMediaUpload(e, 'cover')}
                              className="hidden"
                            />
                          </label>
                          {musicCover.trim() && uploadingField !== 'cover' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMedia('cover')}
                              aria-label="Remove cover art"
                              className="p-1.5 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {uploadingField === 'cover' && (
                        <div className="h-1.5 w-full rounded-full bg-purple-950/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] transition-[width] duration-150"
                            style={{width: `${uploadProgress ?? 0}%`}}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Auto-play Audio on Profile Load
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Starts automatically when Click to Enter is off (or immediately upon entering).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={musicAutoplay}
                      onClick={() => setMusicAutoplay((p) => !p)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                        musicAutoplay ? 'bg-purple-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          musicAutoplay ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {musicCardEnabled && (
                    <>
                      {/* Music Card Position (6 Positions) */}
                      <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-2.5">
                        <p className="text-xs font-semibold text-white">
                          Music Card Position
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {MUSIC_POSITIONS.map((pos) => {
                            const selected = musicPosition === pos.id;
                            return (
                              <button
                                key={pos.id}
                                type="button"
                                onClick={() => setMusicPosition(pos.id)}
                                className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-purple-600/25 border-purple-400 text-white'
                                    : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {pos.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Music Card Style (5 Styles) */}
                      <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-2.5">
                        <p className="text-xs font-semibold text-white">
                          Music Card Visual Style
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {MUSIC_STYLES.map((st) => {
                            const selected = musicStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setMusicStyle(st.id)}
                                className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-purple-600/25 border-purple-400 text-white'
                                    : 'bg-[#0b0615] border-purple-500/20 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {st.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Individual On/Off Toggles for Music Card Elements */}
                      <div className="rounded-xl bg-[#07030d]/80 border border-purple-500/20 p-4 space-y-3">
                        <p className="text-xs font-semibold text-white">
                          Music Card Elements
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(
                            [
                              {
                                label: 'Cover Image',
                                checked: musicShowCover,
                                toggle: () => setMusicShowCover((v) => !v),
                              },
                              {
                                label: 'Real-Time Progress Bar',
                                checked: musicShowProgress,
                                toggle: () => setMusicShowProgress((v) => !v),
                              },
                              {
                                label: 'Countdown Timer (mm:ss)',
                                checked: musicShowCountdown,
                                toggle: () => setMusicShowCountdown((v) => !v),
                              },
                              {
                                label: 'Play / Pause Controls',
                                checked: musicShowControls,
                                toggle: () => setMusicShowControls((v) => !v),
                              },
                              {
                                label: 'Track Title',
                                checked: musicShowTitle,
                                toggle: () => setMusicShowTitle((v) => !v),
                              },
                              {
                                label: 'Artist Name',
                                checked: musicShowArtist,
                                toggle: () => setMusicShowArtist((v) => !v),
                              },
                            ] as const
                          ).map((item) => (
                            <div
                              key={item.label}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#0b0615] border border-purple-500/15 px-3 py-2"
                            >
                              <span className="text-xs text-slate-200">
                                {item.label}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.checked}
                                onClick={item.toggle}
                                className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                                  item.checked ? 'bg-purple-600' : 'bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                    item.checked
                                      ? 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: SOCIALS & LINKS */}
              {activeTab === 'links' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-white">
                        Socials &amp; Icon Links
                      </h2>
                      <p className="text-xs text-slate-400">
                        Displayed as a clean icon-only row on your profile. Choose a built-in logo preset or upload your own.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setLinks((prev) => [
                          ...prev,
                          {label: 'GitHub', url: '', preset: 'github'},
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-purple-950/60 border border-purple-500/30 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:text-white shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Link</span>
                    </button>
                  </div>

                  {links.length === 0 ? (
                    <div className="rounded-xl bg-[#07030d]/70 border border-purple-500/15 px-4 py-6 text-center text-xs text-slate-400">
                      No links added yet. Click &quot;Add Link&quot; above to
                      attach GitHub, YouTube, Discord, X, or custom logo links.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {links.map((item, idx) => {
                        const activePreset = inferPresetFromLink(item);
                        const presetMeta = getPresetMeta(activePreset);
                        return (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-3.5 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                              {/* Preset Icon Preview + Selector */}
                              <div className="flex items-center gap-2 sm:w-44 shrink-0">
                                <div className="w-9 h-9 rounded-lg bg-[#0b0615] border border-purple-500/25 flex items-center justify-center text-white shrink-0">
                                  <SocialPresetIcon
                                    preset={activePreset}
                                    customIconUrl={item.customIconUrl}
                                    label={item.label || presetMeta.label}
                                    className="w-5 h-5"
                                  />
                                </div>
                                <select
                                  aria-label="Icon preset"
                                  value={activePreset}
                                  onChange={(e) => {
                                    const nextPreset =
                                      e.target.value as SocialPresetKey;
                                    const nextMeta = getPresetMeta(nextPreset);
                                    setLinks((prev) =>
                                      prev.map((l, i) => {
                                        if (i !== idx) return l;
                                        const isDefaultLabel =
                                          !l.label.trim() ||
                                          SOCIAL_PRESETS.some(
                                            (p) => p.label === l.label.trim(),
                                          );
                                        return {
                                          ...l,
                                          preset: nextPreset,
                                          label: isDefaultLabel
                                            ? nextMeta.label
                                            : l.label,
                                        };
                                      }),
                                    );
                                  }}
                                  className="flex-1 min-w-0 rounded-lg bg-[#0b0615] border border-purple-500/20 px-2.5 py-2 text-xs text-white focus:outline-none cursor-pointer"
                                >
                                  {SOCIAL_PRESETS.map((p) => (
                                    <option key={p.key} value={p.key}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Target URL */}
                              <input
                                type="url"
                                value={item.url}
                                onChange={(e) =>
                                  setLinks((prev) =>
                                    prev.map((l, i) =>
                                      i === idx
                                        ? {...l, url: e.target.value}
                                        : l,
                                    ),
                                  )
                                }
                                placeholder={presetMeta.placeholderUrl}
                                className="flex-1 min-w-0 rounded-lg bg-[#0b0615] border border-purple-500/20 px-3 py-2 text-xs sm:text-sm text-white focus:outline-none"
                              />

                              {/* Reorder & Remove */}
                              <div className="flex items-center justify-end gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveLink(idx, -1)}
                                  aria-label="Move link up"
                                  className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === links.length - 1}
                                  onClick={() => handleMoveLink(idx, 1)}
                                  aria-label="Move link down"
                                  className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLinks((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    )
                                  }
                                  aria-label="Remove link"
                                  className="p-2 rounded-lg bg-[#0b0615] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Optional Hover Tooltip + Custom Logo Image URL/Upload */}
                            <div
                              className={`grid grid-cols-1 ${
                                activePreset === 'custom' ? 'sm:grid-cols-2' : ''
                              } gap-2.5`}
                            >
                              <input
                                type="text"
                                value={item.label}
                                onChange={(e) =>
                                  setLinks((prev) =>
                                    prev.map((l, i) =>
                                      i === idx
                                        ? {...l, label: e.target.value}
                                        : l,
                                    ),
                                  )
                                }
                                placeholder="Hover tooltip label (e.g. GitHub)"
                                className="rounded-lg bg-[#0b0615] border border-purple-500/15 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                              />

                              {activePreset === 'custom' && (
                                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0b0615] border border-purple-500/20 px-2.5 py-1.5">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <SmartImage
                                      src={item.customIconUrl}
                                      alt={item.label || 'Custom logo'}
                                      width={40}
                                      height={40}
                                      className="w-5 h-5 object-contain rounded-sm shrink-0"
                                      fallback={
                                        <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                                      }
                                    />
                                    <span className="text-[11px] text-slate-300 truncate">
                                      {item.customIconUrl?.trim()
                                        ? 'Logo uploaded'
                                        : 'No logo selected'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <label className="inline-flex items-center gap-1 rounded-md bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-2 py-1 text-[11px] font-semibold text-purple-200 cursor-pointer shrink-0">
                                      {uploadingLinkIconIdx === idx ? (
                                        <>
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                          <span className="font-mono tabular-nums">
                                            {linkIconProgress ?? 0}%
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Upload className="w-3 h-3" />
                                          <span>
                                            {item.customIconUrl?.trim()
                                              ? 'Change'
                                              : 'Upload'}
                                          </span>
                                        </>
                                      )}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        disabled={uploadingLinkIconIdx !== null}
                                        onChange={(e) =>
                                          handleUploadLinkIcon(e, idx)
                                        }
                                        className="hidden"
                                      />
                                    </label>
                                    {item.customIconUrl?.trim() &&
                                      uploadingLinkIconIdx !== idx && (
                                        <button
                                          type="button"
                                          aria-label="Remove custom logo"
                                          onClick={() =>
                                            setLinks((prev) =>
                                              prev.map((l, i) =>
                                                i === idx
                                                  ? {
                                                      ...l,
                                                      customIconUrl: undefined,
                                                    }
                                                  : l,
                                              ),
                                            )
                                          }
                                          className="p-1 rounded-md bg-[#07030d] border border-purple-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: DISCORD ACTIVITY */}
              {activeTab === 'discord' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white">
                      Discord Activity
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Configure how your live Discord activity appears on your
                      profile card and page.
                    </p>
                  </div>

                  {/* Discord Link Status & Saved Discord ID */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-300">
                        <MessageCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-white">
                            Discord Presence Sync
                          </h3>
                          {hasDiscordLinked ? (
                            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              ID Saved
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                              Link Required
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {hasDiscordLinked ? (
                            <>
                              Discord ID{' '}
                              <span className="font-mono text-indigo-300">
                                {activeProfile.discord_id}
                              </span>{' '}
                              is saved for live bot activity syncing.
                            </>
                          ) : (
                            'Link your Discord account so your Discord ID is saved and the Clouskee bot can sync your live activity.'
                          )}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSyncDiscord}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4f46e5]/90 hover:bg-[#4f46e5] border border-indigo-400/35 px-4 py-2.5 text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer"
                    >
                      {hasDiscordLinked ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Re-Sync Discord</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Link Discord</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Show / Hide Discord Activity Toggle */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-white">
                        Show Discord Activity
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Only appears on your public profile when an active
                        Discord activity is synced (never shows Idle or
                        Offline).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={discordActivityEnabled}
                      onClick={() =>
                        setDiscordActivityEnabled((prev) => !prev)
                      }
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                        discordActivityEnabled
                          ? 'bg-purple-600'
                          : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          discordActivityEnabled
                            ? 'translate-x-6'
                            : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Bot Activity Sync Status Indicator */}
                  <div className="rounded-xl bg-[#07030d]/70 border border-purple-500/15 px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-300 font-medium">
                      Current Synced Activity
                    </span>
                    {liveBotActivity ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 truncate max-w-[65%]">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                        <span className="truncate">
                          {liveBotActivity.verb} · {liveBotActivity.name}
                          {liveBotActivity.details
                            ? ` (${liveBotActivity.details})`
                            : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">
                        No active Discord activity right now
                      </span>
                    )}
                  </div>

                  {/* Position Selector */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 space-y-3">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-white">
                        Activity Card Position
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Choose where your Discord Activity card renders on your
                        profile page.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {DISCORD_ACTIVITY_POSITIONS.map((pos) => {
                        const selected = discordActivityPosition === pos.id;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setDiscordActivityPosition(pos.id)}
                            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                              selected
                                ? 'bg-purple-600/25 border-purple-400 text-white shadow-[0_0_16px_rgba(139,92,246,0.25)]'
                                : 'bg-[#0b0615] border-purple-500/20 text-slate-300 hover:border-purple-400/50 hover:text-white'
                            }`}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Z-Index / Layer Control (4000 - 5000) */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label
                          htmlFor="dash-discord-zindex-input"
                          className="text-xs sm:text-sm font-bold text-white"
                        >
                          Layer Priority (Z-Index: 4000 – 5000)
                        </label>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Controls stacking order between {DISCORD_ACTIVITY_Z_MIN}{' '}
                          and {DISCORD_ACTIVITY_Z_MAX}.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          id="dash-discord-zindex-input"
                          type="number"
                          min={DISCORD_ACTIVITY_Z_MIN}
                          max={DISCORD_ACTIVITY_Z_MAX}
                          step={1}
                          value={discordActivityZIndex}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (Number.isFinite(raw)) {
                              setDiscordActivityZIndex(raw);
                            }
                          }}
                          onBlur={() =>
                            setDiscordActivityZIndex((prev) =>
                              clampDiscordActivityZIndex(prev),
                            )
                          }
                          className="w-24 rounded-lg bg-[#0b0615] border border-purple-500/30 focus:border-purple-400 px-2.5 py-1.5 text-right font-mono text-xs font-semibold text-white tabular-nums focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <input
                        aria-label="Discord Activity Z-Index slider"
                        type="range"
                        min={DISCORD_ACTIVITY_Z_MIN}
                        max={DISCORD_ACTIVITY_Z_MAX}
                        step={10}
                        value={clampDiscordActivityZIndex(
                          discordActivityZIndex,
                        )}
                        onChange={(e) =>
                          setDiscordActivityZIndex(
                            clampDiscordActivityZIndex(Number(e.target.value)),
                          )
                        }
                        className="w-full accent-purple-500 cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                        <span>{DISCORD_ACTIVITY_Z_MIN} (Base Layer)</span>
                        <span className="text-purple-300 font-semibold">
                          z-{clampDiscordActivityZIndex(discordActivityZIndex)}
                        </span>
                        <span>{DISCORD_ACTIVITY_Z_MAX} (Top Layer)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: CONNECTIONS (GOOGLE & DISCORD) */}
              {activeTab === 'connections' && (
                <div className="space-y-4">
                  {/* Google Connection */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#141926] border border-slate-700/70 flex items-center justify-center shrink-0">
                        <GoogleBadgeIcon />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-white">
                            Google Account
                          </h3>
                          {hasGoogleLinked ? (
                            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Connected
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                              Not Linked
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {hasGoogleLinked
                            ? `Linked (${activeProfile.email || firebaseUser?.email || 'Firebase Google Auth'}).`
                            : 'Link Google to sign in with either Google or Discord on this same profile.'}
                        </p>
                      </div>
                    </div>

                    {!hasGoogleLinked && (
                      <button
                        type="button"
                        disabled={linkingGoogle}
                        onClick={handleLinkGoogle}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#141926] hover:bg-[#1c2334] border border-slate-700 px-4 py-2.5 text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {linkingGoogle ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Linking...</span>
                          </>
                        ) : (
                          <>
                            <GoogleBadgeIcon />
                            <span>Link Google</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Discord Connection */}
                  <div className="rounded-xl bg-[#07030d]/85 border border-purple-500/20 p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-300">
                          <MessageCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-white">
                              Discord &amp; Avatar Decoration
                            </h3>
                            {hasDiscordLinked ? (
                              <span className="rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                                Connected
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                                Not Linked
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-400">
                            {hasDiscordLinked ? (
                              <>
                                Linked as{' '}
                                <span className="font-mono text-purple-300">
                                  @
                                  {activeProfile.discord_username ||
                                    activeProfile.discord_global_name}
                                </span>{' '}
                                (ID:{' '}
                                <span className="font-mono text-indigo-300">
                                  {activeProfile.discord_id}
                                </span>
                                ). Auto-sync keeps your avatar and decoration fresh automatically.
                              </>
                            ) : (
                              'Link Discord OAuth2 to save your Discord ID, identity, animated avatar, and Nitro decoration.'
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveTab('discord')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#160b29] hover:bg-[#1f1038] border border-purple-500/30 px-3.5 py-2.5 text-xs font-semibold text-purple-200 transition-colors cursor-pointer"
                        >
                          <span>Activity Settings</span>
                        </button>

                        {hasDiscordLinked && (
                          <button
                            type="button"
                            disabled={syncingDiscordAvatar}
                            onClick={handleManualAvatarSync}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-600 disabled:opacity-60 border border-emerald-400/35 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                          >
                            {syncingDiscordAvatar ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>Sync Now</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleSyncDiscord}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4f46e5]/90 hover:bg-[#4f46e5] border border-indigo-400/35 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                        >
                          {hasDiscordLinked ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Re-Link OAuth</span>
                            </>
                          ) : (
                            <>
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Link Discord</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {hasDiscordLinked && (
                      <div className="pt-3 border-t border-purple-500/15 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-[#0b0615] border border-purple-500/15 px-3 py-2.5">
                          <span className="text-xs font-medium text-slate-200">
                            Use Discord Avatar
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={useDiscordAvatar}
                            onClick={() => setUseDiscordAvatar((p) => !p)}
                            className={`w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                              useDiscordAvatar ? 'bg-indigo-500' : 'bg-slate-700'
                            }`}
                          >
                            <span
                              className={`block w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                                useDiscordAvatar
                                  ? 'translate-x-4.5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-3 rounded-lg bg-[#0b0615] border border-purple-500/15 px-3 py-2.5">
                          <span className="text-xs font-medium text-slate-200">
                            Use Avatar Decoration
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={discordAvatarDecoration}
                            onClick={() =>
                              setDiscordAvatarDecoration((p) => !p)
                            }
                            className={`w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                              discordAvatarDecoration
                                ? 'bg-indigo-500'
                                : 'bg-slate-700'
                            }`}
                          >
                            <span
                              className={`block w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                                discordAvatarDecoration
                                  ? 'translate-x-4.5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Feedback + Save Bar */}
              {errorMessage && (
                <p className="text-xs font-medium text-rose-300 bg-rose-950/45 border border-rose-500/30 rounded-xl px-4 py-2.5">
                  {errorMessage}
                </p>
              )}

              {saveMessage && (
                <p className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-4 py-2.5">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{saveMessage}</span>
                </p>
              )}

              <div className="pt-3 border-t border-purple-500/15 flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                  Preview updates live. Save to persist to Supabase.
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#9333ea] hover:brightness-110 disabled:opacity-60 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.4)] transition-all cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* RIGHT COLUMN (~40%): Sticky Live Sync Profile Page Preview Card */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="rounded-2xl bg-[#0d0718]/95 border border-purple-500/30 overflow-hidden shadow-[0_24px_70px_rgba(4,2,10,0.85)]">
              {/* Browser Window Top Bar */}
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#090412] border-b border-purple-500/20">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <LiveTabTitleBadge profile={liveDraftProfile} />
                  <a
                    href={profilePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open profile in a new tab"
                    className="flex-1 max-w-[180px] inline-flex items-center justify-center gap-1 truncate rounded-md bg-[#120922] hover:bg-[#1a0d32] border border-purple-500/20 hover:border-purple-400/45 px-2.5 py-1 text-center font-mono text-[11px] text-purple-200 hover:text-white transition-colors"
                  >
                    <span className="truncate">
                      clouskee.pp/{liveDraftProfile.username}
                    </span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0 text-purple-400" />
                  </a>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center rounded-md bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Live Sync
                  </span>
                  <a
                    href={profilePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="View live profile in a new tab"
                    className="inline-flex items-center gap-1 rounded-md bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/35 px-2 py-0.5 text-[10px] font-semibold text-purple-100 hover:text-white transition-colors"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>

              {/* Embedded Live Sync Profile Preview */}
              <ProfileView profile={liveDraftProfile} isPreview />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Upload / Save Toast Notification (always visible in viewport) */}
      {(errorMessage || saveMessage) && (
        <div
          role={errorMessage ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-semibold shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-start gap-2.5 ${
            errorMessage
              ? 'bg-rose-950/95 border-rose-400/50 text-rose-100'
              : 'bg-emerald-950/95 border-emerald-400/50 text-emerald-100'
          }`}
        >
          {errorMessage ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 break-words">
            {errorMessage || saveMessage}
          </span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              setErrorMessage('');
              setSaveMessage('');
            }}
            className="text-white/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Live Entry GIF Transition Preview */}
      {entryGifPreviewNonce !== null &&
        sanitizeExternalUrl(entryGifUrl) && (
          <EntryGifOverlay
            src={entryGifUrl}
            opacity={entryGifOpacity}
            fadeInMs={0}
            fadeOutMs={entryGifFadeMs}
            durationMs={entryGifDurationMs}
            removeGreen={entryGifRemoveGreen}
            chromaTolerance={entryGifChromaTolerance}
            nonce={entryGifPreviewNonce}
            onDone={() => setEntryGifPreviewNonce(null)}
          />
        )}
    </div>
  );
}

export default DashboardPage;
