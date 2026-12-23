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
 * Photorealistic prime-time Christmas TV broadcast studio backdrop.
 * Combines bespoke 16:9 studio architecture artwork, sweeping volumetric stage spotlights,
 * a high-DPI 60fps canvas particle/bokeh atmosphere, and cinematic broadcast vignetting.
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

  const showStrongSpotlights =
    variant === 'title' || variant === 'finale' || variant === 'intermission' || variant === 'final';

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
      {/* Photorealistic 16:9 Prime-Time Holiday TV Studio Set Plate */}
      <div
        className="studio-photo-plate"
        style={{ backgroundImage: `url("${plateUrl}")` }}
      />

      {/* Rich Broadcast Color Grading & Atmospheric Depth Wash */}
      <div className="studio-cyclorama" />

      {/* Subtle Holiday Crimson & Emerald Perimeter Rim Accents */}
      <div className="studio-holiday-rim" />

      {/* Warm Tungsten & Ice-Blue Sweeping Studio Spotlights */}
      <div className={`spotlights-rig ${showStrongSpotlights ? 'is-dramatic' : 'is-subtle'}`}>
        <div className="spotlight-beam beam-1" />
        <div className="spotlight-beam beam-2" />
        <div className="spotlight-beam beam-3" />
        <div className="spotlight-beam beam-4" />
      </div>

      {/* 60fps High-DPI Bokeh Fairy Lights & Multi-Depth Snowfall */}
      <StudioCanvas snowEnabled={snowEnabled} variant={variant} />

      {/* Broadcast Camera Vignette */}
      <div className="studio-vignette" />
    </div>
  );
}
