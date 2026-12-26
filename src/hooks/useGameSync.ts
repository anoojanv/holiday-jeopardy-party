import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAME_PACKS } from '../data/gamePacks';
import type {
  ActiveClueState,
  AudioTarget,
  BroadcastBannerEvent,
  BroadcastBannerKind,
  CustomPackInput,
  FinalJeopardyJudgment,
  FinalJeopardyPhase,
  FinalJeopardyResult,
  FinalJeopardyState,
  GameController,
  GamePack,
  GameState,
  RoundBoard,
  RoundType,
  ScreenMode,
  SoundId,
  SyncMessage,
  SyncSoundCommand,
  TeamCount,
  TeamId,
  TeamState,
  ViewMode,
} from '../types/game';
import { soundEngine } from '../utils/soundEngine';

export const STORAGE_KEY = 'holiday-jeopardy-state-v4';
export const CUSTOM_PACKS_KEY = 'holiday-jeopardy-custom-packs-v1';
export const SOUND_STORAGE_KEY = 'holiday-jeopardy-sound-event-v1';
export const CHANNEL_NAME = 'holiday-jeopardy-sync-v3';
export const HOLIDAY_SPIRIT_FJ_FLOOR = 500;

const MAX_UNDO = 30;
const BANNER_DURATION_MS = 2600;
const PEER_TIMEOUT_MS = 5200;
const HEARTBEAT_INTERVAL_MS = 1500;
const DEFAULT_CLUE_TIMER_SEC = 8;
const DEFAULT_DD_TIMER_SEC = 10;
const DEFAULT_FINAL_TIMER_SEC = 30;

export const DEFAULT_TEAMS: TeamState[] = [
  { id: 1, name: 'TINSEL TITANS', score: 0, color: '#ef4444', cluesWon: 0, biggestWin: 0 },
  { id: 2, name: 'SNOWFLAKE SQUAD', score: 0, color: '#38bdf8', cluesWon: 0, biggestWin: 0 },
  { id: 3, name: 'MISTLETOE CREW', score: 0, color: '#10b981', cluesWon: 0, biggestWin: 0 },
  { id: 4, name: 'CANDY CANE CLUB', score: 0, color: '#f59e0b', cluesWon: 0, biggestWin: 0 },
];

// -----------------------------------------------------------------------------
// URL & View Mode Helpers
// -----------------------------------------------------------------------------

export function getViewUrl(view: ViewMode): string {
  if (typeof window === 'undefined') return view === 'all' ? './' : `./?view=${view}`;
  const url = new URL(window.location.href);
  if (view === 'all') {
    url.searchParams.delete('view');
  } else {
    url.searchParams.set('view', view);
  }
  return url.toString();
}

export function getInitialViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'all';
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view')?.toLowerCase();
  if (view === 'tv') return 'tv';
  if (view === 'host') return 'host';
  return 'all';
}

// -----------------------------------------------------------------------------
// Pure Game-Engine Helpers (exported for unit tests & readiness gate)
// -----------------------------------------------------------------------------

export function clueKey(round: RoundType, categoryIndex: number, clueIndex: number): string {
  return `${round}:${categoryIndex}:${clueIndex}`;
}

export function computeMaxDailyDoubleWager(teamScore: number, round: RoundType): number {
  const roundMax = round === 'double-jeopardy' ? 2000 : 1000;
  const safeScore = Number.isFinite(teamScore) ? Math.floor(teamScore) : 0;
  return Math.max(roundMax, safeScore);
}

export function computeClueScoreDelta(
  clueValue: number,
  isDailyDouble: boolean,
  ddWager: number,
  isCorrect: boolean,
  noPenaltyMode: boolean
): number {
  const raw = isDailyDouble ? ddWager : clueValue;
  const amount = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  if (isCorrect) return amount;
  // Daily Doubles ALWAYS wager even in Family Friendly Mode
  if (isDailyDouble) return -amount;
  return noPenaltyMode ? 0 : -amount;
}

export function computeFinalJeopardyMaxWager(
  teamScore: number,
  noPenaltyMode: boolean
): number {
  const safeScore = Number.isFinite(teamScore) ? Math.floor(teamScore) : 0;
  if (safeScore > 0) return safeScore;
  return noPenaltyMode ? HOLIDAY_SPIRIT_FJ_FLOOR : 0;
}

export function computeFinalJeopardyResult(
  teamScore: number,
  wager: number,
  verdict: FinalJeopardyJudgment,
  noPenaltyMode: boolean
): FinalJeopardyResult {
  const safeScore = Number.isFinite(teamScore) ? Math.round(teamScore) : 0;
  const maxWager = computeFinalJeopardyMaxWager(safeScore, noPenaltyMode);
  const rawWager = Number.isFinite(wager) ? Math.round(wager) : 0;
  const clampedWager = Math.max(0, Math.min(maxWager, rawWager));
  let delta = 0;
  if (verdict === 'correct') delta = clampedWager;
  else if (verdict === 'wrong') delta = -clampedWager;
  return {
    clampedWager,
    delta,
    newScore: safeScore + delta,
  };
}

export function advanceUsedClue(
  usedClueKeys: string[],
  round: RoundType,
  categoryIndex: number,
  clueIndex: number
): string[] {
  const key = clueKey(round, categoryIndex, clueIndex);
  if (usedClueKeys.includes(key)) return usedClueKeys;
  return [...usedClueKeys, key];
}

export function createInitialFinalJeopardyState(): FinalJeopardyState {
  return {
    phase: 'category',
    wagers: { 1: 0, 2: 0, 3: 0, 4: 0 },
    wagerLocked: { 1: false, 2: false, 3: false, 4: false },
    responses: { 1: '', 2: '', 3: '', 4: '' },
    judged: { 1: null, 2: null, 3: null, 4: null },
    revealedTeams: [],
    activeRevealTeamId: null,
    timerActive: false,
    timerSecondsLeft: DEFAULT_FINAL_TIMER_SEC,
    timerDuration: DEFAULT_FINAL_TIMER_SEC,
  };
}

export function createInitialGameState(
  customPacks: GamePack[] = [],
  builtInPacks: GamePack[] = GAME_PACKS
): GameState {
  const defaultPackId = builtInPacks[0]?.id ?? customPacks[0]?.id ?? 'christmas-classics';
  return {
    screen: 'title',
    packId: defaultPackId,
    round: 'jeopardy',
    teams: DEFAULT_TEAMS.slice(0, 3).map((t) => ({ ...t })),
    teamCount: 3,
    controlTeamId: 1,
    usedClueKeys: [],
    activeClue: null,
    finalJeopardy: createInitialFinalJeopardyState(),
    noPenaltyMode: true,
    snowEnabled: true,
    intermission: false,
    audioTarget: 'tv',
    musicVolume: 0.7,
    sfxVolume: 1.0,
    isMuted: false,
    banner: null,
    customPacks,
    boardVisitKey: 1,
    lastUpdated: 0,
  };
}

function clampUnit(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

function isValidTeamId(val: unknown, teamCount: TeamCount): val is TeamId {
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= 1 &&
    val <= teamCount
  );
}

function isValidPack(raw: unknown): raw is GamePack {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Partial<GamePack>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.title === 'string' &&
    p.title.trim().length > 0 &&
    Boolean(
      p.jeopardyRound &&
        Array.isArray(p.jeopardyRound.categories) &&
        p.jeopardyRound.categories.length >= 5 &&
        p.jeopardyRound.categories.length <= 6
    ) &&
    Boolean(
      p.doubleJeopardyRound &&
        Array.isArray(p.doubleJeopardyRound.categories) &&
        p.doubleJeopardyRound.categories.length >= 5 &&
        p.doubleJeopardyRound.categories.length <= 6
    ) &&
    Boolean(
      p.finalJeopardy &&
        typeof p.finalJeopardy.category === 'string' &&
        typeof p.finalJeopardy.clue === 'string' &&
        typeof p.finalJeopardy.answer === 'string'
    )
  );
}

function sanitizeTeams(raw: unknown, teamCount: TeamCount): TeamState[] {
  const arr = Array.isArray(raw) ? raw : [];
  const result: TeamState[] = [];
  for (let i = 0; i < teamCount; i += 1) {
    const id = (i + 1) as TeamId;
    const preset = DEFAULT_TEAMS[i];
    const found = arr.find(
      (item): item is Partial<TeamState> =>
        Boolean(item && typeof item === 'object' && (item as Partial<TeamState>).id === id)
    );
    const name =
      typeof found?.name === 'string' && found.name.trim()
        ? found.name.trim().slice(0, 24)
        : preset.name;
    const score =
      typeof found?.score === 'number' && Number.isFinite(found.score)
        ? Math.max(-999999, Math.min(999999, Math.round(found.score)))
        : 0;
    const color =
      typeof found?.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(found.color.trim())
        ? found.color.trim()
        : preset.color;
    const cluesWon =
      typeof found?.cluesWon === 'number' && Number.isFinite(found.cluesWon)
        ? Math.max(0, Math.round(found.cluesWon))
        : 0;
    const biggestWin =
      typeof found?.biggestWin === 'number' && Number.isFinite(found.biggestWin)
        ? Math.max(0, Math.round(found.biggestWin))
        : 0;
    result.push({ id, name, score, color, cluesWon, biggestWin });
  }
  return result;
}

