import {MouseEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Eye} from 'lucide-react';
import {
  clampDiscordActivityZIndex,
  clampEntryGifChromaTolerance,
  clampEntryGifDurationMs,
  clampEntryGifFadeMs,
  clampEntryGifOpacity,
  clampSnowBurstCount,
  clampSnowFlakeSize,
  clampSnowTrailLength,
  CustomCursorStyle,
  CustomRoleBadge,
  CursorEffectType,
  GlobalNameEffect,
  hasPremiumAccess,
  MusicCardPosition,
  normalizeDiscordActivityPosition,
  ProfileRecord,
  sanitizeCursorEffect,
} from '../lib/supabase';
import {sanitizeExternalUrl} from '../lib/domain';
import {
  getPresetMeta,
  inferPresetFromLink,
  SocialPresetIcon,
} from './SocialPresetIcons';
import {MusicPlayerCard, normalizeMusicPosition} from './MusicPlayerCard';
import {
  DiscordActivityCard,
  parseDiscordActivity,
} from './DiscordActivityCard';
import {CustomCursorLayer, useFinePointer} from './CustomCursorLayer';
import {LightningCursorCanvas} from './LightningCursorCanvas';
import {SnowCursorCanvas} from './SnowCursorCanvas';
import {SmartBackgroundVideo, SmartImage} from './CloudinaryMedia';
import {MediaLayerErrorBoundary} from './MediaLayerErrorBoundary';
import {
  EntryGifOverlay,
  EntryGifOverlayHandle,
  EntryLifecyclePhase,
} from './EntryGifOverlay';
import {usePerformanceProfile} from '../hooks/usePerformanceProfile';
import {useAntiInspect} from '../hooks/useAntiInspect';
import {optimizeImageUrl, optimizeVideoUrl} from '../utils/mediaOptimizer';
import {sanitizeHexColor as sanitizeStrictHexColor, sanitizeText} from '../utils/security';

const DEFAULT_DOCUMENT_TITLE =
  'Clouskee PP — Next-Gen Profile Pages & Secure File Hosting';

export const ALLOWED_PROFILE_FONTS = [
  'Plus Jakarta Sans',
  'JetBrains Mono',
  'Outfit',
  'Manrope',
  'Playfair Display',
  'Space Mono',
] as const;

export const GLOBAL_NAME_EFFECTS: {id: GlobalNameEffect; label: string}[] = [
  {id: 'none', label: 'None'},
  {id: 'gradient_shimmer', label: 'Gradient Shimmer'},
  {id: 'neon_pulse', label: 'Neon Pulse'},
  {id: 'typewriter_cursor', label: 'Typewriter Cursor'},
  {id: 'floating_letter', label: 'Floating Letters'},
];

export function sanitizeHexColor(
  color: string | null | undefined,
  fallback = '#8b5cf6',
): string {
  return sanitizeStrictHexColor(color, fallback);
}

export function sanitizeFontFamily(font: string | null | undefined): string {
  if (!font) return 'Plus Jakarta Sans';
  return ALLOWED_PROFILE_FONTS.includes(
    font as (typeof ALLOWED_PROFILE_FONTS)[number],
  )
    ? font
    : 'Plus Jakarta Sans';
}

