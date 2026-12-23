import { useState, type CSSProperties } from 'react';
import type { GameController, GamePack } from '../../types/game';

export interface PackPickerModalProps {
  open: boolean;
  game: GameController;
  onClose: () => void;
  onOpenCustomPack: () => void;
}

function countPackStats(pack: GamePack) {
  const jClues = pack.jeopardyRound.categories.reduce((sum, c) => sum + c.clues.length, 0);
  const djClues = pack.doubleJeopardyRound.categories.reduce((sum, c) => sum + c.clues.length, 0);
  const jDD = pack.jeopardyRound.categories.reduce(
    (sum, c) => sum + c.clues.filter((q) => q.isDailyDouble).length,
    0
  );
  const djDD = pack.doubleJeopardyRound.categories.reduce(
    (sum, c) => sum + c.clues.filter((q) => q.isDailyDouble).length,
    0
  );
  return {
    totalClues: jClues + djClues + 1,
    totalDailyDoubles: jDD + djDD,
  };
}

export function PackPickerModal({
  open,
  game,
  onClose,
  onOpenCustomPack,
}: PackPickerModalProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!open) return null;

  const { state, allPacks } = game;

  const handleLoadFresh = (packId: string) => {
    game.selectPack(packId, true);
    onClose();
  };

  const handleSwitchKeepScores = (packId: string) => {
    game.selectPack(packId, false);
    onClose();
  };

  const handleDelete = (packId: string) => {
    if (confirmDeleteId === packId) {
      game.deleteCustomPack(packId);
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(packId);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pack-picker-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card modal-card-xl">
        <div className="modal-header">
          <div>
            <h2 id="pack-picker-modal-title" className="modal-title">
              🎄 Choose Holiday Jeopardy! Game Pack
            </h2>
            <p className="modal-subtitle">
              {allPacks.length} packs available — each packed with 2 full 6×5 boards, Daily Doubles,
              and a Final Jeopardy! showdown.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close pack picker"
          >
            ✕
          </button>
        </div>

        <div className="pack-gallery">
          {allPacks.map((pack) => {
            const isActive = pack.id === state.packId;
            const stats = countPackStats(pack);

            return (
              <article
                key={pack.id}
                className={`pack-card ${isActive ? 'is-active' : ''}`}
                style={{ '--pack-accent': pack.themeAccent } as CSSProperties}
              >
                <div className="pack-card-accent-bar" />
                <div className="pack-card-top">
                  <div className="pack-card-badges">
                    <span className="pack-badge">{pack.badge}</span>
                    {pack.isCustom && <span className="hc-tag-custom">CUSTOM PACK</span>}
                    {isActive && <span className="pack-active-pill">ACTIVE ✓</span>}
                  </div>
                  {pack.isCustom && (
                    <button
                      type="button"
                      className={`hc-btn hc-btn-xs ${
                        confirmDeleteId === pack.id ? 'hc-btn-danger' : 'hc-btn-ghost'
                      }`}
                      onClick={() => handleDelete(pack.id)}
                      title="Delete this custom pack"
                    >
                      {confirmDeleteId === pack.id ? 'Confirm Delete?' : '🗑 Delete'}
                    </button>
                  )}
                </div>

                <h3 className="pack-card-title">{pack.title}</h3>
                <p className="pack-card-subtitle">{pack.subtitle}</p>

                <div className="pack-card-stats">
                  <span>📋 {stats.totalClues} clues</span>
                  <span>💎 {stats.totalDailyDoubles} Daily Doubles</span>
                  <span>🏆 Final: {pack.finalJeopardy.category}</span>
                </div>

                <div className="pack-categories-preview">
                  <div className="pack-cat-group">
                    <span className="pack-cat-label">ROUND 1 • JEOPARDY!</span>
                    <div className="pack-cat-pills">
                      {pack.jeopardyRound.categories.map((cat, idx) => (
                        <span
                          key={cat.id}
                          className="pack-cat-pill"
                          style={
                            {
                              '--col-accent': ['#fb7185', '#a78bfa', '#38bdf8', '#fbbf24', '#34d399', '#818cf8'][
                                idx % 6
                              ],
                            } as CSSProperties
                          }
                        >
                          {cat.title}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pack-cat-group">
                    <span className="pack-cat-label">ROUND 2 • DOUBLE JEOPARDY!</span>
                    <div className="pack-cat-pills">
                      {pack.doubleJeopardyRound.categories.map((cat, idx) => (
                        <span
                          key={cat.id}
                          className="pack-cat-pill"
                          style={
                            {
                              '--col-accent': ['#fb7185', '#a78bfa', '#38bdf8', '#fbbf24', '#34d399', '#818cf8'][
                                idx % 6
                              ],
                            } as CSSProperties
                          }
                        >
                          {cat.title}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pack-card-actions">
                  <button
                    type="button"
                    className="modal-btn modal-btn-gold modal-btn-sm"
                    onClick={() => handleLoadFresh(pack.id)}
                  >
                    🚀 Load Pack (Starts Fresh)
                  </button>
                  <button
                    type="button"
                    className="modal-btn modal-btn-ghost modal-btn-sm"
                    onClick={() => handleSwitchKeepScores(pack.id)}
                    title="Load this pack's boards while keeping current team names & scores"
                  >
                    🔄 Switch Pack (Keep Scores)
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="modal-footer pack-modal-footer">
          <button
            type="button"
            className="modal-btn modal-btn-primary"
            onClick={() => {
              onClose();
              onOpenCustomPack();
            }}
          >
            ✨ Create Custom Family Pack / Category
          </button>
          <button type="button" className="modal-btn modal-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
