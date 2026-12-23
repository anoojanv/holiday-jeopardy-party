import { type CSSProperties } from 'react';
import { clueKey } from '../../hooks/useGameSync';
import type { GameController, TeamId } from '../../types/game';

export interface SoloAnswerDrawerProps {
  open: boolean;
  game: GameController;
  onClose: () => void;
}

const DRAWER_TEAM_SWATCHES = [
  '#f43f5e',
  '#10b981',
  '#38bdf8',
  '#f59e0b',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
];

const DRAWER_COL_ACCENTS = [
  '#fb7185',
  '#a78bfa',
  '#38bdf8',
  '#fbbf24',
  '#34d399',
  '#818cf8',
];

function formatMoney(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export function SoloAnswerDrawer({ open, game, onClose }: SoloAnswerDrawerProps) {
  if (!open) return null;

  const { state, currentPack, currentBoard, activeTeams } = game;
  const activeClue = state.activeClue;

  const cycleTeamColor = (teamId: TeamId, currentColor: string) => {
    const idx = DRAWER_TEAM_SWATCHES.findIndex(
      (c) => c.toLowerCase() === currentColor.toLowerCase()
    );
    const nextColor =
      idx === -1
        ? DRAWER_TEAM_SWATCHES[teamId % DRAWER_TEAM_SWATCHES.length]
        : DRAWER_TEAM_SWATCHES[(idx + 1) % DRAWER_TEAM_SWATCHES.length];
    game.setTeamColor(teamId, nextColor);
  };

  // Locate Daily Doubles in the active board
  const dailyDoubles: Array<{
    key: string;
    categoryIndex: number;
    clueIndex: number;
    categoryTitle: string;
    value: number;
    used: boolean;
    answer: string;
  }> = [];

  currentBoard.categories.forEach((cat, catIdx) => {
    cat.clues.forEach((clue, clueIdx) => {
      if (clue.isDailyDouble) {
        const key = clueKey(state.round, catIdx, clueIdx);
        dailyDoubles.push({
          key,
          categoryIndex: catIdx,
          clueIndex: clueIdx,
          categoryTitle: cat.title,
          value: clue.value,
          used: state.usedClueKeys.includes(key),
          answer: clue.answer,
        });
      }
    });
  });

  const activeValue = activeClue
    ? activeClue.isDailyDouble
      ? activeClue.ddWager
      : activeClue.clue.value
    : 0;
  const wrongDeltaText = activeClue
    ? state.noPenaltyMode && !activeClue.isDailyDouble
      ? '$0'
      : `-${formatMoney(activeValue)}`
    : '$0';

  return (
    <aside className="solo-answer-drawer" aria-label="Solo Host Answer Peek Drawer">
      <div className="drawer-header">
        <div>
          <span className="drawer-warning-pill">HOST PEEK • VISIBLE ON THIS SCREEN</span>
          <h2 className="drawer-title">
            {state.screen === 'final-jeopardy'
              ? 'Final Jeopardy! Key'
              : activeClue
                ? `${activeClue.categoryTitle} • ${formatMoney(activeClue.clue.value)}`
                : state.round === 'double-jeopardy'
                  ? 'Double Jeopardy! Radar'
                  : 'Jeopardy! Round Radar'}
          </h2>
        </div>
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Close Host Peek Drawer"
        >
          ✕
        </button>
      </div>

      {/* QUICK RENAME TEAMS (Single-screen host convenience) */}
      <div className="drawer-section drawer-rename-section">
        <div className="drawer-rename-head">
          <span className="hc-mini-label">QUICK RENAME TEAMS</span>
          <span className="drawer-rename-hint">Syncs live</span>
        </div>
        <div className="drawer-rename-grid">
          {activeTeams.map((team) => (
            <div
              key={team.id}
              className="drawer-rename-pill"
              style={{ '--team-accent': team.color } as CSSProperties}
            >
              <button
                type="button"
                className="drawer-color-dot"
                style={{ backgroundColor: team.color }}
                onClick={(e) => {
                  e.stopPropagation();
                  cycleTeamColor(team.id, team.color);
                }}
                title={`Change Team ${team.id} color`}
                aria-label={`Change Team ${team.id} color`}
              />
              <input
                type="text"
                className="drawer-team-name-input"
                value={team.name}
                onChange={(e) => game.setTeamName(team.id, e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.currentTarget.blur();
                  }
                }}
                maxLength={24}
                placeholder={`Team ${team.id}`}
                aria-label={`Edit Team ${team.id} name`}
              />
              <span className="drawer-edit-pencil" aria-hidden="true">
                ✏️
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ACTIVE CLUE PEEK */}
      {state.screen === 'board' && activeClue && (
        <div className="drawer-section">
          <div className="drawer-badge-row">
            {activeClue.isDailyDouble && (
              <span className="hc-dd-badge">
                💎 DAILY DOUBLE ({activeClue.ddPhase.toUpperCase()})
              </span>
            )}
            <span className="hc-round-pill">
              {activeClue.isDailyDouble
                ? `Wager: ${formatMoney(activeClue.ddWager)}`
                : formatMoney(activeClue.clue.value)}
            </span>
          </div>

          <p className="drawer-clue-text">{activeClue.clue.clue}</p>

          <div className="drawer-answer-box">
            <span className="drawer-answer-eyebrow">CORRECT RESPONSE</span>
            <strong className="drawer-answer-value">{activeClue.clue.answer}</strong>
            {activeClue.clue.funFact && (
              <p className="drawer-fun-fact">💡 {activeClue.clue.funFact}</p>
            )}
          </div>

          {activeClue.ddPhase === 'clue' && (
            <div className="drawer-quick-judge">
              <span className="hc-mini-label">QUICK JUDGE TEAMS</span>
              <div className="drawer-judge-list">
                {activeTeams.map((team) => {
                  const tried = activeClue.attemptedTeamIds.includes(team.id);
                  const won = activeClue.resolvedByTeamId === team.id;
                  const disabledWrong = tried || activeClue.resolvedByTeamId !== null;
                  const disabledRight = activeClue.resolvedByTeamId !== null;
                  return (
                    <div key={team.id} className={`drawer-judge-row ${won ? 'is-winner' : ''}`}>
                      <span className="drawer-judge-team">
                        <span
                          className="hc-team-swatch"
                          style={{ backgroundColor: team.color }}
                        />
                        {team.name}
                      </span>
                      <div className="drawer-judge-btns">
                        <button
                          type="button"
                          className="hc-btn hc-btn-correct hc-btn-xs"
                          disabled={disabledRight}
                          onClick={() => game.judgeClueCorrect(team.id)}
                        >
                          ✓ +{formatMoney(activeValue)}
                        </button>
                        <button
                          type="button"
                          className="hc-btn hc-btn-wrong hc-btn-xs"
                          disabled={disabledWrong}
                          onClick={() => game.judgeClueWrong(team.id)}
                        >
                          ✗ {wrongDeltaText}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="drawer-actions">
            <button
              type="button"
              className="modal-btn modal-btn-gold modal-btn-sm"
              onClick={game.revealClueAnswer}
              disabled={activeClue.answerRevealed}
            >
              {activeClue.answerRevealed ? '✓ Shown on TV' : '👁 Reveal on TV'}
            </button>
            <button
              type="button"
              className="modal-btn modal-btn-ghost modal-btn-sm"
              onClick={() => game.closeClue(true)}
            >
              ↩ Back to Board
            </button>
          </div>
        </div>
      )}

      {/* FINAL JEOPARDY PEEK */}
      {state.screen === 'final-jeopardy' && (
        <div className="drawer-section">
          <div className="drawer-badge-row">
            <span className="hc-dd-badge">🏆 FINAL JEOPARDY</span>
            <span className="hc-round-pill">{currentPack.finalJeopardy.category}</span>
          </div>
          <p className="drawer-clue-text">{currentPack.finalJeopardy.clue}</p>
          <div className="drawer-answer-box">
            <span className="drawer-answer-eyebrow">CORRECT RESPONSE</span>
            <strong className="drawer-answer-value">{currentPack.finalJeopardy.answer}</strong>
            {currentPack.finalJeopardy.funFact && (
              <p className="drawer-fun-fact">💡 {currentPack.finalJeopardy.funFact}</p>
            )}
          </div>
        </div>
      )}

      {/* DAILY DOUBLE RADAR (Always helpful on board) */}
      <div className="drawer-section">
        <span className="hc-mini-label">
          💎 DAILY DOUBLE RADAR ({state.round === 'double-jeopardy' ? 'DOUBLE JEOPARDY' : 'JEOPARDY'})
        </span>
        {dailyDoubles.length === 0 ? (
          <p className="drawer-empty-note">No Daily Doubles marked in this round.</p>
        ) : (
          <div className="drawer-dd-list">
            {dailyDoubles.map((dd) => (
              <div key={dd.key} className={`drawer-dd-item ${dd.used ? 'is-used' : ''}`}>
                <div className="drawer-dd-main">
                  <strong>
                    {dd.categoryTitle} • {formatMoney(dd.value)}
                  </strong>
                  <span>{dd.used ? 'Played ✓' : `Ans: ${dd.answer}`}</span>
                </div>
                {!dd.used && state.screen === 'board' && !activeClue && (
                  <button
                    type="button"
                    className="hc-btn hc-btn-subtle hc-btn-xs"
                    onClick={() => game.openClue(dd.categoryIndex, dd.clueIndex)}
                  >
                    Open
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* BOARD REMAINING CLUES QUICK PEEK */}
      {state.screen === 'board' && !activeClue && (
        <div className="drawer-section drawer-clues-scroll">
          <span className="hc-mini-label">REMAINING CLUE ANSWERS ({game.cluesRemaining} LEFT)</span>
          <div className="drawer-cat-accordion">
            {currentBoard.categories.map((cat, catIdx) => {
              const remainingInCat = cat.clues
                .map((clue, clueIdx) => ({
                  clue,
                  clueIdx,
                  used: state.usedClueKeys.includes(clueKey(state.round, catIdx, clueIdx)),
                }))
                .filter((item) => !item.used);

              if (remainingInCat.length === 0) return null;

              return (
                <div
                  key={cat.id}
                  className="drawer-cat-block"
                  style={
                    {
                      '--col-accent': DRAWER_COL_ACCENTS[catIdx % DRAWER_COL_ACCENTS.length],
                    } as CSSProperties
                  }
                >
                  <div className="drawer-cat-name">{cat.title}</div>
                  {remainingInCat.map(({ clue, clueIdx }) => (
                    <button
                      key={clue.id}
                      type="button"
                      className="drawer-clue-mini-row"
                      onClick={() => game.openClue(catIdx, clueIdx)}
                    >
                      <span className="drawer-clue-mini-val">
                        {formatMoney(clue.value)}
                        {clue.isDailyDouble ? ' 💎' : ''}
                      </span>
                      <span className="drawer-clue-mini-ans">{clue.answer}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="drawer-tip">
        Casting to a TV? Open <strong>Host Console</strong> (<code>?view=host</code>) on your
        laptop so answers and Daily Doubles stay completely hidden from the living-room screen!
      </p>
    </aside>
  );
}
