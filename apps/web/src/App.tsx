import { useEffect, useState } from 'react';
import { I18nProvider } from './i18n/index.tsx';
import { useAuth } from './hooks/useAuth.ts';
import { useRoom } from './hooks/useRoom.ts';
import { soundEngine } from './lib/sound.ts';
import { HeaderBar } from './components/HeaderBar.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { HomeView } from './components/HomeView.tsx';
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
    login,
    register,
    updateProfile,
    logout,
  } = useAuth();

  const {
    room,
    emotes,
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
  } = useRoom(token);

  const [authOpen, setAuthOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  useEffect(() => {
    if (!connected || room || loading) return;
    const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9]{4,8})\/?$/);
    if (match) {
      const code = match[1].toUpperCase();
      void joinRoom(code)
        .then(() => {
          window.history.replaceState({}, '', '/');
        })
        .catch(() => {
          window.history.replaceState({}, '', '/');
        });
    }
  }, [connected, room, loading, joinRoom]);

  const handleToggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const handleLeave = async () => {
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
          onOpenAuth={() => setAuthOpen(true)}
        />
      )}

      {!room ? (
        <HomeView
          user={user}
          activeRoomCode={activeRoomCode}
          connected={connected}
          onCreateRoom={async (isPublic, name) => {
            const res = await createRoom(undefined, isPublic, name);
            setActiveRoomCode(res.code);
          }}
          onQuickPlay={async () => {
            const res = await quickPlay();
            setActiveRoomCode(res.code);
          }}
          onJoinRoom={async (code) => {
            const res = await joinRoom(code);
            setActiveRoomCode(res.code);
          }}
          onOpenAuth={() => setAuthOpen(true)}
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
          muted={muted}
          onToggleMute={handleToggleMute}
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
      <UnoAppInner />
    </I18nProvider>
  );
}
