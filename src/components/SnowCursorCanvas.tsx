import {RefObject, useEffect, useRef} from 'react';

interface SnowCursorCanvasProps {
  enabled: boolean;
  isPreview?: boolean;
  containerRef?: RefObject<HTMLDivElement | null>;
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

function createSnowCursorSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];

  // Sprite 0: Soft glowing white powder flake
  {
    const c = document.createElement('canvas');
    c.width = 28;
    c.height = 28;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(14, 14, 0, 14, 14, 14);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.42, 'rgba(224, 242, 254, 0.78)');
      grad.addColorStop(0.75, 'rgba(186, 230, 253, 0.24)');
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(14, 14, 14, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 1: Crisp icy-blue glowing flake
  {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.32, 'rgba(186, 230, 253, 0.88)');
      grad.addColorStop(0.68, 'rgba(125, 211, 252, 0.28)');
      grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(16, 16, 16, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 2: Crisp 6-point winter crystal with subtle icy halo
  {
    const c = document.createElement('canvas');
    c.width = 36;
    c.height = 36;
    const g = c.getContext('2d');
    if (g) {
      g.translate(18, 18);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 16);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
      glow.addColorStop(0.55, 'rgba(186, 230, 253, 0.2)');
      glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(0, 0, 16, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = 'rgba(240, 249, 255, 0.96)';
      g.lineWidth = 1.45;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -11.5);
        g.moveTo(0, -5.5);
        g.lineTo(-2.8, -8.3);
        g.moveTo(0, -5.5);
        g.lineTo(2.8, -8.3);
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
  isPreview = false,
  containerRef,
}: SnowCursorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;

    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) return;

    const sprites = createSnowCursorSprites();
    const maxFlakes = isPreview ? 75 : 130;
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

    const flakes: CursorSnowflake[] = [];
    const frostRings: FrostRing[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      if (document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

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
      if (disposed || rafId !== 0 || document.visibilityState === 'hidden') {
        return;
      }
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const spawnTrailFlakes = (x: number, y: number, now: number) => {
      const count = Math.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        const spriteIndex: 0 | 1 | 2 =
          roll < 0.52 ? 0 : roll < 0.86 ? 1 : 2;
        pushFlake({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 20,
          vy: 24 + Math.random() * 38,
          size:
            spriteIndex === 2
              ? 12 + Math.random() * 7
              : 8 + Math.random() * 9,
          swayAmp: 10 + Math.random() * 14,
          swayFreq: 2.4 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 2.2,
          createdAt: now,
          lifeMs: 650 + Math.random() * 500,
          maxAlpha: 0.72 + Math.random() * 0.24,
          gravity: 22,
          drag: 0.85,
          spriteIndex,
        });
      }
    };

    const spawnSnowBurst = (x: number, y: number, now: number) => {
      if (frostRings.length >= maxFrostRings) {
        frostRings.shift();
      }
      frostRings.push({
        x,
        y,
        createdAt: now,
        lifeMs: 430,
        maxRadius: isPreview ? 54 : 84,
      });

      const burstCount = isPreview ? 14 : 20;
      for (let i = 0; i < burstCount; i++) {
        const angle =
          (i / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = (isPreview ? 70 : 95) + Math.random() * 135;
        const roll = Math.random();
        const spriteIndex: 0 | 1 | 2 =
          roll < 0.38 ? 2 : roll < 0.72 ? 1 : 0;

        pushFlake({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          size:
            spriteIndex === 2
              ? 13 + Math.random() * 8
              : 9 + Math.random() * 9,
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

      if (dist < minDist && now - lastSpawnAt < 28) {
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

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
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
