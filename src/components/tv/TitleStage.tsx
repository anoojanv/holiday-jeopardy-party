import { useEffect, useState } from 'react';
import type { GameController, TeamState, ViewMode } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface TitleStageProps {
  game: GameController;
  onOpenPackPicker: () => void;
}

const COLUMN_ACCENTS = [
  '#fb7185', // Rose
  '#a78bfa', // Electric Violet
  '#38bdf8', // Ice Cyan
  '#fbbf24', // Warm Champagne
  '#34d399', // Emerald Mint
  '#818cf8', // Indigo
] as const;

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

interface EditableTitleTeamPillProps {
  team: TeamState;
  editable: boolean;
  showScore: boolean;
  onRename: (name: string) => void;
}

function EditableTitleTeamPill({
  team,
  editable,
  showScore,
  onRename,
}: EditableTitleTeamPillProps) {
  const [draft, setDraft] = useState(team.name);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(team.name);
    }
  }, [team.name, isFocused]);

  const isNegative = team.score < 0;
  const displayedName = isFocused ? draft : team.name;
  const charLen = Math.min(24, Math.max(12, displayedName.length));

  return (
    <div
      className={[
        'title-roster-pill',
        editable ? 'is-editable' : '',
        isFocused ? 'is-editing' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
      onClick={(e) => {
        if (editable) e.stopPropagation();
      }}
    >
      <span className="title-roster-accent" aria-hidden="true" />
      {editable ? (
        <label className="title-roster-input-wrap" htmlFor={`title-team-name-input-${team.id}`}>
          <span className="sr-only">Team {team.id} name</span>
          <input
            id={`title-team-name-input-${team.id}`}
            type="text"
            className="title-roster-input"
            style={{ ['--name-chars' as string]: charLen } as React.CSSProperties}
            value={displayedName}
            maxLength={24}
            aria-label={`Edit name for ${team.name}`}
            title="Click to edit team name"
            onFocus={(e) => {
              setIsFocused(true);
              setDraft(team.name);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const val = e.target.value.slice(0, 24);
              setDraft(val);
              if (val.trim().length > 0) {
                onRename(val);
              }
            }}
            onBlur={() => {
              setIsFocused(false);
              const trimmed = draft.trim();
              if (trimmed.length > 0) {
                onRename(trimmed);
                setDraft(trimmed);
              } else {
                setDraft(team.name);
              }
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraft(team.name);
                e.currentTarget.blur();
              }
            }}
          />
          <svg
            className="team-edit-pencil"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M11.6 2.4a1.4 1.4 0 0 1 2 2L5.5 12.5 2.5 13.5l1-3 8.1-8.1Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </label>
      ) : (
        <span className="title-roster-name">{team.name}</span>
      )}
      {showScore && (
        <span className={`title-roster-score ${isNegative ? 'is-negative' : ''}`}>
          {formatDollars(team.score)}
        </span>
      )}
    </div>
  );
}

