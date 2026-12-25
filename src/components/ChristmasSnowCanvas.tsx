import {useEffect, useRef, useState} from 'react';

interface ChristmasSnowCanvasProps {
  /** Optional override for testing outside December */
  forceEnabled?: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  spriteIndex: 0 | 1 | 2;
  rotation: number;
  rotSpeed: number;
}

export function isChristmasMonth(date = new Date()): boolean {
  // JavaScript months are 0-indexed: 11 === December
  return date.getMonth() === 11;
}

function createFlakeSprites(): HTMLCanvasElement[] {
  // Pre-render 3 lightweight offscreen sprites so every frame draws via fast drawImage()
  const sprites: HTMLCanvasElement[] = [];

  // Sprite 0: Crisp small distant snow dot
  {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(12, 12, 0, 12, 12, 12);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.45, 'rgba(224, 242, 254, 0.72)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(12, 12, 12, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 1: Soft glowing medium winter flake
  {
    const c = document.createElement('canvas');
    c.width = 36;
    c.height = 36;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(18, 18, 0, 18, 18, 18);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.35, 'rgba(238, 242, 255, 0.78)');
      grad.addColorStop(0.7, 'rgba(221, 214, 254, 0.24)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(18, 18, 18, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push(c);
  }

  // Sprite 2: Delicate 6-point icy crystal flake
  {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 40;
    const g = c.getContext('2d');
    if (g) {
      g.translate(20, 20);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 18);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      glow.addColorStop(0.55, 'rgba(224, 242, 254, 0.16)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(0, 0, 18, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -13);
        g.moveTo(0, -6.5);
        g.lineTo(-3.2, -9.5);
        g.moveTo(0, -6.5);
        g.lineTo(3.2, -9.5);
        g.stroke();
        g.restore();
      }
    }
    sprites.push(c);
  }

  return sprites;
}

function spawnFlake(width: number, height: number, scatterY: boolean): Snowflake {
  const depthRoll = Math.random();
  // Weighted 3-layer parallax for speedy depth feel
  const layer = depthRoll < 0.5 ? 0 : depthRoll < 0.85 ? 1 : 2;

  const radius =
    layer === 0
      ? 2.2 + Math.random() * 2.2
      : layer === 1
        ? 4 + Math.random() * 3.4
        : 6.5 + Math.random() * 5;

  // Brisk falling speed across layers (px/sec)
  const vy =
    layer === 0
      ? 85 + Math.random() * 55
      : layer === 1
        ? 145 + Math.random() * 75
        : 210 + Math.random() * 105;

  const spriteIndex: 0 | 1 | 2 =
    layer === 0 ? 0 : layer === 2 && Math.random() < 0.45 ? 2 : 1;

  return {
    x: Math.random() * (width + 60) - 30,
    y: scatterY ? Math.random() * height : -radius * 2 - Math.random() * 40,
    radius,
    vy,
    vx: 14 + Math.random() * 26 + layer * 10,
    swayAmp: 12 + Math.random() * 22,
    swayFreq: 1.1 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2,
    alpha:
      layer === 0
        ? 0.34 + Math.random() * 0.25
        : layer === 1
          ? 0.5 + Math.random() * 0.28
          : 0.65 + Math.random() * 0.28,
    spriteIndex,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 1.5,
  };
}

export function ChristmasSnowCanvas({
  forceEnabled = false,
}: ChristmasSnowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      : false,
  );

  const isDecember = forceEnabled || isChristmasMonth();
  const active = isDecember && !prefersReducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) return;

    const sprites = createFlakeSprites();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes: Snowflake[] = [];
    let rafId = 0;
    let disposed = false;

    const syncDimensions = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(
        110,
        Math.max(42, Math.round((width * height) / 16500)),
      );
      if (flakes.length === 0) {
        flakes = Array.from({length: targetCount}, () =>
          spawnFlake(width, height, true),
        );
      } else if (flakes.length < targetCount) {
        while (flakes.length < targetCount) {
          flakes.push(spawnFlake(width, height, true));
        }
      } else if (flakes.length > targetCount) {
        flakes.length = targetCount;
      }
    };

    syncDimensions();
    window.addEventListener('resize', syncDimensions, {passive: true});

    let lastTime = performance.now();
    let elapsedTotal = 0;

    const tick = (now: number) => {
      if (disposed) return;
      if (document.hidden || document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += dt;

      // Subtle brisk winter breeze oscillation
      const globalGust = Math.sin(elapsedTotal * 0.45) * 14;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const swayOffset =
          Math.cos(elapsedTotal * f.swayFreq + f.phase) * f.swayAmp;

        f.y += f.vy * dt;
        f.x += (f.vx + globalGust + swayOffset) * dt;
        f.rotation += f.rotSpeed * dt;

        // Wrap cleanly around viewport edges
        if (f.y - f.radius * 2 > height) {
          const reset = spawnFlake(width, height, false);
          flakes[i] = reset;
          continue;
        }
        if (f.x - f.radius * 2 > width) {
          f.x = -f.radius * 2;
        } else if (f.x + f.radius * 2 < 0) {
          f.x = width + f.radius * 2;
        }

        const sprite = sprites[f.spriteIndex];
        const drawSize = f.radius * 2.4;

        ctx.globalAlpha = f.alpha;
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
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (
        disposed ||
        rafId !== 0 ||
        document.hidden ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && document.visibilityState === 'visible') {
        startLoop();
      } else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startLoop();

    return () => {
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncDimensions);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[45] pointer-events-none w-full h-full"
    />
  );
}
