import {RefObject, useEffect, useRef} from 'react';
import {
  clampSnowBurstCount,
  clampSnowFlakeSize,
  clampSnowTrailLength,
  SNOW_BURST_COUNT_DEFAULT,
  SNOW_FLAKE_SIZE_DEFAULT,
  SNOW_TRAIL_LENGTH_DEFAULT,
} from '../lib/supabase';

interface SnowCursorCanvasProps {
  enabled: boolean;
  trailLength?: number;
  flakeSize?: number;
  burstCount?: number;
  isPreview?: boolean;
  containerRef?: RefObject<HTMLDivElement | null>;
}

interface TrailPoint {
  x: number;
  y: number;
  time: number;
}

interface CursorSnowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  rotation: number;
  rotSpeed: number;
  createdAt: number;
  lifeMs: number;
  maxAlpha: number;
  gravity: number;
  drag: number;
  spriteIndex: 0 | 1 | 2;
}

interface FrostRing {
  x: number;
  y: number;
  createdAt: number;
  lifeMs: number;
  maxRadius: number;
}

function sliceTrailPointByArcLength(
  trail: TrailPoint[],
  maxLength: number,
  targetFrac: number,
): {x: number; y: number} | null {
  if (trail.length < 2) return null;
  const targetDist = Math.max(0, maxLength * targetFrac);
  let accumulated = 0;

  for (let i = trail.length - 2; i >= 0; i--) {
    const curr = trail[i];
    const next = trail[i + 1];
    const segLen = Math.hypot(next.x - curr.x, next.y - curr.y);
    if (segLen < 0.5) continue;

    if (accumulated + segLen >= targetDist) {
      const remaining = targetDist - accumulated;
      const ratio = remaining / segLen;
      return {
        x: next.x + (curr.x - next.x) * ratio,
        y: next.y + (curr.y - next.y) * ratio,
      };
    }
    accumulated += segLen;
  }

  return trail[0] ? {x: trail[0].x, y: trail[0].y} : null;
}

function createSnowCursorSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // Sprite 0: Soft glowing white powder flake
  {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.42, 'rgba(224, 242, 254, 0.78)');
      grad.addColorStop(0.75, 'rgba(186, 230, 253, 0.24)');
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(16, 16, 16, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 1: Crisp icy-blue glowing flake
  {
    const c = document.createElement('canvas');
    c.width = 36;
    c.height = 36;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(18, 18, 0, 18, 18, 18);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.32, 'rgba(186, 230, 253, 0.88)');
      grad.addColorStop(0.68, 'rgba(125, 211, 252, 0.28)');
      grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(18, 18, 18, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 2: Crisp 6-point winter crystal with subtle icy halo
  {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 40;
    const g = c.getContext('2d');
    if (g) {
      g.translate(20, 20);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 18);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
      glow.addColorStop(0.55, 'rgba(186, 230, 253, 0.2)');
      glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(0, 0, 18, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = 'rgba(240, 249, 255, 0.96)';
      g.lineWidth = 1.55;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -13);
        g.moveTo(0, -6.2);
        g.lineTo(-3.2, -9.2);
        g.moveTo(0, -6.2);
        g.lineTo(3.2, -9.2);
        g.stroke();
        g.restore();
      }
    }
    sprites.push(c);
  }

  return sprites;
}

