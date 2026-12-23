import type { BroadcastBannerEvent, BroadcastBannerKind } from '../../types/game';

export interface BroadcastToastProps {
  banner: BroadcastBannerEvent | null;
  isPureTv: boolean;
}

function getToastGlyph(kind: BroadcastBannerKind): string {
  switch (kind) {
    case 'round':
      return '✦';
    case 'daily-double':
      return '◆';
    case 'correct':
      return '✓';
    case 'wrong':
      return '✕';
    case 'rebound':
      return '⚡';
    case 'times-up':
      return '◷';
    case 'board-cleared':
      return '★';
    case 'final-jeopardy':
      return '♛';
    default:
      return '✦';
  }
}

/**
 * Sleek bottom-right frosted spatial glass broadcast toast pill.
 * Keyed by banner.id so each event replays its crisp GPU enter/hold/exit motion
 * without ever covering tiles, category headers, or center clues.
 */
export function BroadcastToast({ banner, isPureTv }: BroadcastToastProps) {
  if (!banner) return null;

  return (
    <div
      key={banner.id}
      className={`broadcast-toast-anchor ${isPureTv ? 'is-pure-tv' : 'is-solo'}`}
      role="status"
      aria-live="polite"
    >
      <div
        className={`broadcast-toast-card kind-${banner.kind}`}
        style={
          banner.accentColor
            ? ({ ['--toast-accent' as string]: banner.accentColor } as React.CSSProperties)
            : undefined
        }
      >
        <span className="broadcast-toast-badge" aria-hidden="true">
          {getToastGlyph(banner.kind)}
        </span>
        <div className="broadcast-toast-text">
          <span className="broadcast-toast-title">{banner.title}</span>
          {banner.subtitle && (
            <span className="broadcast-toast-subtitle">{banner.subtitle}</span>
          )}
        </div>
      </div>
    </div>
  );
}
