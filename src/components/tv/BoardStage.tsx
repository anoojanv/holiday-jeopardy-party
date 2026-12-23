import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import type { GameController, TeamState, ViewMode } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface BoardStageProps {
  game: GameController;
  onOpenPackPicker: () => void;
  onToggleSoloDrawer: () => void;
  onOpenShortcuts: () => void;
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
}

/**
 * Individual TV Studio Contestant Lectern with animated rolling dollar score
 * and shimmering gold BOARD CONTROL spotlight.
 */
function TeamPodium({
  team,
  isControl,
  teamCount,
  interactive,
  onSelectControl,
}: TeamPodiumProps) {
  const animatedScore = useAnimatedNumber(team.score, 480);
  const isNegative = animatedScore < 0;

  return (
    <div
      className={[
        'studio-podium',
        `podium-count-${teamCount}`,
        isControl ? 'has-board-control' : '',
        isNegative ? 'is-negative-score' : '',
        interactive ? 'is-clickable' : '',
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
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectControl();
              }
            }
          : undefined
      }
      title={interactive ? `Give Board Control to ${team.name}` : undefined}
      aria-label={`${team.name}: ${formatDollars(team.score)}${isControl ? ', has board control' : ''}`}
    >
      <div className="podium-led-bar" aria-hidden="true" />
      <div className="podium-sheen" aria-hidden="true" />

      {isControl && (
        <div className="podium-control-crown" role="status">
          <span className="podium-crown-star" aria-hidden="true">
            ♛
          </span>
          <span>BOARD CONTROL</span>
        </div>
      )}

      <div className="podium-score-window">
        <span
          className={`podium-score-value ${isNegative ? 'is-negative' : ''}`}
          aria-live="polite"
        >
          {formatDollars(animatedScore)}
        </span>
      </div>

      <div className="podium-nameplate">
        <span className="podium-team-name">{team.name}</span>
      </div>
    </div>
  );
}

/**
 * Full 16:9 Prime-Time TV Jeopardy Board Stage (zero scrollbars).
 * Features top studio status ribbon, 6x5 glowing sapphire/gold grid with staggered
 * cascade entrance animation, and dynamic 2/3/4-team studio lecterns.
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

      {/* TOP STUDIO HEADER RIBBON */}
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
            <span className="round-badge-spark" aria-hidden="true">
              ✦
            </span>
            <span>{isDouble ? 'DOUBLE JEOPARDY!' : 'JEOPARDY!'}</span>
            <span className="round-badge-spark" aria-hidden="true">
              ✦
            </span>
          </div>
        </div>

        <div className="board-bar-right">
          {state.noPenaltyMode && (
            <span
              className="board-family-badge"
              title="Family Friendly Mode: Standard wrong answers deduct $0"
            >
              FAMILY MODE
            </span>
          )}
          <div className="board-clues-counter" aria-label={`${cluesRemaining} clues remaining`}>
            <span className="clues-counter-num">{cluesRemaining}</span>
            <span className="clues-counter-label">/ {totalCluesInRound} LEFT</span>
          </div>

          {/* Sleek Minimal Floating Solo Utilities (Hidden in Pure TV Mode) */}
          {!isPureTv && (
            <div className="board-solo-tools" onClick={(e) => e.stopPropagation()}>
              <button
                id="board-open-host-btn"
                type="button"
                className="solo-mini-btn is-gold"
                onClick={() => handleOpenWindow('host')}
                title="Open Host Console in a new window"
              >
                HOST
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
                PACKS
              </button>
              <button
                id="board-host-key-btn"
                type="button"
                className="solo-mini-btn"
                onClick={onToggleSoloDrawer}
                title="Toggle Solo Answer Key Drawer (H)"
              >
                KEY (H)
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

      {/* CENTER 6x5 GLOWING JEOPARDY MONITOR WALL */}
      <main className="board-grid-stage">
        <div className={`board-monitor-bezel ${isDouble ? 'is-double' : ''}`}>
          <div
            className={`board-monitor-grid cols-${categories.length}`}
            role="grid"
            aria-label="Jeopardy Clue Board"
            style={{ ['--board-cols' as string]: categories.length } as React.CSSProperties}
          >
            {/* Row 0: 6 Category Header Monitors */}
            {categories.map((category, catIdx) => (
              <div
                key={`cat-${state.boardVisitKey}-${category.id}`}
                className="board-category-cell"
                role="columnheader"
                style={
                  {
                    ['--cascade-delay' as string]: `${catIdx * 40}ms`,
                  } as React.CSSProperties
                }
              >
                <div className="tile-glass-sheen" aria-hidden="true" />
                <span
                  className={`board-category-title ${getCategorySizeClass(category.title)}`}
                >
                  {category.title}
                </span>
              </div>
            ))}

            {/* Rows 1..5: 30 Dollar Value Tiles */}
            {rowIndices.map((clueIdx) =>
              categories.map((category, catIdx) => {
                const clue = category.clues[clueIdx];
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
                const cascadeMs = (catIdx + clueIdx + 1) * 34;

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
                          ['--cascade-delay' as string]: `${cascadeMs}ms`,
                        } as React.CSSProperties
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        game.openClue(catIdx, clueIdx);
                      }}
                      aria-label={`${category.title} for $${clue.value}`}
                    >
                      <div className="tile-glass-sheen" aria-hidden="true" />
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
                        ['--cascade-delay' as string]: `${cascadeMs}ms`,
                      } as React.CSSProperties
                    }
                    aria-label={`${category.title} for $${clue.value}`}
                  >
                    <div className="tile-glass-sheen" aria-hidden="true" />
                    <span className="board-tile-dollar">${clue.value}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Board Cleared Studio Banner (when all 30 clues are played and no clue is open) */}
          {cluesRemaining === 0 && !state.activeClue && (
            <div className="board-cleared-overlay" role="status">
              <div className="board-cleared-card">
                <span className="board-cleared-kicker">ROUND COMPLETE</span>
                <h2 className="board-cleared-title">BOARD CLEARED!</h2>
                <p className="board-cleared-sub">
                  {isDouble
                    ? 'GET READY FOR FINAL JEOPARDY!'
                    : 'UP NEXT: DOUBLE JEOPARDY!'}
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
                    {isDouble ? 'START FINAL JEOPARDY! →' : 'ADVANCE TO DOUBLE JEOPARDY! →'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* BOTTOM STUDIO TEAM PODIUMS (Dynamic 2, 3, or 4 Teams) */}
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
          />
        ))}
      </footer>
    </section>
  );
}
