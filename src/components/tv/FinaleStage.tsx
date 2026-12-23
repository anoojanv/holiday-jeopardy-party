import { useMemo } from 'react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import type { GameController, TeamState } from '../../types/game';
import { StageBackdrop } from './StageBackdrop';

export interface FinaleStageProps {
  game: GameController;
  onOpenPackPicker: () => void;
}

interface ConfettiPiece {
  id: number;
  leftPct: number;
  delaySec: number;
  durationSec: number;
  color: string;
  widthCqw: number;
  heightCqw: number;
  driftCqw: number;
  spinDeg: number;
}

const CONFETTI_PALETTE = [
  '#f6c945',
  '#ffea8a',
  '#ffffff',
  '#3b82f6',
  '#10b981',
  '#e11d48',
  '#f59e0b',
];

function formatDollars(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

function getOrdinal(rank: number): string {
  if (rank === 1) return '1ST';
  if (rank === 2) return '2ND';
  if (rank === 3) return '3RD';
  return `${rank}TH`;
}

function ChampionCrownSvg() {
  return (
    <svg viewBox="0 0 64 44" className="finale-crown-svg" aria-hidden="true">
      <defs>
        <linearGradient id="holidayCrownGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffbe6" />
          <stop offset="50%" stopColor="#f6c945" />
          <stop offset="100%" stopColor="#b87d14" />
        </linearGradient>
      </defs>
      <path
        d="M6 34 L12 10 L24 22 L32 4 L40 22 L52 10 L58 34 Z"
        fill="url(#holidayCrownGold)"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect
        x="7"
        y="34"
        width="50"
        height="7"
        rx="3"
        fill="url(#holidayCrownGold)"
        stroke="#ffffff"
        strokeWidth="2.2"
      />
    </svg>
  );
}

interface RankedTeam {
  team: TeamState;
  rank: number;
}

interface FinalePodiumCardProps {
  entry: RankedTeam;
  teamCount: number;
}

function FinalePodiumCard({ entry, teamCount }: FinalePodiumCardProps) {
  const { team, rank } = entry;
  const animatedScore = useAnimatedNumber(team.score, 850);
  const isNegative = animatedScore < 0;
  const isFirst = rank === 1;

  return (
    <div
      className={[
        'finale-podium-card',
        `rank-${rank}`,
        `count-${teamCount}`,
        isFirst ? 'is-champion' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--team-color' as string]: team.color } as React.CSSProperties}
    >
      <div className="finale-card-led" aria-hidden="true" />
      <div className="podium-sheen" aria-hidden="true" />

      {isFirst ? (
        <div className="finale-champion-crest">
          <ChampionCrownSvg />
          <span>CHAMPION</span>
        </div>
      ) : (
        <div className="finale-rank-medal">{getOrdinal(rank)}</div>
      )}

      <div className="finale-card-team-name">{team.name}</div>
      <div className={`finale-card-score ${isNegative ? 'is-negative' : ''}`}>
        {formatDollars(animatedScore)}
      </div>
      <div className="finale-card-stat">
        {team.cluesWon} {team.cluesWon === 1 ? 'CLUE WON' : 'CLUES WON'}
      </div>
    </div>
  );
}

/**
 * Celebratory Grand Finale TV Stage with falling studio confetti,
 * elevated 1st/2nd/3rd/4th podium rankings, Grand Champion banner,
 * and broadcast match awards.
 */
export function FinaleStage({ game, onOpenPackPicker }: FinaleStageProps) {
  const { state, activeTeams, currentPack, isPureTv } = game;

  const rankedTeams = useMemo<RankedTeam[]>(() => {
    const sorted = [...activeTeams].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.cluesWon !== a.cluesWon) return b.cluesWon - a.cluesWon;
      return a.id - b.id;
    });

    const result: RankedTeam[] = [];
    sorted.forEach((team, idx) => {
      const prev = result[idx - 1];
      const rank = prev && prev.team.score === team.score ? prev.rank : idx + 1;
      result.push({ team, rank });
    });
    return result;
  }, [activeTeams]);

  const champions = rankedTeams.filter((entry) => entry.rank === 1);
  const isTie = champions.length > 1;
  const topScore = champions[0]?.team.score ?? 0;

  const championHeadline =
    champions.length === 0
      ? 'THANKS FOR PLAYING!'
      : isTie
        ? `IT'S A HOLIDAY TIE! — ${champions.map((c) => c.team.name).join(' & ')}`
        : `${champions[0].team.name} WINS HOLIDAY JEOPARDY!`;

  const margin =
    !isTie && rankedTeams.length > 1
      ? Math.abs(rankedTeams[0].team.score - rankedTeams[1].team.score)
      : 0;

  // Match Awards
  const mostCluesTeam = useMemo(() => {
    const best = [...activeTeams].sort((a, b) => b.cluesWon - a.cluesWon)[0];
    return best && best.cluesWon > 0 ? best : null;
  }, [activeTeams]);

  const biggestPlayTeam = useMemo(() => {
    const best = [...activeTeams].sort((a, b) => b.biggestWin - a.biggestWin)[0];
    return best && best.biggestWin > 0 ? best : null;
  }, [activeTeams]);

  // Classic Olympic visual arrangement for 3 teams: [2nd, 1st, 3rd]
  const visualOrder = useMemo<RankedTeam[]>(() => {
    if (rankedTeams.length === 3) {
      return [rankedTeams[1], rankedTeams[0], rankedTeams[2]];
    }
    return rankedTeams;
  }, [rankedTeams]);

  const confetti = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: 52 }, (_, idx) => ({
      id: idx,
      leftPct: ((idx * 19 + 4) % 94) + 3,
      delaySec: (idx * 0.27) % 4.5,
      durationSec: 3.4 + ((idx * 0.39) % 2.8),
      color: CONFETTI_PALETTE[idx % CONFETTI_PALETTE.length],
      widthCqw: 0.48 + (idx % 4) * 0.14,
      heightCqw: 1.15 + (idx % 3) * 0.38,
      driftCqw: (idx % 2 === 0 ? 1 : -1) * (2.2 + (idx % 5) * 1.25),
      spinDeg: (idx % 2 === 0 ? 1 : -1) * (220 + (idx % 4) * 85),
    }));
  }, []);

  const handleStageClick = () => {
    if (!game.localAudioUnlocked && state.audioTarget === 'tv') {
      game.unlockLocalAudio('fanfare');
    }
  };

  return (
    <section
      className={`stage-screen stage-enter finale-stage ${isPureTv ? 'is-pure-tv' : 'is-solo'}`}
      aria-label="Holiday Jeopardy Grand Finale"
      onClick={handleStageClick}
    >
      <StageBackdrop
        snowEnabled={state.snowEnabled}
        variant="finale"
        accentColor={currentPack.themeAccent}
      />

      {isPureTv && !game.localAudioUnlocked && state.audioTarget === 'tv' && (
        <div className="tv-audio-unlock-pill" role="status">
          Click anywhere to enable TV audio
        </div>
      )}

      {/* Celebratory Falling Studio Confetti */}
      <div className="finale-confetti-layer" aria-hidden="true">
        {confetti.map((piece) => (
          <span
            key={piece.id}
            className="confetti-ribbon"
            style={
              {
                left: `${piece.leftPct}%`,
                width: `${piece.widthCqw}cqw`,
                height: `${piece.heightCqw}cqw`,
                backgroundColor: piece.color,
                animationDelay: `${piece.delaySec}s`,
                animationDuration: `${piece.durationSec}s`,
                ['--drift-x' as string]: `${piece.driftCqw}cqw`,
                ['--spin' as string]: `${piece.spinDeg}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* TOP GRAND CHAMPION HEADER */}
      <header className="finale-header">
        <span className="finale-kicker">
          HOLIDAY JEOPARDY! • GRAND CHAMPIONSHIP STANDINGS
        </span>
        <div className="finale-champion-banner" role="status">
          <span className="finale-banner-star" aria-hidden="true">
            ♛
          </span>
          <h1 className="finale-champion-title">{championHeadline}</h1>
          {!isTie && margin > 0 && topScore > 0 && (
            <span className="finale-margin-chip">BY {formatDollars(margin)}</span>
          )}
        </div>
      </header>

      {/* DYNAMIC 1ST/2ND/3RD/4TH PODIUM STANDINGS */}
      <main className={`finale-podiums-row count-${rankedTeams.length}`}>
        {visualOrder.map((entry) => (
          <FinalePodiumCard
            key={entry.team.id}
            entry={entry}
            teamCount={rankedTeams.length}
          />
        ))}
      </main>

      {/* FUN BROADCAST MATCH AWARDS STRIP */}
      <section className="finale-awards-strip" aria-label="Match Awards">
        <div className="finale-award-chip">
          <span className="award-chip-kicker">★ MOST CLUES WON</span>
          <span className="award-chip-value">
            {mostCluesTeam
              ? `${mostCluesTeam.name} (${mostCluesTeam.cluesWon})`
              : 'EVERYONE PLAYED GREAT!'}
          </span>
        </div>

        <div className="finale-award-chip">
          <span className="award-chip-kicker">◆ BIGGEST SINGLE PLAY</span>
          <span className="award-chip-value">
            {biggestPlayTeam
              ? `${biggestPlayTeam.name} (+${formatDollars(biggestPlayTeam.biggestWin)})`
              : 'MERRY CHRISTMAS!'}
          </span>
        </div>

        <div className="finale-award-chip">
          <span className="award-chip-kicker">✦ HOLIDAY PACK</span>
          <span className="award-chip-value">{currentPack.title}</span>
        </div>
      </section>

      {/* SOLO ACTIONS (Hidden in Pure TV Mode) */}
      {!isPureTv ? (
        <footer className="finale-actions" onClick={(e) => e.stopPropagation()}>
          <button
            id="finale-pack-picker-btn"
            type="button"
            className="stage-gold-btn finale-cta-btn"
            onClick={onOpenPackPicker}
          >
            PLAY ANOTHER PACK
          </button>
          <button
            id="finale-new-game-btn"
            type="button"
            className="stage-sapphire-btn finale-cta-btn"
            onClick={() => game.startShow()}
          >
            PLAY AGAIN
          </button>
          <button
            id="finale-title-btn"
            type="button"
            className="solo-mini-btn finale-title-btn"
            onClick={() => game.goToTitle()}
          >
            TITLE SCREEN
          </button>
        </footer>
      ) : (
        <div className="finale-tv-spacer" aria-hidden="true" />
      )}
    </section>
  );
}
