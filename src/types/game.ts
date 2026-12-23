export type ViewMode = 'all' | 'tv' | 'host';
export type ScreenMode = 'title' | 'board' | 'final-jeopardy' | 'finale';
export type RoundType = 'jeopardy' | 'double-jeopardy';
export type AudioTarget = 'tv' | 'host';
export type TeamId = 1 | 2 | 3 | 4;
export type TeamCount = 2 | 3 | 4;

export type SoundId =
  | 'board-fill'
  | 'clue-open'
  | 'daily-double'
  | 'correct'
  | 'wrong'
  | 'times-up'
  | 'final-think'
  | 'applause'
  | 'fanfare'
  | 'drumroll'
  | 'holiday-lounge'
  | 'round-transition'
  | 'wager-lock'
  | 'click';

export interface ClueItem {
  id: string;
  value: number;
  clue: string;
  answer: string;
  funFact?: string;
  isDailyDouble?: boolean;
  categoryNote?: string;
}

export interface CategoryColumn {
  id: string;
  title: string;
  subtitle?: string;
  /** Exactly 5 clues ordered from lowest ($200/$400) to highest ($1000/$2000) */
  clues: ClueItem[];
}

export interface RoundBoard {
  /** Exactly 6 categories per round */
  categories: CategoryColumn[];
}

export interface FinalJeopardyClue {
  category: string;
  clue: string;
  answer: string;
  funFact?: string;
}

export interface GamePack {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  themeAccent: string;
  isCustom?: boolean;
  /** 6 categories x 5 clues ($200-$1000), 1 Daily Double */
  jeopardyRound: RoundBoard;
  /** 6 categories x 5 clues ($400-$2000), 2 Daily Doubles */
  doubleJeopardyRound: RoundBoard;
  finalJeopardy: FinalJeopardyClue;
}

export type CustomPackInput = Omit<GamePack, 'id' | 'isCustom'>;

export interface TeamState {
  id: TeamId;
  name: string;
  score: number;
  color: string;
  cluesWon: number;
  biggestWin: number;
}

export type DailyDoublePhase = 'splash' | 'wager' | 'clue';

export interface ActiveClueState {
  categoryIndex: number;
  clueIndex: number;
  clue: ClueItem;
  categoryTitle: string;
  isDailyDouble: boolean;
  ddPhase: DailyDoublePhase;
  ddTeamId: TeamId | null;
  ddWager: number;
  answerRevealed: boolean;
  attemptedTeamIds: TeamId[];
  resolvedByTeamId: TeamId | null;
  timerActive: boolean;
  timerSecondsLeft: number;
  timerDuration: number;
}

export type FinalJeopardyPhase = 'category' | 'wagers' | 'clue' | 'reveal' | 'complete';
export type FinalJeopardyJudgment = 'correct' | 'wrong' | null;

export interface FinalJeopardyState {
  phase: FinalJeopardyPhase;
  wagers: Record<number, number>;
  wagerLocked: Record<number, boolean>;
  responses: Record<number, string>;
  judged: Record<number, FinalJeopardyJudgment>;
  revealedTeams: TeamId[];
  activeRevealTeamId: TeamId | null;
  timerActive: boolean;
  timerSecondsLeft: number;
  timerDuration: number;
}

export type BroadcastBannerKind =
  | 'round'
  | 'daily-double'
  | 'correct'
  | 'wrong'
  | 'rebound'
  | 'times-up'
  | 'board-cleared'
  | 'final-jeopardy'
  | 'custom';

export interface BroadcastBannerEvent {
  id: number;
  kind: BroadcastBannerKind;
  title: string;
  subtitle?: string;
  teamId?: TeamId;
  accentColor?: string;
  timestamp: number;
}

export interface GameState {
  screen: ScreenMode;
  packId: string;
  round: RoundType;
  /** Active teams (length matches teamCount, ids 1..teamCount) */
  teams: TeamState[];
  teamCount: TeamCount;
  /** Team that currently controls board selection */
  controlTeamId: TeamId;
  /** Played clue keys formatted as `${round}:${categoryIndex}:${clueIndex}` */
  usedClueKeys: string[];
  activeClue: ActiveClueState | null;
  finalJeopardy: FinalJeopardyState;
  /** Family Friendly Mode: standard wrong answers deduct $0, and <=$0 teams get $500 Holiday Spirit Final Jeopardy stake */
  noPenaltyMode: boolean;
  /** Toggleable gentle snowfall / holiday bokeh on the TV broadcast stage */
  snowEnabled: boolean;
  /** Commercial-break / cocoa intermission TV screen (preserves live game underneath) */
  intermission: boolean;
  /** Which window plays audio in dual-screen mode so sound never echoes */
  audioTarget: AudioTarget;
  /** Music bus volume 0..1 */
  musicVolume: number;
  /** SFX bus volume 0..1 */
  sfxVolume: number;
  /** Global synced mute state */
  isMuted: boolean;
  /** Transient non-blocking TV broadcast banner stinger */
  banner: BroadcastBannerEvent | null;
  /** Host-created custom packs persisted in localStorage */
  customPacks: GamePack[];
  /** Incremented when entering/switching board to trigger staggered reveal choreography */
  boardVisitKey: number;
  /** Monotonic timestamp for multi-tab conflict resolution */
  lastUpdated: number;
}

