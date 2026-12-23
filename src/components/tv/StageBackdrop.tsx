import { useMemo } from 'react';
import { StudioCanvas } from './StudioCanvas';

export interface StageBackdropProps {
  snowEnabled: boolean;
  variant?: 'title' | 'board' | 'final' | 'finale' | 'intermission';
  accentColor?: string;
}

function resolvePublicAsset(relativePath: string): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(relativePath, document.baseURI).href;
    } catch {
      return relativePath;
    }
  }
  return relativePath;
}

/**
 * Ultra-modern 2026 spatial obsidian broadcast studio backdrop.
 * Combines minimalist dark architectural arena photography, diffused indirect
 * light washes, refined volumetric beams, and a 60fps micro-dust/snow canvas.
 */
export function StageBackdrop({
  snowEnabled,
  variant = 'board',
  accentColor,
}: StageBackdropProps) {
  const plateUrl = useMemo(() => {
    const file =
      variant === 'intermission'
        ? './assets/images/intermission-lounge.jpg'
        : './assets/images/studio-stage.jpg';
    return resolvePublicAsset(file);
  }, [variant]);

  const showDramaticBeams =
    variant === 'title' || variant === 'finale' || variant === 'final';

  return (
    <div
      className={`studio-backdrop variant-${variant}`}
      style={
        accentColor
          ? ({ ['--stage-pack-accent' as string]: accentColor } as React.CSSProperties)
          : undefined
      }
      aria-hidden="true"
    >
      {/* 2026 Minimalist Dark Architectural Broadcast Arena Plate */}
      <div
        className="studio-photo-plate"
        style={{ backgroundImage: `url("${plateUrl}")` }}
      />

      {/* Matte Obsidian & Subtle Iridescent Atmospheric Grading */}
      <div className="studio-cyclorama" />

      {/* Diffused Architectural Perimeter Glow */}
      <div className="studio-holiday-rim" />

      {/* Refined Volumetric Stage Beams */}
      <div className={`spotlights-rig ${showDramaticBeams ? 'is-dramatic' : 'is-subtle'}`}>
        <div className="spotlight-beam beam-1" />
        <div className="spotlight-beam beam-2" />
        <div className="spotlight-beam beam-3" />
      </div>

      {/* 60fps High-DPI Micro-Dust, Optical Bokeh & Delicate Snow */}
      <StudioCanvas snowEnabled={snowEnabled} variant={variant} />

      {/* Soft Broadcast Vignette */}
      <div className="studio-vignette" />
    </div>
  );
}