function sanitizeFinalJeopardy(
  raw: unknown,
  teamCount: TeamCount,
  preserveTimerActive = false
): FinalJeopardyState {
  const base = createInitialFinalJeopardyState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<FinalJeopardyState>;

  const phase: FinalJeopardyPhase =
    obj.phase === 'category' ||
    obj.phase === 'wagers' ||
    obj.phase === 'clue' ||
    obj.phase === 'reveal' ||
    obj.phase === 'complete'
      ? obj.phase
      : 'category';

  const wagers: Record<number, number> = {};
  const wagerLocked: Record<number, boolean> = {};
  const responses: Record<number, string> = {};
  const judged: Record<number, FinalJeopardyJudgment> = {};

  for (let id = 1; id <= 4; id += 1) {
    const rawW = obj.wagers?.[id];
    wagers[id] =
      typeof rawW === 'number' && Number.isFinite(rawW)
        ? Math.max(0, Math.min(999999, Math.round(rawW)))
        : 0;
    wagerLocked[id] = Boolean(obj.wagerLocked?.[id]);
    const rawResp = obj.responses?.[id];
    responses[id] = typeof rawResp === 'string' ? rawResp.slice(0, 140) : '';
    const rawJ = obj.judged?.[id];
    judged[id] = rawJ === 'correct' || rawJ === 'wrong' ? rawJ : null;
  }

  const revealedTeams: TeamId[] = Array.isArray(obj.revealedTeams)
    ? Array.from(
        new Set(
          obj.revealedTeams.filter((id): id is TeamId => isValidTeamId(id, teamCount))
        )
      )
    : [];

  const activeRevealTeamId: TeamId | null = isValidTeamId(obj.activeRevealTeamId, teamCount)
    ? obj.activeRevealTeamId
    : null;

  const timerDuration =
    typeof obj.timerDuration === 'number' && Number.isFinite(obj.timerDuration)
      ? Math.max(5, Math.min(120, Math.round(obj.timerDuration)))
      : DEFAULT_FINAL_TIMER_SEC;
  const timerSecondsLeft =
    typeof obj.timerSecondsLeft === 'number' && Number.isFinite(obj.timerSecondsLeft)
      ? Math.max(0, Math.min(timerDuration, Math.round(obj.timerSecondsLeft)))
      : timerDuration;

  return {
    phase,
    wagers,
    wagerLocked,
    responses,
    judged,
    revealedTeams,
    activeRevealTeamId,
    timerActive: preserveTimerActive ? Boolean(obj.timerActive) : false,
    timerSecondsLeft,
    timerDuration,
  };
}

function sanitizeActiveClue(
  raw: unknown,
  teamCount: TeamCount,
  preserveTimerActive = false
): ActiveClueState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ActiveClueState>;
  if (
    typeof obj.categoryIndex !== 'number' ||
    !Number.isInteger(obj.categoryIndex) ||
    obj.categoryIndex < 0 ||
    obj.categoryIndex > 5 ||
    typeof obj.clueIndex !== 'number' ||
    !Number.isInteger(obj.clueIndex) ||
    obj.clueIndex < 0 ||
    obj.clueIndex > 4 ||
    !obj.clue ||
    typeof obj.clue !== 'object' ||
    typeof obj.clue.clue !== 'string' ||
    typeof obj.clue.answer !== 'string'
  ) {
    return null;
  }

  const ddPhase =
    obj.ddPhase === 'splash' || obj.ddPhase === 'wager' || obj.ddPhase === 'clue'
      ? obj.ddPhase
      : obj.isDailyDouble
        ? 'splash'
        : 'clue';

  const timerDuration =
    typeof obj.timerDuration === 'number' && Number.isFinite(obj.timerDuration)
      ? Math.max(3, Math.min(60, Math.round(obj.timerDuration)))
      : DEFAULT_CLUE_TIMER_SEC;

  const timerSecondsLeft =
    typeof obj.timerSecondsLeft === 'number' && Number.isFinite(obj.timerSecondsLeft)
      ? Math.max(0, Math.min(timerDuration, Math.round(obj.timerSecondsLeft)))
      : timerDuration;

  const attemptedTeamIds: TeamId[] = Array.isArray(obj.attemptedTeamIds)
    ? Array.from(
        new Set(
          obj.attemptedTeamIds.filter((id): id is TeamId => isValidTeamId(id, teamCount))
        )
      )
    : [];

  return {
    categoryIndex: obj.categoryIndex,
    clueIndex: obj.clueIndex,
    clue: {
      id: typeof obj.clue.id === 'string' ? obj.clue.id : `clue-${obj.categoryIndex}-${obj.clueIndex}`,
      value:
        typeof obj.clue.value === 'number' && Number.isFinite(obj.clue.value)
          ? Math.max(0, Math.round(obj.clue.value))
          : (obj.clueIndex + 1) * 200,
      clue: obj.clue.clue,
      answer: obj.clue.answer,
      funFact: typeof obj.clue.funFact === 'string' ? obj.clue.funFact : undefined,
      isDailyDouble: Boolean(obj.clue.isDailyDouble),
      categoryNote: typeof obj.clue.categoryNote === 'string' ? obj.clue.categoryNote : undefined,
    },
    categoryTitle: typeof obj.categoryTitle === 'string' ? obj.categoryTitle : 'HOLIDAY TRIVIA',
    isDailyDouble: Boolean(obj.isDailyDouble),
    ddPhase,
    ddTeamId: isValidTeamId(obj.ddTeamId, teamCount) ? obj.ddTeamId : null,
    ddWager:
      typeof obj.ddWager === 'number' && Number.isFinite(obj.ddWager)
        ? Math.max(0, Math.min(999999, Math.round(obj.ddWager)))
        : 0,
    answerRevealed: Boolean(obj.answerRevealed),
    attemptedTeamIds,
    resolvedByTeamId: isValidTeamId(obj.resolvedByTeamId, teamCount)
      ? obj.resolvedByTeamId
      : null,
    timerActive: preserveTimerActive ? Boolean(obj.timerActive) : false,
    timerSecondsLeft,
    timerDuration,
  };
}

const CLUE_KEY_RE = /^(jeopardy|double-jeopardy):[0-5]:[0-4]$/;

export function sanitizeGameState(
  raw: unknown,
  builtInPacks: GamePack[] = GAME_PACKS,
  options?: { preserveTransient?: boolean; fallbackCustomPacks?: GamePack[] }
): GameState {
  const fallbackCustom = options?.fallbackCustomPacks ?? [];
  const base = createInitialGameState(fallbackCustom, builtInPacks);
  if (!raw || typeof raw !== 'object') return base;

  const parsed = raw as Partial<GameState>;
  const preserveTransient = Boolean(options?.preserveTransient);

  const customPacks: GamePack[] = Array.isArray(parsed.customPacks)
    ? parsed.customPacks.filter(isValidPack)
    : fallbackCustom;

  const allPacks = [...builtInPacks, ...customPacks];
  const validPackId =
    typeof parsed.packId === 'string' && allPacks.some((p) => p.id === parsed.packId)
      ? parsed.packId
      : allPacks[0]?.id ?? base.packId;

  const teamCount: TeamCount =
    parsed.teamCount === 2 || parsed.teamCount === 3 || parsed.teamCount === 4
      ? parsed.teamCount
      : 3;

  const teams = sanitizeTeams(parsed.teams, teamCount);
  const controlTeamId: TeamId = isValidTeamId(parsed.controlTeamId, teamCount)
    ? parsed.controlTeamId
    : 1;

  const screen: ScreenMode =
    parsed.screen === 'title' ||
    parsed.screen === 'board' ||
    parsed.screen === 'final-jeopardy' ||
    parsed.screen === 'finale'
      ? parsed.screen
      : 'title';

  const round: RoundType =
    parsed.round === 'double-jeopardy' ? 'double-jeopardy' : 'jeopardy';

  const usedClueKeys = Array.isArray(parsed.usedClueKeys)
    ? Array.from(
        new Set(
          parsed.usedClueKeys.filter(
            (k): k is string => typeof k === 'string' && CLUE_KEY_RE.test(k)
          )
        )
      )
    : [];

  return {
    screen,
    packId: validPackId,
    round,
    teams,
    teamCount,
    controlTeamId,
    usedClueKeys,
    activeClue: sanitizeActiveClue(parsed.activeClue, teamCount, preserveTransient),
    finalJeopardy: sanitizeFinalJeopardy(parsed.finalJeopardy, teamCount, preserveTransient),
    noPenaltyMode:
      typeof parsed.noPenaltyMode === 'boolean' ? parsed.noPenaltyMode : true,
    snowEnabled:
      typeof parsed.snowEnabled === 'boolean' ? parsed.snowEnabled : true,
    intermission: Boolean(parsed.intermission),
    audioTarget: parsed.audioTarget === 'host' ? 'host' : 'tv',
    musicVolume: clampUnit(parsed.musicVolume, 0.7),
    sfxVolume: clampUnit(parsed.sfxVolume, 1.0),
    isMuted: Boolean(parsed.isMuted),
    banner: preserveTransient && parsed.banner ? parsed.banner : null,
    customPacks,
    boardVisitKey:
      typeof parsed.boardVisitKey === 'number' && Number.isFinite(parsed.boardVisitKey)
        ? Math.max(1, Math.round(parsed.boardVisitKey))
        : 1,
    lastUpdated:
      typeof parsed.lastUpdated === 'number' && Number.isFinite(parsed.lastUpdated)
        ? parsed.lastUpdated
        : 0,
  };
}

// -----------------------------------------------------------------------------
// LocalStorage Persistence Helpers
// -----------------------------------------------------------------------------

function loadCustomPacks(): GamePack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidPack) : [];
  } catch {
    return [];
  }
}

function saveCustomPacks(packs: GamePack[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_PACKS_KEY, JSON.stringify(packs));
  } catch {
    // Ignore storage quota errors
  }
}

function loadPersistedState(): GameState {
  const savedCustom = loadCustomPacks();
  if (typeof window === 'undefined') {
    return createInitialGameState(savedCustom);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGameState(savedCustom);
    const parsed = JSON.parse(raw);
    const sanitized = sanitizeGameState(parsed, GAME_PACKS, {
      preserveTransient: false,
      fallbackCustomPacks: savedCustom,
    });
    // Always land cleanly on the Home/Title screen on a fresh load (progress is preserved for Resume Show;
    // if a live Host tab is already open, BroadcastChannel STATE_UPDATE immediately syncs the live screen).
    return {
      ...sanitized,
      screen: 'title',
      activeClue: null,
      intermission: false,
    };
  } catch {
    return createInitialGameState(savedCustom);
  }
}

