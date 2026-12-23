import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  HOLIDAY_SPIRIT_FJ_FLOOR,
  clueKey,
  computeFinalJeopardyMaxWager,
  computeMaxDailyDoubleWager,
  getViewUrl,
} from '../../hooks/useGameSync';
import type {
  FinalJeopardyPhase,
  GameController,
  SoundId,
  TeamCount,
  TeamId,
} from '../../types/game';

export interface HostConsoleProps {
  game: GameController;
  isFullscreen: boolean;
  wakeLockActive: boolean;
  onToggleFullscreen: () => void;
  onOpenPackPicker: () => void;
  onOpenCustomPack: () => void;
  onOpenShortcuts: () => void;
}

const TEAM_COLOR_SWATCHES = [
  '#f43f5e',
  '#10b981',
  '#38bdf8',
  '#f59e0b',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
];

const CATEGORY_COL_ACCENTS = [
  '#fb7185', // Rose
  '#a78bfa', // Violet
  '#38bdf8', // Cyan
  '#fbbf24', // Amber
  '#34d399', // Emerald
  '#818cf8', // Indigo
];

const SOUNDBOARD_PADS: Array<{
  id: SoundId | 'STOP_MUSIC';
  label: string;
  shortcut?: string;
  isMusic?: boolean;
  isStop?: boolean;
}> = [
  { id: 'drumroll', label: '🥁 Drumroll' },
  { id: 'applause', label: '👏 Applause', shortcut: 'C' },
  { id: 'fanfare', label: '🎺 Fanfare' },
  { id: 'board-fill', label: '✨ Board Fill' },
  { id: 'daily-double', label: '💎 Daily Double' },
  { id: 'correct', label: '🔔 Ding' },
  { id: 'wrong', label: '❌ Buzz' },
  { id: 'times-up', label: "⏰ Time's Up" },
  { id: 'holiday-lounge', label: '🎄 Holiday Lounge', isMusic: true },
  { id: 'STOP_MUSIC', label: '⏹ Stop Music', shortcut: 'M', isStop: true },
];

const FJ_STEPS: Array<{ phase: FinalJeopardyPhase; num: number; label: string }> = [
  { phase: 'category', num: 1, label: 'Show Category' },
  { phase: 'wagers', num: 2, label: 'Collect Wagers' },
  { phase: 'clue', num: 3, label: 'Clue & 30s Think' },
  { phase: 'reveal', num: 4, label: 'Reveal Teams' },
  { phase: 'complete', num: 5, label: 'Grand Finale' },
];

