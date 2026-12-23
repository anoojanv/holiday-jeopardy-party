import { useEffect } from 'react';
import type { GameController, TeamId, ViewMode } from '../types/game';

interface ShortcutHandlers {
  game: GameController;
  viewMode: ViewMode;
  onToggleFullscreen: () => void;
  onToggleSoloDrawer: () => void;
  onToggleShortcuts: () => void;
  onEscape: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}

function getTeamDigitFromEvent(e: KeyboardEvent): TeamId | null {
  if (e.code === 'Digit1' || e.key === '1' || e.key === '!') return 1;
  if (e.code === 'Digit2' || e.key === '2' || e.key === '@') return 2;
  if (e.code === 'Digit3' || e.key === '3' || e.key === '#') return 3;
  if (e.code === 'Digit4' || e.key === '4' || e.key === '$') return 4;
  return null;
}

export function useKeyboardShortcuts({
  game,
  viewMode,
  onToggleFullscreen,
  onToggleSoloDrawer,
  onToggleShortcuts,
  onEscape,
}: ShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      const key = e.key;
      const lower = key.toLowerCase();

      // In Pure TV Display mode (?view=tv or / while Host Console is live),
      // only allow Fullscreen (F) and Mute/Unmute (M)
      if (viewMode === 'tv' || game.isPureTv) {
        if (lower === 'f') {
          e.preventDefault();
          onToggleFullscreen();
        } else if (lower === 'm') {
          e.preventDefault();
          game.toggleMute();
        }
        return;
      }

      if (key === 'Escape') {
        e.preventDefault();
        onEscape();
        return;
      }

      if (key === '?') {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }

      if (lower === 'f') {
        e.preventDefault();
        onToggleFullscreen();
        return;
      }

      if (lower === 'h') {
        e.preventDefault();
        onToggleSoloDrawer();
        return;
      }

      if (lower === 'i') {
        e.preventDefault();
        game.toggleIntermission();
        return;
      }

      if (lower === 'c') {
        e.preventDefault();
        game.playSound('applause');
        return;
      }

      if (lower === 'm') {
        e.preventDefault();
        if (game.isMusicPlaying || game.tvMusicPlaying) {
          game.stopMusic();
        } else {
          game.toggleMute();
        }
        return;
      }

      if (lower === 'z') {
        e.preventDefault();
        game.undo();
        return;
      }

      // Active Clue shortcuts on Board screen
      if (game.state.screen === 'board' && game.state.activeClue) {
        const ac = game.state.activeClue;

        if (key === ' ') {
          e.preventDefault();
          if (ac.isDailyDouble && ac.ddPhase === 'splash') {
            game.advanceDailyDoubleToWager();
          } else if (ac.ddPhase === 'clue') {
            if (!ac.answerRevealed) {
              game.revealClueAnswer();
            } else {
              game.closeClue(true);
            }
          }
          return;
        }

        if (lower === 't' && ac.ddPhase === 'clue') {
          e.preventDefault();
          if (ac.timerActive) {
            game.stopClueTimer();
          } else {
            game.startClueTimer();
          }
          return;
        }

        const teamDigit = getTeamDigitFromEvent(e);
        if (teamDigit && teamDigit <= game.state.teamCount && ac.ddPhase === 'clue') {
          e.preventDefault();
          if (e.shiftKey) {
            game.judgeClueWrong(teamDigit);
          } else {
            game.judgeClueCorrect(teamDigit);
          }
          return;
        }
      }

      // Final Jeopardy shortcuts
      if (game.state.screen === 'final-jeopardy') {
        const fj = game.state.finalJeopardy;

        if (lower === 't') {
          e.preventDefault();
          if (fj.timerActive) {
            game.stopFinalTimer();
          } else {
            game.startFinalTimer();
          }
          return;
        }

        if (key === ' ') {
          e.preventDefault();
          if (fj.phase === 'category') {
            game.setFinalJeopardyPhase('wagers');
          } else if (fj.phase === 'wagers') {
            game.lockAllFinalWagers();
            game.setFinalJeopardyPhase('clue');
          } else if (fj.phase === 'clue' || fj.phase === 'reveal') {
            game.revealNextFinalTeam();
          } else if (fj.phase === 'complete') {
            game.goToFinale();
          }
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [game, viewMode, onToggleFullscreen, onToggleSoloDrawer, onToggleShortcuts, onEscape]);
}