function makeSenderId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeBanner(
  kind: BroadcastBannerKind,
  title: string,
  subtitle?: string,
  teamId?: TeamId,
  accentColor?: string
): BroadcastBannerEvent {
  const now = Date.now();
  return {
    id: now * 100 + Math.floor(Math.random() * 100),
    kind,
    title,
    subtitle,
    teamId,
    accentColor,
    timestamp: now,
  };
}

function getBoardForPack(pack: GamePack, round: RoundType): RoundBoard {
  return round === 'double-jeopardy' ? pack.doubleJeopardyRound : pack.jeopardyRound;
}

// -----------------------------------------------------------------------------
// Main Dual-Screen Sync Hook
// -----------------------------------------------------------------------------

export function useGameSync(viewMode: ViewMode): GameController {
  const senderIdRef = useRef<string>(makeSenderId());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const undoStackRef = useRef<GameState[]>([]);
  const recentSoundEventIdsRef = useRef<Set<number>>(new Set());

  const bannerTimerRef = useRef<number | null>(null);
  const clueTimerIntervalRef = useRef<number | null>(null);
  const finalTimerIntervalRef = useRef<number | null>(null);

  // Preserved custom names/colors for teams 1..4 when toggling teamCount 2 <-> 3 <-> 4
  const teamProfilesRef = useRef<Record<TeamId, { name: string; color: string }>>({
    1: { name: DEFAULT_TEAMS[0].name, color: DEFAULT_TEAMS[0].color },
    2: { name: DEFAULT_TEAMS[1].name, color: DEFAULT_TEAMS[1].color },
    3: { name: DEFAULT_TEAMS[2].name, color: DEFAULT_TEAMS[2].color },
    4: { name: DEFAULT_TEAMS[3].name, color: DEFAULT_TEAMS[3].color },
  });

  // Peer connectivity & TV audio/music telemetry
  const dedicatedTvLastSeenRef = useRef<number>(0);
  const stageAllLastSeenRef = useRef<number>(0);
  const hostLastSeenRef = useRef<number>(0);
  const dedicatedTvUnlockedRef = useRef<boolean>(false);
  const stageAllUnlockedRef = useRef<boolean>(false);
  const dedicatedTvMusicPlayingRef = useRef<boolean>(false);
  const dedicatedTvMusicIdRef = useRef<SoundId | null>(null);
  const stageAllMusicPlayingRef = useRef<boolean>(false);
  const stageAllMusicIdRef = useRef<SoundId | null>(null);

  const [state, setState] = useState<GameState>(() => loadPersistedState());
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;

  // Keep team profile cache synced with active team names/colors
  state.teams.forEach((t) => {
    teamProfilesRef.current[t.id] = { name: t.name, color: t.color };
  });

  const [undoCount, setUndoCount] = useState(0);
  const [tvConnected, setTvConnected] = useState(false);
  const [hostConnected, setHostConnected] = useState(false);
  const [tvAudioUnlocked, setTvAudioUnlocked] = useState(false);
  const [tvMusicPlaying, setTvMusicPlaying] = useState(false);
  const [tvCurrentMusicId, setTvCurrentMusicId] = useState<SoundId | null>(null);
  const [localAudioUnlocked, setLocalAudioUnlocked] = useState(() => soundEngine.isUnlocked());
  const [isMusicPlaying, setIsMusicPlaying] = useState(() => soundEngine.isMusicPlaying());
  const [currentMusicId, setCurrentMusicId] = useState<SoundId | null>(() =>
    soundEngine.getCurrentMusicId()
  );

  const allPacks = useMemo<GamePack[]>(
    () => [...GAME_PACKS, ...state.customPacks],
    [state.customPacks]
  );

  const currentPack = useMemo<GamePack>(
    () => allPacks.find((p) => p.id === state.packId) ?? GAME_PACKS[0],
    [allPacks, state.packId]
  );

  const currentBoard = useMemo<RoundBoard>(
    () => getBoardForPack(currentPack, state.round),
    [currentPack, state.round]
  );

  const totalCluesInRound = useMemo(
    () => currentBoard.categories.reduce((sum, cat) => sum + cat.clues.length, 0),
    [currentBoard]
  );

  const cluesRemaining = useMemo(() => {
    const prefix = `${state.round}:`;
    const usedInRound = state.usedClueKeys.filter((k) => k.startsWith(prefix)).length;
    return Math.max(0, totalCluesInRound - usedInRound);
  }, [state.round, state.usedClueKeys, totalCluesInRound]);

  const isPureTv = viewMode === 'tv' || (viewMode === 'all' && hostConnected);

  const hasActiveProgress = useMemo(
    () =>
      state.usedClueKeys.length > 0 ||
      state.teams.some((t) => t.score !== 0 || t.cluesWon > 0) ||
      state.round === 'double-jeopardy' ||
      state.screen === 'final-jeopardy' ||
      state.screen === 'finale',
    [state.usedClueKeys.length, state.teams, state.round, state.screen]
  );

  const recordSoundEventId = useCallback((eventId: number): boolean => {
    const seen = recentSoundEventIdsRef.current;
    if (seen.has(eventId)) return false;
    seen.add(eventId);
    if (seen.size > 64) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }
    return true;
  }, []);

  const clearClueTimerInterval = useCallback(() => {
    if (clueTimerIntervalRef.current !== null) {
      window.clearInterval(clueTimerIntervalRef.current);
      clueTimerIntervalRef.current = null;
    }
  }, []);

  const clearFinalTimerInterval = useCallback(() => {
    if (finalTimerIntervalRef.current !== null) {
      window.clearInterval(finalTimerIntervalRef.current);
      finalTimerIntervalRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearClueTimerInterval();
    clearFinalTimerInterval();
  }, [clearClueTimerInterval, clearFinalTimerInterval]);

  const broadcastMessage = useCallback((msg: SyncMessage) => {
    try {
      channelRef.current?.postMessage(msg);
    } catch {
      // Ignore closed BroadcastChannel
    }
  }, []);

  const broadcastHeartbeatNow = useCallback(() => {
    broadcastMessage({
      type: 'PEER_HEARTBEAT',
      senderId: senderIdRef.current,
      viewMode,
      audioUnlocked: soundEngine.isUnlocked(),
      musicPlaying: soundEngine.isMusicPlaying(),
      currentMusicId: soundEngine.getCurrentMusicId(),
      timestamp: Date.now(),
    });
  }, [broadcastMessage, viewMode]);

  // Subscribe to Web Audio engine telemetry & unlock events
  useEffect(() => {
    const syncAudioUI = () => {
      const unlocked = soundEngine.isUnlocked();
      const playing = soundEngine.isMusicPlaying();
      const musicId = soundEngine.getCurrentMusicId();
      setLocalAudioUnlocked(unlocked);
      setIsMusicPlaying(playing);
      setCurrentMusicId(musicId);
      broadcastMessage({
        type: 'PEER_HEARTBEAT',
        senderId: senderIdRef.current,
        viewMode,
        audioUnlocked: unlocked,
        musicPlaying: playing,
        currentMusicId: musicId,
        timestamp: Date.now(),
      });
    };

    syncAudioUI();
    const unsubEngine = soundEngine.subscribe(syncAudioUI);
    const unsubUnlock = soundEngine.onUnlockChange((unlocked) => {
      setLocalAudioUnlocked(unlocked);
      broadcastMessage({
        type: 'PEER_HEARTBEAT',
        senderId: senderIdRef.current,
        viewMode,
        audioUnlocked: unlocked,
        musicPlaying: soundEngine.isMusicPlaying(),
        currentMusicId: soundEngine.getCurrentMusicId(),
        timestamp: Date.now(),
      });
    });

    return () => {
      unsubEngine();
      unsubUnlock();
    };
  }, [broadcastMessage, viewMode]);

  const applyAudioParams = useCallback((s: GameState) => {
    if (soundEngine.isMuted() !== s.isMuted) soundEngine.setMuted(s.isMuted);
    if (soundEngine.getMusicVolume() !== s.musicVolume) soundEngine.setMusicVolume(s.musicVolume);
    if (soundEngine.getSfxVolume() !== s.sfxVolume) soundEngine.setSfxVolume(s.sfxVolume);
  }, []);

  useEffect(() => {
    soundEngine.setMuted(state.isMuted);
  }, [state.isMuted]);

  useEffect(() => {
    soundEngine.setMusicVolume(state.musicVolume);
  }, [state.musicVolume]);

  useEffect(() => {
    soundEngine.setSfxVolume(state.sfxVolume);
  }, [state.sfxVolume]);

  const executeSoundLocally = useCallback((command: SyncSoundCommand, fadeMs?: number) => {
    if (command === 'STOP_MUSIC') {
      soundEngine.stopMusic(fadeMs ?? 450);
    } else if (command === 'STOP_ALL') {
      soundEngine.stopAll();
    } else {
      soundEngine.play(command);
    }
  }, []);

  const shouldPlayLocally = useCallback(
    (target: AudioTarget): boolean => {
      if (viewMode === 'tv') return target === 'tv';
      if (viewMode === 'host') return target === 'host';
      const now = Date.now();
      if (target === 'tv' && dedicatedTvLastSeenRef.current > now - PEER_TIMEOUT_MS) {
        return false;
      }
      if (target === 'host' && hostLastSeenRef.current > now - PEER_TIMEOUT_MS) {
        return false;
      }
      return true;
    },
    [viewMode]
  );

  const emitSound = useCallback(
    (command: SyncSoundCommand, options?: { target?: AudioTarget; fadeMs?: number }) => {
      const target = options?.target ?? stateRef.current.audioTarget;
      const eventId = Date.now() * 1000 + Math.floor(Math.random() * 1000);
      recordSoundEventId(eventId);

      if (shouldPlayLocally(target)) {
        executeSoundLocally(command, options?.fadeMs);
      }

      const msg: SyncMessage = {
        type: 'SOUND_EVENT',
        senderId: senderIdRef.current,
        command,
        target,
        eventId,
        fadeMs: options?.fadeMs,
      };
      broadcastMessage(msg);

      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(msg));
      } catch {
        // Ignore storage quota errors
      }
    },
    [broadcastMessage, executeSoundLocally, recordSoundEventId, shouldPlayLocally]
  );

  const commitState = useCallback(
    (updater: (prev: GameState) => GameState, options?: { recordUndo?: boolean }) => {
      const prev = stateRef.current;
      const nextRaw = updater(prev);
      if (nextRaw === prev) return;

      if (options?.recordUndo) {
        const snapshot: GameState = {
          ...prev,
          banner: null,
          activeClue: prev.activeClue ? { ...prev.activeClue, timerActive: false } : null,
          finalJeopardy: { ...prev.finalJeopardy, timerActive: false },
        };
        undoStackRef.current = [...undoStackRef.current.slice(-(MAX_UNDO - 1)), snapshot];
        setUndoCount(undoStackRef.current.length);
      }

      const next: GameState = {
        ...nextRaw,
        lastUpdated: Date.now(),
      };
      stateRef.current = next;
      applyAudioParams(next);
      setState(next);

      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }

      broadcastMessage({
        type: 'STATE_UPDATE',
        senderId: senderIdRef.current,
        state: next,
      });
    },
    [applyAudioParams, broadcastMessage]
  );

  // Auto-clear transient broadcast banner locally after 2.6s
  useEffect(() => {
    if (!state.banner) return;
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    const bannerId = state.banner.id;
    bannerTimerRef.current = window.setTimeout(() => {
      setState((prev) => {
        if (prev.banner?.id !== bannerId) return prev;
        return { ...prev, banner: null };
      });
    }, BANNER_DURATION_MS);

    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
    };
  }, [state.banner]);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Peer connectivity & TV telemetry refresh
  const refreshPeerStatus = useCallback(() => {
    const now = Date.now();
    const dedicatedTvAlive = now - dedicatedTvLastSeenRef.current < PEER_TIMEOUT_MS;
    const stageAllAlive = now - stageAllLastSeenRef.current < PEER_TIMEOUT_MS;
    const hostAlive = now - hostLastSeenRef.current < PEER_TIMEOUT_MS;

    const anyTvAlive = dedicatedTvAlive || (viewMode === 'host' && stageAllAlive);
    setTvConnected(anyTvAlive);
    setHostConnected(hostAlive);

    if (dedicatedTvAlive) {
      setTvAudioUnlocked(dedicatedTvUnlockedRef.current);
      setTvMusicPlaying(dedicatedTvMusicPlayingRef.current);
      setTvCurrentMusicId(dedicatedTvMusicIdRef.current);
    } else if (viewMode === 'host' && stageAllAlive) {
      setTvAudioUnlocked(stageAllUnlockedRef.current);
      setTvMusicPlaying(stageAllMusicPlayingRef.current);
      setTvCurrentMusicId(stageAllMusicIdRef.current);
    } else if (viewMode === 'tv' || viewMode === 'all') {
      setTvAudioUnlocked(soundEngine.isUnlocked());
      setTvMusicPlaying(soundEngine.isMusicPlaying());
      setTvCurrentMusicId(soundEngine.getCurrentMusicId());
    } else {
      setTvAudioUnlocked(false);
      setTvMusicPlaying(false);
      setTvCurrentMusicId(null);
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode === 'tv' || viewMode === 'all') {
      setTvAudioUnlocked(localAudioUnlocked);
      setTvMusicPlaying(isMusicPlaying);
      setTvCurrentMusicId(currentMusicId);
    }
  }, [localAudioUnlocked, isMusicPlaying, currentMusicId, viewMode]);

  // BroadcastChannel + localStorage fallback sync + peer heartbeats
  useEffect(() => {
    const recordPeerPresence = (
      peerMode: ViewMode,
      audioUnlocked: boolean,
      musicPlaying?: boolean,
      musicId?: SoundId | null
    ) => {
      const now = Date.now();
      if (peerMode === 'tv') {
        dedicatedTvLastSeenRef.current = now;
        dedicatedTvUnlockedRef.current = audioUnlocked;
        if (typeof musicPlaying === 'boolean') dedicatedTvMusicPlayingRef.current = musicPlaying;
        if (musicId !== undefined) dedicatedTvMusicIdRef.current = musicId;
      } else if (peerMode === 'all') {
        stageAllLastSeenRef.current = now;
        stageAllUnlockedRef.current = audioUnlocked;
        if (typeof musicPlaying === 'boolean') stageAllMusicPlayingRef.current = musicPlaying;
        if (musicId !== undefined) stageAllMusicIdRef.current = musicId;
      } else if (peerMode === 'host') {
        hostLastSeenRef.current = now;
      }
      refreshPeerStatus();
    };

    const handleSyncMessage = (msg: SyncMessage) => {
      if (!msg || msg.senderId === senderIdRef.current) return;

      if (msg.type === 'STATE_UPDATE') {
        const incoming = sanitizeGameState(msg.state, GAME_PACKS, {
          preserveTransient: true,
          fallbackCustomPacks: stateRef.current.customPacks,
        });
        if (incoming.lastUpdated >= stateRef.current.lastUpdated) {
          stateRef.current = incoming;
          applyAudioParams(incoming);
          setState(incoming);
        }
      } else if (msg.type === 'SOUND_EVENT') {
        if (!recordSoundEventId(msg.eventId)) return;
        if (shouldPlayLocally(msg.target)) {
          executeSoundLocally(msg.command, msg.fadeMs);
        }
      } else if (msg.type === 'REQUEST_STATE') {
        recordPeerPresence(msg.viewMode, msg.audioUnlocked, msg.musicPlaying, msg.currentMusicId);
        broadcastMessage({
          type: 'STATE_UPDATE',
          senderId: senderIdRef.current,
          state: stateRef.current,
        });
        broadcastHeartbeatNow();
      } else if (msg.type === 'PEER_HEARTBEAT') {
        recordPeerPresence(msg.viewMode, msg.audioUnlocked, msg.musicPlaying, msg.currentMusicId);
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channelRef.current = channel;
        channel.onmessage = (event: MessageEvent<SyncMessage>) => {
          handleSyncMessage(event.data);
        };
      } catch {
        channel = null;
      }
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue);
          const incoming = sanitizeGameState(parsed, GAME_PACKS, {
            preserveTransient: true,
            fallbackCustomPacks: stateRef.current.customPacks,
          });
          if (incoming.lastUpdated > stateRef.current.lastUpdated) {
            stateRef.current = incoming;
            applyAudioParams(incoming);
            setState(incoming);
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (event.key === SOUND_STORAGE_KEY && event.newValue) {
        try {
          const msg = JSON.parse(event.newValue) as SyncMessage;
          handleSyncMessage(msg);
        } catch {
          // Ignore malformed sound payload
        }
      }
    };

    window.addEventListener('storage', onStorage);

    // Announce presence and request latest state from active peers
    broadcastMessage({
      type: 'REQUEST_STATE',
      senderId: senderIdRef.current,
      viewMode,
      audioUnlocked: soundEngine.isUnlocked(),
      musicPlaying: soundEngine.isMusicPlaying(),
      currentMusicId: soundEngine.getCurrentMusicId(),
    });

    const heartbeatInterval = window.setInterval(() => {
      broadcastHeartbeatNow();
      refreshPeerStatus();
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.clearInterval(heartbeatInterval);
      window.removeEventListener('storage', onStorage);
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore close error
        }
      }
      channelRef.current = null;
    };
  }, [
    applyAudioParams,
    broadcastHeartbeatNow,
    broadcastMessage,
    executeSoundLocally,
    recordSoundEventId,
    refreshPeerStatus,
    shouldPlayLocally,
    viewMode,
  ]);

  // ---------------------------------------------------------------------------
  // Navigation & Game Lifecycle Actions
  // ---------------------------------------------------------------------------

  const startShow = useCallback(() => {
    clearAllTimers();
    emitSound('STOP_MUSIC', { fadeMs: 350 });
    emitSound('board-fill');
    commitState(
      (prev) => ({
        ...prev,
        screen: 'board',
        round: 'jeopardy',
        activeClue: null,
        intermission: false,
        boardVisitKey: prev.boardVisitKey + 1,
        banner: makeBanner('round', 'JEOPARDY!', 'ROUND 1 • $200 – $1,000'),
      }),
      { recordUndo: true }
    );
  }, [clearAllTimers, commitState, emitSound]);

  const resumeShow = useCallback(() => {
    clearAllTimers();
    emitSound('STOP_MUSIC', { fadeMs: 350 });
    emitSound('board-fill');
    commitState((prev) => ({
      ...prev,
      screen: prev.screen === 'title' ? 'board' : prev.screen,
      intermission: false,
      boardVisitKey: prev.boardVisitKey + 1,
    }));
  }, [clearAllTimers, commitState, emitSound]);

  const selectPack = useCallback(
    (packId: string, resetProgress = true) => {
      const targetPack = allPacks.find((p) => p.id === packId);
      if (!targetPack) return;
      clearAllTimers();
      emitSound('click');
      commitState(
        (prev) => {
          if (!resetProgress) {
            return {
              ...prev,
              packId: targetPack.id,
              activeClue: null,
              boardVisitKey: prev.boardVisitKey + 1,
              banner: makeBanner('custom', 'PACK SWITCHED', targetPack.title),
            };
          }
          return {
            ...prev,
            packId: targetPack.id,
            round: 'jeopardy',
            usedClueKeys: [],
            activeClue: null,
            finalJeopardy: createInitialFinalJeopardyState(),
            teams: prev.teams.map((t) => ({ ...t, score: 0, cluesWon: 0, biggestWin: 0 })),
            controlTeamId: 1,
            intermission: false,
            boardVisitKey: prev.boardVisitKey + 1,
            banner: makeBanner('round', targetPack.title, 'FRESH BOARD READY'),
          };
        },
        { recordUndo: true }
      );
    },
    [allPacks, clearAllTimers, commitState, emitSound]
  );

  const setRound = useCallback(
    (round: RoundType) => {
      clearAllTimers();
      emitSound('STOP_MUSIC', { fadeMs: 300 });
      emitSound('round-transition');
      window.setTimeout(() => emitSound('board-fill'), 520);
      commitState(
        (prev) => {
          // Authentic Jeopardy rule: lowest-scoring team chooses first in Double Jeopardy!
          let nextControl = prev.controlTeamId;
          if (round === 'double-jeopardy' && prev.teams.length > 0) {
            const lowest = [...prev.teams].sort((a, b) => a.score - b.score || a.id - b.id)[0];
            nextControl = lowest.id;
          }
          return {
            ...prev,
            screen: 'board',
            round,
            activeClue: null,
            controlTeamId: nextControl,
            intermission: false,
            boardVisitKey: prev.boardVisitKey + 1,
            banner: makeBanner(
              'round',
              round === 'double-jeopardy' ? 'DOUBLE JEOPARDY!' : 'JEOPARDY!',
              round === 'double-jeopardy'
                ? 'VALUES DOUBLED • TWO DAILY DOUBLES!'
                : 'ROUND 1 • $200 – $1,000'
            ),
          };
        },
        { recordUndo: true }
      );
    },
    [clearAllTimers, commitState, emitSound]
  );

  const startFinalJeopardy = useCallback(() => {
    clearAllTimers();
    emitSound('STOP_MUSIC', { fadeMs: 300 });
    emitSound('round-transition');
    commitState(
      (prev) => {
        const freshFj = createInitialFinalJeopardyState();
        return {
          ...prev,
          screen: 'final-jeopardy',
          activeClue: null,
          intermission: false,
          finalJeopardy: freshFj,
          banner: makeBanner('final-jeopardy', 'FINAL JEOPARDY!', 'PLACE YOUR WAGERS'),
        };
      },
      { recordUndo: true }
    );
  }, [clearAllTimers, commitState, emitSound]);

  const goToTitle = useCallback(() => {
    clearAllTimers();
    emitSound('click');
    commitState((prev) => ({
      ...prev,
      screen: 'title',
      activeClue: null,
      intermission: false,
    }));
  }, [clearAllTimers, commitState, emitSound]);

  const goToFinale = useCallback(() => {
    clearAllTimers();
    emitSound('STOP_MUSIC', { fadeMs: 300 });
    emitSound('fanfare');
    window.setTimeout(() => emitSound('applause'), 850);
    commitState(
      (prev) => ({
        ...prev,
        screen: 'finale',
        activeClue: null,
        intermission: false,
      }),
      { recordUndo: true }
    );
  }, [clearAllTimers, commitState, emitSound]);

  const resetBoardCurrentRound = useCallback(() => {
    clearAllTimers();
    emitSound('board-fill');
    commitState(
      (prev) => ({
        ...prev,
        activeClue: null,
        usedClueKeys: prev.usedClueKeys.filter((k) => !k.startsWith(`${prev.round}:`)),
        boardVisitKey: prev.boardVisitKey + 1,
        banner: makeBanner('round', 'BOARD RESET', 'ALL 30 CLUES RESTORED'),
      }),
      { recordUndo: true }
    );
  }, [clearAllTimers, commitState, emitSound]);

  const resetScoresOnly = useCallback(() => {
    emitSound('click');
    commitState(
      (prev) => ({
        ...prev,
        teams: prev.teams.map((t) => ({ ...t, score: 0, cluesWon: 0, biggestWin: 0 })),
        controlTeamId: 1,
        banner: makeBanner('custom', 'SCORES RESET', 'ALL TEAMS BACK TO $0'),
      }),
      { recordUndo: true }
    );
  }, [commitState, emitSound]);

  const resetFullGame = useCallback(() => {
    clearAllTimers();
    emitSound('STOP_MUSIC', { fadeMs: 350 });
    emitSound('click');
    commitState(
      (prev) => ({
        ...createInitialGameState(prev.customPacks, GAME_PACKS),
        packId: prev.packId,
        teamCount: prev.teamCount,
        teams: prev.teams.map((t) => ({ ...t, score: 0, cluesWon: 0, biggestWin: 0 })),
        noPenaltyMode: prev.noPenaltyMode,
        snowEnabled: prev.snowEnabled,
        audioTarget: prev.audioTarget,
        musicVolume: prev.musicVolume,
        sfxVolume: prev.sfxVolume,
        isMuted: prev.isMuted,
        boardVisitKey: prev.boardVisitKey + 1,
      }),
      { recordUndo: true }
    );
  }, [clearAllTimers, commitState, emitSound]);

  const undo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    clearAllTimers();
    const previous = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setUndoCount(undoStackRef.current.length);

    emitSound('click');
    // Always preserve current customPacks and audio settings across undo
    commitState((curr) => ({
      ...previous,
      customPacks: curr.customPacks,
      audioTarget: curr.audioTarget,
      musicVolume: curr.musicVolume,
      sfxVolume: curr.sfxVolume,
      isMuted: curr.isMuted,
      banner: makeBanner('custom', 'UNDONE', 'RESTORED PREVIOUS STATE'),
    }));
  }, [clearAllTimers, commitState, emitSound]);

  // ---------------------------------------------------------------------------
  // Teams & Settings Actions
  // ---------------------------------------------------------------------------

  const setTeamCount = useCallback(
    (count: TeamCount) => {
      emitSound('click');
      commitState(
        (prev) => {
          if (prev.teamCount === count) return prev;
          const nextTeams: TeamState[] = [];
          for (let i = 0; i < count; i += 1) {
            const id = (i + 1) as TeamId;
            const existing = prev.teams.find((t) => t.id === id);
            if (existing) {
              nextTeams.push(existing);
            } else {
              const saved = teamProfilesRef.current[id];
              const preset = DEFAULT_TEAMS[i];
              nextTeams.push({
                id,
                name: saved?.name || preset.name,
                color: saved?.color || preset.color,
                score: 0,
                cluesWon: 0,
                biggestWin: 0,
              });
            }
          }
          const nextControl: TeamId = prev.controlTeamId <= count ? prev.controlTeamId : 1;
          return {
            ...prev,
            teamCount: count,
            teams: nextTeams,
            controlTeamId: nextControl,
          };
        },
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const setTeamName = useCallback(
    (teamId: TeamId, name: string) => {
      const cleaned = name.slice(0, 24);
      if (cleaned.trim()) {
        teamProfilesRef.current[teamId] = {
          ...teamProfilesRef.current[teamId],
          name: cleaned,
        };
      }
      commitState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === teamId ? { ...t, name: cleaned } : t)),
      }));
    },
    [commitState]
  );

  const setTeamColor = useCallback(
    (teamId: TeamId, color: string) => {
      teamProfilesRef.current[teamId] = {
        ...teamProfilesRef.current[teamId],
        color,
      };
      commitState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t.id === teamId ? { ...t, color } : t)),
      }));
    },
    [commitState]
  );

  const adjustTeamScore = useCallback(
    (teamId: TeamId, delta: number) => {
      if (!Number.isFinite(delta) || delta === 0) return;
      emitSound('click');
      commitState(
        (prev) => ({
          ...prev,
          teams: prev.teams.map((t) =>
            t.id === teamId
              ? { ...t, score: Math.max(-999999, Math.min(999999, Math.round(t.score + delta))) }
              : t
          ),
        }),
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const setTeamScore = useCallback(
    (teamId: TeamId, score: number) => {
      if (!Number.isFinite(score)) return;
      commitState(
        (prev) => ({
          ...prev,
          teams: prev.teams.map((t) =>
            t.id === teamId
              ? { ...t, score: Math.max(-999999, Math.min(999999, Math.round(score))) }
              : t
          ),
        }),
        { recordUndo: true }
      );
    },
    [commitState]
  );

  const setControlTeam = useCallback(
    (teamId: TeamId) => {
      emitSound('click');
      commitState((prev) => {
        if (!prev.teams.some((t) => t.id === teamId)) return prev;
        return { ...prev, controlTeamId: teamId };
      });
    },
    [commitState, emitSound]
  );

  const setNoPenaltyMode = useCallback(
    (enabled: boolean) => {
      emitSound('click');
      commitState((prev) => ({
        ...prev,
        noPenaltyMode: enabled,
        banner: makeBanner(
          'custom',
          enabled ? 'FAMILY MODE ON' : 'CLASSIC RULES ON',
          enabled ? 'NO MINUS ON STANDARD MISSES' : 'STANDARD MISSES DEDUCT VALUE'
        ),
      }));
    },
    [commitState, emitSound]
  );

  const setSnowEnabled = useCallback(
    (enabled: boolean) => {
      commitState((prev) => ({ ...prev, snowEnabled: enabled }));
    },
    [commitState]
  );

  const toggleIntermission = useCallback(
    (force?: boolean) => {
      const nextVal = typeof force === 'boolean' ? force : !stateRef.current.intermission;
      if (nextVal) {
        clearAllTimers();
        emitSound('holiday-lounge');
      } else {
        emitSound('STOP_MUSIC', { fadeMs: 400 });
      }
      commitState((prev) => ({
        ...prev,
        intermission: nextVal,
        activeClue: prev.activeClue ? { ...prev.activeClue, timerActive: false } : null,
        finalJeopardy: { ...prev.finalJeopardy, timerActive: false },
      }));
    },
    [clearAllTimers, commitState, emitSound]
  );

  // ---------------------------------------------------------------------------
  // Clue & Daily Double Actions
  // ---------------------------------------------------------------------------

  const openClue = useCallback(
    (categoryIndex: number, clueIndex: number) => {
      const curr = stateRef.current;
      const pack = allPacks.find((p) => p.id === curr.packId) ?? GAME_PACKS[0];
      const board = getBoardForPack(pack, curr.round);
      const category = board.categories[categoryIndex];
      const clue = category?.clues[clueIndex];
      if (!category || !clue) return;

      clearClueTimerInterval();
      const isDD = Boolean(clue.isDailyDouble);

      if (isDD) {
        emitSound('daily-double');
      } else {
        emitSound('clue-open');
      }

      commitState(
        (prev) => {
          const controlTeam =
            prev.teams.find((t) => t.id === prev.controlTeamId) ?? prev.teams[0];
          const maxDd = computeMaxDailyDoubleWager(controlTeam?.score ?? 0, prev.round);
          const defaultDdWager = Math.min(maxDd, Math.max(500, clue.value));
          const duration = isDD ? DEFAULT_DD_TIMER_SEC : DEFAULT_CLUE_TIMER_SEC;

          return {
            ...prev,
            screen: 'board',
            intermission: false,
            activeClue: {
              categoryIndex,
              clueIndex,
              clue,
              categoryTitle: category.title,
              isDailyDouble: isDD,
              ddPhase: isDD ? 'splash' : 'clue',
              ddTeamId: isDD ? prev.controlTeamId : null,
              ddWager: isDD ? defaultDdWager : 0,
              answerRevealed: false,
              attemptedTeamIds: [],
              resolvedByTeamId: null,
              timerActive: false,
              timerSecondsLeft: duration,
              timerDuration: duration,
            },
            banner: isDD
              ? makeBanner('daily-double', 'DAILY DOUBLE!', category.title, prev.controlTeamId)
              : null,
          };
        },
        { recordUndo: true }
      );
    },
    [allPacks, clearClueTimerInterval, commitState, emitSound]
  );

  const toggleClueUsed = useCallback(
    (categoryIndex: number, clueIndex: number) => {
      emitSound('click');
      commitState(
        (prev) => {
          const key = clueKey(prev.round, categoryIndex, clueIndex);
          const exists = prev.usedClueKeys.includes(key);
          return {
            ...prev,
            usedClueKeys: exists
              ? prev.usedClueKeys.filter((k) => k !== key)
              : [...prev.usedClueKeys, key],
          };
        },
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const advanceDailyDoubleToWager = useCallback(() => {
    emitSound('click');
    commitState((prev) => {
      if (!prev.activeClue || !prev.activeClue.isDailyDouble) return prev;
      return {
        ...prev,
        activeClue: {
          ...prev.activeClue,
          ddPhase: 'wager',
          ddTeamId: prev.activeClue.ddTeamId ?? prev.controlTeamId,
        },
      };
    });
  }, [commitState, emitSound]);

  const setDailyDoubleTeam = useCallback(
    (teamId: TeamId) => {
      emitSound('click');
      commitState((prev) => {
        if (!prev.activeClue || !prev.activeClue.isDailyDouble) return prev;
        const team = prev.teams.find((t) => t.id === teamId);
        if (!team) return prev;
        const maxWager = computeMaxDailyDoubleWager(team.score, prev.round);
        const clamped = Math.max(5, Math.min(maxWager, prev.activeClue.ddWager || 500));
        return {
          ...prev,
          activeClue: {
            ...prev.activeClue,
            ddTeamId: teamId,
            ddWager: clamped,
          },
        };
      });
    },
    [commitState, emitSound]
  );

  const setDailyDoubleWager = useCallback(
    (wager: number) => {
      commitState((prev) => {
        if (!prev.activeClue || !prev.activeClue.isDailyDouble) return prev;
        const teamId = prev.activeClue.ddTeamId ?? prev.controlTeamId;
        const team = prev.teams.find((t) => t.id === teamId);
        const maxWager = computeMaxDailyDoubleWager(team?.score ?? 0, prev.round);
        const safeWager = Number.isFinite(wager)
          ? Math.max(5, Math.min(maxWager, Math.round(wager)))
          : 5;
        return {
          ...prev,
          activeClue: {
            ...prev.activeClue,
            ddWager: safeWager,
          },
        };
      });
    },
    [commitState]
  );

  const lockDailyDoubleWager = useCallback(
    (wager?: number) => {
      emitSound('wager-lock');
      commitState(
        (prev) => {
          if (!prev.activeClue || !prev.activeClue.isDailyDouble) return prev;
          const teamId = prev.activeClue.ddTeamId ?? prev.controlTeamId;
          const team = prev.teams.find((t) => t.id === teamId);
          const maxWager = computeMaxDailyDoubleWager(team?.score ?? 0, prev.round);
          const chosen = typeof wager === 'number' ? wager : prev.activeClue.ddWager;
          const safeWager = Number.isFinite(chosen)
            ? Math.max(5, Math.min(maxWager, Math.round(chosen)))
            : Math.min(maxWager, 500);
          return {
            ...prev,
            activeClue: {
              ...prev.activeClue,
              ddPhase: 'clue',
              ddTeamId: teamId,
              ddWager: safeWager,
            },
            banner: makeBanner(
              'daily-double',
              `WAGER LOCKED: $${safeWager.toLocaleString()}`,
              team?.name,
              teamId,
              team?.color
            ),
          };
        },
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const judgeClueCorrect = useCallback(
    (teamId: TeamId) => {
      const curr = stateRef.current;
      const ac = curr.activeClue;
      if (!ac || ac.ddPhase !== 'clue' || ac.resolvedByTeamId !== null) return;
      const team = curr.teams.find((t) => t.id === teamId);
      if (!team) return;

      clearClueTimerInterval();
      emitSound('correct');

      const delta = computeClueScoreDelta(
        ac.clue.value,
        ac.isDailyDouble,
        ac.ddWager,
        true,
        curr.noPenaltyMode
      );

      commitState(
        (prev) => {
          if (!prev.activeClue) return prev;
          const nextUsed = advanceUsedClue(
            prev.usedClueKeys,
            prev.round,
            prev.activeClue.categoryIndex,
            prev.activeClue.clueIndex
          );
          return {
            ...prev,
            teams: prev.teams.map((t) =>
              t.id === teamId
                ? {
                    ...t,
                    score: t.score + delta,
                    cluesWon: t.cluesWon + 1,
                    biggestWin: Math.max(t.biggestWin, delta),
                  }
                : t
            ),
            controlTeamId: teamId,
            usedClueKeys: nextUsed,
            activeClue: {
              ...prev.activeClue,
              resolvedByTeamId: teamId,
              answerRevealed: true,
              timerActive: false,
            },
            banner: makeBanner(
              'correct',
              `+$${delta.toLocaleString()}`,
              `${team.name} NAILS IT!`,
              teamId,
              team.color
            ),
          };
        },
        { recordUndo: true }
      );
    },
    [clearClueTimerInterval, commitState, emitSound]
  );

  const judgeClueWrong = useCallback(
    (teamId: TeamId) => {
      const curr = stateRef.current;
      const ac = curr.activeClue;
      if (!ac || ac.ddPhase !== 'clue' || ac.resolvedByTeamId !== null) return;
      if (ac.attemptedTeamIds.includes(teamId)) return;
      const team = curr.teams.find((t) => t.id === teamId);
      if (!team) return;

      clearClueTimerInterval();
      emitSound('wrong');

      const delta = computeClueScoreDelta(
        ac.clue.value,
        ac.isDailyDouble,
        ac.ddWager,
        false,
        curr.noPenaltyMode
      );

      commitState(
        (prev) => {
          if (!prev.activeClue) return prev;
          const nextAttempted: TeamId[] = [...prev.activeClue.attemptedTeamIds, teamId];
          const allTried =
            prev.activeClue.isDailyDouble || nextAttempted.length >= prev.teams.length;
          const nextUsed = allTried
            ? advanceUsedClue(
                prev.usedClueKeys,
                prev.round,
                prev.activeClue.categoryIndex,
                prev.activeClue.clueIndex
              )
            : prev.usedClueKeys;

          const subtitle =
            delta < 0
              ? `${team.name} -$${Math.abs(delta).toLocaleString()}`
              : `${team.name} — NO PENALTY`;

          return {
            ...prev,
            teams: prev.teams.map((t) =>
              t.id === teamId ? { ...t, score: t.score + delta } : t
            ),
            usedClueKeys: nextUsed,
            activeClue: {
              ...prev.activeClue,
              attemptedTeamIds: nextAttempted,
              answerRevealed: allTried ? true : prev.activeClue.answerRevealed,
              timerActive: false,
            },
            banner: allTried
              ? makeBanner('wrong', 'INCORRECT', subtitle, teamId, team.color)
              : makeBanner('rebound', 'REBOUND OPEN!', subtitle, teamId, team.color),
          };
        },
        { recordUndo: true }
      );
    },
    [clearClueTimerInterval, commitState, emitSound]
  );

  const revealClueAnswer = useCallback(() => {
    const ac = stateRef.current.activeClue;
    if (!ac) return;
    clearClueTimerInterval();
    emitSound('click');
    commitState(
      (prev) => {
        if (!prev.activeClue) return prev;
        const nextUsed = advanceUsedClue(
          prev.usedClueKeys,
          prev.round,
          prev.activeClue.categoryIndex,
          prev.activeClue.clueIndex
        );
        return {
          ...prev,
          usedClueKeys: nextUsed,
          activeClue: {
            ...prev.activeClue,
            ddPhase: 'clue',
            answerRevealed: true,
            timerActive: false,
          },
        };
      },
      { recordUndo: true }
    );
  }, [clearClueTimerInterval, commitState, emitSound]);

  const closeClue = useCallback(
    (markUsed = true) => {
      const curr = stateRef.current;
      const ac = curr.activeClue;
      if (!ac) return;
      clearClueTimerInterval();
      emitSound('click');

      const pack = allPacks.find((p) => p.id === curr.packId) ?? GAME_PACKS[0];
      const board = getBoardForPack(pack, curr.round);
      const totalInRound = board.categories.reduce((s, c) => s + c.clues.length, 0);

      let boardJustCleared = false;
      commitState(
        (prev) => {
          if (!prev.activeClue) return prev;
          const nextUsed = markUsed
            ? advanceUsedClue(
                prev.usedClueKeys,
                prev.round,
                prev.activeClue.categoryIndex,
                prev.activeClue.clueIndex
              )
            : prev.usedClueKeys;

          const prefix = `${prev.round}:`;
          const usedCount = nextUsed.filter((k) => k.startsWith(prefix)).length;
          boardJustCleared = markUsed && usedCount >= totalInRound;

          return {
            ...prev,
            usedClueKeys: nextUsed,
            activeClue: null,
            banner: boardJustCleared
              ? makeBanner(
                  'board-cleared',
                  prev.round === 'jeopardy'
                    ? 'ROUND 1 CLEARED!'
                    : 'DOUBLE JEOPARDY CLEARED!',
                  prev.round === 'jeopardy'
                    ? 'READY FOR DOUBLE JEOPARDY!'
                    : 'TIME FOR FINAL JEOPARDY!'
                )
              : prev.banner,
          };
        },
        { recordUndo: true }
      );

      if (boardJustCleared) {
        window.setTimeout(() => emitSound('applause'), 240);
      }
    },
    [allPacks, clearClueTimerInterval, commitState, emitSound]
  );

  const startClueTimer = useCallback(
    (seconds?: number) => {
      const ac = stateRef.current.activeClue;
      if (!ac) return;
      clearClueTimerInterval();

      const duration = Math.max(
        3,
        Math.min(
          60,
          Math.round(
            seconds ??
              (ac.timerSecondsLeft > 0 && ac.timerSecondsLeft < ac.timerDuration
                ? ac.timerSecondsLeft
                : ac.timerDuration)
          )
        )
      );
      const totalDuration = seconds ? duration : ac.timerDuration;
      const endAt = Date.now() + duration * 1000;

      emitSound('click');
      commitState((prev) => {
        if (!prev.activeClue) return prev;
        return {
          ...prev,
          activeClue: {
            ...prev.activeClue,
            timerActive: true,
            timerDuration: totalDuration,
            timerSecondsLeft: duration,
          },
        };
      });

      clueTimerIntervalRef.current = window.setInterval(() => {
        const latest = stateRef.current.activeClue;
        if (!latest || !latest.timerActive) {
          clearClueTimerInterval();
          return;
        }
        const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        if (remaining === latest.timerSecondsLeft) return;

        if (remaining <= 0) {
          clearClueTimerInterval();
          emitSound('times-up');
          commitState((prev) => {
            if (!prev.activeClue) return prev;
            return {
              ...prev,
              activeClue: {
                ...prev.activeClue,
                timerActive: false,
                timerSecondsLeft: 0,
              },
              banner: makeBanner('times-up', "TIME'S UP!", 'REVEAL THE ANSWER'),
            };
          });
        } else {
          commitState((prev) => {
            if (!prev.activeClue) return prev;
            return {
              ...prev,
              activeClue: {
                ...prev.activeClue,
                timerSecondsLeft: remaining,
              },
            };
          });
        }
      }, 150);
    },
    [clearClueTimerInterval, commitState, emitSound]
  );

  const stopClueTimer = useCallback(() => {
    clearClueTimerInterval();
    commitState((prev) => {
      if (!prev.activeClue || !prev.activeClue.timerActive) return prev;
      return {
        ...prev,
        activeClue: {
          ...prev.activeClue,
          timerActive: false,
        },
      };
    });
  }, [clearClueTimerInterval, commitState]);

  // ---------------------------------------------------------------------------
  // Final Jeopardy Actions
  // ---------------------------------------------------------------------------

  const setFinalJeopardyPhase = useCallback(
    (phase: FinalJeopardyPhase) => {
      clearFinalTimerInterval();
      if (phase !== 'clue') {
        emitSound('STOP_MUSIC', { fadeMs: 400 });
      }
      if (phase === 'clue') {
        emitSound('clue-open');
      } else if (phase === 'complete') {
        emitSound('fanfare');
      } else {
        emitSound('click');
      }

      commitState(
        (prev) => {
          let activeReveal = prev.finalJeopardy.activeRevealTeamId;
          if (phase === 'reveal' && activeReveal === null) {
            const ordered = [...prev.teams].sort((a, b) => a.score - b.score || a.id - b.id);
            const firstUnrevealed = ordered.find(
              (t) => !prev.finalJeopardy.revealedTeams.includes(t.id)
            );
            activeReveal = firstUnrevealed?.id ?? ordered[0]?.id ?? null;
          }
          return {
            ...prev,
            screen: 'final-jeopardy',
            finalJeopardy: {
              ...prev.finalJeopardy,
              phase,
              activeRevealTeamId: activeReveal,
              timerActive: false,
            },
          };
        },
        { recordUndo: true }
      );
    },
    [clearFinalTimerInterval, commitState, emitSound]
  );

  const setFinalWager = useCallback(
    (teamId: TeamId, wager: number) => {
      commitState((prev) => {
        const team = prev.teams.find((t) => t.id === teamId);
        if (!team) return prev;
        const maxWager = computeFinalJeopardyMaxWager(team.score, prev.noPenaltyMode);
        const clamped = Number.isFinite(wager)
          ? Math.max(0, Math.min(maxWager, Math.round(wager)))
          : 0;
        return {
          ...prev,
          finalJeopardy: {
            ...prev.finalJeopardy,
            wagers: { ...prev.finalJeopardy.wagers, [teamId]: clamped },
          },
        };
      });
    },
    [commitState]
  );

  const toggleFinalWagerLock = useCallback(
    (teamId: TeamId, locked?: boolean) => {
      const nextLocked =
        typeof locked === 'boolean' ? locked : !stateRef.current.finalJeopardy.wagerLocked[teamId];
      if (nextLocked) {
        emitSound('wager-lock');
      } else {
        emitSound('click');
      }
      commitState((prev) => {
        const team = prev.teams.find((t) => t.id === teamId);
        if (!team) return prev;
        const maxWager = computeFinalJeopardyMaxWager(team.score, prev.noPenaltyMode);
        const clamped = Math.max(0, Math.min(maxWager, prev.finalJeopardy.wagers[teamId] ?? 0));
        return {
          ...prev,
          finalJeopardy: {
            ...prev.finalJeopardy,
            wagers: { ...prev.finalJeopardy.wagers, [teamId]: clamped },
            wagerLocked: { ...prev.finalJeopardy.wagerLocked, [teamId]: nextLocked },
          },
        };
      });
    },
    [commitState, emitSound]
  );

  const lockAllFinalWagers = useCallback(() => {
    emitSound('wager-lock');
    commitState(
      (prev) => {
        const nextWagers = { ...prev.finalJeopardy.wagers };
        const nextLocked = { ...prev.finalJeopardy.wagerLocked };
        prev.teams.forEach((team) => {
          const maxWager = computeFinalJeopardyMaxWager(team.score, prev.noPenaltyMode);
          nextWagers[team.id] = Math.max(0, Math.min(maxWager, nextWagers[team.id] ?? 0));
          nextLocked[team.id] = true;
        });
        return {
          ...prev,
          finalJeopardy: {
            ...prev.finalJeopardy,
            wagers: nextWagers,
            wagerLocked: nextLocked,
          },
        };
      },
      { recordUndo: true }
    );
  }, [commitState, emitSound]);

  const setFinalResponse = useCallback(
    (teamId: TeamId, response: string) => {
      commitState((prev) => ({
        ...prev,
        finalJeopardy: {
          ...prev.finalJeopardy,
          responses: { ...prev.finalJeopardy.responses, [teamId]: response.slice(0, 140) },
        },
      }));
    },
    [commitState]
  );

  const judgeFinalTeam = useCallback(
    (teamId: TeamId, verdict: FinalJeopardyJudgment) => {
      emitSound('click');
      commitState(
        (prev) => {
          const prevVerdict = prev.finalJeopardy.judged[teamId] ?? null;
          if (prevVerdict === verdict) return prev;

          const alreadyRevealed = prev.finalJeopardy.revealedTeams.includes(teamId);
          let nextTeams = prev.teams;

          // If host corrects a verdict AFTER already revealing this team on TV, reconcile score cleanly!
          if (alreadyRevealed) {
            const team = prev.teams.find((t) => t.id === teamId);
            if (team) {
              const wager = prev.finalJeopardy.wagers[teamId] ?? 0;
              const prevDelta =
                prevVerdict === 'correct' ? wager : prevVerdict === 'wrong' ? -wager : 0;
              const baseScore = team.score - prevDelta;
              const res = computeFinalJeopardyResult(
                baseScore,
                wager,
                verdict,
                prev.noPenaltyMode
              );
              nextTeams = prev.teams.map((t) =>
                t.id === teamId ? { ...t, score: res.newScore } : t
              );
            }
          }

          return {
            ...prev,
            teams: nextTeams,
            finalJeopardy: {
              ...prev.finalJeopardy,
              judged: { ...prev.finalJeopardy.judged, [teamId]: verdict },
            },
          };
        },
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const revealFinalTeam = useCallback(
    (teamId: TeamId) => {
      const curr = stateRef.current;
      const team = curr.teams.find((t) => t.id === teamId);
      if (!team) return;

      const alreadyRevealed = curr.finalJeopardy.revealedTeams.includes(teamId);
      if (alreadyRevealed) {
        emitSound('click');
        commitState((prev) => ({
          ...prev,
          finalJeopardy: {
            ...prev.finalJeopardy,
            phase: 'reveal',
            activeRevealTeamId: teamId,
          },
        }));
        return;
      }

      const verdict = curr.finalJeopardy.judged[teamId] ?? null;
      if (verdict === null) {
        // Spotlight team on TV while host sets Correct / Wrong verdict
        emitSound('drumroll');
        commitState((prev) => ({
          ...prev,
          finalJeopardy: {
            ...prev.finalJeopardy,
            phase: 'reveal',
            activeRevealTeamId: teamId,
          },
        }));
        return;
      }

      const wager = curr.finalJeopardy.wagers[teamId] ?? 0;
      const result = computeFinalJeopardyResult(
        team.score,
        wager,
        verdict,
        curr.noPenaltyMode
      );

      emitSound(verdict === 'correct' ? 'correct' : 'wrong');

      commitState(
        (prev) => {
          const nextRevealed: TeamId[] = [...prev.finalJeopardy.revealedTeams, teamId];
          return {
            ...prev,
            teams: prev.teams.map((t) =>
              t.id === teamId
                ? {
                    ...t,
                    score: result.newScore,
                    biggestWin:
                      result.delta > 0 ? Math.max(t.biggestWin, result.delta) : t.biggestWin,
                  }
                : t
            ),
            finalJeopardy: {
              ...prev.finalJeopardy,
              phase: 'reveal',
              wagers: { ...prev.finalJeopardy.wagers, [teamId]: result.clampedWager },
              revealedTeams: nextRevealed,
              activeRevealTeamId: teamId,
            },
            banner: makeBanner(
              verdict === 'correct' ? 'correct' : 'wrong',
              verdict === 'correct'
                ? `+$${result.clampedWager.toLocaleString()}`
                : `-$${result.clampedWager.toLocaleString()}`,
              team.name,
              teamId,
              team.color
            ),
          };
        },
        { recordUndo: true }
      );
    },
    [commitState, emitSound]
  );

  const revealNextFinalTeam = useCallback(() => {
    const curr = stateRef.current;
    const ordered = [...curr.teams].sort((a, b) => a.score - b.score || a.id - b.id);
    const nextTeam = ordered.find(
      (t) => !curr.finalJeopardy.revealedTeams.includes(t.id)
    );

    if (!nextTeam) {
      setFinalJeopardyPhase('complete');
      return;
    }

    if (curr.finalJeopardy.phase !== 'reveal') {
      emitSound('drumroll');
      commitState((prev) => ({
        ...prev,
        finalJeopardy: {
          ...prev.finalJeopardy,
          phase: 'reveal',
          activeRevealTeamId: nextTeam.id,
        },
      }));
      return;
    }

    if (curr.finalJeopardy.activeRevealTeamId !== nextTeam.id) {
      emitSound('drumroll');
      commitState((prev) => ({
        ...prev,
        finalJeopardy: {
          ...prev.finalJeopardy,
          activeRevealTeamId: nextTeam.id,
        },
      }));
      return;
    }

    revealFinalTeam(nextTeam.id);
  }, [commitState, emitSound, revealFinalTeam, setFinalJeopardyPhase]);

  const startFinalTimer = useCallback(
    (seconds = DEFAULT_FINAL_TIMER_SEC) => {
      clearFinalTimerInterval();
      const duration = Math.max(5, Math.min(120, Math.round(seconds)));
      const endAt = Date.now() + duration * 1000;

      emitSound('final-think');
      commitState((prev) => ({
        ...prev,
        screen: 'final-jeopardy',
        finalJeopardy: {
          ...prev.finalJeopardy,
          phase: 'clue',
          timerActive: true,
          timerDuration: duration,
          timerSecondsLeft: duration,
        },
      }));

      finalTimerIntervalRef.current = window.setInterval(() => {
        const latest = stateRef.current.finalJeopardy;
        if (!latest.timerActive) {
          clearFinalTimerInterval();
          return;
        }
        const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        if (remaining === latest.timerSecondsLeft) return;

        if (remaining <= 0) {
          clearFinalTimerInterval();
          emitSound('STOP_MUSIC', { fadeMs: 250 });
          emitSound('times-up');
          commitState((prev) => ({
            ...prev,
            finalJeopardy: {
              ...prev.finalJeopardy,
              timerActive: false,
              timerSecondsLeft: 0,
            },
            banner: makeBanner('times-up', 'PENCILS DOWN!', 'TIME TO REVEAL RESPONSES'),
          }));
        } else {
          commitState((prev) => ({
            ...prev,
            finalJeopardy: {
              ...prev.finalJeopardy,
              timerSecondsLeft: remaining,
            },
          }));
        }
      }, 150);
    },
    [clearFinalTimerInterval, commitState, emitSound]
  );

  const stopFinalTimer = useCallback(() => {
    clearFinalTimerInterval();
    emitSound('STOP_MUSIC', { fadeMs: 350 });
    commitState((prev) => ({
      ...prev,
      finalJeopardy: {
        ...prev.finalJeopardy,
        timerActive: false,
      },
    }));
  }, [clearFinalTimerInterval, commitState, emitSound]);

  const resetFinalJeopardy = useCallback(() => {
    clearFinalTimerInterval();
    emitSound('STOP_MUSIC', { fadeMs: 300 });
    emitSound('click');
    commitState(
      (prev) => ({
        ...prev,
        finalJeopardy: createInitialFinalJeopardyState(),
      }),
      { recordUndo: true }
    );
  }, [clearFinalTimerInterval, commitState, emitSound]);

  // ---------------------------------------------------------------------------
  // Custom Packs Actions
  // ---------------------------------------------------------------------------

  const addCustomPack = useCallback(
    (input: CustomPackInput, selectNow = true): GamePack => {
      const newPack: GamePack = {
        ...input,
        id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        isCustom: true,
      };
      emitSound('correct');
      commitState((prev) => {
        const nextCustom = [...prev.customPacks, newPack];
        saveCustomPacks(nextCustom);
        return {
          ...prev,
          customPacks: nextCustom,
          ...(selectNow
            ? {
                packId: newPack.id,
                round: 'jeopardy' as RoundType,
                usedClueKeys: [],
                activeClue: null,
                finalJeopardy: createInitialFinalJeopardyState(),
                boardVisitKey: prev.boardVisitKey + 1,
                banner: makeBanner('round', 'CUSTOM PACK LOADED', newPack.title),
              }
            : {}),
        };
      });
      return newPack;
    },
    [commitState, emitSound]
  );

  const deleteCustomPack = useCallback(
    (packId: string) => {
      emitSound('click');
      commitState((prev) => {
        const nextCustom = prev.customPacks.filter((p) => p.id !== packId);
        saveCustomPacks(nextCustom);
        const fallbackId =
          prev.packId === packId ? GAME_PACKS[0]?.id ?? nextCustom[0]?.id ?? '' : prev.packId;
        return {
          ...prev,
          customPacks: nextCustom,
          packId: fallbackId,
          activeClue: prev.packId === packId ? null : prev.activeClue,
        };
      });
    },
    [commitState, emitSound]
  );

  // ---------------------------------------------------------------------------
  // Audio & Banner Actions
  // ---------------------------------------------------------------------------

  const playSound = useCallback(
    (id: SoundId) => {
      emitSound(id);
    },
    [emitSound]
  );

  const stopMusic = useCallback(
    (fadeMs?: number) => {
      emitSound('STOP_MUSIC', { fadeMs });
    },
    [emitSound]
  );

  const setAudioTarget = useCallback(
    (target: AudioTarget) => {
      emitSound('STOP_MUSIC', { fadeMs: 180 });
      commitState((prev) => ({ ...prev, audioTarget: target }));
    },
    [commitState, emitSound]
  );

  const setMusicVolume = useCallback(
    (vol: number) => {
      const clamped = clampUnit(vol, 0.7);
      commitState((prev) => ({ ...prev, musicVolume: clamped }));
    },
    [commitState]
  );

  const setSfxVolume = useCallback(
    (vol: number) => {
      const clamped = clampUnit(vol, 1.0);
      commitState((prev) => ({ ...prev, sfxVolume: clamped }));
    },
    [commitState]
  );

  const toggleMute = useCallback(() => {
    commitState((prev) => ({ ...prev, isMuted: !prev.isMuted }));
  }, [commitState]);

  const unlockLocalAudio = useCallback((autoPlayId?: SoundId) => {
    void soundEngine.unlock(autoPlayId);
  }, []);

  const triggerBanner = useCallback(
    (kind: BroadcastBannerKind, title: string, subtitle?: string, teamId?: TeamId) => {
      commitState((prev) => {
        const team = teamId ? prev.teams.find((t) => t.id === teamId) : undefined;
        return {
          ...prev,
          banner: makeBanner(kind, title, subtitle, teamId, team?.color),
        };
      });
    },
    [commitState]
  );

  return {
    state,
    allPacks,
    currentPack,
    currentBoard,
    activeTeams: state.teams,
    cluesRemaining,
    totalCluesInRound,
    viewMode,
    isPureTv,
    tvConnected,
    hostConnected,
    tvAudioUnlocked,
    tvMusicPlaying,
    tvCurrentMusicId,
    localAudioUnlocked,
    isMuted: state.isMuted,
    isMusicPlaying,
    currentMusicId,
    canUndo: undoCount > 0,
    undoCount,
    hasActiveProgress,

    startShow,
    resumeShow,
    selectPack,
    setRound,
    startFinalJeopardy,
    goToTitle,
    goToFinale,
    resetBoardCurrentRound,
    resetScoresOnly,
    resetFullGame,
    undo,

    setTeamCount,
    setTeamName,
    setTeamColor,
    adjustTeamScore,
    setTeamScore,
    setControlTeam,
    setNoPenaltyMode,
    setSnowEnabled,
    toggleIntermission,

    openClue,
    toggleClueUsed,
    advanceDailyDoubleToWager,
    setDailyDoubleTeam,
    setDailyDoubleWager,
    lockDailyDoubleWager,
    judgeClueCorrect,
    judgeClueWrong,
    revealClueAnswer,
    closeClue,
    startClueTimer,
    stopClueTimer,

    setFinalJeopardyPhase,
    setFinalWager,
    toggleFinalWagerLock,
    lockAllFinalWagers,
    setFinalResponse,
    judgeFinalTeam,
    revealFinalTeam,
    revealNextFinalTeam,
    startFinalTimer,
    stopFinalTimer,
    resetFinalJeopardy,

    addCustomPack,
    deleteCustomPack,

    playSound,
    stopMusic,
    setAudioTarget,
    setMusicVolume,
    setSfxVolume,
    toggleMute,
    unlockLocalAudio,
    triggerBanner,
  };
}
