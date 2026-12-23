import type { GameController } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface IntermissionStageProps {
  game: GameController;
}

function formatDollars(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

/**
 * 2026 Minimalist Scandinavian Winter Penthouse Intermission TV Overlay.
 * Preserves the active board, clue, or Final Jeopardy state untouched underneath.
 */
export function IntermissionStage({ game }: IntermissionStageProps) {
  const { state, activeTeams, currentPack, isPureTv } = game;
  const isVisible = state.intermission;

  const handleStageClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio('holiday-lounge');
    }
  };

  return (
    <aside
      className={`intermission-stage ${isVisible ? 'is-visible' : ''}`}
      aria-hidden={!isVisible}
      aria-label="Holiday Intermission Screen"
      onClick={handleStageClick}
    >
      <StageBackdrop
        snowEnabled={isVisible}
        variant="intermission"
        accentColor={currentPack.themeAccent}
      />

      {/* Unobtrusive TV Audio Unlock Pill */}
      {isPureTv && isVisible && !game.localAudioUnlocked && state.audioTarget === 'tv' && (
        <div className="tv-audio-unlock-pill" role="status">
          Click anywhere to enable TV audio
        </div>
      )}

      <div className="intermission-content">
        <div className="intermission-on-air">
          <span className="intermission-live-dot" aria-hidden="true" />
          <span>STUDIO BREAK · LIVE HOLIDAY SPECIAL</span>
        </div>

        <div className="intermission-hero">
          <div className="title-iridescent-edge" aria-hidden="true" />
          <div className="intermission-crest">HOLIDAY JEOPARDY!</div>
          <h2 className="intermission-headline">Intermission — Grab Some Cocoa</h2>
          <p className="intermission-subline">
            We&apos;ll be right back · {currentPack.title}
          </p>
        </div>

        {/* Live Team Standings Bar */}
        <div
          className={`intermission-scoreboard count-${activeTeams.length}`}
          aria-label="Current Standings"
        >
          {activeTeams.map((team) => {
            const isNegative = team.score < 0;
            const isControl = team.id === state.controlTeamId;
            return (
              <div
                key={team.id}
                className={`intermission-team-pill ${isControl ? 'has-control' : ''}`}
                style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
              >
                <span className="intermission-team-accent" aria-hidden="true" />
                <span className="intermission-team-name">{team.name}</span>
                <span
                  className={`intermission-team-score ${isNegative ? 'is-negative' : ''}`}
                >
                  {formatDollars(team.score)}
                </span>
              </div>
            );
          })}
        </div>

        {!isPureTv && isVisible && (
          <button
            id="intermission-return-btn"
            type="button"
            className="stage-gold-btn intermission-return-btn"
            onClick={(e) => {
              e.stopPropagation();
              game.toggleIntermission(false);
            }}
          >
            Return to Show
          </button>
        )}
      </div>
    </aside>
  );
}
