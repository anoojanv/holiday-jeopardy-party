import { useEffect, useState } from 'react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import type { GameController, TeamState, ViewMode } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface BoardStageProps {
  game: GameController;
  onOpenPackPicker: () => void;
  onToggleSoloDrawer: () => void;
  onOpenShortcuts: () => void;
}

const COLUMN_ACCENTS = [
  '#fb7185', // Col 1: Rose
  '#a78bfa', // Col 2: Electric Violet
  '#38bdf8', // Col 3: Ice Cyan
  '#fbbf24', // Col 4: Warm Champagne / Amber
  '#34d399', // Col 5: Emerald Mint
  '#818cf8', // Col 6: Indigo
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

function getCategorySizeClass(title: string): string {
  const len = title.trim().length;
  if (len <= 14) return 'cat-size-lg';
  if (len <= 22) return 'cat-size-md';
  return 'cat-size-sm';
}

interface TeamPodiumProps {
  team: TeamState;
  isControl: boolean;
  teamCount: number;
  interactive: boolean;
  onSelectControl: () => void;
  onRenameTeam: (name: string) => void;
}

/**
 * 2026 Floating Frosted Glass Contestant Lectern.
 * Features luminous --team-color neon edge, animated Space Grotesk score,
 * glowing IN CONTROL pill, and inline-editable team name in Solo mode.
 */
function TeamPodium({
  team,
  isControl,
  teamCount,
  interactive,
  onSelectControl,
  onRenameTeam,
}: TeamPodiumProps) {
  const animatedScore = useAnimatedNumber(team.score, 480);
  const isNegative = animatedScore < 0;

  const [draft, setDraft] = useState(team.name);
  const [isEditingName, setIsEditingName] = useState(false);

  useEffect(() => {
    if (!isEditingName) {
      setDraft(team.name);
    }
  }, [team.name, isEditingName]);

  return (
    <div
      className={[
        'studio-podium',
        `podium-count-${teamCount}`,
        isControl ? 'has-board-control' : '',
        isNegative ? 'is-negative-score' : '',
        interactive ? 'is-clickable' : '',
        isEditingName ? 'is-editing-name' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
      onClick={interactive ? onSelectControl : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectControl();
              }
            }
          : undefined
      }
      title={interactive ? `Click podium to give Board Control to ${team.name}` : undefined}
      aria-label={`${team.name}: ${formatDollars(team.score)}${isControl ? ', in control' : ''}`}
    >
      <div className="podium-led-bar" aria-hidden="true" />
      <div className="podium-ambient-glow" aria-hidden="true" />

      <div className="podium-top-row">
        <div
          className="podium-nameplate"
          onClick={(e) => {
            if (interactive) e.stopPropagation();
          }}
        >
          <span className="podium-color-dot" aria-hidden="true" />
          {interactive ? (
            <label
              className="podium-name-input-wrap"
              htmlFor={`podium-team-name-input-${team.id}`}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="sr-only">Edit team {team.id} name</span>
              <input
                id={`podium-team-name-input-${team.id}`}
                type="text"
                className="podium-name-input"
                value={isEditingName ? draft : team.name}
                maxLength={24}
                aria-label={`Edit name for ${team.name}`}
                title="Click to rename team"
                onClick={(e) => e.stopPropagation()}
                onFocus={(e) => {
                  setIsEditingName(true);
                  setDraft(team.name);
                  e.currentTarget.select();
                }}
                onChange={(e) => {
                  const val = e.target.value.slice(0, 24);
                  setDraft(val);
                  if (val.trim().length > 0) {
                    onRenameTeam(val);
                  }
                }}
                onBlur={() => {
                  setIsEditingName(false);
                  const trimmed = draft.trim();
                  if (trimmed.length > 0) {
                    onRenameTeam(trimmed);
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
                className="podium-edit-pencil"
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
            <span className="podium-team-name">{team.name}</span>
          )}
        </div>

        {isControl && (
          <div className="podium-control-crown" role="status">
            <span className="podium-control-pulse" aria-hidden="true" />
            <span>IN CONTROL</span>
          </div>
        )}
      </div>

      <div className="podium-score-window">
        <span
          className={`podium-score-value ${isNegative ? 'is-negative' : ''}`}
          aria-live="polite"
        >
          {formatDollars(animatedScore)}
        </span>
      </div>
    </div>
  );
}

/**
 * Full 16:9 Ultra-Modern 2026 Spatial Glass Jeopardy Board Stage (zero scrollbars).
 * Features floating minimal HUD, per-category luminous accent LED wall cards,
 * sculptural Space Grotesk platinum/champagne dollar tiles, and floating glass lecterns.
 * NEVER renders Daily Double indicators on the TV board.
 */
export function BoardStage({
  game,
  onOpenPackPicker,
  onToggleSoloDrawer,
  onOpenShortcuts,
}: BoardStageProps) {
  const {
    state,
    currentPack,
    currentBoard,
    activeTeams,
    cluesRemaining,
    totalCluesInRound,
    isPureTv,
  } = game;

  const isDouble = state.round === 'double-jeopardy';
  const usedSet = new Set(state.usedClueKeys);
  const categories = currentBoard.categories;
  const rowIndices = [0, 1, 2, 3, 4];

  const handleStageClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio();
    }
  };

  const handleOpenWindow = (target: 'tv' | 'host') => {
    window.open(buildViewUrl(target), `holiday-jeopardy-${target}`, 'noopener');
  };

  return (
    <section
      className={`stage-screen stage-enter board-stage ${isDouble ? 'is-double-round' : 'is-single-round'} ${
        isPureTv ? 'is-pure-tv' : 'is-solo'
      }`}
      aria-label={`${isDouble ? 'Double Jeopardy' : 'Jeopardy'} Game Board`}
      onClick={handleStageClick}
    >
      <StageBackdrop
        snowEnabled={state.snowEnabled}
        variant="board"
        accentColor={currentPack.themeAccent}
      />

      {/* Unobtrusive TV Audio Unlock Pill in Pure TV Mode */}
      {isPureTv && !game.localAudioUnlocked && state.audioTarget === 'tv' && (
        <div className="tv-audio-unlock-pill" role="status">
          Click anywhere to enable TV audio
        </div>
      )}

      {/* MINIMAL FLOATING TOP STUDIO HUD */}
      <header className="board-top-bar">
        <div className="board-bar-left">
          <span
            className="board-pack-badge"
            style={{ ['--pack-accent' as string]: currentPack.themeAccent } as React.CSSProperties}
          >
            {currentPack.badge}
          </span>
          <span className="board-pack-name">{currentPack.title}</span>
        </div>

        <div className="board-bar-center">
          <div className={`board-round-badge ${isDouble ? 'is-double' : 'is-single'}`}>
            <span className="round-badge-dot" aria-hidden="true" />
            <span>{isDouble ? 'DOUBLE JEOPARDY!' : 'JEOPARDY!'}</span>
          </div>
        </div>

        <div className="board-bar-right">
          {state.noPenaltyMode && (
            <span
              className="board-family-badge"
              title="Family Friendly Mode: Standard wrong answers deduct $0"
            >
              Family Mode
            </span>
          )}
          <div className="board-clues-counter" aria-label={`${cluesRemaining} clues remaining`}>
            <span className="clues-counter-num">{cluesRemaining}</span>
            <span className="clues-counter-label">/ {totalCluesInRound}</span>
          </div>

          {/* Sleek Minimal Floating Solo Utilities (Hidden in Pure TV Mode) */}
          {!isPureTv && (
            <div className="board-solo-tools" onClick={(e) => e.stopPropagation()}>
              <button
                id="board-home-btn"
                type="button"
                className="solo-mini-btn"
                onClick={game.goToTitle}
                title="Return to Home / Title Screen"
              >
                Home
              </button>
              <button
                id="board-open-host-btn"
                type="button"
                className="solo-mini-btn is-gold"
                onClick={() => handleOpenWindow('host')}
                title="Open Host Console in a new window"
              >
                Host
              </button>
              <button
                id="board-open-tv-btn"
                type="button"
                className="solo-mini-btn"
                onClick={() => handleOpenWindow('tv')}
                title="Open Pure TV Window (?view=tv)"
              >
                TV
              </button>
              <button
                id="board-packs-btn"
                type="button"
                className="solo-mini-btn"
                onClick={onOpenPackPicker}
                title="Switch Holiday Trivia Pack"
              >
                Packs
              </button>
              <button
                id="board-host-key-btn"
                type="button"
                className="solo-mini-btn"
                onClick={onToggleSoloDrawer}
                title="Toggle Solo Answer Key Drawer (H)"
              >
                Key
              </button>
              <button
                id="board-shortcuts-btn"
                type="button"
                className="solo-mini-btn"
                onClick={onOpenShortcuts}
                title="Keyboard Shortcuts (?)"
                aria-label="Keyboard Shortcuts"
              >
                ?
              </button>
            </div>
          )}
        </div>
      </header>

      {/* CENTER SPATIAL GLASS LED WALL (5 or 6 Columns) */}
      <main className="board-grid-stage">
        <div className={`board-monitor-bezel ${isDouble ? 'is-double' : ''}`}>
          <div
            className={`board-monitor-grid cols-${categories.length}`}
            role="grid"
            aria-label="Jeopardy Clue Board"
            style={{ ['--board-cols' as string]: categories.length } as React.CSSProperties}
          >
            {/* Row 0: Luminous Category Glass Headers */}
            {categories.map((category, catIdx) => {
              const colAccent = COLUMN_ACCENTS[catIdx % COLUMN_ACCENTS.length];
              return (
                <div
                  key={`cat-${state.boardVisitKey}-${category.id}`}
                  className="board-category-cell"
                  role="columnheader"
                  style={
                    {
                      ['--col-accent' as string]: colAccent,
                      ['--cascade-delay' as string]: `${catIdx * 36}ms`,
                    } as React.CSSProperties
                  }
                >
                  <div className="category-top-glow-line" aria-hidden="true" />
                  <div className="category-ambient-bloom" aria-hidden="true" />
                  <span
                    className={`board-category-title ${getCategorySizeClass(category.title)}`}
                  >
                    {category.title}
                  </span>
                </div>
              );
            })}

            {/* Rows 1..5: Spatial Glass Dollar Value Cards */}
            {rowIndices.map((clueIdx) =>
              categories.map((category, catIdx) => {
                const clue = category.clues[clueIdx];
                const colAccent = COLUMN_ACCENTS[catIdx % COLUMN_ACCENTS.length];
                if (!clue) {
                  return (
                    <div
                      key={`empty-${catIdx}-${clueIdx}`}
                      className="board-clue-tile is-used"
                      aria-hidden="true"
                    />
                  );
                }

                const key = `${state.round}:${catIdx}:${clueIdx}`;
                const isUsed = usedSet.has(key);
                const isInteractive = !isPureTv && !isUsed;
                const cascadeMs = (catIdx + clueIdx + 1) * 28;

                if (isUsed) {
                  return (
                    <div
                      key={`tile-${state.boardVisitKey}-${clue.id}`}
                      className="board-clue-tile is-used"
                      role="gridcell"
                      aria-label={`${category.title} for $${clue.value}, played`}
                    />
                  );
                }

                if (isInteractive) {
                  return (
                    <button
                      key={`tile-${state.boardVisitKey}-${clue.id}`}
                      id={`board-tile-${catIdx}-${clueIdx}`}
                      type="button"
                      className="board-clue-tile is-available is-interactive"
                      style={
                        {
                          ['--col-accent' as string]: colAccent,
                          ['--cascade-delay' as string]: `${cascadeMs}ms`,
                        } as React.CSSProperties
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        game.openClue(catIdx, clueIdx);
                      }}
                      aria-label={`${category.title} for $${clue.value}`}
                    >
                      <div className="tile-specular-sweep" aria-hidden="true" />
                      <span className="board-tile-dollar">${clue.value}</span>
                    </button>
                  );
                }

                return (
                  <div
                    key={`tile-${state.boardVisitKey}-${clue.id}`}
                    className="board-clue-tile is-available"
                    role="gridcell"
                    style={
                      {
                        ['--col-accent' as string]: colAccent,
                        ['--cascade-delay' as string]: `${cascadeMs}ms`,
                      } as React.CSSProperties
                    }
                    aria-label={`${category.title} for $${clue.value}`}
                  >
                    <div className="tile-specular-sweep" aria-hidden="true" />
                    <span className="board-tile-dollar">${clue.value}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Board Cleared Studio Banner (when all clues are played and no clue is open) */}
          {cluesRemaining === 0 && !state.activeClue && (
            <div className="board-cleared-overlay" role="status">
              <div className="board-cleared-card">
                <div className="title-iridescent-edge" aria-hidden="true" />
                <span className="board-cleared-kicker">ROUND COMPLETE</span>
                <h2 className="board-cleared-title">Board Cleared</h2>
                <p className="board-cleared-sub">
                  {isDouble
                    ? 'Get ready for Final Jeopardy!'
                    : 'Up next: Double Jeopardy!'}
                </p>
                {!isPureTv && (
                  <button
                    id="board-advance-round-btn"
                    type="button"
                    className="stage-gold-btn board-cleared-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isDouble) {
                        game.startFinalJeopardy();
                      } else {
                        game.setRound('double-jeopardy');
                      }
                    }}
                  >
                    {isDouble ? 'Start Final Jeopardy →' : 'Advance to Double Jeopardy →'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* FLOATING SPATIAL GLASS CONTESTANT LECTERNS (Dynamic 2, 3, or 4 Teams) */}
      <footer
        className={`board-podiums-dock count-${activeTeams.length}`}
        aria-label="Team Scoreboards"
      >
        {activeTeams.map((team) => (
          <TeamPodium
            key={team.id}
            team={team}
            isControl={team.id === state.controlTeamId}
            teamCount={activeTeams.length}
            interactive={!isPureTv}
            onSelectControl={() => game.setControlTeam(team.id)}
            onRenameTeam={(nextName) => game.setTeamName(team.id, nextName)}
          />
        ))}
      </footer>
    </section>
  );
}
