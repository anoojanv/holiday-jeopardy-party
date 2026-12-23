import { useCallback, useEffect, useState } from 'react';
import { CustomPackModal } from './components/host/CustomPackModal';
import { HostConsole } from './components/host/HostConsole';
import { PackPickerModal } from './components/host/PackPickerModal';
import { ShortcutsModal } from './components/host/ShortcutsModal';
import { SoloAnswerDrawer } from './components/host/SoloAnswerDrawer';
import { BoardStage } from './components/tv/BoardStage';
import { BroadcastToast } from './components/tv/BroadcastToast';
import { ClueOverlay } from './components/tv/ClueOverlay';
import { FinaleStage } from './components/tv/FinaleStage';
import { FinalJeopardyStage } from './components/tv/FinalJeopardyStage';
import { IntermissionStage } from './components/tv/IntermissionStage';
import { StageBackdrop } from './components/tv/StageBackdrop';
import { TitleStage } from './components/tv/TitleStage';
import { getInitialViewMode, useGameSync } from './hooks/useGameSync';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useWakeLock } from './hooks/useWakeLock';
import type { ViewMode } from './types/game';

export function App() {
  const [viewMode] = useState<ViewMode>(() => getInitialViewMode());
  const game = useGameSync(viewMode);
  const wakeLock = useWakeLock(true);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showPackPicker, setShowPackPicker] = useState(false);
  const [showCustomPack, setShowCustomPack] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSoloDrawer, setShowSoloDrawer] = useState(false);

  // Informative window title per active display role
  useEffect(() => {
    if (viewMode === 'host') {
      document.title = `Holiday Jeopardy! — Host Console (${game.currentPack.title})`;
    } else if (game.isPureTv) {
      document.title = 'Holiday Jeopardy! — TV Broadcast Stage';
    } else {
      document.title = 'Holiday Jeopardy! — Family Christmas Night Edition';
    }
  }, [viewMode, game.isPureTv, game.currentPack.title]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {
        // Ignore fullscreen rejection
      });
    } else {
      document.exitFullscreen?.().catch(() => {
        // Ignore fullscreen rejection
      });
    }
  }, []);

  const handleEscape = useCallback(() => {
    if (showCustomPack) {
      setShowCustomPack(false);
      return;
    }
    if (showPackPicker) {
      setShowPackPicker(false);
      return;
    }
    if (showShortcuts) {
      setShowShortcuts(false);
      return;
    }
    if (showSoloDrawer) {
      setShowSoloDrawer(false);
      return;
    }
    if (game.state.intermission) {
      game.toggleIntermission(false);
      return;
    }
    if (game.state.activeClue) {
      game.closeClue(
        game.state.activeClue.answerRevealed ||
          game.state.activeClue.resolvedByTeamId !== null ||
          game.state.activeClue.attemptedTeamIds.length > 0
      );
    }
  }, [showCustomPack, showPackPicker, showShortcuts, showSoloDrawer, game]);

  useKeyboardShortcuts({
    game,
    viewMode,
    onToggleFullscreen: toggleFullscreen,
    onToggleSoloDrawer: () => {
      if (!game.isPureTv && viewMode === 'all') {
        setShowSoloDrawer((v) => !v);
      }
    },
    onToggleShortcuts: () => setShowShortcuts((v) => !v),
    onEscape: handleEscape,
  });

  // Automatically close solo overlays when switching into Pure TV mode
  useEffect(() => {
    if (game.isPureTv) {
      setShowSoloDrawer(false);
      setShowPackPicker(false);
      setShowCustomPack(false);
      setShowShortcuts(false);
    }
  }, [game.isPureTv]);

  const handleStageAudioUnlock = () => {
    if (!game.localAudioUnlocked && game.state.audioTarget === 'tv') {
      const shouldStartLounge =
        (game.state.screen === 'title' || game.state.intermission) && !game.isMuted;
      game.unlockLocalAudio(shouldStartLounge ? 'holiday-lounge' : undefined);
    }
  };

  // Dedicated Host Director Console (?view=host)
  if (viewMode === 'host') {
    return (
      <>
        <HostConsole
          game={game}
          isFullscreen={isFullscreen}
          wakeLockActive={wakeLock.isActive}
          onToggleFullscreen={toggleFullscreen}
          onOpenPackPicker={() => setShowPackPicker(true)}
          onOpenCustomPack={() => setShowCustomPack(true)}
          onOpenShortcuts={() => setShowShortcuts(true)}
        />
        <PackPickerModal
          open={showPackPicker}
          game={game}
          onClose={() => setShowPackPicker(false)}
          onOpenCustomPack={() => {
            setShowPackPicker(false);
            setShowCustomPack(true);
          }}
        />
        <CustomPackModal
          open={showCustomPack}
          game={game}
          onClose={() => setShowCustomPack(false)}
        />
        <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      </>
    );
  }

  // TV Broadcast Stage (?view=tv) & Solo All-in-One Stage (/)
  const backdropVariant = game.state.intermission
    ? 'intermission'
    : game.state.screen === 'final-jeopardy'
      ? 'final'
      : game.state.screen;

  return (
    <div
      className={`stage-viewport ${game.isPureTv ? 'is-tv-viewport' : ''}`}
      onPointerDown={handleStageAudioUnlock}
    >
      <StageBackdrop
        snowEnabled={game.state.snowEnabled}
        variant={backdropVariant}
        accentColor={game.currentPack.themeAccent}
      />

      <div className={`broadcast-stage ${game.isPureTv ? 'is-pure-tv-stage' : ''}`}>
        {game.state.screen === 'title' && (
          <TitleStage game={game} onOpenPackPicker={() => setShowPackPicker(true)} />
        )}

        {game.state.screen === 'board' && (
          <BoardStage
            game={game}
            onOpenPackPicker={() => setShowPackPicker(true)}
            onToggleSoloDrawer={() => setShowSoloDrawer((v) => !v)}
            onOpenShortcuts={() => setShowShortcuts(true)}
          />
        )}

        {game.state.screen === 'board' && game.state.activeClue && (
          <ClueOverlay game={game} />
        )}

        {game.state.screen === 'final-jeopardy' && <FinalJeopardyStage game={game} />}

        {game.state.screen === 'finale' && (
          <FinaleStage game={game} onOpenPackPicker={() => setShowPackPicker(true)} />
        )}

        <BroadcastToast banner={game.state.banner} isPureTv={game.isPureTv} />

        {game.state.intermission && <IntermissionStage game={game} />}
      </div>

      {!game.isPureTv && (
        <>
          <SoloAnswerDrawer
            open={showSoloDrawer}
            game={game}
            onClose={() => setShowSoloDrawer(false)}
          />
          <PackPickerModal
            open={showPackPicker}
            game={game}
            onClose={() => setShowPackPicker(false)}
            onOpenCustomPack={() => {
              setShowPackPicker(false);
              setShowCustomPack(true);
            }}
          />
          <CustomPackModal
            open={showCustomPack}
            game={game}
            onClose={() => setShowCustomPack(false)}
          />
          <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
        </>
      )}
    </div>
  );
}

export default App;
