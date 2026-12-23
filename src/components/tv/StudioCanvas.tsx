import { useEffect, useRef } from 'react';

export interface StudioCanvasProps {
  snowEnabled: boolean;
  variant?: 'title' | 'board' | 'final' | 'finale' | 'intermission';
}

interface DustMote {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  tone: 'snow' | 'champagne' | 'cyan';
  depth: number;
}

interface SoftBokeh {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  color: [number, number, number];
}

const MODERN_BOKEH_PALETTE: Array<[number, number, number]> = [
  [167, 139, 250], // electric violet
  [56, 189, 248],  // ice cyan
  [251, 191, 36],  // warm champagne
  [251, 113, 133], // soft rose
  [52, 211, 153],  // emerald mint
  [129, 140, 248], // indigo
];

/**
 * High-DPI 60fps Canvas studio atmosphere engine.
 * Renders ultra-refined floating micro-light dust, soft perimeter optical bokeh,
 * and delicate depth-of-field snow — subtle, modern, and never distracting.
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

    const isAtmospheric = variant === 'title' || variant === 'finale' || variant === 'intermission';
    const moteCount = isAtmospheric ? 48 : 28;
    const bokehCount = isAtmospheric ? 14 : 8;

    const motes: DustMote[] = Array.from({ length: moteCount }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 131) % 233280) / 233280;
      const r3 = ((seed * 13 + 773) % 233280) / 233280;
      const depth = i % 3 === 0 ? 1.0 : i % 3 === 1 ? 0.62 : 0.36;
      const tone: DustMote['tone'] =
        i % 7 === 0 ? 'champagne' : i % 9 === 0 ? 'cyan' : 'snow';
      return {
        x: r1,
        y: r2,
        radius: 0.75 + depth * (isAtmospheric ? 1.8 : 1.35),
        speedY: (0.011 + r3 * 0.022) * (0.5 + depth * 0.6),
        driftAmp: (0.006 + r2 * 0.014) * depth,
        driftFreq: 0.32 + r1 * 0.55,
        phase: r3 * Math.PI * 2,
        opacity: (tone === 'snow' ? 0.22 : 0.28) + depth * (isAtmospheric ? 0.3 : 0.18),
        tone,
        depth,
      };
    });

    const orbs: SoftBokeh[] = Array.from({ length: bokehCount }, (_, i) => {
      const side = i % 2 === 0;
      const edgeBand = ((i * 37) % 100) / 100;
      // Keep soft optical bokeh along the far outer studio framing so center stays pristine
      const x = side ? 0.02 + edgeBand * 0.18 : 0.8 + edgeBand * 0.18;
      const y = 0.08 + (((i * 61 + 17) % 100) / 100) * 0.82;
      const color = MODERN_BOKEH_PALETTE[i % MODERN_BOKEH_PALETTE.length];
      return {
        x,
        y,
        radius: 24 + (i % 4) * 16,
        phase: (i * 1.29) % (Math.PI * 2),
        speed: 0.35 + (i % 4) * 0.14,
        baseAlpha: isAtmospheric ? 0.12 : 0.065,
        color,
      };
    });

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        const t = now * 0.001;
        const scale = width / 1280;

        // 1. Ultra-soft ambient optical bokeh at stage perimeter
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < orbs.length; i += 1) {
          const orb = orbs[i];
          const pulse = 0.62 + 0.38 * Math.sin(t * orb.speed + orb.phase);
          const ox = orb.x * width + Math.sin(t * 0.22 + orb.phase) * 8 * scale;
          const oy = orb.y * height + Math.cos(t * 0.18 + orb.phase) * 6 * scale;
          const rad = orb.radius * scale * (0.94 + pulse * 0.12);
          const alpha = orb.baseAlpha * pulse;
          const [r, g, b] = orb.color;

          const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.32).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(ox, oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2. Delicate depth-of-field snow & luminous micro-light dust
        if (snowEnabled) {
          for (let i = 0; i < motes.length; i += 1) {
            const m = motes[i];
            m.y += m.speedY * dt;
            if (m.y > 1.04) {
              m.y = -0.04;
              m.x = (m.x + 0.371) % 1;
            }
            const sx = (m.x + Math.sin(t * m.driftFreq + m.phase) * m.driftAmp) * width;
            const sy = m.y * height;
            const rad = m.radius * scale;
            const twinkle = m.tone !== 'snow' ? 0.65 + 0.35 * Math.sin(t * 2.1 + m.phase) : 1;
            const alpha = m.opacity * twinkle;

            const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2.1);
            if (m.tone === 'champagne') {
              grad.addColorStop(0, `rgba(254, 243, 199, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.5, `rgba(251, 191, 36, ${(alpha * 0.34).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            } else if (m.tone === 'cyan') {
              grad.addColorStop(0, `rgba(224, 242, 254, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.5, `rgba(56, 189, 248, ${(alpha * 0.32).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
            } else {
              grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(226, 232, 240, ${(alpha * 0.28).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sx, sy, rad * 2.1, 0, Math.PI * 2);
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
