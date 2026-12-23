import type { GameController, RoundType } from '../../types/game';

export interface ClueOverlayProps {
  game: GameController;
}

function formatDollars(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

function getClueFontSizeClass(text: string): string {
  const len = text.trim().length;
  if (len <= 62) return 'clue-len-short';
  if (len <= 105) return 'clue-len-medium';
  if (len <= 140) return 'clue-len-long';
  return 'clue-len-xl';
}

function getMaxDailyDoubleWager(teamScore: number, round: RoundType): number {
  const floor = round === 'double-jeopardy' ? 2000 : 1000;
  return Math.max(floor, teamScore);
}

/**
 * Full-screen dramatic broadcast Clue Overlay.
 * Handles:
 *  1) Daily Double explosive studio splash ('splash')
 *  2) Daily Double wagering lectern staging ('wager')
 *  3) Active full-screen Clue Card with countdown bar, team rebound chips,
 *     and animated golden Answer + Fun Fact reveal ribbon ('clue' or standard clue).
 */
export function ClueOverlay({ game }: ClueOverlayProps) {
  const { state, activeTeams, isPureTv } = game;
  const active = state.activeClue;

  if (!active) return null;

  const isDailyDouble = active.isDailyDouble;
  const ddTeam =
    activeTeams.find((t) => t.id === (active.ddTeamId ?? state.controlTeamId)) ?? activeTeams[0];

  const handleOverlayClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio();
    }
  };

  /* --------------------------------------------------------------------------
     1) DAILY DOUBLE EXPLOSIVE SPLASH
     -------------------------------------------------------------------------- */
  if (isDailyDouble && active.ddPhase === 'splash') {
    const ddPlateUrl =
      typeof document !== 'undefined' && document.baseURI
        ? new URL('./assets/images/daily-double.jpg', document.baseURI).href
        : './assets/images/daily-double.jpg';
    return (
      <div
        className="clue-overlay-backdrop dd-splash-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Daily Double"
        onClick={handleOverlayClick}
      >
        <div
          className="dd-photo-burst"
          style={{ backgroundImage: `url("${ddPlateUrl}")` }}
          aria-hidden="true"
        />
        <div className="dd-radial-burst" aria-hidden="true" />
        <div className="dd-laser-ring ring-1" aria-hidden="true" />
        <div className="dd-laser-ring ring-2" aria-hidden="true" />
        <div className="dd-laser-ring ring-3" aria-hidden="true" />

        <div className="dd-splash-content">
          <div className="dd-splash-kicker">AUDIO DAILY DOUBLE • SPECIAL CLUE</div>
          <h2 className="dd-splash-title">
            <span className="dd-word-daily">DAILY</span>
            <span className="dd-word-double">DOUBLE!</span>
          </h2>
          <div className="dd-splash-category">{active.categoryTitle}</div>

          {ddTeam && (
            <div
              className="dd-splash-team-pill"
              style={{ ['--team-color' as string]: ddTeam.color } as React.CSSProperties}
            >
              <span className="dd-team-dot" aria-hidden="true" />
              <span>{ddTeam.name} CONTROLS THE BOARD</span>
            </div>
          )}

          {!isPureTv && (
            <button
              id="dd-splash-continue-btn"
              type="button"
              className="stage-gold-btn dd-solo-cta"
              onClick={(e) => {
                e.stopPropagation();
                game.advanceDailyDoubleToWager();
              }}
            >
              SET WAGER →
            </button>
          )}
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------------------
     2) DAILY DOUBLE WAGER STAGING
     -------------------------------------------------------------------------- */
  if (isDailyDouble && active.ddPhase === 'wager') {
    const maxWager = ddTeam ? getMaxDailyDoubleWager(ddTeam.score, state.round) : 1000;
    const halfWager = Math.max(100, Math.round(maxWager / 2 / 100) * 100);
    const hasCustomWager = active.ddWager > 0;

    return (
      <div
        className="clue-overlay-backdrop dd-wager-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Daily Double Wager"
        onClick={handleOverlayClick}
      >
        <div className="dd-wager-spotlight" aria-hidden="true" />

        <div className="dd-wager-card">
          <div className="dd-wager-top-badge">◆ DAILY DOUBLE WAGER ◆</div>
          <div className="dd-wager-category">{active.categoryTitle}</div>

          {ddTeam && (
            <div
              className="dd-wager-lectern"
              style={{ ['--team-color' as string]: ddTeam.color } as React.CSSProperties}
            >
              <div className="dd-lectern-bar" aria-hidden="true" />
              <div className="dd-lectern-team">{ddTeam.name}</div>
              <div className="dd-lectern-bank">
                <span>CURRENT SCORE:</span>
                <strong className={ddTeam.score < 0 ? 'is-negative' : ''}>
                  {formatDollars(ddTeam.score)}
                </strong>
                <span className="dd-bank-sep">•</span>
                <span>MAX WAGER:</span>
                <strong className="is-gold">{formatDollars(maxWager)}</strong>
              </div>

              <div className="dd-wager-readout">
                {hasCustomWager ? (
                  <>
                    <span className="dd-readout-label">WAGER ON THE LINE</span>
                    <span className="dd-readout-amount">{formatDollars(active.ddWager)}</span>
                  </>
                ) : (
                  <span className="dd-locking-pulse">LOCKING IN WAGER...</span>
                )}
              </div>
            </div>
          )}

          {/* Solo Mode Quick Wager Controls (Hidden in Pure TV Mode) */}
          {!isPureTv && (
            <div className="dd-solo-wager-bar" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() => game.setDailyDoubleWager(Math.min(500, maxWager))}
              >
                $500
              </button>
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() => game.setDailyDoubleWager(halfWager)}
              >
                HALF ({formatDollars(halfWager)})
              </button>
              <button
                type="button"
                className="solo-mini-btn is-gold"
                onClick={() => game.setDailyDoubleWager(maxWager)}
              >
                TRUE DD ({formatDollars(maxWager)})
              </button>
              <button
                id="dd-lock-reveal-btn"
                type="button"
                className="stage-gold-btn dd-lock-btn"
                onClick={() =>
                  game.lockDailyDoubleWager(
                    active.ddWager > 0 ? active.ddWager : Math.min(500, maxWager)
                  )
                }
              >
                LOCK WAGER &amp; REVEAL CLUE →
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------------------
     3) ACTIVE FULL-SCREEN BROADCAST CLUE CARD
     -------------------------------------------------------------------------- */
  const effectiveValue = isDailyDouble ? active.ddWager : active.clue.value;
  const timerPct =
    active.timerDuration > 0
      ? Math.max(0, Math.min(100, (active.timerSecondsLeft / active.timerDuration) * 100))
      : 0;
  const isTimerWarning = active.timerActive && active.timerSecondsLeft <= 4 && active.timerSecondsLeft > 2;
  const isTimerCritical = active.timerActive && active.timerSecondsLeft <= 2 && active.timerSecondsLeft > 0;
  const isTimerExpired =
    !active.timerActive &&
    active.timerSecondsLeft === 0 &&
    !active.answerRevealed &&
    active.resolvedByTeamId === null;

  const isReboundOpen =
    !isDailyDouble &&
    active.attemptedTeamIds.length > 0 &&
    active.resolvedByTeamId === null &&
    !active.answerRevealed;

  return (
    <div
      className={`clue-overlay-backdrop clue-card-backdrop ${isDailyDouble ? 'is-daily-double' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${active.categoryTitle} for ${formatDollars(effectiveValue)}`}
      onClick={handleOverlayClick}
    >
      <div className="clue-stage-frame">
        <div className="clue-frame-sheen" aria-hidden="true" />

        {/* TOP CLUE RIBBON */}
        <header className="clue-top-ribbon">
          <div className="clue-ribbon-category">
            <span className="clue-category-label">{active.categoryTitle}</span>
            {active.clue.categoryNote && (
              <span className="clue-category-note">{active.clue.categoryNote}</span>
            )}
          </div>

          <div className={`clue-value-badge ${isDailyDouble ? 'is-dd' : ''}`}>
            {isDailyDouble
              ? `DAILY DOUBLE • WAGER ${formatDollars(active.ddWager)}`
              : formatDollars(active.clue.value)}
          </div>
        </header>

        {/* CENTER FULL-SCREEN BROADCAST CLUE BODY */}
        <div className="clue-body-stage">
          <p className={`clue-broadcast-text ${getClueFontSizeClass(active.clue.clue)}`}>
            {active.clue.clue}
          </p>

          {/* ANIMATED GOLDEN ANSWER REVEAL RIBBON */}
          {active.answerRevealed && (
            <div className="clue-answer-reveal" role="status" aria-live="polite">
              <div className="clue-answer-banner">
                <span className="clue-answer-kicker">OFFICIAL RESPONSE</span>
                <span className="clue-answer-text">{active.clue.answer}</span>
              </div>
              {active.clue.funFact && (
                <div className="clue-funfact-ticker">
                  <span className="funfact-star" aria-hidden="true">
                    ✦
                  </span>
                  <span>{active.clue.funFact}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* LIVE TEAM STATUS & REBOUND STRIP */}
        <div className="clue-teams-strip">
          {isReboundOpen && (
            <div className="clue-rebound-pill" role="status">
              ⚡ REBOUND OPEN!
            </div>
          )}

          {isDailyDouble && ddTeam ? (
            <div
              className={[
                'clue-team-chip',
                'is-dd-focus',
                active.resolvedByTeamId === ddTeam.id ? 'is-correct' : '',
                active.attemptedTeamIds.includes(ddTeam.id) &&
                active.resolvedByTeamId !== ddTeam.id
                  ? 'is-missed'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ ['--team-color' as string]: ddTeam.color } as React.CSSProperties}
            >
              <span className="clue-chip-dot" aria-hidden="true" />
              <span className="clue-chip-name">{ddTeam.name}</span>
              <span className="clue-chip-tag">
                {active.resolvedByTeamId === ddTeam.id
                  ? `✓ +${formatDollars(active.ddWager)}`
                  : active.attemptedTeamIds.includes(ddTeam.id)
                    ? `✕ -${formatDollars(active.ddWager)}`
                    : `PLAYING FOR ${formatDollars(active.ddWager)}`}
              </span>
            </div>
          ) : (
            <div className="clue-team-chips-row">
              {activeTeams.map((team) => {
                const isWinner = active.resolvedByTeamId === team.id;
                const hasMissed = active.attemptedTeamIds.includes(team.id) && !isWinner;
                return (
                  <div
                    key={team.id}
                    className={[
                      'clue-team-chip',
                      isWinner ? 'is-correct' : '',
                      hasMissed ? 'is-missed' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
                  >
                    <span className="clue-chip-dot" aria-hidden="true" />
                    <span className="clue-chip-name">{team.name}</span>
                    {isWinner && (
                      <span className="clue-chip-status is-correct">
                        ✓ +{formatDollars(effectiveValue)}
                      </span>
                    )}
                    {hasMissed && (
                      <span className="clue-chip-status is-missed" aria-label="Already missed">
                        ✕
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SOLO MODE QUICK JUDGE & CONTROL BAR (Hidden in Pure TV Mode) */}
        {!isPureTv && (
          <div className="clue-solo-dock" onClick={(e) => e.stopPropagation()}>
            <div className="clue-solo-judges">
              {(isDailyDouble && ddTeam ? [ddTeam] : activeTeams).map((team) => {
                const alreadyTried = active.attemptedTeamIds.includes(team.id);
                const disabled = active.resolvedByTeamId !== null;
                return (
                  <div key={team.id} className="clue-solo-team-actions">
                    <span className="solo-judge-name">{team.name}</span>
                    <button
                      type="button"
                      className="solo-judge-btn is-correct"
                      disabled={disabled || alreadyTried}
                      onClick={() => game.judgeClueCorrect(team.id)}
                      title={`Mark ${team.name} Correct (Key ${team.id})`}
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      className="solo-judge-btn is-wrong"
                      disabled={disabled || alreadyTried}
                      onClick={() => game.judgeClueWrong(team.id)}
                      title={`Mark ${team.name} Wrong (Shift+${team.id})`}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="clue-solo-flow">
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() =>
                  active.timerActive ? game.stopClueTimer() : game.startClueTimer()
                }
              >
                {active.timerActive ? 'PAUSE TIMER (T)' : 'TIMER (T)'}
              </button>
              {!active.answerRevealed && (
                <button
                  type="button"
                  className="solo-mini-btn is-gold"
                  onClick={() => game.revealClueAnswer()}
                >
                  REVEAL ANSWER (SPACE)
                </button>
              )}
              <button
                type="button"
                className="solo-mini-btn"
                onClick={() => game.closeClue(true)}
              >
                BACK TO BOARD (ESC)
              </button>
            </div>
          </div>
        )}

        {/* BOTTOM GLOWING COUNTDOWN TIMER STRIP */}
        <div
          className={[
            'clue-timer-dock',
            active.timerActive ? 'is-running' : '',
            isTimerWarning ? 'is-warning' : '',
            isTimerCritical ? 'is-critical' : '',
            isTimerExpired ? 'is-expired' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-live="off"
        >
          <div className="clue-timer-track">
            <div
              className="clue-timer-fill"
              style={{ width: `${active.timerActive || isTimerExpired ? timerPct : 100}%` }}
            />
          </div>
          {active.timerActive && (
            <span className="clue-timer-readout">
              0:{String(Math.ceil(active.timerSecondsLeft)).padStart(2, '0')}
            </span>
          )}
          {isTimerExpired && <span className="clue-timer-expired-tag">TIME&apos;S UP!</span>}
        </div>
      </div>
    </div>
  );
}
