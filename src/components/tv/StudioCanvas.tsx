import { useEffect, useRef } from 'react';

export interface StudioCanvasProps {
  snowEnabled: boolean;
  variant?: 'title' | 'board' | 'final' | 'finale' | 'intermission';
}

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  isGold: boolean;
  depth: number;
}

interface BokehOrb {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  color: [number, number, number];
}

const BOKEH_PALETTE: Array<[number, number, number]> = [
  [255, 224, 130], // warm holiday gold
  [255, 240, 185], // champagne
  [125, 200, 255], // studio sapphire
  [255, 198, 92],  // amber tungsten
  [248, 113, 133], // subtle festive ruby
  [52, 211, 153],  // subtle evergreen glint
];

/**
 * High-DPI 60fps Canvas studio atmosphere engine.
 * Renders depth-of-field holiday fairy-light bokeh and smooth multi-layer
 * parallax snowfall + golden stardust motes, pausing automatically when hidden.
 */
export function StudioCanvas({ snowEnabled, variant = 'board' }: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 1280;
    let height = 720;
    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const isIntense = variant === 'title' || variant === 'finale' || variant === 'intermission';
    const flakeCount = isIntense ? 68 : 42;
    const bokehCount = isIntense ? 24 : 14;

    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 131) % 233280) / 233280;
      const r3 = ((seed * 13 + 773) % 233280) / 233280;
      const depth = i % 3 === 0 ? 1.0 : i % 3 === 1 ? 0.65 : 0.38;
      const isGold = i % 5 === 0;
      return {
        x: r1,
        y: r2,
        radius: (isGold ? 1.3 : 1.1) + depth * (isIntense ? 2.4 : 1.8),
        speedY: (0.018 + r3 * 0.032) * (0.55 + depth * 0.65),
        driftAmp: (0.008 + r2 * 0.018) * depth,
        driftFreq: 0.4 + r1 * 0.7,
        phase: r3 * Math.PI * 2,
        opacity: (isGold ? 0.42 : 0.34) + depth * (isIntense ? 0.42 : 0.28),
        isGold,
        depth,
      };
    });

    const orbs: BokehOrb[] = Array.from({ length: bokehCount }, (_, i) => {
      const side = i % 2 === 0;
      const edgeBand = ((i * 37) % 100) / 100;
      // Keep bokeh primarily framing the outer studio edges so center stays crystal-clear
      const x = side ? 0.02 + edgeBand * 0.22 : 0.76 + edgeBand * 0.22;
      const y = 0.06 + (((i * 61 + 17) % 100) / 100) * 0.86;
      const color = BOKEH_PALETTE[i % BOKEH_PALETTE.length];
      return {
        x,
        y,
        radius: 10 + (i % 5) * 8,
        phase: (i * 1.17) % (Math.PI * 2),
        speed: 0.55 + (i % 4) * 0.22,
        baseAlpha: isIntense ? 0.22 : 0.12,
        color,
      };
    });

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        const t = now * 0.001;

        // 1. Soft breathing perimeter bokeh fairy lights
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < orbs.length; i += 1) {
          const orb = orbs[i];
          const pulse = 0.55 + 0.45 * Math.sin(t * orb.speed + orb.phase);
          const ox = orb.x * width + Math.sin(t * 0.3 + orb.phase) * 6;
          const oy = orb.y * height + Math.cos(t * 0.25 + orb.phase) * 5;
          const rad = orb.radius * (width / 1280) * (0.9 + pulse * 0.2);
          const alpha = orb.baseAlpha * pulse;
          const [r, g, b] = orb.color;

          const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(ox, oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2. Crisp multi-depth parallax snow & gold studio stardust
        if (snowEnabled) {
          const scale = width / 1280;
          for (let i = 0; i < flakes.length; i += 1) {
            const f = flakes[i];
            f.y += f.speedY * dt;
            if (f.y > 1.04) {
              f.y = -0.04;
              f.x = (f.x + 0.371) % 1;
            }
            const sx = (f.x + Math.sin(t * f.driftFreq + f.phase) * f.driftAmp) * width;
            const sy = f.y * height;
            const rad = f.radius * scale;
            const twinkle = f.isGold ? 0.65 + 0.35 * Math.sin(t * 2.8 + f.phase) : 1;
            const alpha = f.opacity * twinkle;

            const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 1.9);
            if (f.isGold) {
              grad.addColorStop(0, `rgba(255, 245, 190, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.5, `rgba(250, 204, 21, ${(alpha * 0.45).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
            } else {
              grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(219, 234, 254, ${(alpha * 0.38).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(219, 234, 254, 0)');
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sx, sy, rad * 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [snowEnabled, variant]);

  return <canvas ref={canvasRef} className="studio-atmosphere-canvas" aria-hidden="true" />;
}