function useTypewriterCycle(
  lines: string[],
  enabled: boolean,
  typeSpeedMs = 65,
  deleteSpeedMs = 35,
  pauseMs = 1500,
) {
  const cleanLines = useMemo(
    () => lines.map((l) => l.trim()).filter(Boolean),
    [lines],
  );
  const [lineIndex, setLineIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const signature = cleanLines.join('\n');

  useEffect(() => {
    setLineIndex(0);
    setCharIndex(0);
    setDeleting(false);
  }, [signature, enabled]);

  useEffect(() => {
    if (!enabled || cleanLines.length === 0) return;
    const current = cleanLines[lineIndex % cleanLines.length];

    let delay = deleting ? deleteSpeedMs : typeSpeedMs;
    if (!deleting && charIndex === current.length) {
      delay = pauseMs;
    } else if (deleting && charIndex === 0) {
      delay = 320;
    }

    const timer = window.setTimeout(() => {
      if (!deleting) {
        if (charIndex < current.length) {
          setCharIndex((c) => c + 1);
        } else {
          setDeleting(true);
        }
      } else if (charIndex > 0) {
        setCharIndex((c) => c - 1);
      } else {
        setDeleting(false);
        setLineIndex((i) => (i + 1) % cleanLines.length);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    enabled,
    cleanLines,
    lineIndex,
    charIndex,
    deleting,
    typeSpeedMs,
    deleteSpeedMs,
    pauseMs,
  ]);

  if (!enabled || cleanLines.length === 0) {
    return cleanLines[0] ?? '';
  }

  const currentLine = cleanLines[lineIndex % cleanLines.length];
  return currentLine.slice(0, charIndex);
}

export function useAnimatedPageTitle(profile: ProfileRecord): string {
  const mode = profile.page_title_mode === 'username' ? 'username' : 'global_name';
  const baseTitle =
    mode === 'username'
      ? `@${profile.username}`
      : profile.global_name?.trim() || profile.username;

  const extraTitles = useMemo(
    () =>
      Array.isArray(profile.page_title_texts)
        ? profile.page_title_texts.map((t) => t.trim()).filter(Boolean)
        : [],
    [profile.page_title_texts],
  );

  const allTitles = useMemo(
    () => [baseTitle, ...extraTitles],
    [baseTitle, extraTitles],
  );

  const typewriterEnabled = Boolean(profile.page_title_typewriter);
  const typed = useTypewriterCycle(allTitles, typewriterEnabled, 175, 95, 1400);

  if (!typewriterEnabled) {
    return baseTitle;
  }

  // Never allow an empty document.title so browsers don't flash the raw URL
  return typed.length > 0 ? typed : '|';
}

function TypewriterBio({lines, staticBio}: {lines: string[]; staticBio: string}) {
  const cleanLines = useMemo(
    () => lines.map((l) => l.trim()).filter(Boolean),
    [lines],
  );
  const visibleText = useTypewriterCycle(cleanLines, cleanLines.length > 0);

  if (cleanLines.length === 0) {
    return staticBio ? (
      <p className="mt-4 max-w-md text-sm text-zinc-300 leading-relaxed">
        {staticBio}
      </p>
    ) : null;
  }

  return (
    <p className="mt-4 max-w-md min-h-[1.5rem] font-mono text-xs sm:text-sm text-zinc-100 leading-relaxed">
      <span>{visibleText}</span>
      <span
        aria-hidden="true"
        className="inline-block w-[2px] h-4 ml-0.5 align-middle bg-white/80 animate-pulse"
      />
    </p>
  );
}

function GlobalNameHeading({
  profile,
  accentColor,
}: {
  profile: ProfileRecord;
  accentColor: string;
}) {
  const baseName = profile.global_name?.trim() || profile.username;
  const extraNames = useMemo(
    () =>
      Array.isArray(profile.global_name_texts)
        ? profile.global_name_texts.map((t) => t.trim()).filter(Boolean)
        : [],
    [profile.global_name_texts],
  );
  const lines = useMemo(() => [baseName, ...extraNames], [baseName, extraNames]);
  const typewriterEnabled = Boolean(profile.global_name_typewriter);
  const typedName = useTypewriterCycle(lines, typewriterEnabled, 85, 45, 1600);

  const displayedName = typewriterEnabled ? typedName : baseName;
  const effect: GlobalNameEffect = profile.global_name_effect ?? 'none';
  const nameColor = sanitizeHexColor(profile.global_name_color, '#ffffff');
  const hasGlow = Boolean(profile.global_name_glow) || effect === 'neon_pulse';

  const textShadow = hasGlow
    ? effect === 'neon_pulse'
      ? `0 0 14px ${nameColor}aa, 0 0 28px ${accentColor}77`
      : `0 0 18px ${nameColor}88`
    : undefined;

  const isShimmer = effect === 'gradient_shimmer';
  const showCursor = typewriterEnabled || effect === 'typewriter_cursor';

  return (
    <h1
      className={`mt-4 min-h-[2.25rem] text-xl sm:text-3xl font-extrabold tracking-tight flex items-center justify-center flex-wrap ${
        effect === 'neon_pulse' ? 'animate-neon-pulse' : ''
      }`}
      style={{textShadow}}
    >
      {effect === 'floating_letter' ? (
        <span className="inline-flex flex-wrap justify-center">
          {(displayedName || '\u00A0').split('').map((char, idx) => (
            <span
              key={`${idx}-${char}`}
              className="inline-block animate-gentle-float"
              style={{
                color: nameColor,
                animationDelay: `${idx * 65}ms`,
              }}
            >
              {char === ' ' ? '\u00A0' : char}
            </span>
          ))}
        </span>
      ) : (
        <span
          className={
            isShimmer
              ? 'bg-clip-text text-transparent animate-text-shimmer'
              : undefined
          }
          style={
            isShimmer
              ? {
                  backgroundImage: `linear-gradient(90deg, ${nameColor}, ${accentColor}, #ffffff, ${nameColor})`,
                }
              : {color: nameColor}
          }
        >
          {displayedName}
        </span>
      )}

      {showCursor && (
        <span
          aria-hidden="true"
          className="inline-block w-[2px] h-6 sm:h-7 ml-1 align-middle animate-pulse"
          style={{backgroundColor: nameColor}}
        />
      )}
    </h1>
  );
}

interface ProfileViewProps {
  profile: ProfileRecord;
  isPreview?: boolean;
}

export function ProfileView({profile, isPreview = false}: ProfileViewProps) {
  useAntiInspect();
  const perf = usePerformanceProfile();
  const isFinePointer = useFinePointer();

  const clickToEnterEnabled = profile.click_to_enter_enabled !== false;
  const clickToEnterText =
    sanitizeText(profile.click_to_enter_text, 64) || 'Click to Enter';
  const entryGifEnabled = Boolean(profile.entry_gif_enabled);
  const safeEntryGifUrl = sanitizeExternalUrl(profile.entry_gif_url);
  const entryGifFadeMs = clampEntryGifFadeMs(profile.entry_gif_fade_ms);
  const entryGifDurationMs = clampEntryGifDurationMs(
    profile.entry_gif_duration_ms,
  );
  const entryGifOpacity = clampEntryGifOpacity(profile.entry_gif_opacity);
  const entryGifRemoveGreen = Boolean(profile.entry_gif_remove_green);
  const entryGifChromaTolerance = clampEntryGifChromaTolerance(
    profile.entry_gif_chroma_tolerance,
  );
  const entryMusicStartWithSplash = Boolean(
    profile.entry_music_start_with_splash,
  );

  const [entryPhase, setEntryPhase] = useState<EntryLifecyclePhase>(() =>
    isPreview || !clickToEnterEnabled ? 'completed' : 'idle',
  );
  const [gateExiting, setGateExiting] = useState(false);
  const [splashLocked, setSplashLocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [cursorPos, setCursorPos] = useState({x: 0, y: 0, visible: false});
  const [bgVideoFailed, setBgVideoFailed] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const entryOverlayRef = useRef<EntryGifOverlayHandle | null>(null);
  const gateTimerRef = useRef<number | null>(null);
  const hasEnteredRef = useRef(isPreview || !clickToEnterEnabled);
  const splashFinishedRef = useRef(isPreview || !clickToEnterEnabled);
  const hasUserClickedEnterRef = useRef(false);
  const hasTriggeredEntryAudioRef = useRef(false);

  const lowDataMode = !isPreview && perf.isLowData;
  const reduceAnimations = !isPreview && perf.reduceAnimations;
  const constrainedGpu = !isPreview && perf.isConstrainedDevice;

  const safeAvatar =
    optimizeImageUrl(sanitizeExternalUrl(profile.avatar_url), 400, 400) || null;
  const safeDecoration =
    optimizeImageUrl(
      sanitizeExternalUrl(profile.avatar_decoration_url),
      400,
      400,
    ) || null;
  const rawSafeBgUrl = sanitizeExternalUrl(profile.bg_url);
  const safeBgUrl = rawSafeBgUrl
    ? profile.bg_type === 'video'
      ? optimizeVideoUrl(rawSafeBgUrl, 1920, 1080) || null
      : optimizeImageUrl(rawSafeBgUrl, 1920, 1080) || null
    : null;
  const profileExtras = profile as ProfileRecord & {
    background_image?: string | null;
    background_color?: string | null;
  };
  const safeDbBgImageFallback =
    profile.bg_type !== 'image'
      ? optimizeImageUrl(
          sanitizeExternalUrl(profileExtras.background_image),
          1920,
          1080,
        ) || null
      : null;
  const dbBgColorFallback = profileExtras.background_color
    ? sanitizeHexColor(profileExtras.background_color, '')
    : '';
  const safeMusicUrl = sanitizeExternalUrl(profile.music_url);
  const safeMusicCover =
    optimizeImageUrl(sanitizeExternalUrl(profile.music_cover), 400, 400) || null;

  const accentColor = sanitizeHexColor(
    profile.accent_color || profile.theme_color,
  );
  const fontFamily = sanitizeFontFamily(profile.font_family);
  const bgOpacity = Math.min(95, Math.max(0, profile.bg_opacity ?? 55)) / 100;
  const rawBgBlur = Math.min(24, Math.max(0, profile.bg_blur ?? 0));
  const bgBlur = constrainedGpu ? Math.min(rawBgBlur, 6) : rawBgBlur;
  const cardOpacity =
    Math.min(100, Math.max(20, profile.card_opacity ?? 88)) / 100;
  const rawCardBlur = Math.min(32, Math.max(0, profile.card_blur ?? 16));
  const cardBlur = constrainedGpu ? Math.min(rawCardBlur, 8) : rawCardBlur;

  const activeBgVideoUrl =
    profile.bg_type === 'video' && safeBgUrl && !bgVideoFailed
      ? safeBgUrl
      : null;
  const activeBgImageUrl =
    profile.bg_type === 'image' && safeBgUrl
      ? safeBgUrl
      : profile.bg_type === 'video' && bgVideoFailed
        ? safeDbBgImageFallback
        : null;
  const hasCustomMediaBg = Boolean(activeBgVideoUrl || activeBgImageUrl);

  const displayName =
    sanitizeText(profile.global_name, 80) ||
    sanitizeText(profile.username, 40);
  const safeBio = sanitizeText(profile.bio, 500);
  const badges = Array.isArray(profile.badges) ? profile.badges : [];
  const links = Array.isArray(profile.links) ? profile.links : [];
  const typewriterLines = Array.isArray(profile.typewriter_texts)
    ? profile.typewriter_texts.map((line) => sanitizeText(line, 200))
    : [];

  const showViewsCount = profile.show_views_count !== false;

  const musicCardEnabled = profile.music_card_enabled !== false;
  const musicPosition = normalizeMusicPosition(profile.music_position);
  const hasMusicMetadata = Boolean(
    profile.music_title ||
      profile.music_artist ||
      safeMusicUrl ||
      safeMusicCover,
  );
  const showVisibleMusicCard = musicCardEnabled && hasMusicMetadata;

  const discordActivityEnabled = profile.discord_activity_enabled !== false;
  const parsedDiscordActivity = useMemo(
    () => parseDiscordActivity(profile.discord_activity),
    [profile.discord_activity],
  );
  const discordActivityPosition = normalizeDiscordActivityPosition(
    profile.discord_activity_position,
  );
  const discordActivityZIndex = clampDiscordActivityZIndex(
    profile.discord_activity_z_index,
  );
  const showVisibleDiscordActivity =
    discordActivityEnabled && (parsedDiscordActivity !== null || isPreview);

  const customRoles: CustomRoleBadge[] = Array.isArray(profile.custom_roles)
    ? profile.custom_roles
        .map((role) =>
          typeof role === 'string'
            ? {name: sanitizeText(role, 32), color: accentColor}
            : {
                name: sanitizeText(role?.name, 32),
                color: sanitizeHexColor(role?.color, accentColor),
              },
        )
        .filter((role) => role.name.length > 0)
    : [];

  const customCursorEnabled =
    Boolean(profile.custom_cursor_enabled) &&
    isFinePointer &&
    !reduceAnimations;
  const customCursorStyle: CustomCursorStyle =
    profile.custom_cursor_style ?? 'dot_ring';
  const canUseCursorEffects = hasPremiumAccess(profile);
  const rawCursorEffect = sanitizeCursorEffect(profile.cursor_effect);
  const activeCursorEffect: CursorEffectType =
    canUseCursorEffects && !reduceAnimations ? rawCursorEffect : 'none';
  const lightningCursorEnabled = activeCursorEffect === 'lightning';
  const snowCursorEnabled = activeCursorEffect === 'snow';
  const lightningCursorColor = sanitizeHexColor(
    profile.lightning_cursor_color,
    '#f43f5e',
  );
  const lightningTrailLength = Math.min(
    300,
    Math.max(30, Math.round(Number(profile.lightning_trail_length ?? 120) || 120)),
  );
  const snowTrailLength = clampSnowTrailLength(profile.snow_trail_length);
  const snowFlakeSize = clampSnowFlakeSize(profile.snow_flake_size);
  const snowBurstCount = clampSnowBurstCount(profile.snow_burst_count);

  const animatedBrowserTitle = useAnimatedPageTitle(profile);

  // Update real browser document.title on public /:username pages
  useEffect(() => {
    if (isPreview || typeof document === 'undefined') return;
    document.title = animatedBrowserTitle;
  }, [isPreview, animatedBrowserTitle]);

  useEffect(() => {
    if (isPreview || typeof document === 'undefined') return;
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [isPreview]);

  const hasPreloadedEntrySplash =
    !isPreview &&
    clickToEnterEnabled &&
    entryGifEnabled &&
    Boolean(safeEntryGifUrl) &&
    !splashLocked;

  useEffect(() => {
    if (gateTimerRef.current !== null) {
      window.clearTimeout(gateTimerRef.current);
      gateTimerRef.current = null;
    }
    const skipGate = isPreview || !clickToEnterEnabled;
    hasEnteredRef.current = skipGate;
    splashFinishedRef.current = skipGate;
    hasUserClickedEnterRef.current = false;
    hasTriggeredEntryAudioRef.current = false;
    setSplashLocked(skipGate);
    setGateExiting(false);
    setEntryPhase(skipGate ? 'completed' : 'idle');

    return () => {
      if (gateTimerRef.current !== null) {
        window.clearTimeout(gateTimerRef.current);
        gateTimerRef.current = null;
      }
    };
  }, [isPreview, clickToEnterEnabled, profile.username]);

  // Reset background video failure state strictly when the video URL itself changes
  useEffect(() => {
    setBgVideoFailed(false);
  }, [rawSafeBgUrl]);

  const handleBgVideoError = useCallback(() => {
    setBgVideoFailed(true);
  }, []);

  const bgMediaStyle = useMemo(
    () => (bgBlur > 0 ? {filter: `blur(${bgBlur}px)`} : undefined),
    [bgBlur],
  );

  // Reset audio progress when music URL changes
  useEffect(() => {
    hasTriggeredEntryAudioRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
  }, [safeMusicUrl]);

  // Ordered lifecycle media gate:
  // - Background <video> stays paused with preload="metadata" during `idle` and `entering`,
  //   starting playback immediately on `exiting` to crossfade smoothly into `completed`.
  // - Audio stays stopped on `idle`; starts immediately on click when `entry_music_start_with_splash`
  //   is true, or starts seamlessly on `exiting`/`completed` when false without re-triggering.
  useEffect(() => {
    const videoEl = videoRef.current;
    const audioEl = audioRef.current;
    const shouldPlayBgVideo =
      entryPhase === 'exiting' || entryPhase === 'completed';

    if (videoEl) {
      if (shouldPlayBgVideo && activeBgVideoUrl) {
        videoEl.defaultMuted = true;
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      } else if (!activeBgVideoUrl) {
        videoEl.pause();
      } else {
        videoEl.pause();
        if (videoEl.currentTime > 0) {
          try {
            videoEl.currentTime = 0;
          } catch {
            // Ignore seek errors before metadata is ready
          }
        }
      }
    }

    if (entryPhase === 'idle' || (entryPhase === 'entering' && !entryMusicStartWithSplash)) {
      if (audioEl) {
        audioEl.pause();
        if (audioEl.currentTime > 0) {
          try {
            audioEl.currentTime = 0;
          } catch {
            // Ignore seek errors before metadata is ready
          }
        }
      }
      setIsPlaying(false);
      return;
    }

    if (
      shouldPlayBgVideo &&
      safeMusicUrl &&
      audioEl &&
      !audioEl.muted &&
      audioEl.volume > 0
    ) {
      const shouldStartDelayedAfterClick =
        hasUserClickedEnterRef.current && !hasTriggeredEntryAudioRef.current;
      const shouldAutoplayWithoutGate =
        entryPhase === 'completed' &&
        !isPreview &&
        !clickToEnterEnabled &&
        Boolean(profile.music_autoplay) &&
        !lowDataMode &&
        !hasTriggeredEntryAudioRef.current;

      if (shouldStartDelayedAfterClick || shouldAutoplayWithoutGate) {
        hasTriggeredEntryAudioRef.current = true;
        audioEl
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }
  }, [
    entryPhase,
    activeBgVideoUrl,
    safeMusicUrl,
    profile.music_autoplay,
    entryMusicStartWithSplash,
    isPreview,
    clickToEnterEnabled,
    lowDataMode,
  ]);

  const handleEnterSite = () => {
    if (
      hasEnteredRef.current ||
      splashFinishedRef.current ||
      entryPhase !== 'idle'
    ) {
      return;
    }
    hasEnteredRef.current = true;
    hasUserClickedEnterRef.current = true;

    const audioEl = audioRef.current;
    if (
      entryMusicStartWithSplash &&
      safeMusicUrl &&
      audioEl &&
      !audioEl.muted &&
      audioEl.volume > 0
    ) {
      // Trigger directly inside the user click handler to satisfy strict autoplay policies
      hasTriggeredEntryAudioRef.current = true;
      audioEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }

    if (hasPreloadedEntrySplash && entryOverlayRef.current) {
      setGateExiting(false);
      setEntryPhase('entering');
      entryOverlayRef.current.start();
      return;
    }

    if (reduceAnimations) {
      splashFinishedRef.current = true;
      setSplashLocked(true);
      setEntryPhase('completed');
      return;
    }

    if (!gateExiting) {
      setGateExiting(true);
      gateTimerRef.current = window.setTimeout(() => {
        gateTimerRef.current = null;
        setGateExiting(false);
        splashFinishedRef.current = true;
        setSplashLocked(true);
        setEntryPhase('completed');
      }, 260);
    }
  };

  const handleEntryOverlayPhaseChange = (
    overlayPhase: 'entering' | 'exiting',
  ) => {
    if (splashFinishedRef.current) return;

    if (overlayPhase === 'exiting') {
      // Start background video immediately during fade-out so user crossfades into live video
      const videoEl = videoRef.current;
      if (activeBgVideoUrl && videoEl) {
        videoEl.defaultMuted = true;
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      }

      // If music waits for splash finish, begin playback right as fade-out starts
      const audioEl = audioRef.current;
      if (
        !entryMusicStartWithSplash &&
        hasUserClickedEnterRef.current &&
        !hasTriggeredEntryAudioRef.current &&
        safeMusicUrl &&
        audioEl &&
        !audioEl.muted &&
        audioEl.volume > 0
      ) {
        hasTriggeredEntryAudioRef.current = true;
        audioEl
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }

    setEntryPhase((prev) =>
      prev === 'completed' || splashFinishedRef.current ? 'completed' : overlayPhase,
    );
  };

  const handleEntryOverlayDone = () => {
    if (splashFinishedRef.current) return;
    splashFinishedRef.current = true;
    setSplashLocked(true);
    setEntryPhase('completed');
  };

  const toggleAudio = async () => {
    const canInteractWithAudio =
      entryPhase === 'completed' ||
      (entryMusicStartWithSplash &&
        (entryPhase === 'entering' || entryPhase === 'exiting'));

    if (!safeMusicUrl || !audioRef.current || !canInteractWithAudio) {
      setIsPlaying(false);
      return;
    }
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (nextTime: number) => {
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!customCursorEnabled) return;
    if (isPreview && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        visible: true,
      });
    } else {
      setCursorPos({x: e.clientX, y: e.clientY, visible: true});
    }
  };

  const handleMouseLeave = () => {
    if (!customCursorEnabled) return;
    setCursorPos((prev) => ({...prev, visible: false}));
  };

  const bgPositionClass = isPreview ? 'absolute inset-0 z-0' : 'fixed inset-0 z-0';
  const cornerPositions: Exclude<
    MusicCardPosition,
    'profile_card_on' | 'profile_card_bottom'
  >[] = [
    'page_top_left',
    'page_top_right',
    'page_bottom_left',
    'page_bottom_right',
  ];

  const isCornerTop =
    (showVisibleMusicCard &&
      (musicPosition === 'page_top_left' ||
        musicPosition === 'page_top_right')) ||
    (showVisibleDiscordActivity &&
      (discordActivityPosition === 'page_top_left' ||
        discordActivityPosition === 'page_top_right'));
  const isCornerBottom =
    (showVisibleMusicCard &&
      (musicPosition === 'page_bottom_left' ||
        musicPosition === 'page_bottom_right')) ||
    (showVisibleDiscordActivity &&
      (discordActivityPosition === 'page_bottom_left' ||
        discordActivityPosition === 'page_bottom_right'));

  const cornerPlacementClass: Record<
    Exclude<MusicCardPosition, 'profile_card_on' | 'profile_card_bottom'>,
    string
  > = {
    page_top_left: isPreview
      ? 'absolute top-3 left-3'
      : 'fixed top-4 left-4',
    page_top_right: isPreview
      ? 'absolute top-3 right-3'
      : 'fixed top-4 right-4',
    page_bottom_left: isPreview
      ? 'absolute bottom-3 left-3'
      : 'fixed bottom-4 left-4',
    page_bottom_right: isPreview
      ? 'absolute bottom-3 right-3'
      : 'fixed bottom-4 right-4',
  };

  const renderMusicCard = (extraClass = '') => {
    if (!showVisibleMusicCard) return null;
    return (
      <MusicPlayerCard
        profile={profile}
        safeMusicCover={safeMusicCover}
        accentColor={accentColor}
        cardOpacity={cardOpacity}
        cardBlur={cardBlur}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        onTogglePlay={toggleAudio}
        onSeek={handleSeek}
        className={extraClass}
      />
    );
  };

  const renderDiscordActivityCard = (extraClass = '') => {
    if (!showVisibleDiscordActivity) return null;
    return (
      <DiscordActivityCard
        profile={profile}
        accentColor={accentColor}
        cardOpacity={cardOpacity}
        cardBlur={cardBlur}
        isPreview={isPreview}
        className={extraClass}
      />
    );
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`${
        isPreview
          ? `isolate relative min-h-[600px] rounded-b-2xl overflow-hidden px-4 ${
              isCornerTop ? 'pt-24' : 'py-8'
            } ${isCornerBottom ? 'pb-24' : 'py-8'}`
          : `relative min-h-screen overflow-hidden px-4 sm:px-6 ${
              isCornerTop ? 'pt-28 sm:pt-20' : 'py-14'
            } ${isCornerBottom ? 'pb-28 sm:pb-20' : 'py-14'}`
      } ${customCursorEnabled ? 'cursor-none [&_*]:cursor-none' : ''} ${
        !isPreview ? 'select-none' : ''
      } ${
        reduceAnimations ? 'reduce-motion' : ''
      } bg-[#09090c] flex items-center justify-center`}
      style={{
        fontFamily: `"${fontFamily}", sans-serif`,
        ...(dbBgColorFallback ? {backgroundColor: dbBgColorFallback} : {}),
      }}
    >
      {/* Background Media Layer — Isolated in Local ErrorBoundary, Strictly Keyed by background_video_url */}
      <MediaLayerErrorBoundary
        resetKey={rawSafeBgUrl || profile.bg_type || 'none'}
        fallback={
          safeDbBgImageFallback ? (
            <SmartImage
              src={safeDbBgImageFallback}
              alt=""
              ariaHidden
              priority
              lowData={lowDataMode}
              maxWidth={lowDataMode ? 960 : 1920}
              maxHeight={lowDataMode ? 540 : 1080}
              className={`${bgPositionClass} w-full h-full object-cover object-center pointer-events-none scale-105`}
              style={bgMediaStyle}
            />
          ) : (
            <div
              aria-hidden="true"
              className={`${bgPositionClass} pointer-events-none`}
              style={{
                backgroundColor: dbBgColorFallback || '#09090c',
                backgroundImage: dbBgColorFallback
                  ? undefined
                  : `radial-gradient(circle at 50% 22%, ${accentColor}26 0%, rgba(9, 9, 12, 0.96) 68%)`,
              }}
            />
          )
        }
      >
        {activeBgVideoUrl && (
          <SmartBackgroundVideo
            key={rawSafeBgUrl ?? activeBgVideoUrl}
            src={activeBgVideoUrl}
            videoRef={videoRef}
            shouldPlay={entryPhase === 'exiting' || entryPhase === 'completed'}
            preloadMode="auto"
            maxWidth={lowDataMode ? 1280 : 1920}
            maxHeight={lowDataMode ? 720 : 1080}
            wrapperClassName={`${bgPositionClass} bg-transparent`}
            className="scale-105"
            style={bgMediaStyle}
            onVideoError={handleBgVideoError}
          />
        )}

        {activeBgImageUrl && (
          <SmartImage
            src={activeBgImageUrl}
            alt=""
            ariaHidden
            priority
            lowData={lowDataMode}
            maxWidth={lowDataMode ? 960 : 1920}
            maxHeight={lowDataMode ? 540 : 1080}
            className={`${bgPositionClass} w-full h-full object-cover object-center pointer-events-none scale-105`}
            style={bgMediaStyle}
          />
        )}
      </MediaLayerErrorBoundary>

      {/* Clean Neutral Dark Overlay / DB Color or Accent Gradient Fallback */}
      <div
        aria-hidden="true"
        className={`${bgPositionClass} pointer-events-none`}
        style={{
          backgroundColor: hasCustomMediaBg
            ? `rgba(8, 8, 12, ${bgOpacity})`
            : dbBgColorFallback || 'transparent',
          backgroundImage:
            !hasCustomMediaBg && !dbBgColorFallback
              ? `radial-gradient(circle at 50% 22%, ${accentColor}26 0%, rgba(9, 9, 12, 0.96) 68%)`
              : undefined,
        }}
      />

      {/* Hidden Audio Element — On-Demand Loading Until "Click to Enter" */}
      {safeMusicUrl && (
        <audio
          ref={audioRef}
          src={safeMusicUrl}
          loop
          preload={
            entryPhase === 'idle' ||
            (!entryMusicStartWithSplash && entryPhase === 'entering')
              ? 'none'
              : constrainedGpu
                ? 'none'
                : 'metadata'
          }
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration)) setDuration(el.duration);
          }}
          onDurationChange={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration)) setDuration(el.duration);
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Page-Corner Music Card & Discord Activity Card Positions */}
      {cornerPositions.map((corner) => {
        const hasMusicHere = showVisibleMusicCard && musicPosition === corner;
        const hasDiscordHere =
          showVisibleDiscordActivity && discordActivityPosition === corner;
        if (!hasMusicHere && !hasDiscordHere) return null;

        return (
          <div
            key={corner}
            style={{zIndex: hasDiscordHere ? discordActivityZIndex : 30}}
            className={`${cornerPlacementClass[corner]} flex flex-col gap-2.5 ${
              isPreview
                ? 'w-[245px] max-w-[calc(100%-1.5rem)]'
                : 'w-[calc(100vw-2rem)] sm:w-80'
            }`}
          >
            {hasMusicHere && renderMusicCard()}
            {hasDiscordHere && renderDiscordActivityCard()}
          </div>
        );
      })}

      {/* Main Profile Container + Optional Separate Card Directly Below */}
      <div
        className={`relative z-10 w-full ${
          isPreview ? 'max-w-sm' : 'max-w-lg'
        } mx-auto ${
          !isPreview && !reduceAnimations ? 'animate-profile-card-enter' : ''
        }`}
      >
        <div
          className="relative rounded-3xl border p-6 sm:p-8 transition-all duration-300"
          style={{
            backgroundColor: `rgba(12, 12, 16, ${cardOpacity})`,
            backdropFilter:
              cardBlur > 0 ? `blur(${cardBlur}px)` : undefined,
            WebkitBackdropFilter:
              cardBlur > 0 ? `blur(${cardBlur}px)` : undefined,
            borderColor: 'rgba(255, 255, 255, 0.13)',
            boxShadow:
              '0 24px 64px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
          }}
        >
          {/* Subtle Top Accent Edge Highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px opacity-75"
            style={{
              background: `linear-gradient(90deg, transparent, ${accentColor}aa, transparent)`,
            }}
          />

          {/* Avatar + Discord Avatar Decoration Overlay */}
          <div className="flex flex-col items-center text-center">
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center group">
              {!constrainedGpu && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full opacity-55 transition-opacity duration-300 group-hover:opacity-80"
                  style={{
                    background: `radial-gradient(circle, ${accentColor}38 0%, transparent 72%)`,
                  }}
                />
              )}
              <SmartImage
                src={safeAvatar}
                alt={`${displayName} avatar`}
                width={256}
                height={256}
                maxWidth={400}
                maxHeight={400}
                lowData={lowDataMode}
                priority
                className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover object-center border-2 transition-transform duration-300 group-hover:scale-[1.03]"
                style={{borderColor: `${accentColor}88`}}
                fallback={
                  <div
                    className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 flex items-center justify-center text-2xl sm:text-3xl font-extrabold text-white transition-transform duration-300 group-hover:scale-[1.03]"
                    style={{
                      borderColor: `${accentColor}88`,
                      background: `linear-gradient(135deg, ${accentColor}, #18181b)`,
                    }}
                  >
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                }
              />

              {safeDecoration && (
                <SmartImage
                  src={safeDecoration}
                  alt=""
                  ariaHidden
                  maxWidth={400}
                  maxHeight={400}
                  lowData={lowDataMode}
                  className="pointer-events-none select-none absolute inset-0 w-24 h-24 sm:w-28 sm:h-28 object-contain"
                />
              )}
            </div>

            {/* Enhanced Global Name with Effects & Typewriter Animation */}
            <GlobalNameHeading profile={profile} accentColor={accentColor} />

            <p
              className="mt-1 text-xs font-mono tracking-wide opacity-90"
              style={{color: accentColor}}
            >
              @{profile.username}
            </p>

            {/* Custom Roles & Badges */}
            {(customRoles.length > 0 || badges.length > 0) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {customRoles.map((role, idx) => (
                  <span
                    key={`${role.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5"
                    style={{
                      backgroundColor: `${role.color}22`,
                      borderColor: `${role.color}66`,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: role.color}}
                    />
                    <span>{role.name}</span>
                  </span>
                ))}
                {badges.map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold text-zinc-100 transition-colors duration-200 hover:bg-white/15"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}

            {/* Bio / Typewriter Bio */}
            {profile.typewriter_enabled ? (
              <TypewriterBio
                lines={typewriterLines}
                staticBio={safeBio}
              />
            ) : (
              safeBio && (
                <p className="mt-4 max-w-md text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {safeBio}
                </p>
              )
            )}
          </div>

          {/* Social Links — Refined Glass Icon Row */}
          {links.length > 0 && (
            <div className="mt-6 pt-1 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              {links.map((link, idx) => {
                const safeHref = sanitizeExternalUrl(link.url);
                if (!safeHref) return null;
                const preset = inferPresetFromLink(link);
                const presetMeta = getPresetMeta(preset);
                const tooltipText =
                  sanitizeText(link.label, 64) ||
                  (preset !== 'custom' && preset !== 'globe'
                    ? presetMeta.label
                    : safeHref);

                return (
                  <a
                    key={`${preset}-${idx}`}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={tooltipText}
                    aria-label={tooltipText}
                    className="group relative inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/[0.04] hover:bg-white/[0.11] border border-white/10 hover:border-white/25 text-white/85 hover:text-white transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <SocialPresetIcon
                      preset={preset}
                      customIconUrl={link.customIconUrl}
                      label={tooltipText}
                      className="w-5 h-5 sm:w-[22px] sm:h-[22px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                    />
                    <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900/95 border border-white/15 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 group-hover:opacity-100 group-hover:-translate-y-0.5 transition-all duration-150 shadow-lg">
                      {tooltipText}
                    </span>
                  </a>
                );
              })}
            </div>
          )}

          {/* Music Card Position: profile_card_on (Embedded Inside Profile Card) */}
          {musicPosition === 'profile_card_on' && renderMusicCard('mt-6')}

          {/* Discord Activity Position: profile_card_on (Embedded Inside Profile Card) */}
          {discordActivityPosition === 'profile_card_on' &&
            renderDiscordActivityCard(
              showVisibleMusicCard && musicPosition === 'profile_card_on'
                ? 'mt-3'
                : 'mt-6',
            )}

          {/* Views Count at Bottom-Left of Profile Card */}
          {showViewsCount && (
            <div className="mt-6 flex items-center justify-start">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/10 px-2.5 py-1 text-xs font-mono text-zinc-300 tabular-nums">
                <Eye className="w-3.5 h-3.5" style={{color: accentColor}} />
                <span>{(profile.views ?? 0).toLocaleString()}</span>
              </span>
            </div>
          )}
        </div>

        {/* Music Card Position: profile_card_bottom (Separate Standalone Card Below Profile Card) */}
        {musicPosition === 'profile_card_bottom' && renderMusicCard('mt-4')}

        {/* Discord Activity Position: profile_card_bottom (Separate Standalone Card Below Profile Card) */}
        {discordActivityPosition === 'profile_card_bottom' &&
          renderDiscordActivityCard(
            showVisibleMusicCard && musicPosition === 'profile_card_bottom'
              ? 'mt-3'
              : 'mt-4',
          )}
      </div>

      {/* Full-Screen "Click to Enter" Gate (Public Profile Only) */}
      {!isPreview && clickToEnterEnabled && entryPhase === 'idle' && (
        <div
          role="button"
          tabIndex={0}
          onClick={handleEnterSite}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleEnterSite();
            }
          }}
          aria-label={clickToEnterText}
          className={`fixed inset-0 h-[100dvh] z-50 flex items-center justify-center px-6 cursor-pointer select-none transition-opacity duration-300 ${
            hasPreloadedEntrySplash
              ? 'bg-transparent'
              : `bg-black/85 ${constrainedGpu ? '' : 'backdrop-blur-md'}`
          } ${gateExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
          style={
            hasPreloadedEntrySplash
              ? undefined
              : {
                  backgroundImage: `radial-gradient(circle at 50% 50%, ${accentColor}1c 0%, rgba(0, 0, 0, 0.88) 58%)`,
                }
          }
        >
          <span className="text-base sm:text-lg font-medium tracking-wide text-white/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] hover:text-white transition-all duration-200 hover:scale-[1.03]">
            {clickToEnterText}
          </span>
        </div>
      )}

      {/* Full-Screen Entry GIF/MP4 Splash Transition — Pre-Mounted in Idle, Crossfades Directly Into Background Video */}
      {hasPreloadedEntrySplash && entryPhase !== 'completed' && (
        <EntryGifOverlay
          ref={entryOverlayRef}
          src={safeEntryGifUrl}
          opacity={entryGifOpacity}
          fadeInMs={0}
          fadeOutMs={entryGifFadeMs}
          durationMs={entryGifDurationMs}
          removeGreen={entryGifRemoveGreen}
          chromaTolerance={entryGifChromaTolerance}
          muteVideo={Boolean(safeMusicUrl && entryMusicStartWithSplash)}
          startPausedIdle
          onPhaseChange={handleEntryOverlayPhaseChange}
          onDone={handleEntryOverlayDone}
        />
      )}

      {/* Electric Lightning & Click Shockwave Canvas Overlay */}
      <LightningCursorCanvas
        enabled={lightningCursorEnabled}
        color={lightningCursorColor}
        trailLength={lightningTrailLength}
        isPreview={isPreview}
        containerRef={containerRef}
      />

      {/* Snow Cursor Trail & Frost Burst Canvas Overlay */}
      <SnowCursorCanvas
        enabled={snowCursorEnabled}
        trailLength={snowTrailLength}
        flakeSize={snowFlakeSize}
        burstCount={snowBurstCount}
        isPreview={isPreview}
        containerRef={containerRef}
      />

      {/* Custom Cursor Overlay */}
      <CustomCursorLayer
        enabled={customCursorEnabled}
        style={customCursorStyle}
        customUrl={profile.custom_cursor_url}
        accentColor={accentColor}
        isPreview={isPreview}
        position={cursorPos}
      />
    </div>
  );
}
