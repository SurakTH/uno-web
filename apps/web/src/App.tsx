import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Megaphone, RefreshCw, X } from 'lucide-react';
import { I18nProvider, useI18n } from './i18n/index.tsx';
import { PreferencesProvider } from './lib/preferences.tsx';
import { configApi } from './lib/api.ts';
import { useAuth } from './hooks/useAuth.ts';
import { useRoom } from './hooks/useRoom.ts';
import { soundEngine } from './lib/sound.ts';
import { HeaderBar } from './components/HeaderBar.tsx';
import { HomeView, type HomeTab } from './components/HomeView.tsx';
import { TakenOverModal } from './components/ActionOverlays.tsx';

const AdminModal = lazy(() =>
  import('./components/AdminModal.tsx').then((m) => ({ default: m.AdminModal })),
);
const AuthModal = lazy(() =>
  import('./components/AuthModal.tsx').then((m) => ({ default: m.AuthModal })),
);
const LobbyView = lazy(() =>
  import('./components/LobbyView.tsx').then((m) => ({ default: m.LobbyView })),
);
const GameTable = lazy(() =>
  import('./components/GameTable.tsx').then((m) => ({ default: m.GameTable })),
);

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
    applyServerConfig,
    login,
    register,
    updateProfile,
    changePassword,
    deleteAccount,
    logout,
  } = useAuth();

  const {
    room,
    emotes,
    taunts,
    soundboard,
    nudge,
    announcement: socketAnnouncement,
    liveServerConfig,
    roomsVersion,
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
    predictWinner,
    playCard,
    playCards,
    jumpIn,
    toggleAutoPlay,
    drawCard,
    passTurn,
    chooseColor,
    chooseSwap,
    chooseTarget4,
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
  const [adminOpen, setAdminOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<HomeTab>('play');
  const [resumingRoom, setResumingRoom] = useState(false);
  const [pendingInviteJoinCode, setPendingInviteJoinCode] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState<string | null>(null);
  const initialVersionRef = useRef<string | null>(null);

  const activeAnnouncement = socketAnnouncement !== undefined ? socketAnnouncement : serverConfig.announcement;
  const showAnnouncement =
    Boolean(activeAnnouncement) && activeAnnouncement !== dismissedAnnouncement;

  // Poll /api/version to prompt refresh when a new Docker build is deployed
  useEffect(() => {
    const checkVersion = async () => {
      try {
        const res = await configApi.version();
        if (!initialVersionRef.current) {
          initialVersionRef.current = res.version;
        } else if (res.version !== initialVersionRef.current) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore transient offline error
      }
    };
    void checkVersion();
    const id = setInterval(() => void checkVersion(), 60_000);
    const onFocus = () => void checkVersion();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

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
          const msg = (err as Error)?.message || 'REQUEST_FAILED';
          if (msg === 'PASSWORD_REQUIRED' || msg === 'WRONG_PASSWORD') {
            setPendingInviteJoinCode(code);
          } else {
            setInviteError(msg);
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

  // Sync live server:config updates pushed over Socket.IO
  useEffect(() => {
    if (liveServerConfig) {
      applyServerConfig(liveServerConfig);
    }
  }, [liveServerConfig, applyServerConfig]);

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
  const hasTopBanner = Boolean(updateAvailable || (showAnnouncement && activeAnnouncement));

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    if (inActiveGame) {
      html.classList.add('game-viewport-lock');
      body.classList.add('game-viewport-lock');
    } else {
      html.classList.remove('game-viewport-lock');
      body.classList.remove('game-viewport-lock');
    }
    return () => {
      html.classList.remove('game-viewport-lock');
      body.classList.remove('game-viewport-lock');
    };
  }, [inActiveGame]);

  return (
    <div className={inActiveGame ? 'relative flex h-[100lvh] min-h-full w-full flex-col overflow-hidden' : 'min-h-dvh'}>
      {updateAvailable && (
        <div className="safe-x sticky top-0 z-50 flex items-center justify-between gap-2 bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-xs font-black text-[#0b0d12] shadow-lg">
          <span>{t('newVersionBanner')}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex items-center gap-1 rounded-lg bg-[#0b0d12] px-3 py-1 text-white"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{t('refreshNowBtn')}</span>
          </button>
        </div>
      )}

      {showAnnouncement && activeAnnouncement && (
        <div
          className={`safe-x relative z-40 flex items-center justify-between gap-2 border-b border-[#28d4f0]/40 bg-[#0c1a2c]/95 px-4 pb-2 text-xs font-bold text-[#93e9fb] ${
            updateAvailable ? 'pt-2' : 'pt-[max(0.5rem,env(safe-area-inset-top))]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#28d4f0]" />
            <span className="truncate">{activeAnnouncement}</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnouncement(activeAnnouncement)}
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!inActiveGame && (
        <HeaderBar
          user={user}
          muted={muted}
          withSafeTop={!hasTopBanner}
          onToggleMute={handleToggleMute}
          onGoHome={() => {
            if (!room) setHomeTab('play');
          }}
          onOpenAdmin={user?.isAdmin ? () => setAdminOpen(true) : undefined}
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

      {!room && inviteError && (
        <div className="mx-auto mt-4 flex max-w-2xl items-center justify-between gap-3 rounded-2xl border-2 border-red-400/70 bg-[#10131e]/95 px-4 py-3 text-sm font-bold text-red-200 shadow-xl">
          <span>{t(inviteError)}</span>
          <button
            type="button"
            onClick={() => setInviteError(null)}
            className="rounded-lg bg-white/10 px-3 py-1 text-xs text-white hover:bg-white/20"
          >
            {t('closeBtn')}
          </button>
        </div>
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
          roomsVersion={roomsVersion}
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
          onChangePassword={changePassword}
          onDeleteAccount={deleteAccount}
          onLogout={logout}
        />
      ) : room.status === 'lobby' ? (
        <Suspense
          fallback={
            <div className="flex min-h-[70dvh] items-center justify-center text-sm font-bold text-slate-300">
              ...
            </div>
          }
        >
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
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <div className="flex min-h-[85dvh] items-center justify-center text-sm font-bold text-slate-300">
              ...
            </div>
          }
        >
          <GameTable
            room={room}
            hasTopBanner={hasTopBanner}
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
            onChooseTarget4={chooseTarget4}
            onRespondWild4={respondWild4}
            onCallUno={callUno}
            onCatchUno={catchUno}
            onToggleSpectatorQueue={toggleSpectatorQueue}
            onCheerPlayer={cheerPlayer}
            onPredictWinner={predictWinner}
            onRematch={rematch}
            onReturnLobby={returnLobby}
            onLeaveRoom={handleLeave}
            onSendChat={sendChat}
            onSendEmote={sendEmote}
            onSendTaunt={sendTaunt}
            onSendSoundboard={sendSoundboard}
          />
        </Suspense>
      )}

      {authOpen && (
        <Suspense fallback={null}>
          <AuthModal
            open={authOpen}
            user={user}
            allowAvatarUpload={serverConfig.allowAvatarUpload}
            allowRegistration={serverConfig.allowRegistration}
            onClose={() => setAuthOpen(false)}
            onUpdateProfile={updateProfile}
            onLogin={login}
            onRegister={register}
            onLogout={logout}
          />
        </Suspense>
      )}

      <TakenOverModal
        open={takenOver}
        onBackHome={() => {
          setTakenOver(false);
          window.location.href = '/';
        }}
      />

      {adminOpen && (
        <Suspense fallback={null}>
          <AdminModal
            open={adminOpen}
            roomsVersion={roomsVersion}
            onClose={() => setAdminOpen(false)}
            onPolicyChanged={() => void refreshMe()}
          />
        </Suspense>
      )}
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
