import { useEffect, useState } from 'react';
import type {
  CategoryColumn,
  ClueItem,
  CustomPackInput,
  GameController,
  GamePack,
  RoundType,
} from '../../types/game';

export interface CustomPackModalProps {
  open: boolean;
  game: GameController;
  onClose: () => void;
}

type BuilderTab = 'quick' | 'full';
type FullEditorSection = 'jeopardy' | 'double-jeopardy' | 'final';

const ACCENT_PRESETS = [
  { label: 'Champagne Amber', value: '#f59e0b' },
  { label: 'Studio Rose', value: '#f43f5e' },
  { label: 'Emerald Mint', value: '#10b981' },
  { label: 'Glacier Cyan', value: '#38bdf8' },
  { label: 'Electric Violet', value: '#a855f7' },
];

const JEOPARDY_VALUES = [200, 400, 600, 800, 1000];
const DOUBLE_VALUES = [400, 800, 1200, 1600, 2000];

const SAMPLE_FAMILY_CATEGORY = {
  title: 'OUR CHRISTMAS TRADITIONS',
  subtitle: 'Inside jokes & family legends',
  clues: [
    {
      clue: 'The exact time our family claims Christmas dinner will be served, even though it is always 45 minutes later.',
      answer: 'What is 6:00 PM?',
      funFact: 'Someone is always still mashing the potatoes at 6:20!',
    },
    {
      clue: 'This family member is legendary for finishing wrapping presents at 1:00 AM on Christmas Eve.',
      answer: 'Who is Dad? (Customize with your family name!)',
      funFact: 'Bonus points if they ran out of tape and used duct tape.',
    },
    {
      clue: 'The classic holiday dish on our table that mysteriously disappears before anyone gets seconds.',
      answer: 'What are Grandma’s cinnamon rolls?',
      funFact: 'Always guard the corner piece.',
    },
    {
      clue: 'The holiday movie someone in this room insists on rewatching every single December without fail.',
      answer: 'What is Elf (or Home Alone)?',
      funFact: 'Quotes from this movie count as a second language in our house.',
    },
    {
      clue: 'The most fiercely traded gift in our family White Elephant / Secret Santa history.',
      answer: 'What is the heated blanket?',
      funFact: 'Still talked about at every holiday gathering since!',
    },
  ],
};

function clonePackToInput(pack: GamePack, titleSuffix = ' (Custom)'): CustomPackInput {
  return {
    title: `${pack.title}${titleSuffix}`,
    subtitle: pack.subtitle,
    badge: 'CUSTOM EDITION',
    themeAccent: pack.themeAccent || '#f59e0b',
    jeopardyRound: {
      categories: pack.jeopardyRound.categories.map((cat) => ({
        ...cat,
        clues: cat.clues.map((c) => ({ ...c })),
      })),
    },
    doubleJeopardyRound: {
      categories: pack.doubleJeopardyRound.categories.map((cat) => ({
        ...cat,
        clues: cat.clues.map((c) => ({ ...c })),
      })),
    },
    finalJeopardy: { ...pack.finalJeopardy },
  };
}

interface QuickClueDraft {
  clue: string;
  answer: string;
  funFact: string;
  isDailyDouble: boolean;
}

function createEmptyQuickClues(): QuickClueDraft[] {
  return Array.from({ length: 5 }, () => ({
    clue: '',
    answer: '',
    funFact: '',
    isDailyDouble: false,
  }));
}