export interface FinalJeopardyResult {
  clampedWager: number;
  delta: number;
  newScore: number;
}

export interface GameController {
  state: GameState;
  allPacks: GamePack[];
  currentPack: GamePack;
  currentBoard: RoundBoard;
  activeTeams: TeamState[];
  cluesRemaining: number;
  totalCluesInRound: number;
  viewMode: ViewMode;
  /** True in ?view=tv OR automatically on / as soon as a Host Console connects */
  isPureTv: boolean;
  tvConnected: boolean;
  hostConnected: boolean;
  tvAudioUnlocked: boolean;
  tvMusicPlaying: boolean;
  tvCurrentMusicId: SoundId | null;
  localAudioUnlocked: boolean;
  isMuted: boolean;
  isMusicPlaying: boolean;
  currentMusicId: SoundId | null;
  canUndo: boolean;
  undoCount: number;
  hasActiveProgress: boolean;

  // Navigation & Game Lifecycle
  startShow: () => void;
  resumeShow: () => void;
  selectPack: (packId: string, resetProgress?: boolean) => void;
  setRound: (round: RoundType) => void;
  startFinalJeopardy: () => void;
  goToTitle: () => void;
  goToFinale: () => void;
  resetBoardCurrentRound: () => void;
  resetScoresOnly: () => void;
  resetFullGame: () => void;
  undo: () => void;

  // Teams & Settings
  setTeamCount: (count: TeamCount) => void;
  setTeamName: (teamId: TeamId, name: string) => void;
  setTeamColor: (teamId: TeamId, color: string) => void;
  adjustTeamScore: (teamId: TeamId, delta: number) => void;
  setTeamScore: (teamId: TeamId, score: number) => void;
  setControlTeam: (teamId: TeamId) => void;
  setNoPenaltyMode: (enabled: boolean) => void;
  setSnowEnabled: (enabled: boolean) => void;
  toggleIntermission: (force?: boolean) => void;

  // Clue & Daily Double Controls
  openClue: (categoryIndex: number, clueIndex: number) => void;
  toggleClueUsed: (categoryIndex: number, clueIndex: number) => void;
  advanceDailyDoubleToWager: () => void;
  setDailyDoubleTeam: (teamId: TeamId) => void;
  setDailyDoubleWager: (wager: number) => void;
  lockDailyDoubleWager: (wager?: number) => void;
  judgeClueCorrect: (teamId: TeamId) => void;
  judgeClueWrong: (teamId: TeamId) => void;
  revealClueAnswer: () => void;
  closeClue: (markUsed?: boolean) => void;
  startClueTimer: (seconds?: number) => void;
  stopClueTimer: () => void;

  // Final Jeopardy Controls
  setFinalJeopardyPhase: (phase: FinalJeopardyPhase) => void;
  setFinalWager: (teamId: TeamId, wager: number) => void;
  toggleFinalWagerLock: (teamId: TeamId, locked?: boolean) => void;
  lockAllFinalWagers: () => void;
  setFinalResponse: (teamId: TeamId, response: string) => void;
  judgeFinalTeam: (teamId: TeamId, verdict: FinalJeopardyJudgment) => void;
  revealFinalTeam: (teamId: TeamId) => void;
  revealNextFinalTeam: () => void;
  startFinalTimer: (seconds?: number) => void;
  stopFinalTimer: () => void;
  resetFinalJeopardy: () => void;

  // Custom Packs
  addCustomPack: (pack: CustomPackInput, selectNow?: boolean) => GamePack;
  deleteCustomPack: (packId: string) => void;

  // Audio & Banners
  playSound: (id: SoundId) => void;
  stopMusic: (fadeMs?: number) => void;
  setAudioTarget: (target: AudioTarget) => void;
  setMusicVolume: (vol: number) => void;
  setSfxVolume: (vol: number) => void;
  toggleMute: () => void;
  unlockLocalAudio: (autoPlayId?: SoundId) => void;
  triggerBanner: (
    kind: BroadcastBannerKind,
    title: string,
    subtitle?: string,
    teamId?: TeamId
  ) => void;
}

export type SyncSoundCommand = SoundId | 'STOP_MUSIC' | 'STOP_ALL';

export type SyncMessage =
  | {
      type: 'STATE_UPDATE';
      senderId: string;
      state: GameState;
    }
  | {
      type: 'SOUND_EVENT';
      senderId: string;
      command: SyncSoundCommand;
      target: AudioTarget;
      eventId: number;
      fadeMs?: number;
    }
  | {
      type: 'REQUEST_STATE';
      senderId: string;
      viewMode: ViewMode;
      audioUnlocked: boolean;
      musicPlaying?: boolean;
      currentMusicId?: SoundId | null;
    }
  | {
      type: 'PEER_HEARTBEAT';
      senderId: string;
      viewMode: ViewMode;
      audioUnlocked: boolean;
      musicPlaying?: boolean;
      currentMusicId?: SoundId | null;
      timestamp: number;
    };