export function SnowCursorCanvas({
  enabled,
  trailLength = SNOW_TRAIL_LENGTH_DEFAULT,
  flakeSize = SNOW_FLAKE_SIZE_DEFAULT,
  burstCount = SNOW_BURST_COUNT_DEFAULT,
  isPreview = false,
  containerRef,
}: SnowCursorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailLengthRef = useRef(clampSnowTrailLength(trailLength));
  const flakeSizeRef = useRef(clampSnowFlakeSize(flakeSize));
  const burstCountRef = useRef(clampSnowBurstCount(burstCount));

  useEffect(() => {
    trailLengthRef.current = clampSnowTrailLength(trailLength);
  }, [trailLength]);

  useEffect(() => {
    flakeSizeRef.current = clampSnowFlakeSize(flakeSize);
  }, [flakeSize]);

  useEffect(() => {
    burstCountRef.current = clampSnowBurstCount(burstCount);
  }, [burstCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;

    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) return;

    const sprites = createSnowCursorSprites();
    const maxFlakes = isPreview ? 80 : 120;
    const maxFrostRings = isPreview ? 4 : 6;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let disposed = false;
    let lastFrameTime = performance.now();
    let lastSpawnAt = 0;
    let lastPointerX = -9999;
    let lastPointerY = -9999;

    const trail: TrailPoint[] = [];
    const flakes: CursorSnowflake[] = [];
    const frostRings: FrostRing[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (isPreview && containerRef?.current) {
        const rect = containerRef.current.getBoundingClientRect();
        width = Math.max(1, Math.floor(rect.width));
        height = Math.max(1, Math.floor(rect.height));
      } else {
        width = Math.max(1, window.innerWidth);
        height = Math.max(1, window.innerHeight);
      }
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    let resizeObserver: ResizeObserver | null = null;
    if (
      isPreview &&
      containerRef?.current &&
      typeof ResizeObserver !== 'undefined'
    ) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(containerRef.current);
    } else {
      window.addEventListener('resize', resize, {passive: true});
    }

    const toLocalCoords = (clientX: number, clientY: number) => {
      if (isPreview && containerRef?.current) {
        const rect = containerRef.current.getBoundingClientRect();
        return {
          x: clientX - rect.left,
          y: clientY - rect.top,
        };
      }
      return {x: clientX, y: clientY};
    };

    const pushFlake = (flake: CursorSnowflake) => {
      if (flakes.length >= maxFlakes) {
        flakes.shift();
      }
      flakes.push(flake);
    };

    const renderFrame = (now: number) => {
      if (disposed) return;
      if (document.hidden || document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      // Prune stale trail points based on configured trail length
      const maxTrailAgeMs = Math.max(
        180,
        Math.round(trailLengthRef.current * 2.2),
      );
      while (trail.length > 0 && now - trail[0].time > maxTrailAgeMs) {
        trail.shift();
      }

      ctx.clearRect(0, 0, width, height);

      // Update & draw expanding icy frost rings on click
      for (let i = frostRings.length - 1; i >= 0; i--) {
        const ring = frostRings[i];
        const elapsed = now - ring.createdAt;
        const progress = elapsed / ring.lifeMs;
        if (progress >= 1) {
          frostRings.splice(i, 1);
          continue;
        }

        const easeOut = 1 - Math.pow(1 - progress, 3);
        const radius = Math.max(3, ring.maxRadius * easeOut);
        const alpha = (1 - progress) * 0.72;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
        ctx.lineWidth = 2.1 * (1 - progress * 0.6);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, Math.max(2, radius * 0.86), 0, Math.PI * 2);
        ctx.stroke();

        if (progress < 0.4) {
          const coreAlpha = (1 - progress / 0.4) * 0.35;
          const coreRadius = Math.max(4, radius * 0.55);
          const grad = ctx.createRadialGradient(
            ring.x,
            ring.y,
            0,
            ring.x,
            ring.y,
            coreRadius,
          );
          grad.addColorStop(0, `rgba(224, 242, 254, ${coreAlpha})`);
          grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, coreRadius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Update & draw trail + burst snowflakes
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        const elapsed = now - f.createdAt;
        const progress = elapsed / f.lifeMs;
        if (progress >= 1) {
          flakes.splice(i, 1);
          continue;
        }

        const dragFactor = Math.pow(f.drag, dt);
        f.vx *= dragFactor;
        f.vy = f.vy * dragFactor + f.gravity * dt;
        const sway =
          Math.sin((elapsed / 1000) * f.swayFreq + f.phase) * f.swayAmp;

        f.x += (f.vx + sway) * dt;
        f.y += f.vy * dt;
        f.rotation += f.rotSpeed * dt;

        const fadeIn = Math.min(1, progress * 6);
        const fadeOut = Math.pow(1 - progress, 1.35);
        const alpha = f.maxAlpha * fadeIn * fadeOut;

        if (alpha <= 0.01) continue;

        const sprite = sprites[f.spriteIndex];
        const drawSize = f.size * (1 - progress * 0.22);

        ctx.globalAlpha = alpha;
        if (f.spriteIndex === 2) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rotation);
          ctx.drawImage(
            sprite,
            -drawSize * 0.5,
            -drawSize * 0.5,
            drawSize,
            drawSize,
          );
          ctx.restore();
        } else {
          ctx.drawImage(
            sprite,
            f.x - drawSize * 0.5,
            f.y - drawSize * 0.5,
            drawSize,
            drawSize,
          );
        }
      }

      ctx.globalAlpha = 1;

      if (flakes.length > 0 || frostRings.length > 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const ensureLoopRunning = () => {
      if (
        disposed ||
        rafId !== 0 ||
        document.hidden ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const spawnTrailFlakes = (x: number, y: number, now: number) => {
      const currentTrailLen = trailLengthRef.current;
      const baseSize = flakeSizeRef.current;
      // Scale trail flake lifetime smoothly from tight (40px) to long (300px)
      const trailFactor = currentTrailLen / SNOW_TRAIL_LENGTH_DEFAULT;
      const lifeMin = Math.round(320 + trailFactor * 360);
      const lifeSpan = Math.round(180 + trailFactor * 320);

      const spawnCount = currentTrailLen >= 180 ? 2 : Math.random() < 0.55 ? 2 : 1;
      for (let i = 0; i < spawnCount; i++) {
        const roll = Math.random();
        const spriteIndex: 0 | 1 | 2 =
          roll < 0.52 ? 0 : roll < 0.86 ? 1 : 2;

        // Place first flake near cursor head; optionally place trailing flake along path up to snow_trail_length
        let spawnX = x;
        let spawnY = y;
        if (i > 0 && trail.length >= 2) {
          const along = sliceTrailPointByArcLength(
            trail,
            currentTrailLen,
            0.25 + Math.random() * 0.55,
          );
          if (along) {
            spawnX = along.x;
            spawnY = along.y;
          }
        }

        const sizeScale =
          spriteIndex === 2
            ? baseSize * (2.3 + Math.random() * 0.75)
            : baseSize * (1.85 + Math.random() * 0.85);

        pushFlake({
          x: spawnX + (Math.random() - 0.5) * Math.max(8, baseSize * 1.6),
          y: spawnY + (Math.random() - 0.5) * Math.max(6, baseSize * 1.2),
          vx: (Math.random() - 0.5) * 20,
          vy: 24 + Math.random() * 38,
          size: sizeScale,
          swayAmp: 10 + Math.random() * 14,
          swayFreq: 2.4 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 2.2,
          createdAt: now,
          lifeMs: lifeMin + Math.random() * lifeSpan,
          maxAlpha: 0.72 + Math.random() * 0.24,
          gravity: 22,
          drag: 0.85,
          spriteIndex,
        });
      }
    };

    const spawnSnowBurst = (x: number, y: number, now: number) => {
      const baseSize = flakeSizeRef.current;
      const count = burstCountRef.current;

      if (frostRings.length >= maxFrostRings) {
        frostRings.shift();
      }
      frostRings.push({
        x,
        y,
        createdAt: now,
        lifeMs: 430,
        maxRadius: isPreview
          ? Math.max(46, Math.min(72, 42 + baseSize * 2))
          : Math.max(68, Math.min(110, 64 + baseSize * 3)),
      });

      for (let i = 0; i < count; i++) {
        const angle =
          (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = (isPreview ? 70 : 95) + Math.random() * 135;
        const roll = Math.random();
        const spriteIndex: 0 | 1 | 2 =
          roll < 0.38 ? 2 : roll < 0.72 ? 1 : 0;

        const sizeScale =
          spriteIndex === 2
            ? baseSize * (2.45 + Math.random() * 0.85)
            : baseSize * (1.95 + Math.random() * 0.9);

        pushFlake({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          size: sizeScale,
          swayAmp: 8 + Math.random() * 14,
          swayFreq: 2.6 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 3.6,
          createdAt: now,
          lifeMs: 580 + Math.random() * 380,
          maxAlpha: 0.88 + Math.random() * 0.12,
          gravity: 165,
          drag: 0.08,
          spriteIndex,
        });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      const pos = toLocalCoords(e.clientX, e.clientY);
      const dist = Math.hypot(pos.x - lastPointerX, pos.y - lastPointerY);
      const minDist = e.pointerType === 'touch' ? 12 : 6;

      if (e.pointerType !== 'touch' && dist >= 2.5) {
        trail.push({x: pos.x, y: pos.y, time: now});
        if (trail.length > 48) trail.shift();
      }

      if (dist < minDist && now - lastSpawnAt < 26) {
        return;
      }

      lastPointerX = pos.x;
      lastPointerY = pos.y;
      lastSpawnAt = now;
      spawnTrailFlakes(pos.x, pos.y, now);
      ensureLoopRunning();
    };

    const handlePointerDown = (e: PointerEvent) => {
      const now = performance.now();
      const pos = toLocalCoords(e.clientX, e.clientY);
      lastPointerX = pos.x;
      lastPointerY = pos.y;
      spawnSnowBurst(pos.x, pos.y, now);
      ensureLoopRunning();
    };

    const handlePointerLeave = () => {
      trail.length = 0;
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && document.visibilityState === 'visible') {
        if (flakes.length > 0 || frostRings.length > 0) {
          ensureLoopRunning();
        }
      } else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const previewEl = isPreview && containerRef ? containerRef.current : null;
    const targetEl: Window | HTMLElement = previewEl ?? window;

    targetEl.addEventListener(
      'pointermove',
      handlePointerMove as EventListener,
      {passive: true},
    );
    targetEl.addEventListener(
      'pointerdown',
      handlePointerDown as EventListener,
      {passive: true},
    );
    if (previewEl) {
      previewEl.addEventListener('pointerleave', handlePointerLeave);
    } else {
      document.documentElement.addEventListener(
        'mouseleave',
        handlePointerLeave,
      );
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', resize);
      }
      targetEl.removeEventListener(
        'pointermove',
        handlePointerMove as EventListener,
      );
      targetEl.removeEventListener(
        'pointerdown',
        handlePointerDown as EventListener,
      );
      if (previewEl) {
        previewEl.removeEventListener('pointerleave', handlePointerLeave);
      } else {
        document.documentElement.removeEventListener(
          'mouseleave',
          handlePointerLeave,
        );
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ctx.clearRect(0, 0, width, height);
    };
  }, [enabled, isPreview, containerRef]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        isPreview
          ? 'absolute inset-0 pointer-events-none z-50 w-full h-full'
          : 'fixed inset-0 pointer-events-none z-50'
      }
    />
  );
}
