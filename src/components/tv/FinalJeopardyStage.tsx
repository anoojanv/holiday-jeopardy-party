import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import type {
  FinalJeopardyJudgment,
  GameController,
  TeamState,
} from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface FinalJeopardyStageProps {
  game: GameController;
}

const THINK_SEGMENTS = Array.from({ length: 30 }, (_, i) => i);

function formatDollars(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

function getFinalClueSizeClass(text: string): string {
  const len = text.trim().length;
  if (len <= 70) return 'fj-clue-short';
  if (len <= 120) return 'fj-clue-medium';
  return 'fj-clue-long';
}

interface FinalStandingPodiumProps {
  team: TeamState;
  compact?: boolean;
}

function FinalStandingPodium({ team, compact = false }: FinalStandingPodiumProps) {
  const animatedScore = useAnimatedNumber(team.score, 520);
  const isNegative = animatedScore < 0;

  return (
    <div
      className={`fj-standing-podium ${compact ? 'is-compact' : ''}`}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
    >
      <div className="fj-podium-led" aria-hidden="true" />
      <span className="fj-podium-name">{team.name}</span>
      <span className={`fj-podium-score ${isNegative ? 'is-negative' : ''}`}>
        {formatDollars(animatedScore)}
      </span>
    </div>
  );
}

interface FinalWagerPodiumProps {
  team: TeamState;
  isLocked: boolean;
  noPenaltyMode: boolean;
}

function FinalWagerPodium({ team, isLocked, noPenaltyMode }: FinalWagerPodiumProps) {
  const animatedScore = useAnimatedNumber(team.score, 480);
  const isNegative = animatedScore < 0;
  const getsSpiritStake = noPenaltyMode && team.score <= 0;

  return (
    <div
      className={`fj-wager-podium ${isLocked ? 'is-locked' : 'is-wagering'}`}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
    >
      <div className="fj-podium-led" aria-hidden="true" />
      <div className="podium-sheen" aria-hidden="true" />
      <div className="fj-wager-team-name">{team.name}</div>
      <div className={`fj-wager-score ${isNegative ? 'is-negative' : ''}`}>
        {formatDollars(animatedScore)}
      </div>
      {getsSpiritStake && (
        <div className="fj-spirit-stake-note">$500 HOLIDAY SPIRIT STAKE</div>
      )}
      <div
        className={`fj-wager-status-pill ${isLocked ? 'is-locked' : 'is-wagering'}`}
        role="status"
      >
        {isLocked ? 'WAGER LOCKED ✓' : 'WAGERING...'}
      </div>
    </div>
  );
}

interface FinalRevealLecternProps {
  team: TeamState;
  responseText: string;
  wager: number;
  verdict: FinalJeopardyJudgment;
  isRevealed: boolean;
  isSpotlighted: boolean;
}

function FinalRevealLectern({
  team,
  responseText,
  wager,
  verdict,
  isRevealed,
  isSpotlighted,
}: FinalRevealLecternProps) {
  const animatedScore = useAnimatedNumber(team.score, 760);
  const isNegative = animatedScore < 0;
  const safeWager = Math.max(0, Math.round(wager || 0));

  return (
    <div
      className={[
        'fj-reveal-lectern',
        isSpotlighted ? 'is-spotlighted' : '',
        isRevealed ? 'is-revealed' : 'is-sealed',
        isRevealed && verdict === 'correct' ? 'verdict-correct' : '',
        isRevealed && verdict === 'wrong' ? 'verdict-wrong' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
    >
      {isSpotlighted && <div className="fj-spotlight-halo" aria-hidden="true" />}
      <div className="fj-podium-led" aria-hidden="true" />
      <div className="podium-sheen" aria-hidden="true" />

      <div className="fj-reveal-team-name">{team.name}</div>

      {/* Classic Jeopardy Handwritten-Style Blue Monitor Response Card */}
      <div className="fj-response-screen">
        {isRevealed ? (
          <p className="fj-handwritten-answer">
            {responseText.trim() ? responseText : '— NO RESPONSE —'}
          </p>
        ) : (
          <div className="fj-sealed-placeholder">
            <span className="fj-sealed-star" aria-hidden="true">
              ✦
            </span>
            <span>{isSpotlighted ? 'UP NEXT...' : 'SEALED RESPONSE'}</span>
          </div>
        )}
      </div>

      {/* Dramatic Wager + Verdict Flip Strip */}
      <div className="fj-verdict-slot">
        {isRevealed && verdict === 'correct' ? (
          <div className="fj-verdict-badge is-correct" role="status">
            ✓ +{formatDollars(safeWager)}
          </div>
        ) : isRevealed && verdict === 'wrong' ? (
          <div className="fj-verdict-badge is-wrong" role="status">
            ✕ -{formatDollars(safeWager)}
          </div>
        ) : isRevealed ? (
          <div className="fj-verdict-badge is-pending">WAGER: {formatDollars(safeWager)}</div>
        ) : (
          <div className="fj-verdict-badge is-hidden">WAGER SEALED</div>
        )}
      </div>

      {/* Animated Rolling Total Score */}
      <div className="fj-reveal-score-box">
        <span
          className={`fj-reveal-score-num ${isNegative ? 'is-negative' : ''}`}
          aria-live="polite"
        >
          {formatDollars(animatedScore)}
        </span>
      </div>
    </div>
  );
}

/**
 * Broadcast-grade 4-stage Final Jeopardy! Spectacle:
 *   1. 'category' — Giant glowing Final Jeopardy Category Reveal + standings
 *   2. 'wagers'   — Team Podiums showing WAGERING... vs WAGER LOCKED ✓ (never leaks amounts!)
 *   3. 'clue'     — Full-screen Final Clue + 30-second segmented Think! Countdown bar
 *   4. 'reveal' / 'complete' — Sequential team spotlighting, handwritten answer card,
 *      dramatic ✓ +$WAGER / ✕ -$WAGER flip, and animated rolling score update!
 */
export function FinalJeopardyStage({ game }: FinalJeopardyStageProps) {
  const { state, currentPack, activeTeams, isPureTv } = game;
  const fj = state.finalJeopardy;
  const clueData = currentPack.finalJeopardy;

  const handleStageClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio();
    }
  };

  const phaseLabel =
    fj.phase === 'category'
      ? 'CATEGORY REVEAL'
      : fj.phase === 'wagers'
        ? 'LOCK IN YOUR WAGERS'
        : fj.phase === 'clue'
          ? '30 SECONDS — THINK!'
          : fj.phase === 'reveal'
            ? 'THE BIG REVEAL'
            : 'FINAL RESULTS LOCKED';

  const duration = fj.timerDuration > 0 ? fj.timerDuration : 30;
  const litCount = Math.ceil((Math.max(0, fj.timerSecondsLeft) / duration) * THINK_SEGMENTS.length);
  const isThinkWarn = fj.timerActive && fj.timerSecondsLeft <= 10 && fj.timerSecondsLeft > 5;
  const isThinkCrit = fj.timerActive && fj.timerSecondsLeft <= 5 && fj.timerSecondsLeft > 0;
  const isThinkDone = !fj.timerActive && fj.timerSecondsLeft === 0;

  const showOfficialAnswer =
    fj.phase === 'complete' || (fj.phase === 'reveal' && fj.revealedTeams.length > 0);

  return (
    <section
      className={`stage-screen stage-enter fj-stage phase-${fj.phase} ${
        isPureTv ? 'is-pure-tv' : 'is-solo'
      }`}
      aria-label={`Final Jeopardy — ${phaseLabel}`}
      onClick={handleStageClick}
    >
      <StageBackdrop
        snowEnabled={state.snowEnabled}
        variant="final"
        accentColor={currentPack.themeAccent}
      />

      {isPureTv && !game.localAudioUnlocked && state.audioTarget === 'tv' && (
        <div className="tv-audio-unlock-pill" role="status">
          Click anywhere to enable TV audio
        </div>
      )}

      {/* TOP FINAL JEOPARDY MARQUEE HEADER */}
      <header className="fj-top-header">
        <div className="fj-header-left">
          <span className="fj-pack-pill">{currentPack.badge}</span>
          <span className="fj-pack-title">{currentPack.title}</span>
        </div>

        <div className="fj-header-crest">
          <span className="fj-crest-star" aria-hidden="true">
            ♛
          </span>
          <span>FINAL JEOPARDY!</span>
          <span className="fj-crest-star" aria-hidden="true">
            ♛
          </span>
        </div>

        <div className="fj-header-right">
          <span className="fj-phase-pill">{phaseLabel}</span>
        </div>
      </header>

      {/* MAIN PHASE BODY */}
      <main className="fj-main-arena">
        {/* PHASE 1: CATEGORY REVEAL */}
        {fj.phase === 'category' && (
          <div className="fj-category-stage">
            <div className="fj-category-card">
              <div className="tile-glass-sheen" aria-hidden="true" />
              <span className="fj-card-kicker">TONIGHT&apos;S FINAL JEOPARDY! CATEGORY</span>
              <h1 className="fj-category-headline">{clueData.category}</h1>
              <div className="fj-card-accent-rule" aria-hidden="true" />
              <span className="fj-card-sub">
                DECIDE HOW MUCH YOU&apos;RE WILLING TO RISK!
              </span>
            </div>

            <div className={`fj-standings-row count-${activeTeams.length}`}>
              {activeTeams.map((team) => (
                <FinalStandingPodium key={team.id} team={team} />
              ))}
            </div>
          </div>
        )}

        {/* PHASE 2: WAGERS LOCK-IN (NEVER LEAK AMOUNTS ON TV!) */}
        {fj.phase === 'wagers' && (
          <div className="fj-wagers-stage">
            <div className="fj-mini-category-ribbon">
              <span className="fj-mini-cat-kicker">CATEGORY:</span>
              <span className="fj-mini-cat-title">{clueData.category}</span>
            </div>

            <div className={`fj-wagers-grid count-${activeTeams.length}`}>
              {activeTeams.map((team) => (
                <FinalWagerPodium
                  key={team.id}
                  team={team}
                  isLocked={Boolean(fj.wagerLocked[team.id])}
                  noPenaltyMode={state.noPenaltyMode}
                />
              ))}
            </div>
          </div>
        )}

        {/* PHASE 3: FULL-SCREEN CLUE + 30s SEGMENTED THINK! COUNTDOWN */}
        {fj.phase === 'clue' && (
          <div className="fj-clue-stage">
            <div className="fj-mini-category-ribbon">
              <span className="fj-mini-cat-kicker">FINAL JEOPARDY! CATEGORY:</span>
              <span className="fj-mini-cat-title">{clueData.category}</span>
            </div>

            <div className="fj-clue-card">
              <div className="tile-glass-sheen" aria-hidden="true" />
              <p className={`fj-clue-text ${getFinalClueSizeClass(clueData.clue)}`}>
                {clueData.clue}
              </p>
            </div>

            {/* Dramatic 30-Second Segmented Think! Countdown Bar */}
            <div
              className={[
                'fj-think-bar-wrap',
                fj.timerActive ? 'is-running' : '',
                isThinkWarn ? 'is-warning' : '',
                isThinkCrit ? 'is-critical' : '',
                isThinkDone ? 'is-done' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="fj-think-segments" aria-hidden="true">
                {THINK_SEGMENTS.map((idx) => (
                  <span
                    key={idx}
                    className={`fj-think-seg ${idx < litCount ? 'is-lit' : 'is-dim'}`}
                  />
                ))}
              </div>
              <div className="fj-think-meta">
                <span className="fj-think-label">
                  {isThinkDone
                    ? "PENS DOWN — TIME'S UP!"
                    : fj.timerActive
                      ? 'THINK! MUSIC IN PROGRESS — WRITE DOWN YOUR RESPONSE'
                      : 'READY FOR 30-SECOND THINK! COUNTDOWN'}
                </span>
                <span className="fj-think-clock" aria-live="off">
                  0:{String(Math.ceil(Math.max(0, fj.timerSecondsLeft))).padStart(2, '0')}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 4 & 5: SEQUENTIAL TEAM REVEAL / COMPLETE */}
        {(fj.phase === 'reveal' || fj.phase === 'complete') && (
          <div className="fj-reveal-stage">
            {/* Top Category + Official Answer Ribbon */}
            <div className="fj-reveal-answer-bar">
              <div className="fj-reveal-cat-block">
                <span className="fj-reveal-cat-kicker">{clueData.category}</span>
                {showOfficialAnswer ? (
                  <span className="fj-reveal-official-ans">{clueData.answer}</span>
                ) : (
                  <span className="fj-reveal-pending-ans">
                    AWAITING CONTESTANT REVEALS...
                  </span>
                )}
              </div>
              {showOfficialAnswer && clueData.funFact && (
                <div className="fj-reveal-funfact">✦ {clueData.funFact}</div>
              )}
            </div>

            {/* Dynamic 2-4 Team Reveal Lecterns */}
            <div className={`fj-reveal-grid count-${activeTeams.length}`}>
              {activeTeams.map((team) => {
                const isRevealed = fj.revealedTeams.includes(team.id);
                const isSpotlighted = fj.activeRevealTeamId === team.id;
                return (
                  <FinalRevealLectern
                    key={team.id}
                    team={team}
                    responseText={fj.responses[team.id] ?? ''}
                    wager={fj.wagers[team.id] ?? 0}
                    verdict={fj.judged[team.id] ?? null}
                    isRevealed={isRevealed}
                    isSpotlighted={isSpotlighted}
                  />
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* SOLO MODE PHASE CONTROLS (Hidden in Pure TV Mode) */}
      {!isPureTv && (
        <footer className="fj-solo-footer" onClick={(e) => e.stopPropagation()}>
          {fj.phase === 'category' && (
            <button
              type="button"
              className="stage-gold-btn fj-solo-btn"
              onClick={() => game.setFinalJeopardyPhase('wagers')}
            >
              COLLECT WAGERS →
            </button>
          )}
          {fj.phase === 'wagers' && (
            <>
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() => game.lockAllFinalWagers()}
              >
                LOCK ALL WAGERS
              </button>
              <button
                type="button"
                className="stage-gold-btn fj-solo-btn"
                onClick={() => game.setFinalJeopardyPhase('clue')}
              >
                REVEAL FINAL CLUE →
              </button>
            </>
          )}
          {fj.phase === 'clue' && (
            <>
              <button
                type="button"
                className="solo-mini-btn is-gold"
                onClick={() =>
                  fj.timerActive ? game.stopFinalTimer() : game.startFinalTimer(30)
                }
              >
                {fj.timerActive ? 'PAUSE THINK! TIMER' : '🎵 START 30s THINK!'}
              </button>
              <button
                type="button"
                className="stage-gold-btn fj-solo-btn"
                onClick={() => game.setFinalJeopardyPhase('reveal')}
              >
                BEGIN REVEALS →
              </button>
            </>
          )}
          {fj.phase === 'reveal' && (
            <>
              <button
                type="button"
                className="stage-gold-btn fj-solo-btn"
                onClick={() => game.revealNextFinalTeam()}
              >
                REVEAL NEXT TEAM (SPACE) →
              </button>
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() => game.goToFinale()}
              >
                GRAND FINALE →
              </button>
            </>
          )}
          {fj.phase === 'complete' && (
            <button
              type="button"
              className="stage-gold-btn fj-solo-btn"
              onClick={() => game.goToFinale()}
            >
              PROCEED TO GRAND FINALE →
            </button>
          )}
        </footer>
      )}
    </section>
  );
}
