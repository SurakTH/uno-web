import { useEffect, useRef, useState } from 'react';
import { I18nProvider, useI18n } from './i18n/index.tsx';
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
  const { t } = useI18n();
  const {
    token,
    user,
    activeRoomCode,
    setActiveRoomCode,
    serverConfig,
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
    soundboard,
    nudge,
    closedReason,
    setClosedReason,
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
    toggleReady,
    updatePassword,
    rematch,
    returnLobby,
    togglePause,
    endGame,
    closeRoom,
    kickMidGame,
    toggleSpectatorQueue,
    cheerPlayer,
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
    sendSoundboard,
    nudgePlayer,
  } = useRoom(token);

  const [authOpen, setAuthOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<HomeTab>('play');
  const [resumingRoom, setResumingRoom] = useState(false);
  const [pendingInviteJoinCode, setPendingInviteJoinCode] = useState<string | null>(null);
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
      const params = new URLSearchParams(window.location.search);
      const inviteToken = params.get('k') || undefined;
      explicitlyLeftRef.current = false;
      void joinRoom(code, undefined, inviteToken)
        .then(() => {
          setPendingInviteJoinCode(null);
          window.history.replaceState({}, '', '/');
        })
        .catch((err: unknown) => {
          const msg = (err as Error)?.message;
          if (msg === 'PASSWORD_REQUIRED' || msg === 'WRONG_PASSWORD') {
            setPendingInviteJoinCode(code);
          }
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

  // If guest play is disabled and user is not logged in, default Home tab to Account
  useEffect(() => {
    if (!loading && !user && !serverConfig.allowGuestPlay) {
      setHomeTab('account');
    }
  }, [loading, user, serverConfig.allowGuestPlay]);

  // Clear activeRoomCode if room was closed or player was kicked
  useEffect(() => {
    if (closedReason) {
      explicitlyLeftRef.current = true;
      setActiveRoomCode(null);
    }
  }, [closedReason, setActiveRoomCode]);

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

      {!room && closedReason && (
        <div className="mx-auto mt-4 flex max-w-2xl items-center justify-between gap-3 rounded-2xl border-2 border-amber-400/70 bg-[#10131e]/95 px-4 py-3 text-sm font-bold text-amber-200 shadow-xl">
          <span>
            {closedReason === 'KICKED'
              ? t('kickedNotice')
              : closedReason === 'ADMIN_CLOSED'
                ? t('adminClosedNotice')
                : closedReason === 'ROOM_EXPIRED'
                  ? t('roomExpiredNotice')
                  : t('roomClosedNotice')}
          </span>
          <button
            type="button"
            onClick={() => setClosedReason(null)}
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-black text-white hover:bg-white/20"
          >
            OK
          </button>
        </div>
      )}

      {!room ? (
        <HomeView
          user={user}
          serverConfig={serverConfig}
          activeRoomCode={activeRoomCode}
          resumingRoom={resumingRoom}
          pendingPasswordCode={pendingInviteJoinCode}
          onClearPendingPasswordCode={() => setPendingInviteJoinCode(null)}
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
          onJoinRoom={async (code, password) => {
            explicitlyLeftRef.current = false;
            const res = await joinRoom(code, password);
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
          onUpdatePassword={updatePassword}
          onUpdateName={updateRoomName}
          onShuffleSeats={shuffleSeats}
          onTransferHost={transferHost}
          onAddBot={addBot}
          onUpdateBotDifficulty={updateBotDifficulty}
          onRemovePlayer={removePlayer}
          onToggleReady={toggleReady}
          onStartGame={startGame}
          onLeaveRoom={handleLeave}
          onCloseRoom={async () => {
            explicitlyLeftRef.current = true;
            await closeRoom();
            setActiveRoomCode(null);
          }}
          onSendChat={sendChat}
          nudge={nudge}
          onNudgePlayer={nudgePlayer}
        />
      ) : (
        <GameTable
          room={room}
          emotes={emotes}
          taunts={taunts}
          soundboard={soundboard}
          muted={muted}
          onToggleMute={handleToggleMute}
          onTogglePause={togglePause}
          onEndGame={endGame}
          onCloseRoom={async () => {
            explicitlyLeftRef.current = true;
            await closeRoom();
            setActiveRoomCode(null);
          }}
          onKickMidGame={kickMidGame}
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
          onCheerPlayer={cheerPlayer}
          onRematch={rematch}
          onReturnLobby={returnLobby}
          onLeaveRoom={handleLeave}
          onSendChat={sendChat}
          onSendEmote={sendEmote}
          onSendTaunt={sendTaunt}
          onSendSoundboard={sendSoundboard}
        />
      )}

      <AuthModal
        open={authOpen}
        user={user}
        allowAvatarUpload={serverConfig.allowAvatarUpload}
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