function formatMoney(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export function HostConsole({
  game,
  isFullscreen,
  wakeLockActive,
  onToggleFullscreen,
  onOpenPackPicker,
  onOpenCustomPack,
  onOpenShortcuts,
}: HostConsoleProps) {
  const {
    state,
    currentPack,
    currentBoard,
    activeTeams,
    cluesRemaining,
    totalCluesInRound,
    tvConnected,
    tvAudioUnlocked,
    tvMusicPlaying,
    tvCurrentMusicId,
    localAudioUnlocked,
    isMuted,
    isMusicPlaying,
    currentMusicId,
    canUndo,
    undoCount,
    hasActiveProgress,
  } = game;

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [newGameModalOpen, setNewGameModalOpen] = useState(false);
  const [editingScoreTeamId, setEditingScoreTeamId] = useState<TeamId | null>(null);
  const [editingScoreDraft, setEditingScoreDraft] = useState('');
  const [revealOrderIds, setRevealOrderIds] = useState<TeamId[]>([]);
  const lastFjPhaseRef = useRef<FinalJeopardyPhase>(state.finalJeopardy.phase);

  // Lock classic lowest-to-highest team reveal order when entering FJ reveal phase
  useEffect(() => {
    const phase = state.finalJeopardy.phase;
    const enteringReveal =
      (phase === 'reveal' || phase === 'complete') &&
      lastFjPhaseRef.current !== 'reveal' &&
      lastFjPhaseRef.current !== 'complete';

    if (enteringReveal || revealOrderIds.length !== activeTeams.length) {
      const sorted = [...activeTeams]
        .sort((a, b) => a.score - b.score || a.id - b.id)
        .map((t) => t.id);
      setRevealOrderIds(sorted);
    }
    lastFjPhaseRef.current = phase;
  }, [state.finalJeopardy.phase, activeTeams, revealOrderIds.length]);

  useEffect(() => {
    if (!newGameModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setNewGameModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [newGameModalOpen]);

  const tvUrl = getViewUrl('tv');
  const activeClue = state.activeClue;
  const fj = state.finalJeopardy;

  const handleOpenTvWindow = () => {
    window.open(tvUrl, 'holiday-jeopardy-tv', 'noopener');
  };

  const handleCopyTvUrl = async () => {
    try {
      await navigator.clipboard.writeText(tvUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      window.prompt('Copy TV Display URL:', tvUrl);
    }
  };

  const activeAudioReady =
    state.audioTarget === 'tv'
      ? tvConnected
        ? tvAudioUnlocked
        : localAudioUnlocked
      : localAudioUnlocked;

  const effectiveMusicPlaying =
    state.audioTarget === 'tv' ? (tvConnected ? tvMusicPlaying : isMusicPlaying) : isMusicPlaying;
  const effectiveMusicId =
    state.audioTarget === 'tv'
      ? tvConnected
        ? tvCurrentMusicId
        : currentMusicId
      : currentMusicId;

  const roundLabel =
    state.screen === 'title'
      ? 'TITLE SCREEN'
      : state.screen === 'final-jeopardy'
        ? 'FINAL JEOPARDY!'
        : state.screen === 'finale'
          ? 'GRAND FINALE'
          : state.round === 'double-jeopardy'
            ? 'DOUBLE JEOPARDY!'
            : 'JEOPARDY!';

  const controllingTeam =
    activeTeams.find((t) => t.id === state.controlTeamId) ?? activeTeams[0];

  const startDirectScoreEdit = (teamId: TeamId, currentScore: number) => {
    setEditingScoreTeamId(teamId);
    setEditingScoreDraft(String(currentScore));
  };

  const commitDirectScoreEdit = (teamId: TeamId) => {
    const parsed = Number(editingScoreDraft.replace(/[^0-9-]/g, ''));
    if (Number.isFinite(parsed)) {
      game.setTeamScore(teamId, Math.round(parsed));
    }
    setEditingScoreTeamId(null);
  };

  const cycleTeamColor = (teamId: TeamId, currentColor: string) => {
    const idx = TEAM_COLOR_SWATCHES.findIndex(
      (c) => c.toLowerCase() === currentColor.toLowerCase()
    );
    const nextColor =
      idx === -1
        ? TEAM_COLOR_SWATCHES[teamId % TEAM_COLOR_SWATCHES.length]
        : TEAM_COLOR_SWATCHES[(idx + 1) % TEAM_COLOR_SWATCHES.length];
    game.setTeamColor(teamId, nextColor);
  };

  // Daily Double wager helpers
  const ddTeam =
    activeClue && activeClue.isDailyDouble
      ? activeTeams.find((t) => t.id === (activeClue.ddTeamId ?? state.controlTeamId)) ??
        activeTeams[0]
      : null;
  const ddMaxWager = ddTeam ? computeMaxDailyDoubleWager(ddTeam.score, state.round) : 1000;
  const ddHalfWager = Math.max(5, Math.floor(ddMaxWager / 2 / 50) * 50 || Math.floor(ddMaxWager / 2));

  // Standings for Grand Finale
  const rankedTeams = [...activeTeams].sort((a, b) => b.score - a.score || a.id - b.id);
  const topScore = rankedTeams[0]?.score ?? 0;
  const winners = rankedTeams.filter((t) => t.score === topScore);

  // Ordered reveal list for Final Jeopardy
  const orderedRevealTeams = revealOrderIds
    .map((id) => activeTeams.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="hc-shell">
      {/* 1. TOP STUDIO STATUS & UTILITY BAR */}
      <header className="hc-topbar">
        {/* Row A: Brand, Pack/Round, Telemetry, Quick Toggles */}
        <div className="hc-topbar-row">
          <div className="hc-top-left">
            <div className="hc-logo-mark" aria-hidden="true">
              HJ
            </div>
            <div className="hc-brand-block">
              <span className="hc-brand-title">Holiday Jeopardy!</span>
              <span className="hc-pack-pill" title={currentPack.subtitle}>
                {currentPack.title}
              </span>
              <span
                className={`hc-round-badge ${
                  state.screen === 'final-jeopardy'
                    ? 'is-final'
                    : state.round === 'double-jeopardy' && state.screen === 'board'
                      ? 'is-double'
                      : ''
                }`}
              >
                {roundLabel}
              </span>
            </div>

            <div className="hc-status-pills">
              {tvConnected ? (
                <span
                  className="hc-pill hc-pill-live"
                  title="TV Display tab is connected and syncing live via BroadcastChannel"
                >
                  <span className="hc-dot" />
                  📺 TV Connected
                </span>
              ) : (
                <button
                  id="hc-open-tv-btn"
                  type="button"
                  className="hc-btn hc-btn-gold hc-btn-xs"
                  onClick={handleOpenTvWindow}
                  title="Open the spotless living-room TV window (?view=tv)"
                >
                  📺 Open TV Window
                </button>
              )}

              {tvConnected && (
                <button
                  id="hc-open-tv-btn"
                  type="button"
                  className="hc-btn hc-btn-ghost hc-btn-xs"
                  onClick={handleOpenTvWindow}
                  title="Open another TV window"
                >
                  + TV Tab
                </button>
              )}

              <button
                type="button"
                className="hc-btn hc-btn-ghost hc-btn-xs"
                onClick={handleCopyTvUrl}
                title={`Copy TV URL: ${tvUrl}`}
              >
                {copiedUrl ? 'Copied ✓' : 'Copy TV URL'}
              </button>

              <span
                className={`hc-pill ${
                  activeAudioReady ? 'hc-pill-audio-ok' : 'hc-pill-audio-warn'
                }`}
                title={
                  state.audioTarget === 'tv' && tvConnected && !tvAudioUnlocked
                    ? 'Click once anywhere on the TV tab to satisfy browser autoplay policy'
                    : 'Audio output ready'
                }
              >
                {state.audioTarget === 'host'
                  ? localAudioUnlocked
                    ? '🔊 Host Audio Ready'
                    : '⚠️ Click Host to Unlock Audio'
                  : !tvConnected
                    ? '🔊 Open TV for Audio'
                    : tvAudioUnlocked
                      ? '🔊 TV Audio Ready'
                      : '⚠️ Click TV Tab to Unlock Audio'}
              </span>

              <button
                id="hc-test-ding-btn"
                type="button"
                className="hc-btn hc-btn-subtle hc-btn-xs"
                onClick={() => game.playSound('correct')}
                title="Play a test ding on the selected audio output"
              >
                🔔 Test Ding
              </button>

              {wakeLockActive && (
                <span className="hc-pill hc-pill-awake" title="Screen Wake Lock active">
                  ☀️ Awake
                </span>
              )}
            </div>
          </div>

          <div className="hc-top-right">
            <button
              id="hc-family-mode-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.noPenaltyMode ? 'hc-btn-emerald' : 'hc-btn-ghost'
              }`}
              onClick={() => game.setNoPenaltyMode(!state.noPenaltyMode)}
              title="Family Friendly Mode: Wrong standard clues deduct $0 (Daily Doubles still wager) and <=$0 teams get a $500 Final Jeopardy Holiday Spirit stake"
            >
              🎄 Family Mode {state.noPenaltyMode ? 'ON' : 'OFF'}
            </button>

            <button
              id="hc-snow-toggle-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.snowEnabled ? 'hc-btn-ice' : 'hc-btn-ghost'
              }`}
              onClick={() => game.setSnowEnabled(!state.snowEnabled)}
              title="Toggle gentle holiday snowfall on the TV screen"
            >
              ❄️ Snow {state.snowEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              id="hc-undo-btn"
              type="button"
              className="hc-btn hc-btn-subtle hc-btn-xs"
              onClick={game.undo}
              disabled={!canUndo}
              title="Undo last action (Z)"
            >
              ↩ Undo (Z){undoCount > 0 ? <span className="hc-count-badge">{undoCount}</span> : null}
            </button>

            <button
              id="hc-mute-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${isMuted ? 'hc-btn-danger' : 'hc-btn-ghost'}`}
              onClick={game.toggleMute}
              title="Mute / Unmute all studio audio"
            >
              {isMuted ? '🔇 Muted' : '🔊 Mute'}
            </button>

            <button
              type="button"
              className="hc-btn hc-btn-ghost hc-btn-xs"
              onClick={onToggleFullscreen}
              title="Toggle Fullscreen (F)"
            >
              {isFullscreen ? 'Exit FS' : 'FS'}
            </button>

            <button
              id="hc-shortcuts-btn"
              type="button"
              className="hc-btn hc-btn-ghost hc-btn-xs"
              onClick={onOpenShortcuts}
              title="Keyboard Shortcuts (?)"
            >
              ⌨️ ?
            </button>
          </div>
        </div>

        {/* Row B: Flow Navigation + Compact Audio Routing & Volume Sliders */}
        <div className="hc-topbar-row hc-topbar-sub">
          <div className="hc-flow-nav">
            <button
              id="hc-home-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.screen === 'title' ? 'hc-btn-gold' : 'hc-btn-subtle'
              }`}
              onClick={game.goToTitle}
              title="Return to Home / Title Screen (preserves scores & board progress)"
            >
              🏠 Home
            </button>
            <button
              id="hc-packs-btn"
              type="button"
              className="hc-btn hc-btn-subtle hc-btn-xs"
              onClick={onOpenPackPicker}
            >
              📦 Packs
            </button>
            <button
              id="hc-custom-pack-btn"
              type="button"
              className="hc-btn hc-btn-subtle hc-btn-xs"
              onClick={onOpenCustomPack}
            >
              ✨ Custom Clues
            </button>

            <span className="hc-nav-divider" aria-hidden="true" />

            <button
              id="hc-round-jeopardy-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.screen === 'board' && state.round === 'jeopardy'
                  ? 'hc-btn-primary'
                  : 'hc-btn-ghost'
              }`}
              onClick={() => game.setRound('jeopardy')}
            >
              1. Jeopardy!
            </button>

            <button
              id="hc-round-double-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.screen === 'board' && state.round === 'double-jeopardy'
                  ? 'hc-btn-primary'
                  : state.screen === 'board' &&
                      state.round === 'jeopardy' &&
                      cluesRemaining === 0
                    ? 'hc-btn-gold is-next-step'
                    : 'hc-btn-ghost'
              }`}
              onClick={() => game.setRound('double-jeopardy')}
            >
              2. Double Jeopardy!
            </button>

            <button
              id="hc-final-jeopardy-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.screen === 'final-jeopardy'
                  ? 'hc-btn-gold'
                  : state.screen === 'board' &&
                      state.round === 'double-jeopardy' &&
                      cluesRemaining === 0
                    ? 'hc-btn-gold is-next-step'
                    : 'hc-btn-ghost'
              }`}
              onClick={game.startFinalJeopardy}
            >
              🏆 Final Jeopardy
            </button>

            <button
              id="hc-intermission-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.intermission ? 'hc-btn-amber-solid' : 'hc-btn-ghost'
              }`}
              onClick={() => game.toggleIntermission()}
              title="Show Holiday Cocoa Intermission screen on TV without losing board progress (I)"
            >
              {state.intermission ? '☕ On Break (Resume)' : '☕ Intermission (I)'}
            </button>

            <button
              id="hc-finale-btn"
              type="button"
              className={`hc-btn hc-btn-xs ${
                state.screen === 'finale' ? 'hc-btn-gold' : 'hc-btn-ghost'
              }`}
              onClick={game.goToFinale}
            >
              🎉 Finale
            </button>

            <button
              id="hc-new-game-btn"
              type="button"
              className="hc-btn hc-btn-ghost hc-btn-xs"
              onClick={() => setNewGameModalOpen(true)}
            >
              🔄 New Game
            </button>
          </div>

          <div className="hc-audio-strip">
            <div
              className="hc-segmented hc-segmented-xs"
              role="radiogroup"
              aria-label="Audio Output Routing"
            >
              <button
                id="hc-audio-tv-btn"
                type="button"
                role="radio"
                aria-checked={state.audioTarget === 'tv'}
                className={state.audioTarget === 'tv' ? 'is-selected' : ''}
                onClick={() => game.setAudioTarget('tv')}
              >
                📺 TV Cast
              </button>
              <button
                id="hc-audio-host-btn"
                type="button"
                role="radio"
                aria-checked={state.audioTarget === 'host'}
                className={state.audioTarget === 'host' ? 'is-selected' : ''}
                onClick={() => game.setAudioTarget('host')}
              >
                💻 Host Laptop
              </button>
            </div>

            <label className="hc-inline-slider" title="Music Volume">
              <span>🎵</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(state.musicVolume * 100)}
                onChange={(e) => game.setMusicVolume(Number(e.target.value) / 100)}
                aria-label="Music Volume"
              />
              <span className="hc-slider-pct">{Math.round(state.musicVolume * 100)}%</span>
            </label>

            <label className="hc-inline-slider" title="Sound Effects Volume">
              <span>🔊</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(state.sfxVolume * 100)}
                onChange={(e) => game.setSfxVolume(Number(e.target.value) / 100)}
                aria-label="SFX Volume"
              />
              <span className="hc-slider-pct">{Math.round(state.sfxVolume * 100)}%</span>
            </label>
          </div>
        </div>
      </header>

      {/* 2. MAIN SPLIT WORKSPACE */}
      <main className="hc-workspace">
        {/* LEFT / CENTER MAIN STAGE CONTROL */}
        <div className="hc-left-col">
          {/* SCREEN 1: TITLE LAUNCH CARD */}
          {state.screen === 'title' && (
            <section className="hc-launch-card" aria-label="Game Setup & Launch">
              <div className="hc-launch-head">
                <div>
                  <span className="hc-kicker">ON AIR • TITLE SCREEN READY</span>
                  <h1 className="hc-launch-title">Holiday Jeopardy! Director Setup</h1>
                  <p className="hc-launch-sub">
                    Pick your holiday pack, customize 2–4 family teams, choose Family Mode if
                    desired, and roll the show onto the living-room TV!
                  </p>
                </div>
                <div className="hc-launch-cta-group">
                  {hasActiveProgress ? (
                    <>
                      <button
                        id="hc-resume-show-btn"
                        type="button"
                        className="hc-btn hc-btn-gold hc-btn-lg"
                        onClick={game.resumeShow}
                      >
                        ▶ RESUME LIVE BOARD
                      </button>
                      <button
                        id="hc-start-fresh-btn"
                        type="button"
                        className="hc-btn hc-btn-primary hc-btn-lg"
                        onClick={game.startShow}
                      >
                        🎬 START FRESH JEOPARDY!
                      </button>
                    </>
                  ) : (
                    <button
                      id="hc-start-jeopardy-btn"
                      type="button"
                      className="hc-btn hc-btn-gold hc-btn-xl"
                      onClick={game.startShow}
                    >
                      🎬 START JEOPARDY!
                    </button>
                  )}
                </div>
              </div>

              {/* Pack Summary Strip */}
              <div className="hc-launch-pack-box">
                <div className="hc-launch-pack-info">
                  <div className="hc-launch-pack-badges">
                    <span className="pack-badge">{currentPack.badge}</span>
                    {currentPack.isCustom && <span className="hc-tag-custom">CUSTOM</span>}
                    <span className="hc-launch-pack-meta">
                      {currentPack.jeopardyRound.categories.length * 5 +
                        currentPack.doubleJeopardyRound.categories.length * 5 +
                        1}{' '}
                      clues • 3 Daily Doubles + Final Jeopardy
                    </span>
                  </div>
                  <h2 className="hc-launch-pack-title">{currentPack.title}</h2>
                  <p className="hc-launch-pack-desc">{currentPack.subtitle}</p>
                  <div className="hc-launch-cat-chips">
                    {currentPack.jeopardyRound.categories.map((cat, idx) => (
                      <span
                        key={cat.id}
                        className="hc-launch-cat-chip"
                        style={
                          {
                            '--col-accent':
                              CATEGORY_COL_ACCENTS[idx % CATEGORY_COL_ACCENTS.length],
                          } as CSSProperties
                        }
                      >
                        {cat.title}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="hc-launch-pack-btns">
                  <button
                    type="button"
                    className="hc-btn hc-btn-primary hc-btn-sm"
                    onClick={onOpenPackPicker}
                  >
                    📦 Choose Pack ({game.allPacks.length})
                  </button>
                  <button
                    type="button"
                    className="hc-btn hc-btn-ghost hc-btn-sm"
                    onClick={onOpenCustomPack}
                  >
                    ✨ Custom Family Clues
                  </button>
                </div>
              </div>

              {/* Team Setup Grid */}
              <div className="hc-launch-teams-section">
                <div className="hc-launch-section-head">
                  <div className="hc-launch-section-title-group">
                    <span className="hc-panel-title">
                      ✏️ EDIT TEAM NAMES &amp; COLORS ({state.teamCount} ACTIVE)
                    </span>
                    <span className="hc-launch-teams-hint">
                      Click any name to customize • Tap color dot to switch accent • Syncs live to TV
                    </span>
                  </div>
                  <div className="hc-segmented" role="radiogroup" aria-label="Number of Teams">
                    {([2, 3, 4] as TeamCount[]).map((count) => (
                      <button
                        key={count}
                        type="button"
                        role="radio"
                        aria-checked={state.teamCount === count}
                        className={state.teamCount === count ? 'is-selected' : ''}
                        onClick={() => game.setTeamCount(count)}
                      >
                        {count} Teams
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`hc-launch-teams-grid cols-${state.teamCount}`}>
                  {activeTeams.map((team) => (
                    <div
                      key={team.id}
                      className="hc-launch-team-card"
                      style={{ '--team-accent': team.color } as CSSProperties}
                    >
                      <button
                        type="button"
                        className="hc-color-dot-btn"
                        style={{ backgroundColor: team.color }}
                        onClick={(e) => {
                          e.stopPropagation();
                          cycleTeamColor(team.id, team.color);
                        }}
                        title="Click to cycle team accent color"
                        aria-label={`Change Team ${team.id} color`}
                      />
                      <div className="hc-launch-name-wrap">
                        <input
                          type="text"
                          className="hc-team-name-input"
                          value={team.name}
                          onChange={(e) => game.setTeamName(team.id, e.target.value)}
                          onBlur={(e) => {
                            if (!e.target.value.trim()) {
                              game.setTeamName(team.id, `TEAM ${team.id}`);
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              e.currentTarget.blur();
                            }
                          }}
                          maxLength={24}
                          placeholder={`Enter Team ${team.id} name...`}
                          aria-label={`Edit Team ${team.id} name`}
                        />
                        <span className="hc-edit-pencil" aria-hidden="true">
                          ✏️
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* House Rules Toggles */}
              <div className="hc-launch-rules-row">
                <label className={`hc-rule-card ${state.noPenaltyMode ? 'is-active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={state.noPenaltyMode}
                    onChange={(e) => game.setNoPenaltyMode(e.target.checked)}
                  />
                  <div>
                    <strong>🎄 Family No-Penalty Mode (Recommended for Mixed Ages)</strong>
                    <span>
                      Wrong standard clues deduct $0 instead of -$Value (Daily Doubles still
                      wager), and teams at $0 or below get a ${HOLIDAY_SPIRIT_FJ_FLOOR} Holiday
                      Spirit stake in Final Jeopardy!
                    </span>
                  </div>
                </label>

                <label className={`hc-rule-card ${state.snowEnabled ? 'is-active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={state.snowEnabled}
                    onChange={(e) => game.setSnowEnabled(e.target.checked)}
                  />
                  <div>
                    <strong>❄️ Living-Room Snowfall Ambiance</strong>
                    <span>Gentle falling snow &amp; warm holiday lights on the TV display.</span>
                  </div>
                </label>
              </div>
            </section>
          )}

          {/* SCREEN 2A: BOARD — INTERACTIVE 6×5 HOST MASTER GRID */}
          {state.screen === 'board' && !activeClue && (
            <section className="hc-board-deck" aria-label="Host Master Clue Board">
              <div className="hc-board-toolbar">
                <div className="hc-board-meta">
                  <span className="hc-round-pill">
                    {state.round === 'double-jeopardy'
                      ? 'ROUND 2 • DOUBLE JEOPARDY! ($400–$2,000)'
                      : 'ROUND 1 • JEOPARDY! ($200–$1,000)'}
                  </span>
                  <span className="hc-remaining-pill">
                    {cluesRemaining} / {totalCluesInRound} clues remaining
                  </span>
                  {controllingTeam && (
                    <span className="hc-control-pill">
                      <span
                        className="hc-team-swatch"
                        style={{ backgroundColor: controllingTeam.color }}
                      />
                      ★ Control: <strong>{controllingTeam.name}</strong>
                    </span>
                  )}
                </div>

                <div className="hc-board-toolbar-right">
                  {cluesRemaining === 0 ? (
                    state.round === 'jeopardy' ? (
                      <button
                        type="button"
                        className="hc-btn hc-btn-gold hc-btn-sm is-next-step"
                        onClick={() => game.setRound('double-jeopardy')}
                      >
                        ⚡ Launch Double Jeopardy! →
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="hc-btn hc-btn-gold hc-btn-sm is-next-step"
                        onClick={game.startFinalJeopardy}
                      >
                        🏆 Launch Final Jeopardy! →
                      </button>
                    )
                  ) : (
                    <span className="hc-board-hint">
                      Click tile to open on TV • Right-click to mark/restore
                    </span>
                  )}
                </div>
              </div>

              {/* Dynamic 5x5 or 6x5 Master Grid */}
              <div
                className={`hc-master-grid cols-${currentBoard.categories.length}`}
                role="grid"
                aria-label={`${currentBoard.categories.length} by 5 Jeopardy Clues`}
                style={
                  {
                    ['--board-cols' as string]: currentBoard.categories.length,
                  } as React.CSSProperties
                }
              >
                {/* Category Header Row */}
                {currentBoard.categories.map((cat, catIdx) => (
                  <div
                    key={cat.id}
                    className="hc-grid-cat-cell"
                    style={
                      {
                        '--col-accent':
                          CATEGORY_COL_ACCENTS[catIdx % CATEGORY_COL_ACCENTS.length],
                      } as CSSProperties
                    }
                    title={cat.subtitle ? `${cat.title} — ${cat.subtitle}` : cat.title}
                  >
                    <span className="hc-grid-cat-title">{cat.title}</span>
                  </div>
                ))}

                {/* 5 Clue Rows × 6 Columns */}
                {[0, 1, 2, 3, 4].map((clueIdx) =>
                  currentBoard.categories.map((cat, catIdx) => {
                    const clue = cat.clues[clueIdx];
                    if (!clue) {
                      return <div key={`${cat.id}-empty-${clueIdx}`} className="hc-grid-tile is-used" />;
                    }
                    const key = clueKey(state.round, catIdx, clueIdx);
                    const isUsed = state.usedClueKeys.includes(key);
                    const isDD = Boolean(clue.isDailyDouble);
                    const colAccent =
                      CATEGORY_COL_ACCENTS[catIdx % CATEGORY_COL_ACCENTS.length];

                    return (
                      <div
                        key={clue.id}
                        className={`hc-grid-tile-wrap ${isUsed ? 'is-used' : ''} ${
                          isDD && !isUsed ? 'is-dd' : ''
                        }`}
                        style={{ '--col-accent': colAccent } as CSSProperties}
                      >
                        <button
                          id={`hc-tile-${catIdx}-${clueIdx}`}
                          type="button"
                          className="hc-grid-tile"
                          disabled={isUsed}
                          onClick={(e) => {
                            if (e.altKey) {
                              game.toggleClueUsed(catIdx, clueIdx);
                            } else {
                              game.openClue(catIdx, clueIdx);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            game.toggleClueUsed(catIdx, clueIdx);
                          }}
                          title={
                            isUsed
                              ? 'Played — right-click or click ↺ to restore'
                              : `${cat.title} ($${clue.value})${isDD ? ' — DAILY DOUBLE!' : ''}\n${clue.clue}\nAnswer: ${clue.answer}`
                          }
                        >
                          <div className="hc-tile-top-row">
                            <span className="hc-tile-value">${clue.value}</span>
                            {isDD && !isUsed && (
                              <span className="hc-tile-dd-badge" title="Daily Double (Host-only)">
                                DD
                              </span>
                            )}
                            {isUsed && <span className="hc-tile-check">✓</span>}
                          </div>
                          {!isUsed && (
                            <span className="hc-tile-snippet">{clue.clue}</span>
                          )}
                        </button>

                        {isUsed && (
                          <button
                            type="button"
                            className="hc-tile-restore-btn"
                            onClick={() => game.toggleClueUsed(catIdx, clueIdx)}
                            title="Restore clue to unplayed"
                            aria-label={`Restore ${cat.title} $${clue.value}`}
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* SCREEN 2B: BOARD — LIVE CLUE DIRECTOR DECK */}
          {state.screen === 'board' && activeClue && (
            <section
              className="hc-clue-deck"
              aria-label="Live Clue Director Deck"
              style={
                {
                  '--col-accent':
                    CATEGORY_COL_ACCENTS[
                      activeClue.categoryIndex % CATEGORY_COL_ACCENTS.length
                    ],
                } as CSSProperties
              }
            >
              {/* Top Clue Header */}
              <div className="hc-clue-deck-head">
                <div className="hc-clue-head-badges">
                  <span className="hc-round-pill">{activeClue.categoryTitle}</span>
                  <span className="hc-value-pill">
                    {activeClue.isDailyDouble && activeClue.ddPhase === 'clue'
                      ? `WAGER: ${formatMoney(activeClue.ddWager)}`
                      : formatMoney(activeClue.clue.value)}
                  </span>
                  {activeClue.isDailyDouble && (
                    <span className="hc-dd-badge">💎 DAILY DOUBLE</span>
                  )}
                  {controllingTeam && (
                    <span className="hc-control-pill">★ {controllingTeam.name}</span>
                  )}
                </div>

                <button
                  type="button"
                  className="hc-btn hc-btn-ghost hc-btn-xs"
                  onClick={() =>
                    game.closeClue(
                      activeClue.answerRevealed ||
                        activeClue.resolvedByTeamId !== null ||
                        activeClue.attemptedTeamIds.length > 0
                    )
                  }
                  title="Close clue and return to 6×5 board (Esc)"
                >
                  ↩ Back to Board (Esc)
                </button>
              </div>

              {/* PHASE 1: DAILY DOUBLE SPLASH */}
              {activeClue.isDailyDouble && activeClue.ddPhase === 'splash' && (
                <div className="hc-dd-stage-card">
                  <div className="hc-dd-burst">💎 DAILY DOUBLE!</div>
                  <p className="hc-dd-sub">
                    The TV is showing the animated Daily Double splash! Confirm which team found
                    it, then open the wager screen.
                  </p>

                  <div className="hc-dd-team-picker">
                    <span className="hc-mini-label">WAGERING TEAM</span>
                    <div className="hc-dd-team-pills">
                      {activeTeams.map((team) => {
                        const selected = (activeClue.ddTeamId ?? state.controlTeamId) === team.id;
                        return (
                          <button
                            key={team.id}
                            type="button"
                            className={`hc-dd-team-pill ${selected ? 'is-selected' : ''}`}
                            onClick={() => game.setDailyDoubleTeam(team.id)}
                          >
                            <span
                              className="hc-team-swatch"
                              style={{ backgroundColor: team.color }}
                            />
                            <strong>{team.name}</strong>
                            <span>({formatMoney(team.score)})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    id="hc-dd-goto-wager-btn"
                    type="button"
                    className="hc-btn hc-btn-gold hc-btn-xl"
                    onClick={game.advanceDailyDoubleToWager}
                  >
                    🎯 Set Daily Double Wager →
                  </button>
                </div>
              )}

              {/* PHASE 2: DAILY DOUBLE WAGER */}
              {activeClue.isDailyDouble && activeClue.ddPhase === 'wager' && ddTeam && (
                <div className="hc-dd-stage-card">
                  <div className="hc-dd-wager-top">
                    <span className="hc-dd-badge">💎 DAILY DOUBLE WAGER</span>
                    <span className="hc-dd-limit-note">
                      Min $5 • Max {formatMoney(ddMaxWager)} (
                      {ddTeam.score > (state.round === 'double-jeopardy' ? 2000 : 1000)
                        ? 'True Daily Double'
                        : 'Round Max Allowance'}
                      )
                    </span>
                  </div>

                  <div className="hc-dd-team-picker">
                    <span className="hc-mini-label">SELECT TEAM</span>
                    <div className="hc-dd-team-pills">
                      {activeTeams.map((team) => {
                        const selected = ddTeam.id === team.id;
                        return (
                          <button
                            key={team.id}
                            type="button"
                            className={`hc-dd-team-pill ${selected ? 'is-selected' : ''}`}
                            onClick={() => game.setDailyDoubleTeam(team.id)}
                          >
                            <span
                              className="hc-team-swatch"
                              style={{ backgroundColor: team.color }}
                            />
                            <strong>{team.name}</strong>
                            <span>({formatMoney(team.score)})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="hc-dd-wager-input-row">
                    <div className="hc-currency-input-wrap">
                      <span className="hc-currency-sign">$</span>
                      <input
                        id="hc-dd-wager-input"
                        type="number"
                        className="hc-dd-wager-input"
                        min={5}
                        max={ddMaxWager}
                        step={50}
                        value={activeClue.ddWager}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (Number.isFinite(raw)) {
                            game.setDailyDoubleWager(Math.max(0, Math.min(ddMaxWager, raw)));
                          }
                        }}
                        aria-label="Daily Double Wager Amount"
                      />
                    </div>

                    <div className="hc-dd-presets">
                      <button
                        type="button"
                        className="hc-btn hc-btn-subtle hc-btn-sm"
                        onClick={() => game.setDailyDoubleWager(Math.min(500, ddMaxWager))}
                      >
                        $500
                      </button>
                      <button
                        type="button"
                        className="hc-btn hc-btn-subtle hc-btn-sm"
                        onClick={() => game.setDailyDoubleWager(ddHalfWager)}
                      >
                        Half ({formatMoney(ddHalfWager)})
                      </button>
                      <button
                        type="button"
                        className="hc-btn hc-btn-amber-outline hc-btn-sm"
                        onClick={() => game.setDailyDoubleWager(ddMaxWager)}
                      >
                        🔥 True Daily Double ({formatMoney(ddMaxWager)})
                      </button>
                    </div>
                  </div>

                  <button
                    id="hc-dd-lock-wager-btn"
                    type="button"
                    className="hc-btn hc-btn-gold hc-btn-xl"
                    onClick={() =>
                      game.lockDailyDoubleWager(
                        Math.max(5, Math.min(ddMaxWager, activeClue.ddWager || 5))
                      )
                    }
                  >
                    🚀 LOCK WAGER ({formatMoney(Math.max(5, Math.min(ddMaxWager, activeClue.ddWager || 5)))}) &amp; REVEAL CLUE
                  </button>
                </div>
              )}

              {/* PHASE 3: ACTIVE CLUE JUDGING */}
              {(!activeClue.isDailyDouble || activeClue.ddPhase === 'clue') && (
                <>
                  {/* Clue & Answer Key Split */}
                  <div className="hc-clue-readout-grid">
                    <div className="hc-clue-box">
                      <span className="hc-mini-label">CLUE ON TV (READ ALOUD)</span>
                      <p className="hc-clue-text">{activeClue.clue.clue}</p>
                    </div>

                    <div className="hc-answer-key-box" aria-label="Correct Answer Key">
                      <span className="hc-answer-eyebrow">
                        ✓ CORRECT RESPONSE (HOST ONLY)
                      </span>
                      <div className="hc-answer-text">{activeClue.clue.answer}</div>
                      {activeClue.clue.funFact && (
                        <div className="hc-fun-fact-box">
                          <strong>💡 Host Fun Fact:</strong> {activeClue.clue.funFact}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clue Timer Bar */}
                  <div className="hc-clue-timer-bar">
                    <div className="hc-timer-progress-wrap">
                      <div
                        className={`hc-timer-progress-fill ${
                          activeClue.timerSecondsLeft <= 5 ? 'is-urgent' : ''
                        }`}
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              (activeClue.timerSecondsLeft / Math.max(1, activeClue.timerDuration)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <span
                      className={`hc-timer-readout ${
                        activeClue.timerActive && activeClue.timerSecondsLeft <= 5
                          ? 'is-urgent'
                          : ''
                      }`}
                    >
                      ⏱ {activeClue.timerSecondsLeft}s
                    </span>
                    <div className="hc-timer-btn-group">
                      <button
                        id="hc-clue-timer-toggle-btn"
                        type="button"
                        className={`hc-btn hc-btn-xs ${
                          activeClue.timerActive ? 'hc-btn-amber-solid' : 'hc-btn-primary'
                        }`}
                        onClick={() =>
                          activeClue.timerActive
                            ? game.stopClueTimer()
                            : game.startClueTimer(
                                activeClue.timerSecondsLeft > 0 ? activeClue.timerSecondsLeft : 15
                              )
                        }
                      >
                        {activeClue.timerActive ? '⏸ Pause (T)' : '▶ Start (T)'}
                      </button>
                      <button
                        type="button"
                        className="hc-btn hc-btn-ghost hc-btn-xs"
                        onClick={() => game.startClueTimer(15)}
                      >
                        ↺ Reset
                      </button>
                      <button
                        type="button"
                        className="hc-btn hc-btn-danger hc-btn-xs"
                        onClick={() => {
                          game.stopClueTimer();
                          game.playSound('times-up');
                          game.triggerBanner('times-up', "TIME'S UP!", activeClue.clue.answer);
                        }}
                      >
                        ⏰ Time&apos;s Up!
                      </button>
                    </div>
                  </div>

                  {/* 1-Click Team Judging Cards */}
                  <div
                    className={`hc-judge-grid cols-${
                      activeClue.isDailyDouble ? 1 : state.teamCount
                    }`}
                  >
                    {(activeClue.isDailyDouble && ddTeam ? [ddTeam] : activeTeams).map((team) => {
                      const stake = activeClue.isDailyDouble
                        ? activeClue.ddWager
                        : activeClue.clue.value;
                      const wrongPenalty =
                        state.noPenaltyMode && !activeClue.isDailyDouble ? 0 : stake;
                      const alreadyTried = activeClue.attemptedTeamIds.includes(team.id);
                      const isWinner = activeClue.resolvedByTeamId === team.id;
                      const isControlling = state.controlTeamId === team.id;
                      const clueResolved = activeClue.resolvedByTeamId !== null;

                      return (
                        <div
                          key={team.id}
                          className={`hc-judge-card ${alreadyTried ? 'is-tried' : ''} ${
                            isWinner ? 'is-winner' : ''
                          } ${isControlling ? 'is-controlling' : ''}`}
                          style={{ borderTopColor: team.color }}
                        >
                          <div className="hc-judge-card-head">
                            <div className="hc-judge-team-id">
                              <span className="hc-hotkey-chip">{team.id}</span>
                              <span className="hc-judge-team-name">{team.name}</span>
                            </div>
                            <div className="hc-judge-badges">
                              {isControlling && <span className="hc-star-tag">★ CONTROL</span>}
                              {alreadyTried && <span className="hc-tried-tag">TRIED</span>}
                              {isWinner && <span className="hc-won-tag">GOT IT ✓</span>}
                            </div>
                          </div>

                          <div className="hc-judge-card-score">
                            Current: <strong>{formatMoney(team.score)}</strong>
                          </div>

                          <div className="hc-judge-btns">
                            <button
                              id={`hc-judge-correct-${team.id}`}
                              type="button"
                              className="hc-btn hc-btn-correct"
                              disabled={clueResolved}
                              onClick={() => game.judgeClueCorrect(team.id)}
                              title={`Award +${formatMoney(stake)} to ${team.name} (Key ${team.id})`}
                            >
                              ✓ Correct (+{formatMoney(stake)})
                              <kbd className="hc-btn-kbd">{team.id}</kbd>
                            </button>

                            <button
                              id={`hc-judge-wrong-${team.id}`}
                              type="button"
                              className="hc-btn hc-btn-wrong"
                              disabled={clueResolved || alreadyTried}
                              onClick={() => game.judgeClueWrong(team.id)}
                              title={`Mark ${team.name} wrong (Shift+${team.id})`}
                            >
                              ✗ Wrong ({wrongPenalty === 0 ? '$0' : `-${formatMoney(wrongPenalty)}`})
                              <kbd className="hc-btn-kbd">⇧{team.id}</kbd>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Clue Action Row */}
                  <div className="hc-clue-footer-actions">
                    <button
                      id="hc-reveal-answer-btn"
                      type="button"
                      className={`hc-btn hc-btn-gold ${
                        activeClue.resolvedByTeamId !== null && !activeClue.answerRevealed
                          ? 'is-next-step'
                          : ''
                      }`}
                      onClick={game.revealClueAnswer}
                      disabled={activeClue.answerRevealed}
                    >
                      {activeClue.answerRevealed
                        ? '✓ Answer Revealed on TV'
                        : '👁️ Reveal Answer on TV (Space)'}
                    </button>

                    <button
                      id="hc-nobody-got-it-btn"
                      type="button"
                      className="hc-btn hc-btn-amber-outline"
                      onClick={() => {
                        if (!activeClue.answerRevealed) {
                          game.playSound('times-up');
                          game.triggerBanner('times-up', 'NO TAKERS!', activeClue.clue.answer);
                        }
                        game.closeClue(true);
                      }}
                    >
                      ⏭️ Nobody Got It (Reveal &amp; Close)
                    </button>

                    <button
                      id="hc-close-clue-btn"
                      type="button"
                      className={`hc-btn hc-btn-primary ${
                        activeClue.answerRevealed ? 'is-next-step' : ''
                      }`}
                      onClick={() => game.closeClue(true)}
                    >
                      ↩ Back to Board (Esc)
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {/* SCREEN 3: FINAL JEOPARDY DIRECTOR DECK */}
          {state.screen === 'final-jeopardy' && (
            <section className="hc-fj-deck" aria-label="Final Jeopardy Director Deck">
              {/* Phase Stepper */}
              <div className="hc-fj-stepper" role="tablist" aria-label="Final Jeopardy Phases">
                {FJ_STEPS.map((step) => {
                  const isActive = fj.phase === step.phase;
                  return (
                    <button
                      key={step.phase}
                      type="button"
                      className={`hc-fj-step-btn ${isActive ? 'is-active' : ''}`}
                      onClick={() =>
                        step.phase === 'complete'
                          ? game.goToFinale()
                          : game.setFinalJeopardyPhase(step.phase)
                      }
                    >
                      <span className="hc-fj-step-num">{step.num}</span>
                      <span>{step.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Host Reference Banner for Final Category + Answer */}
              <div className="hc-fj-ref-bar">
                <div>
                  <span className="hc-mini-label">FINAL CATEGORY</span>
                  <strong className="hc-fj-cat-title">{currentPack.finalJeopardy.category}</strong>
                </div>
                <div className="hc-fj-ref-answer">
                  <span className="hc-mini-label">HOST ANSWER KEY</span>
                  <strong>{currentPack.finalJeopardy.answer}</strong>
                </div>
              </div>

              {/* PHASE 1: SHOW CATEGORY */}
              {fj.phase === 'category' && (
                <div className="hc-fj-stage-box">
                  <span className="hc-kicker">STEP 1 • CATEGORY ON TV</span>
                  <h2 className="hc-fj-hero-cat">{currentPack.finalJeopardy.category}</h2>
                  <p className="hc-fj-hint">
                    Announce the Final Jeopardy! category to the room. Give teams a moment to
                    discuss their strategy, then open Wager Collection!
                  </p>
                  <button
                    id="hc-fj-open-wagers-btn"
                    type="button"
                    className="hc-btn hc-btn-gold hc-btn-xl"
                    onClick={() => game.setFinalJeopardyPhase('wagers')}
                  >
                    💰 Step 2: Collect Team Wagers →
                  </button>
                </div>
              )}

              {/* PHASE 2: COLLECT WAGERS */}
              {fj.phase === 'wagers' && (
                <div className="hc-fj-wagers-area">
                  <div className={`hc-fj-teams-grid cols-${state.teamCount}`}>
                    {activeTeams.map((team) => {
                      const maxWager = computeFinalJeopardyMaxWager(
                        team.score,
                        state.noPenaltyMode
                      );
                      const currentWager = fj.wagers[team.id] ?? 0;
                      const locked = Boolean(fj.wagerLocked[team.id]);
                      const hasSpiritFloor = team.score <= 0 && state.noPenaltyMode;

                      return (
                        <div
                          key={team.id}
                          className={`hc-fj-wager-card ${locked ? 'is-locked' : ''}`}
                          style={{ borderTopColor: team.color }}
                        >
                          <div className="hc-fj-card-head">
                            <strong>{team.name}</strong>
                            <span className="hc-fj-score-chip">{formatMoney(team.score)}</span>
                          </div>

                          {hasSpiritFloor && (
                            <div className="hc-spirit-badge">
                              🎄 Holiday Spirit ${HOLIDAY_SPIRIT_FJ_FLOOR} Floor!
                            </div>
                          )}
                          {team.score <= 0 && !state.noPenaltyMode && (
                            <div className="hc-classic-zero-note">
                              Classic mode: $0 max (enable Family Mode for $500 stake)
                            </div>
                          )}

                          <div className="hc-fj-wager-controls">
                            <div className="hc-currency-input-wrap hc-currency-sm">
                              <span className="hc-currency-sign">$</span>
                              <input
                                type="number"
                                min={0}
                                max={maxWager}
                                step={50}
                                disabled={locked}
                                value={currentWager}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (Number.isFinite(val)) {
                                    game.setFinalWager(team.id, Math.max(0, Math.min(maxWager, val)));
                                  }
                                }}
                                aria-label={`${team.name} Final Jeopardy Wager`}
                              />
                            </div>

                            <div className="hc-fj-quick-btns">
                              <button
                                type="button"
                                className="hc-btn hc-btn-ghost hc-btn-xs"
                                disabled={locked}
                                onClick={() => game.setFinalWager(team.id, 0)}
                              >
                                $0
                              </button>
                              <button
                                type="button"
                                className="hc-btn hc-btn-amber-outline hc-btn-xs"
                                disabled={locked}
                                onClick={() => game.setFinalWager(team.id, maxWager)}
                              >
                                All-In ({formatMoney(maxWager)})
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            className={`hc-btn hc-btn-sm hc-btn-block ${
                              locked ? 'hc-btn-emerald' : 'hc-btn-subtle'
                            }`}
                            onClick={() => game.toggleFinalWagerLock(team.id)}
                          >
                            {locked ? '🔒 Wager Locked ✓ (Click to Edit)' : '🔓 Lock Wager'}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hc-fj-footer-bar">
                    <button
                      type="button"
                      className="hc-btn hc-btn-subtle"
                      onClick={game.lockAllFinalWagers}
                    >
                      🔒 Lock All Wagers
                    </button>
                    <button
                      id="hc-fj-reveal-clue-btn"
                      type="button"
                      className="hc-btn hc-btn-gold hc-btn-lg"
                      onClick={() => {
                        game.lockAllFinalWagers();
                        game.setFinalJeopardyPhase('clue');
                      }}
                    >
                      🎬 Lock All &amp; Reveal Final Clue →
                    </button>
                  </div>
                </div>
              )}

              {/* PHASE 3: CLUE & 30s THINK MUSIC */}
              {fj.phase === 'clue' && (
                <div className="hc-fj-clue-area">
                  <div className="hc-clue-readout-grid">
                    <div className="hc-clue-box">
                      <span className="hc-mini-label">FINAL JEOPARDY! CLUE (ON TV)</span>
                      <p className="hc-clue-text">{currentPack.finalJeopardy.clue}</p>
                    </div>
                    <div className="hc-answer-key-box">
                      <span className="hc-answer-eyebrow">✓ CORRECT RESPONSE (HOST ONLY)</span>
                      <div className="hc-answer-text">{currentPack.finalJeopardy.answer}</div>
                      {currentPack.finalJeopardy.funFact && (
                        <div className="hc-fun-fact-box">
                          <strong>💡 Fun Fact:</strong> {currentPack.finalJeopardy.funFact}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Giant 30s Think Music Controls */}
                  <div className="hc-fj-think-bar">
                    <button
                      id="hc-fj-think-btn"
                      type="button"
                      className={`hc-btn hc-btn-lg ${
                        fj.timerActive ? 'hc-btn-amber-solid' : 'hc-btn-gold'
                      }`}
                      onClick={() =>
                        fj.timerActive
                          ? game.stopFinalTimer()
                          : game.startFinalTimer(fj.timerSecondsLeft > 0 ? fj.timerSecondsLeft : 30)
                      }
                    >
                      {fj.timerActive
                        ? `⏸ Pause Think! Music (${fj.timerSecondsLeft}s left)`
                        : `🎵 Start 30s Think! Countdown (${fj.timerSecondsLeft}s)`}
                    </button>

                    <button
                      type="button"
                      className="hc-btn hc-btn-ghost"
                      onClick={() => game.startFinalTimer(30)}
                    >
                      ↺ Restart 30s
                    </button>

                    <button
                      id="hc-fj-begin-reveal-btn"
                      type="button"
                      className="hc-btn hc-btn-primary hc-btn-lg"
                      onClick={() => {
                        game.stopFinalTimer();
                        game.setFinalJeopardyPhase('reveal');
                      }}
                    >
                      🎭 Step 4: Reveal Teams →
                    </button>
                  </div>

                  {/* Optional Written Responses Entry */}
                  <div className="hc-fj-responses-strip">
                    <span className="hc-mini-label">
                      OPTIONAL: TYPE EACH TEAM&apos;S WRITTEN ANSWER BEFORE REVEAL
                    </span>
                    <div className={`hc-fj-responses-grid cols-${state.teamCount}`}>
                      {activeTeams.map((team) => (
                        <label key={team.id} className="hc-fj-response-field">
                          <span>
                            <span
                              className="hc-team-swatch"
                              style={{ backgroundColor: team.color }}
                            />
                            {team.name} (Wager: {formatMoney(fj.wagers[team.id] ?? 0)})
                          </span>
                          <input
                            type="text"
                            value={fj.responses[team.id] ?? ''}
                            onChange={(e) => game.setFinalResponse(team.id, e.target.value)}
                            placeholder="What is...?"
                            maxLength={64}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* PHASE 4 & 5: DRAMATIC TEAM REVEALS */}
              {(fj.phase === 'reveal' || fj.phase === 'complete') && (
                <div className="hc-fj-reveal-area">
                  <div className="hc-fj-reveal-note">
                    Ordered lowest → highest score (classic TV reveal order!). Spotlight a team,
                    mark ✓ Correct or ✗ Wrong, then Reveal on TV!
                  </div>

                  <div className={`hc-fj-reveal-grid cols-${state.teamCount}`}>
                    {orderedRevealTeams.map((team, orderIdx) => {
                      const wager = fj.wagers[team.id] ?? 0;
                      const verdict = fj.judged[team.id] ?? null;
                      const isRevealed = fj.revealedTeams.includes(team.id);
                      const isSpotlight = fj.activeRevealTeamId === team.id;

                      return (
                        <div
                          key={team.id}
                          className={`hc-fj-reveal-card ${isSpotlight ? 'is-spotlight' : ''} ${
                            isRevealed ? 'is-revealed' : ''
                          }`}
                          style={{ borderTopColor: team.color }}
                        >
                          <div className="hc-fj-card-head">
                            <div>
                              <span className="hc-order-pill">#{orderIdx + 1}</span>{' '}
                              <strong>{team.name}</strong>
                            </div>
                            <span className="hc-fj-score-chip">{formatMoney(team.score)}</span>
                          </div>

                          <div className="hc-fj-reveal-meta">
                            <span>Wager: <strong>{formatMoney(wager)}</strong></span>
                            {isRevealed && <span className="hc-won-tag">ON TV ✓</span>}
                          </div>

                          <input
                            type="text"
                            className="hc-fj-inline-resp"
                            value={fj.responses[team.id] ?? ''}
                            onChange={(e) => game.setFinalResponse(team.id, e.target.value)}
                            placeholder="Team's written answer..."
                            maxLength={64}
                          />

                          <div className="hc-fj-reveal-btns">
                            <button
                              type="button"
                              className={`hc-btn hc-btn-xs ${
                                isSpotlight ? 'hc-btn-amber-solid' : 'hc-btn-subtle'
                              }`}
                              onClick={() => {
                                if (verdict === null && !isRevealed) {
                                  game.revealFinalTeam(team.id);
                                } else {
                                  game.playSound('drumroll');
                                  game.triggerBanner(
                                    'final-jeopardy',
                                    `${team.name}'S FINAL ANSWER`,
                                    `Wagered ${formatMoney(wager)}`,
                                    team.id
                                  );
                                }
                              }}
                              title="Spotlight this team on TV with drumroll"
                            >
                              🔦 Spotlight
                            </button>

                            <button
                              type="button"
                              className={`hc-btn hc-btn-xs ${
                                verdict === 'correct' ? 'hc-btn-correct is-picked' : 'hc-btn-correct'
                              }`}
                              onClick={() => game.judgeFinalTeam(team.id, 'correct')}
                            >
                              ✓ +{formatMoney(wager)}
                            </button>

                            <button
                              type="button"
                              className={`hc-btn hc-btn-xs ${
                                verdict === 'wrong' ? 'hc-btn-wrong is-picked' : 'hc-btn-wrong'
                              }`}
                              onClick={() => game.judgeFinalTeam(team.id, 'wrong')}
                            >
                              ✗ -{formatMoney(wager)}
                            </button>
                          </div>

                          <button
                            type="button"
                            className={`hc-btn hc-btn-sm hc-btn-block ${
                              isRevealed
                                ? 'hc-btn-emerald'
                                : verdict !== null
                                  ? 'hc-btn-gold'
                                  : 'hc-btn-subtle'
                            }`}
                            disabled={isRevealed}
                            onClick={() => game.revealFinalTeam(team.id)}
                          >
                            {isRevealed
                              ? '✓ Revealed on TV'
                              : verdict === null
                                ? '🔦 Spotlight (Mark ✓/✗ to Score)'
                                : `📺 Reveal ${verdict === 'correct' ? '✓' : '✗'} on TV`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hc-fj-footer-bar">
                    <button
                      type="button"
                      className="hc-btn hc-btn-primary"
                      onClick={game.revealNextFinalTeam}
                      disabled={fj.revealedTeams.length >= activeTeams.length}
                    >
                      ▶ Reveal Next Team (Space)
                    </button>
                    <button
                      id="hc-fj-grand-finale-btn"
                      type="button"
                      className={`hc-btn hc-btn-gold hc-btn-lg ${
                        fj.revealedTeams.length >= activeTeams.length ? 'is-next-step' : ''
                      }`}
                      onClick={game.goToFinale}
                    >
                      🏆 LAUNCH GRAND FINALE CELEBRATION!
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SCREEN 4: GRAND FINALE DIRECTOR CARD */}
          {state.screen === 'finale' && (
            <section className="hc-launch-card is-finale" aria-label="Grand Finale Celebration">
              <span className="hc-kicker">ON AIR • GRAND FINALE CELEBRATION</span>
              <h1 className="hc-launch-title">
                {winners.length > 1
                  ? `🏆 TIE CHAMPIONS: ${winners.map((w) => w.name).join(' & ')}!`
                  : `🏆 ${winners[0]?.name ?? 'CHAMPION'} WINS HOLIDAY JEOPARDY!`}
              </h1>

              <div className="hc-finale-podium-list">
                {rankedTeams.map((team, idx) => (
                  <div
                    key={team.id}
                    className={`hc-finale-row ${idx === 0 ? 'is-champ' : ''}`}
                    style={{ borderLeftColor: team.color }}
                  >
                    <span className="hc-finale-rank">
                      {idx === 0 ? '👑 1st' : idx === 1 ? '🥈 2nd' : idx === 2 ? '🥉 3rd' : '4th'}
                    </span>
                    <div className="hc-finale-team-info">
                      <strong>{team.name}</strong>
                      <span>
                        {team.cluesWon} clues won • Best clue: {formatMoney(team.biggestWin)}
                      </span>
                    </div>
                    <span className="hc-finale-score">{formatMoney(team.score)}</span>
                  </div>
                ))}
              </div>

              <div className="hc-hero-actions">
                <button
                  type="button"
                  className="hc-btn hc-btn-gold hc-btn-lg"
                  onClick={() => game.playSound('fanfare')}
                >
                  🎺 Replay Holiday Fanfare
                </button>
                <button
                  type="button"
                  className="hc-btn hc-btn-primary hc-btn-lg"
                  onClick={onOpenPackPicker}
                >
                  📦 Play Another Holiday Pack
                </button>
                <button
                  type="button"
                  className="hc-btn hc-btn-subtle hc-btn-lg"
                  onClick={game.resumeShow}
                >
                  ↩ Back to Board
                </button>
                <button
                  type="button"
                  className="hc-btn hc-btn-ghost hc-btn-lg"
                  onClick={() => setNewGameModalOpen(true)}
                >
                  🔄 Start New Game
                </button>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT SIDEBAR (ALWAYS VISIBLE) */}
        <aside className="hc-right-col" aria-label="Team Scoreboard & Studio Soundboard">
          {/* PANEL A: TEAM SCOREBOARD & BOARD CONTROL */}
          <section className="hc-panel hc-teams-panel">
            <div className="hc-panel-head">
              <div className="hc-panel-title-group">
                <span className="hc-panel-title">TEAMS &amp; BOARD CONTROL</span>
                <span className="hc-panel-edit-hint" title="Click any team name to edit live">
                  ✏️ Editable
                </span>
              </div>
              <div
                className="hc-segmented hc-segmented-xs"
                role="radiogroup"
                aria-label="Team Count"
              >
                {([2, 3, 4] as TeamCount[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={state.teamCount === count}
                    className={state.teamCount === count ? 'is-selected' : ''}
                    onClick={() => game.setTeamCount(count)}
                  >
                    {count}T
                  </button>
                ))}
              </div>
            </div>

            <div className="hc-sidebar-teams">
              {activeTeams.map((team) => {
                const hasControl = state.controlTeamId === team.id;
                const isEditingScore = editingScoreTeamId === team.id;

                return (
                  <div
                    key={team.id}
                    className={`hc-sidebar-team-card ${hasControl ? 'is-controlling' : ''}`}
                    style={
                      {
                        borderLeftColor: team.color,
                        '--team-accent': team.color,
                      } as CSSProperties
                    }
                  >
                    <div className="hc-sb-team-top">
                      <button
                        type="button"
                        className={`hc-control-star-btn ${hasControl ? 'is-active' : ''}`}
                        onClick={() => game.setControlTeam(team.id)}
                        title={
                          hasControl
                            ? `${team.name} has board control`
                            : `Give board control to ${team.name}`
                        }
                        aria-label={`Set board control to ${team.name}`}
                      >
                        ★
                      </button>

                      <button
                        type="button"
                        className="hc-sb-color-dot"
                        style={{ backgroundColor: team.color }}
                        onClick={(e) => {
                          e.stopPropagation();
                          cycleTeamColor(team.id, team.color);
                        }}
                        title="Click to cycle team accent color"
                        aria-label={`Change Team ${team.id} color`}
                      />

                      <div className="hc-sidebar-name-wrap">
                        <input
                          id={`hc-team-${team.id}-name`}
                          type="text"
                          className="hc-sidebar-name-input"
                          value={team.name}
                          onChange={(e) => game.setTeamName(team.id, e.target.value)}
                          onBlur={(e) => {
                            if (!e.target.value.trim()) {
                              game.setTeamName(team.id, `TEAM ${team.id}`);
                            }
                          }}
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
                          title="Click to edit team name live"
                        />
                        <span className="hc-sb-pencil" aria-hidden="true">
                          ✏️
                        </span>
                      </div>

                      <span className="hc-sb-team-key" title={`Hotkey ${team.id} = Correct`}>
                        #{team.id}
                      </span>
                    </div>

                    <div className="hc-sb-team-bottom">
                      {isEditingScore ? (
                        <input
                          type="number"
                          className="hc-sb-score-input"
                          value={editingScoreDraft}
                          autoFocus
                          onChange={(e) => setEditingScoreDraft(e.target.value)}
                          onBlur={() => commitDirectScoreEdit(team.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitDirectScoreEdit(team.id);
                            if (e.key === 'Escape') setEditingScoreTeamId(null);
                          }}
                          aria-label={`Edit ${team.name} exact score`}
                        />
                      ) : (
                        <button
                          type="button"
                          className={`hc-sb-score-btn ${team.score < 0 ? 'is-negative' : ''}`}
                          onClick={() => startDirectScoreEdit(team.id, team.score)}
                          title="Click to type an exact score"
                        >
                          {formatMoney(team.score)}
                        </button>
                      )}

                      <div className="hc-sb-nudges">
                        <button
                          type="button"
                          className="hc-nudge-btn"
                          onClick={() => game.adjustTeamScore(team.id, -100)}
                          title={`Subtract $100 from ${team.name}`}
                        >
                          -100
                        </button>
                        <button
                          type="button"
                          className="hc-nudge-btn is-plus"
                          onClick={() => game.adjustTeamScore(team.id, 100)}
                          title={`Add $100 to ${team.name}`}
                        >
                          +100
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* PANEL B: LIVE STUDIO SOUNDBOARD */}
          <section className="hc-panel hc-soundboard-panel">
            <div className="hc-panel-head">
              <span className="hc-panel-title">LIVE STUDIO SOUNDBOARD</span>
              {effectiveMusicPlaying && effectiveMusicId && (
                <span className="hc-music-live-pill">♪ Playing</span>
              )}
            </div>

            <div className="hc-sfx-pads-2col">
              {SOUNDBOARD_PADS.map((pad) => {
                const isActiveMusic =
                  pad.isMusic && effectiveMusicPlaying && effectiveMusicId === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    className={`hc-sfx-pad ${isActiveMusic ? 'is-active' : ''} ${
                      pad.isStop ? 'hc-sfx-stop' : ''
                    }`}
                    onClick={() => {
                      if (pad.id === 'STOP_MUSIC') {
                        game.stopMusic();
                      } else {
                        game.playSound(pad.id);
                      }
                    }}
                    title={pad.shortcut ? `Shortcut: ${pad.shortcut}` : pad.label}
                  >
                    <span>{pad.label}</span>
                    {pad.shortcut && <kbd className="hc-pad-kbd">{pad.shortcut}</kbd>}
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </main>

      {/* NEW GAME / RESET CONFIRMATION MODAL */}
      {newGameModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-game-modal-title"
          onClick={(e) => e.target === e.currentTarget && setNewGameModalOpen(false)}
        >
          <div className="modal-card modal-card-sm">
            <div className="modal-header">
              <div>
                <h2 id="new-game-modal-title" className="modal-title">
                  🔄 New Game &amp; Reset Options
                </h2>
                <p className="modal-subtitle">
                  Choose safely without accidentally wiping your family&apos;s scores.
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setNewGameModalOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="home-reset-options">
              <button
                type="button"
                className="home-reset-option"
                onClick={() => {
                  game.goToTitle();
                  setNewGameModalOpen(false);
                }}
              >
                <strong>🏠 Return to Title Screen (Keep Scores)</strong>
                <span>Shows the festive Title Screen on TV while keeping all scores &amp; board state.</span>
              </button>

              <button
                type="button"
                className="home-reset-option"
                onClick={() => {
                  game.resetBoardCurrentRound();
                  setNewGameModalOpen(false);
                }}
              >
                <strong>↺ Reset Current Round Board Only</strong>
                <span>Restores all 30 tiles in this round to unplayed while keeping team scores.</span>
              </button>

              <button
                type="button"
                className="home-reset-option"
                onClick={() => {
                  game.resetScoresOnly();
                  setNewGameModalOpen(false);
                }}
              >
                <strong>💲 Reset All Team Scores to $0</strong>
                <span>Zeroes team scores while staying on the current board (Undo still works).</span>
              </button>

              <button
                type="button"
                className="home-reset-option is-danger"
                onClick={() => {
                  game.resetFullGame();
                  setNewGameModalOpen(false);
                }}
              >
                <strong>🔥 Full New Game Reset</strong>
                <span>
                  Zeroes all scores, clears both rounds &amp; Final Jeopardy, and returns to Title
                  Screen fresh. (Custom packs are preserved.)
                </span>
              </button>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="modal-btn modal-btn-ghost"
                onClick={() => setNewGameModalOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