export function CustomPackModal({ open, game, onClose }: CustomPackModalProps) {
  const { allPacks, currentPack } = game;

  const [activeTab, setActiveTab] = useState<BuilderTab>('quick');
  const [error, setError] = useState('');

  // Quick Add Family Category state
  const [basePackId, setBasePackId] = useState<string>(currentPack.id);
  const [targetRound, setTargetRound] = useState<RoundType>('jeopardy');
  const [targetCatIdx, setTargetCatIdx] = useState<number>(0);
  const [quickPackTitle, setQuickPackTitle] = useState<string>('');
  const [quickCatTitle, setQuickCatTitle] = useState<string>('');
  const [quickCatSubtitle, setQuickCatSubtitle] = useState<string>('');
  const [quickClues, setQuickClues] = useState<QuickClueDraft[]>(createEmptyQuickClues);

  // Full Pack Editor state
  const [fullDraft, setFullDraft] = useState<CustomPackInput>(() =>
    clonePackToInput(currentPack, ' — Family Remix')
  );
  const [fullSection, setFullSection] = useState<FullEditorSection>('jeopardy');
  const [fullCatIdx, setFullCatIdx] = useState<number>(0);

  // Sync base pack when opening modal
  useEffect(() => {
    if (open) {
      setBasePackId(currentPack.id);
      setFullDraft(clonePackToInput(currentPack, ' — Family Remix'));
      setError('');
    }
  }, [open, currentPack]);

  if (!open) return null;

  const basePack = allPacks.find((p) => p.id === basePackId) ?? currentPack;
  const baseBoard =
    targetRound === 'jeopardy' ? basePack.jeopardyRound : basePack.doubleJeopardyRound;
  const quickValues = targetRound === 'jeopardy' ? JEOPARDY_VALUES : DOUBLE_VALUES;

  const updateQuickClue = (idx: number, field: keyof QuickClueDraft, value: string | boolean) => {
    setQuickClues((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
    if (error) setError('');
  };

  const handleLoadQuickSample = () => {
    setQuickCatTitle(SAMPLE_FAMILY_CATEGORY.title);
    setQuickCatSubtitle(SAMPLE_FAMILY_CATEGORY.subtitle);
    setQuickPackTitle(`${basePack.title} + Family Custom`);
    setQuickClues(
      SAMPLE_FAMILY_CATEGORY.clues.map((c, idx) => ({
        clue: c.clue,
        answer: c.answer,
        funFact: c.funFact,
        isDailyDouble: idx === 3,
      }))
    );
    setError('');
  };

  const handleSaveQuick = (selectNow: boolean) => {
    const trimmedCat = quickCatTitle.trim();
    if (!trimmedCat) {
      setError('Enter a custom category title first.');
      return;
    }

    for (let i = 0; i < 5; i++) {
      if (!quickClues[i].clue.trim() || !quickClues[i].answer.trim()) {
        setError(`Fill in both the clue and answer for $${quickValues[i]} (row ${i + 1}).`);
        return;
      }
    }

    const cloned = clonePackToInput(basePack, '');
    const customTitle = quickPackTitle.trim() || `${basePack.title} + ${trimmedCat}`;
    cloned.title = customTitle;
    cloned.subtitle = `Customized with "${trimmedCat}"`;
    cloned.badge = 'FAMILY CUSTOM';

    const stamp = Date.now();
    const newCategory: CategoryColumn = {
      id: `custom-cat-${stamp}`,
      title: trimmedCat.toUpperCase(),
      subtitle: quickCatSubtitle.trim() || undefined,
      clues: quickClues.map((row, idx): ClueItem => ({
        id: `custom-clue-${stamp}-${idx}`,
        value: quickValues[idx],
        clue: row.clue.trim(),
        answer: row.answer.trim(),
        funFact: row.funFact.trim() || undefined,
        isDailyDouble: row.isDailyDouble || undefined,
      })),
    };

    const boardToEdit =
      targetRound === 'jeopardy' ? cloned.jeopardyRound : cloned.doubleJeopardyRound;
    boardToEdit.categories[targetCatIdx] = newCategory;

    // Ensure at least one Daily Double remains in the edited round if replaced slot had one
    const hasAnyDD = boardToEdit.categories.some((cat) =>
      cat.clues.some((c) => Boolean(c.isDailyDouble))
    );
    if (!hasAnyDD) {
      boardToEdit.categories[targetCatIdx].clues[2].isDailyDouble = true;
    }

    game.addCustomPack(cloned, selectNow);
    setQuickCatTitle('');
    setQuickCatSubtitle('');
    setQuickPackTitle('');
    setQuickClues(createEmptyQuickClues());
    setError('');
    onClose();
  };

  // Full Editor Helpers
  const handleCloneIntoFull = (packId: string) => {
    const source = allPacks.find((p) => p.id === packId);
    if (!source) return;
    setFullDraft(clonePackToInput(source, ' — Remix'));
    setFullCatIdx(0);
    setError('');
  };

  const activeFullBoard =
    fullSection === 'jeopardy' ? fullDraft.jeopardyRound : fullDraft.doubleJeopardyRound;
  const activeFullCategory = activeFullBoard.categories[fullCatIdx] ?? activeFullBoard.categories[0];

  const updateFullCategoryMeta = (field: 'title' | 'subtitle', val: string) => {
    setFullDraft((prev) => {
      const roundKey = fullSection === 'jeopardy' ? 'jeopardyRound' : 'doubleJeopardyRound';
      const nextCats = prev[roundKey].categories.map((cat, idx) =>
        idx === fullCatIdx ? { ...cat, [field]: val } : cat
      );
      return { ...prev, [roundKey]: { categories: nextCats } };
    });
  };

  const updateFullClue = (
    clueIdx: number,
    field: 'clue' | 'answer' | 'funFact' | 'isDailyDouble',
    val: string | boolean
  ) => {
    setFullDraft((prev) => {
      const roundKey = fullSection === 'jeopardy' ? 'jeopardyRound' : 'doubleJeopardyRound';
      const nextCats = prev[roundKey].categories.map((cat, idx) => {
        if (idx !== fullCatIdx) return cat;
        return {
          ...cat,
          clues: cat.clues.map((c, cIdx) => (cIdx === clueIdx ? { ...c, [field]: val } : c)),
        };
      });
      return { ...prev, [roundKey]: { categories: nextCats } };
    });
  };

  const handleSaveFull = (selectNow: boolean) => {
    if (!fullDraft.title.trim()) {
      setError('Enter a title for your custom pack.');
      return;
    }
    if (!fullDraft.finalJeopardy.category.trim() || !fullDraft.finalJeopardy.clue.trim() || !fullDraft.finalJeopardy.answer.trim()) {
      setError('Final Jeopardy requires a category, clue, and answer.');
      return;
    }

    const sanitized: CustomPackInput = {
      ...fullDraft,
      title: fullDraft.title.trim(),
      subtitle: fullDraft.subtitle.trim() || 'Custom Holiday Jeopardy Pack',
      badge: fullDraft.badge.trim() || 'CUSTOM PACK',
      jeopardyRound: {
        categories: fullDraft.jeopardyRound.categories.map((cat) => ({
          ...cat,
          title: cat.title.trim().toUpperCase() || 'HOLIDAY CATEGORY',
          clues: cat.clues.map((c) => ({
            ...c,
            clue: c.clue.trim() || 'Custom holiday clue',
            answer: c.answer.trim() || 'What is Christmas?',
            funFact: c.funFact?.trim() || undefined,
          })),
        })),
      },
      doubleJeopardyRound: {
        categories: fullDraft.doubleJeopardyRound.categories.map((cat) => ({
          ...cat,
          title: cat.title.trim().toUpperCase() || 'DOUBLE HOLIDAY',
          clues: cat.clues.map((c) => ({
            ...c,
            clue: c.clue.trim() || 'Custom Double Jeopardy clue',
            answer: c.answer.trim() || 'What is Santa Claus?',
            funFact: c.funFact?.trim() || undefined,
          })),
        })),
      },
      finalJeopardy: {
        category: fullDraft.finalJeopardy.category.trim().toUpperCase(),
        clue: fullDraft.finalJeopardy.clue.trim(),
        answer: fullDraft.finalJeopardy.answer.trim(),
        funFact: fullDraft.finalJeopardy.funFact?.trim() || undefined,
      },
    };

    game.addCustomPack(sanitized, selectNow);
    setError('');
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-pack-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card modal-card-xl">
        <div className="modal-header">
          <div>
            <h2 id="custom-pack-modal-title" className="modal-title">
              ✨ Custom Family Holiday Builder
            </h2>
            <p className="modal-subtitle">
              Add an inside-joke family category in 60 seconds, or clone and edit any full 61-clue
              pack. Saved automatically in your browser!
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close custom builder"
          >
            ✕
          </button>
        </div>

        {/* Builder Mode Tabs */}
        <div className="cp-tabs" role="tablist" aria-label="Custom Builder Modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'quick'}
            className={`cp-tab ${activeTab === 'quick' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('quick');
              setError('');
            }}
          >
            ⚡ Quick Add Family Category (5 Clues)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'full'}
            className={`cp-tab ${activeTab === 'full' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('full');
              setError('');
            }}
          >
            🧩 Full Pack Editor (Clone &amp; Edit All 61 Clues)
          </button>
        </div>

        {/* TAB 1: QUICK ADD FAMILY CATEGORY */}
        {activeTab === 'quick' && (
          <div className="cp-body">
            <div className="cp-config-grid">
              <label className="picker-field">
                <span>Base Pack to Clone</span>
                <select
                  className="cp-select"
                  value={basePackId}
                  onChange={(e) => setBasePackId(e.target.value)}
                >
                  {allPacks.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="picker-field">
                <span>Insert Into Round</span>
                <select
                  className="cp-select"
                  value={targetRound}
                  onChange={(e) => setTargetRound(e.target.value as RoundType)}
                >
                  <option value="jeopardy">Round 1: Jeopardy! ($200–$1,000)</option>
                  <option value="double-jeopardy">Round 2: Double Jeopardy! ($400–$2,000)</option>
                </select>
              </label>

              <label className="picker-field">
                <span>Replace Category Column</span>
                <select
                  className="cp-select"
                  value={targetCatIdx}
                  onChange={(e) => setTargetCatIdx(Number(e.target.value))}
                >
                  {baseBoard.categories.map((cat, idx) => (
                    <option key={cat.id} value={idx}>
                      Col {idx + 1}: {cat.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="cp-cat-header-row">
              <label className="picker-field" style={{ flex: 1.3 }}>
                <span>Your New Category Name</span>
                <input
                  type="text"
                  value={quickCatTitle}
                  onChange={(e) => {
                    setQuickCatTitle(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="e.g., THE SMITH FAMILY 2026"
                  maxLength={36}
                  autoFocus
                />
              </label>

              <label className="picker-field" style={{ flex: 1 }}>
                <span>Custom Pack Name (Optional)</span>
                <input
                  type="text"
                  value={quickPackTitle}
                  onChange={(e) => setQuickPackTitle(e.target.value)}
                  placeholder={`${basePack.title} + Family Custom`}
                  maxLength={54}
                />
              </label>

              <button
                type="button"
                className="modal-btn modal-btn-ghost modal-btn-sm"
                style={{ alignSelf: 'flex-end' }}
                onClick={handleLoadQuickSample}
              >
                🎄 Load Sample
              </button>
            </div>

            <div className="cp-clues-list">
              {quickClues.map((row, idx) => {
                const tooLong = row.clue.length > 155;
                return (
                  <div key={idx} className="cp-clue-row">
                    <div className="cp-clue-val-col">
                      <span className="cp-val-badge">${quickValues[idx]}</span>
                      <label className="cp-dd-check" title="Mark this clue as a Daily Double">
                        <input
                          type="checkbox"
                          checked={row.isDailyDouble}
                          onChange={(e) => updateQuickClue(idx, 'isDailyDouble', e.target.checked)}
                        />
                        <span>💎 DD</span>
                      </label>
                    </div>
                    <div className="cp-clue-inputs">
                      <div className="cp-input-with-count">
                        <input
                          type="text"
                          value={row.clue}
                          onChange={(e) => updateQuickClue(idx, 'clue', e.target.value)}
                          placeholder={`Clue for $${quickValues[idx]} (shown on TV)...`}
                          maxLength={190}
                        />
                        <span className={`cp-char-count ${tooLong ? 'is-warn' : ''}`}>
                          {row.clue.length}/155
                        </span>
                      </div>
                      <div className="cp-sub-inputs">
                        <input
                          type="text"
                          className="cp-answer-input"
                          value={row.answer}
                          onChange={(e) => updateQuickClue(idx, 'answer', e.target.value)}
                          placeholder="Correct response (e.g., What is eggnog?)"
                          maxLength={90}
                        />
                        <input
                          type="text"
                          className="cp-fact-input"
                          value={row.funFact}
                          onChange={(e) => updateQuickClue(idx, 'funFact', e.target.value)}
                          placeholder="Optional host fun fact..."
                          maxLength={140}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: FULL PACK EDITOR */}
        {activeTab === 'full' && (
          <div className="cp-body">
            <div className="cp-full-top-bar">
              <label className="picker-field" style={{ flex: 1.4 }}>
                <span>Custom Pack Title</span>
                <input
                  type="text"
                  value={fullDraft.title}
                  onChange={(e) => setFullDraft((p) => ({ ...p, title: e.target.value }))}
                  maxLength={54}
                />
              </label>

              <label className="picker-field" style={{ flex: 1.3 }}>
                <span>Subtitle</span>
                <input
                  type="text"
                  value={fullDraft.subtitle}
                  onChange={(e) => setFullDraft((p) => ({ ...p, subtitle: e.target.value }))}
                  maxLength={90}
                />
              </label>

              <label className="picker-field">
                <span>Clone Template</span>
                <select
                  className="cp-select"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleCloneIntoFull(e.target.value);
                    e.target.value = '';
                  }}
                >
                  <option value="" disabled>
                    Reset from pack...
                  </option>
                  {allPacks.map((p) => (
                    <option key={p.id} value={p.id}>
                      Clone: {p.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="cp-section-bar">
              <div className="hc-segmented">
                <button
                  type="button"
                  className={fullSection === 'jeopardy' ? 'is-selected' : ''}
                  onClick={() => {
                    setFullSection('jeopardy');
                    setFullCatIdx(0);
                  }}
                >
                  Round 1: Jeopardy!
                </button>
                <button
                  type="button"
                  className={fullSection === 'double-jeopardy' ? 'is-selected' : ''}
                  onClick={() => {
                    setFullSection('double-jeopardy');
                    setFullCatIdx(0);
                  }}
                >
                  Round 2: Double Jeopardy!
                </button>
                <button
                  type="button"
                  className={fullSection === 'final' ? 'is-selected' : ''}
                  onClick={() => setFullSection('final')}
                >
                  🏆 Final Jeopardy!
                </button>
              </div>

              <div className="cp-accent-swatches" aria-label="Pack Accent Color">
                <span className="hc-mini-label">ACCENT</span>
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className={`cp-swatch-btn ${
                      fullDraft.themeAccent === preset.value ? 'is-selected' : ''
                    }`}
                    style={{ backgroundColor: preset.value }}
                    onClick={() => setFullDraft((p) => ({ ...p, themeAccent: preset.value }))}
                    title={preset.label}
                    aria-label={preset.label}
                  />
                ))}
              </div>
            </div>

            {fullSection !== 'final' ? (
              <>
                <div className="cp-cat-tabs">
                  {activeFullBoard.categories.map((cat, idx) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`cp-cat-pill-btn ${fullCatIdx === idx ? 'is-active' : ''}`}
                      onClick={() => setFullCatIdx(idx)}
                    >
                      <span className="cp-cat-idx">{idx + 1}</span>
                      <span className="cp-cat-pill-text">{cat.title}</span>
                    </button>
                  ))}
                </div>

                {activeFullCategory && (
                  <div className="cp-clues-list">
                    <div className="cp-cat-header-row">
                      <label className="picker-field" style={{ flex: 1 }}>
                        <span>Category {fullCatIdx + 1} Title</span>
                        <input
                          type="text"
                          value={activeFullCategory.title}
                          onChange={(e) => updateFullCategoryMeta('title', e.target.value)}
                          maxLength={38}
                        />
                      </label>
                      <label className="picker-field" style={{ flex: 1 }}>
                        <span>Category Note / Subtitle (Host Hint)</span>
                        <input
                          type="text"
                          value={activeFullCategory.subtitle ?? ''}
                          onChange={(e) => updateFullCategoryMeta('subtitle', e.target.value)}
                          placeholder="Optional subtitle"
                          maxLength={60}
                        />
                      </label>
                    </div>

                    {activeFullCategory.clues.map((c, idx) => {
                      const tooLong = c.clue.length > 155;
                      return (
                        <div key={c.id} className="cp-clue-row">
                          <div className="cp-clue-val-col">
                            <span className="cp-val-badge">${c.value}</span>
                            <label className="cp-dd-check" title="Daily Double">
                              <input
                                type="checkbox"
                                checked={Boolean(c.isDailyDouble)}
                                onChange={(e) =>
                                  updateFullClue(idx, 'isDailyDouble', e.target.checked)
                                }
                              />
                              <span>💎 DD</span>
                            </label>
                          </div>
                          <div className="cp-clue-inputs">
                            <div className="cp-input-with-count">
                              <input
                                type="text"
                                value={c.clue}
                                onChange={(e) => updateFullClue(idx, 'clue', e.target.value)}
                                maxLength={190}
                              />
                              <span className={`cp-char-count ${tooLong ? 'is-warn' : ''}`}>
                                {c.clue.length}/155
                              </span>
                            </div>
                            <div className="cp-sub-inputs">
                              <input
                                type="text"
                                className="cp-answer-input"
                                value={c.answer}
                                onChange={(e) => updateFullClue(idx, 'answer', e.target.value)}
                                placeholder="Correct response"
                                maxLength={90}
                              />
                              <input
                                type="text"
                                className="cp-fact-input"
                                value={c.funFact ?? ''}
                                onChange={(e) => updateFullClue(idx, 'funFact', e.target.value)}
                                placeholder="Optional fun fact"
                                maxLength={140}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="cp-final-editor">
                <label className="picker-field">
                  <span>Final Jeopardy! Category</span>
                  <input
                    type="text"
                    value={fullDraft.finalJeopardy.category}
                    onChange={(e) =>
                      setFullDraft((p) => ({
                        ...p,
                        finalJeopardy: { ...p.finalJeopardy, category: e.target.value },
                      }))
                    }
                    maxLength={44}
                  />
                </label>
                <label className="picker-field">
                  <span>Final Jeopardy! Clue</span>
                  <textarea
                    className="cp-textarea"
                    rows={3}
                    value={fullDraft.finalJeopardy.clue}
                    onChange={(e) =>
                      setFullDraft((p) => ({
                        ...p,
                        finalJeopardy: { ...p.finalJeopardy, clue: e.target.value },
                      }))
                    }
                    maxLength={220}
                  />
                </label>
                <label className="picker-field">
                  <span>Correct Response</span>
                  <input
                    type="text"
                    value={fullDraft.finalJeopardy.answer}
                    onChange={(e) =>
                      setFullDraft((p) => ({
                        ...p,
                        finalJeopardy: { ...p.finalJeopardy, answer: e.target.value },
                      }))
                    }
                    maxLength={100}
                  />
                </label>
                <label className="picker-field">
                  <span>Host Fun Fact (Optional)</span>
                  <input
                    type="text"
                    value={fullDraft.finalJeopardy.funFact ?? ''}
                    onChange={(e) =>
                      setFullDraft((p) => ({
                        ...p,
                        finalJeopardy: { ...p.finalJeopardy, funFact: e.target.value },
                      }))
                    }
                    maxLength={160}
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="custom-form-error" role="alert">
            ⚠️ {error}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="modal-btn modal-btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="modal-btn modal-btn-primary"
            onClick={() => (activeTab === 'quick' ? handleSaveQuick(false) : handleSaveFull(false))}
          >
            Save to Pack Library
          </button>
          <button
            type="button"
            className="modal-btn modal-btn-gold"
            onClick={() => (activeTab === 'quick' ? handleSaveQuick(true) : handleSaveFull(true))}
          >
            🚀 Save &amp; Play Now →
          </button>
        </div>
      </div>
    </div>
  );
}
