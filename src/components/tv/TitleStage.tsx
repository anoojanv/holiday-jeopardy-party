import type { GameController, ViewMode } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface TitleStageProps {
  game: GameController;
  onOpenPackPicker: () => void;
}

function buildViewUrl(view: ViewMode): string {
  const url = new URL(window.location.href);
  if (view === 'all') {
    url.searchParams.delete('view');
  } else {
    url.searchParams.set('view', view);
  }
  return url.toString();
}

function formatDollars(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

/**
 * Grand Prime-Time TV Marquee Title Stage for Holiday Jeopardy!
 * In Pure TV mode (?view=tv or while Host Console is connected), hides all setup clutter
 * and presents a clean studio marquee standby broadcast.
 */
export function TitleStage({ game, onOpenPackPicker }: TitleStageProps) {
  const { state, activeTeams, currentPack, isPureTv, hasActiveProgress } = game;

  const isLoungePlaying =
    game.isMusicPlaying && game.currentMusicId === 'holiday-lounge' && !game.isMuted;

  const handleStageClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio('holiday-lounge');
    }
  };

  const handleOpenWindow = (target: 'tv' | 'host') => {
    window.open(buildViewUrl(target), `holiday-jeopardy-${target}`, 'noopener');
  };

  const handleMusicToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLoungePlaying) {
      game.stopMusic(400);
    } else {
      game.unlockLocalAudio('holiday-lounge');
      game.playSound('holiday-lounge');
    }
  };

  const roundLabel =
    state.round === 'double-jeopardy' ? 'DOUBLE JEOPARDY!' : 'JEOPARDY!';

  return (
    <section
      className={`stage-screen stage-enter title-stage ${isPureTv ? 'is-pure-tv' : 'is-solo'}`}
      aria-label="Holiday Jeopardy Title Screen"
      onClick={handleStageClick}
    >
      <StageBackdrop
        snowEnabled={state.snowEnabled}
        variant="title"
        accentColor={currentPack.themeAccent}
      />

      {/* Tiny unobtrusive audio unlock pill for Pure TV Broadcast */}
      {isPureTv && !game.localAudioUnlocked && state.audioTarget === 'tv' && (
        <div className="tv-audio-unlock-pill" role="status">
          Click anywhere to enable TV audio
        </div>
      )}

      {/* Minimal Floating Studio Utilities (Solo Mode Only) */}
      {!isPureTv && (
        <div className="title-top-bar" onClick={(e) => e.stopPropagation()}>
          <button
            id="title-music-btn"
            type="button"
            className={`stage-pill-btn ${isLoungePlaying ? 'is-active' : ''}`}
            onClick={handleMusicToggle}
            title={isLoungePlaying ? 'Stop Holiday Lounge Music (M)' : 'Play Holiday Lounge Music'}
          >
            <span aria-hidden="true">{isLoungePlaying ? '🔊' : '🎵'}</span>
            <span>{isLoungePlaying ? 'STOP LOUNGE MUSIC' : 'PLAY LOUNGE MUSIC'}</span>
          </button>

          <div className="title-top-bar-right">
            <button
              id="title-snow-btn"
              type="button"
              className={`stage-pill-btn ${state.snowEnabled ? 'is-active' : ''}`}
              onClick={() => game.setSnowEnabled(!state.snowEnabled)}
              title="Toggle Studio Snowfall"
            >
              <span aria-hidden="true">❄</span>
              <span>{state.snowEnabled ? 'SNOW ON' : 'SNOW OFF'}</span>
            </button>
            <button
              id="title-choose-pack-top-btn"
              type="button"
              className="stage-pill-btn"
              onClick={onOpenPackPicker}
              title="Choose Holiday Trivia Pack"
            >
              <span aria-hidden="true">★</span>
              <span>CHOOSE PACK</span>
            </button>
          </div>
        </div>
      )}

      {/* Center Grand Studio Marquee Emblem */}
      <div className="title-hero">
        <div className="title-halo" aria-hidden="true" />
        <div className="title-starburst" aria-hidden="true" />

        <div className="title-kicker-ribbon">
          <span className="title-kicker-gem" aria-hidden="true">
            ✦
          </span>
          <span>FAMILY CHRISTMAS NIGHT EDITION</span>
          <span className="title-kicker-gem" aria-hidden="true">
            ✦
          </span>
        </div>

        <div className="title-logo-plaque">
          <div className="title-plaque-sheen" aria-hidden="true" />
          <div className="title-plaque-trim-top" aria-hidden="true" />
          <h1 className="title-wordmark" aria-label="Holiday Jeopardy!">
            <span className="title-wordmark-holiday">HOLIDAY</span>
            <span className="title-wordmark-jeopardy">JEOPARDY!</span>
          </h1>
          <div className="title-plaque-trim-bottom" aria-hidden="true" />
        </div>

        {/* Active Pack Broadcast Preview Pill */}
        <div className="title-pack-preview" aria-label="Selected Trivia Pack">
          <span
            className="title-pack-badge"
            style={{ ['--pack-accent' as string]: currentPack.themeAccent } as React.CSSProperties}
          >
            {currentPack.badge}
          </span>
          <div className="title-pack-copy">
            <span className="title-pack-title">{currentPack.title}</span>
            <span className="title-pack-subtitle">{currentPack.subtitle}</span>
          </div>
          {state.noPenaltyMode && (
            <span className="title-family-mode-chip">FAMILY NO-PENALTY</span>
          )}
        </div>
      </div>

      {/* Team Roster Preview Pills (Dynamic 2, 3, or 4 Teams) */}
      <div
        className={`title-roster-bar count-${activeTeams.length}`}
        aria-label="Competing Teams"
      >
        {activeTeams.map((team) => {
          const isNegative = team.score < 0;
          return (
            <div
              key={team.id}
              className="title-roster-pill"
              style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
            >
              <span className="title-roster-accent" aria-hidden="true" />
              <span className="title-roster-name">{team.name}</span>
              {hasActiveProgress && (
                <span className={`title-roster-score ${isNegative ? 'is-negative' : ''}`}>
                  {formatDollars(team.score)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Broadcast Actions (Hidden in Pure TV Mode) */}
      <footer className="title-footer" onClick={(e) => e.stopPropagation()}>
        {!isPureTv ? (
          <>
            <div className="title-cta-row">
              {hasActiveProgress ? (
                <>
                  <button
                    id="title-resume-show-btn"
                    type="button"
                    className="stage-gold-btn"
                    onClick={() => game.resumeShow()}
                  >
                    RESUME SHOW • {roundLabel}
                  </button>
                  <button
                    id="title-new-game-btn"
                    type="button"
                    className="stage-sapphire-btn"
                    onClick={() => game.startShow()}
                  >
                    NEW SHOW
                  </button>
                </>
              ) : (
                <button
                  id="title-start-show-btn"
                  type="button"
                  className="stage-gold-btn"
                  onClick={() => game.startShow()}
                >
                  START SHOW
                </button>
              )}
            </div>

            <div className="title-cast-dock" aria-label="Dual Screen Studio Controls">
              <span className="title-cast-label">STUDIO CASTING:</span>
              <button
                id="title-open-host-btn"
                type="button"
                className="title-cast-btn is-featured"
                onClick={() => handleOpenWindow('host')}
                title="Open Host Console in a new window and turn this tab into Pure TV Broadcast mode"
              >
                OPEN HOST CONSOLE
              </button>
              <button
                id="title-open-tv-btn"
                type="button"
                className="title-cast-btn"
                onClick={() => handleOpenWindow('tv')}
                title="Open a clean TV Broadcast Window (?view=tv)"
              >
                OPEN TV WINDOW
              </button>
              <button
                id="title-open-packs-btn"
                type="button"
                className="title-cast-btn"
                onClick={onOpenPackPicker}
                title="Browse Holiday Trivia Packs"
              >
                CHOOSE PACK
              </button>
            </div>
          </>
        ) : (
          <div className="title-tv-standby">
            <span className="standby-pulse-dot" aria-hidden="true" />
            <span>LIVE FROM THE HOLIDAY STUDIO • STAND BY FOR SHOWTIME</span>
          </div>
        )}
      </footer>
    </section>
  );
}