/**
 * 2026 Spatial Obsidian & Liquid Glass Editorial Title Stage.
 * Features translucent hero marquee card, category preview chips,
 * and direct inline-editable team names in Solo mode (spotless display-only in Pure TV).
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

  const previewCategories = currentPack.jeopardyRound.categories;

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
            <span className="pill-dot" aria-hidden="true" />
            <span>{isLoungePlaying ? 'Lounge Music On' : 'Play Lounge Music'}</span>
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
              <span>{state.snowEnabled ? 'Snow On' : 'Snow Off'}</span>
            </button>
            <button
              id="title-choose-pack-top-btn"
              type="button"
              className="stage-pill-btn"
              onClick={onOpenPackPicker}
              title="Choose Holiday Trivia Pack"
            >
              <span aria-hidden="true">✦</span>
              <span>Choose Pack</span>
            </button>
          </div>
        </div>
      )}

      {/* Center 2026 Spatial Glass Editorial Marquee */}
      <div className="title-hero">
        <div className="title-halo" aria-hidden="true" />

        <div className="title-logo-plaque">
          <div className="title-iridescent-edge" aria-hidden="true" />
          <div className="title-plaque-sheen" aria-hidden="true" />

          <div className="title-kicker-ribbon">
            <span className="title-kicker-dot" aria-hidden="true" />
            <span>FAMILY CHRISTMAS NIGHT • 2026</span>
          </div>

          <h1 className="title-wordmark" aria-label="Holiday Jeopardy!">
            <span className="title-wordmark-holiday">HOLIDAY</span>
            <span className="title-wordmark-jeopardy">JEOPARDY!</span>
          </h1>

          {/* Active Pack Pill & Category Preview Chips */}
          <div className="title-pack-block">
            <div className="title-pack-preview" aria-label="Selected Trivia Pack">
              <div className="title-pack-row-top">
                <span
                  className="title-pack-badge"
                  style={{ ['--pack-accent' as string]: currentPack.themeAccent } as React.CSSProperties}
                >
                  {currentPack.badge}
                </span>
                <span className="title-pack-title">{currentPack.title}</span>
                {state.noPenaltyMode && (
                  <span className="title-family-mode-chip">Family No-Penalty</span>
                )}
              </div>
              <span className="title-pack-subtitle">{currentPack.subtitle}</span>
            </div>

            <div className="title-category-chips" aria-label="Featured Round 1 Categories">
              {previewCategories.map((cat, idx) => (
                <span
                  key={cat.id}
                  className="title-cat-chip"
                  style={
                    {
                      ['--col-accent' as string]: COLUMN_ACCENTS[idx % COLUMN_ACCENTS.length],
                    } as React.CSSProperties
                  }
                >
                  <span className="title-cat-chip-dot" aria-hidden="true" />
                  <span>{cat.title}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Team Roster Preview / Inline-Editable Pills (Dynamic 2, 3, or 4 Teams) */}
      <div className="title-roster-section">
        <div
          className={`title-roster-bar count-${activeTeams.length}`}
          aria-label="Competing Teams"
        >
          {activeTeams.map((team) => (
            <EditableTitleTeamPill
              key={team.id}
              team={team}
              editable={!isPureTv}
              showScore={hasActiveProgress}
              onRename={(nextName) => game.setTeamName(team.id, nextName)}
            />
          ))}
        </div>
        {!isPureTv && (
          <div className="title-roster-controls" onClick={(e) => e.stopPropagation()}>
            <div className="title-team-count-pills" role="radiogroup" aria-label="Number of teams">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  role="radio"
                  aria-checked={state.teamCount === cnt}
                  className={`title-count-btn ${state.teamCount === cnt ? 'is-active' : ''}`}
                  onClick={() => game.setTeamCount(cnt)}
                >
                  {cnt} Teams
                </button>
              ))}
            </div>
            <span className="title-roster-hint">Click any team name to edit</span>
          </div>
        )}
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
                    Resume Show · {roundLabel}
                  </button>
                  <button
                    id="title-new-game-btn"
                    type="button"
                    className="stage-sapphire-btn"
                    onClick={() => game.startShow()}
                  >
                    New Show
                  </button>
                </>
              ) : (
                <button
                  id="title-start-show-btn"
                  type="button"
                  className="stage-gold-btn"
                  onClick={() => game.startShow()}
                >
                  Start Show
                </button>
              )}
            </div>

            <div className="title-cast-dock" aria-label="Dual Screen Studio Controls">
              <span className="title-cast-label">Dual-Screen Casting</span>
              <button
                id="title-open-host-btn"
                type="button"
                className="title-cast-btn is-featured"
                onClick={() => handleOpenWindow('host')}
                title="Open Host Console in a new window and turn this tab into Pure TV Broadcast mode"
              >
                Open Host Console
              </button>
              <button
                id="title-open-tv-btn"
                type="button"
                className="title-cast-btn"
                onClick={() => handleOpenWindow('tv')}
                title="Open a clean TV Broadcast Window (?view=tv)"
              >
                Open TV Window
              </button>
              <button
                id="title-open-packs-btn"
                type="button"
                className="title-cast-btn"
                onClick={onOpenPackPicker}
                title="Browse Holiday Trivia Packs"
              >
                Choose Pack
              </button>
            </div>
          </>
        ) : (
          <div className="title-tv-standby">
            <span className="standby-pulse-dot" aria-hidden="true" />
            <span>Live from the Holiday Studio · Stand by for showtime</span>
          </div>
        )}
      </footer>
    </section>
  );
}
