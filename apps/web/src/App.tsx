import { useEffect, useRef, useState } from 'react';
import { I18nProvider } from './i18n/index.tsx';
import { PreferencesProvider } from './lib/preferences.tsx';
import { useAuth } from './hooks/useAuth.ts';
import { useRoom } from './hooks/useRoom.ts';
import { soundEngine } from './lib/sound.ts';
import { HeaderBar } from './components/HeaderBar.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { HomeView, type HomeTab } from './components/HomeView.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { GameTable } from './components/GameTable.tsx';
import { TakenOverModal } from './components/ActionOverlays.tsx';

function UnoAppInner() {
  const {
    token,
    user,
    activeRoomCode,
    setActiveRoomCode,
    loading,
    refreshMe,
    login,
    register,
    updateProfile,
    logout,
  } = useAuth();

  const {
    room,
    emotes,
    taunts,
    takenOver,
    setTakenOver,
    connected,
    createRoom,
    quickPlay,
    joinRoom,
    leaveRoom,
    updateRules,
    updateVisibility,
    updateRoomName,
    shuffleSeats,
    transferHost,
    addBot,
    updateBotDifficulty,
    removePlayer,
    startGame,
    rematch,
    returnLobby,
    togglePause,
    toggleSpectatorQueue,
    playCard,
    playCards,
    jumpIn,
    toggleAutoPlay,
    drawCard,
    passTurn,
    chooseColor,
    chooseSwap,
    respondWild4,
    callUno,
    catchUno,
    sendChat,
    sendEmote,
    sendTaunt,
  } = useRoom(token);

  const [authOpen, setAuthOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<HomeTab>('play');
  const [resumingRoom, setResumingRoom] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const explicitlyLeftRef = useRef(false);
  const attemptedResumeCodeRef = useRef<string | null>(null);
  const lastRefreshedFinishKeyRef = useRef<string | null>(null);

  // Join room from /room/:code invite URL or Auto-Resume active room on reload
  useEffect(() => {
    if (!connected || room || loading) return;
    const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9]{4,8})\/?$/);
    if (match) {
      const code = match[1].toUpperCase();
      explicitlyLeftRef.current = false;
      void joinRoom(code)
        .then(() => {
          window.history.replaceState({}, '', '/');
        })
        .catch(() => {
          window.history.replaceState({}, '', '/');
        });
      return;
    }

    if (
      activeRoomCode &&
      !explicitlyLeftRef.current &&
      attemptedResumeCodeRef.current !== activeRoomCode
    ) {
      attemptedResumeCodeRef.current = activeRoomCode;
      setResumingRoom(true);
      void joinRoom(activeRoomCode)
        .catch(() => {
          setActiveRoomCode(null);
        })
        .finally(() => {
          setResumingRoom(false);
        });
    }
  }, [connected, room, loading, activeRoomCode, joinRoom, setActiveRoomCode]);

  // Refresh user stats & achievements when a round finishes
  useEffect(() => {
    if (room?.game?.phase === 'finished') {
      const key = `${room.code}_${room.roundNumber}_${room.game.turnSeq}`;
      if (lastRefreshedFinishKeyRef.current !== key) {
        lastRefreshedFinishKeyRef.current = key;
        void refreshMe();
      }
    }
  }, [room?.code, room?.roundNumber, room?.game?.phase, room?.game?.turnSeq, refreshMe]);

  const handleToggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const handleLeave = async () => {
    explicitlyLeftRef.current = true;
    await leaveRoom();
    setActiveRoomCode(null);
  };

  const inActiveGame = Boolean(room && room.status !== 'lobby');

  return (
    <div className="min-h-dvh">
      {!inActiveGame && (
        <HeaderBar
          user={user}
          muted={muted}
          onToggleMute={handleToggleMute}
          onGoHome={() => {
            if (!room) setHomeTab('play');
          }}
          onOpenAuth={() => {
            if (!room) {
              setHomeTab('account');
              void refreshMe();
            } else {
              setAuthOpen(true);
            }
          }}
        />
      )}

      {!room ? (
        <HomeView
          user={user}
          activeRoomCode={activeRoomCode}
          resumingRoom={resumingRoom}
          connected={connected}
          activeTab={homeTab}
          onChangeTab={(tab) => {
            setHomeTab(tab);
            if (tab === 'account') {
              void refreshMe();
            }
          }}
          onCreateRoom={async (isPublic, name) => {
            explicitlyLeftRef.current = false;
            const res = await createRoom(undefined, isPublic, name);
            setActiveRoomCode(res.code);
          }}
          onQuickPlay={async () => {
            explicitlyLeftRef.current = false;
            const res = await quickPlay();
            setActiveRoomCode(res.code);
          }}
          onJoinRoom={async (code) => {
            explicitlyLeftRef.current = false;
            const res = await joinRoom(code);
            setActiveRoomCode(res.code);
          }}
          onUpdateProfile={updateProfile}
          onLogin={login}
          onRegister={register}
          onLogout={logout}
        />
      ) : room.status === 'lobby' ? (
        <LobbyView
          room={room}
          onUpdateRules={updateRules}
          onUpdateVisibility={updateVisibility}
          onUpdateName={updateRoomName}
          onShuffleSeats={shuffleSeats}
          onTransferHost={transferHost}
          onAddBot={addBot}
          onUpdateBotDifficulty={updateBotDifficulty}
          onRemovePlayer={removePlayer}
          onStartGame={startGame}
          onLeaveRoom={handleLeave}
          onSendChat={sendChat}
        />
      ) : (
        <GameTable
          room={room}
          emotes={emotes}
          taunts={taunts}
          muted={muted}
          onToggleMute={handleToggleMute}
          onTogglePause={togglePause}
          onPlayCard={playCard}
          onPlayCards={playCards}
          onJumpIn={jumpIn}
          onToggleAutoPlay={toggleAutoPlay}
          onDrawCard={drawCard}
          onPassTurn={passTurn}
          onChooseColor={chooseColor}
          onChooseSwap={chooseSwap}
          onRespondWild4={respondWild4}
          onCallUno={callUno}
          onCatchUno={catchUno}
          onToggleSpectatorQueue={toggleSpectatorQueue}
          onRematch={rematch}
          onReturnLobby={returnLobby}
          onLeaveRoom={handleLeave}
          onSendChat={sendChat}
          onSendEmote={sendEmote}
          onSendTaunt={sendTaunt}
        />
      )}

      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onUpdateProfile={updateProfile}
        onLogin={login}
        onRegister={register}
        onLogout={logout}
      />

      <TakenOverModal
        open={takenOver}
        onBackHome={() => {
          setTakenOver(false);
          window.location.href = '/';
        }}
      />
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <PreferencesProvider>
        <UnoAppInner />
      </PreferencesProvider>
    </I18nProvider>
  );
}
