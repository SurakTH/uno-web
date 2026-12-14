import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BotDifficulty,
  CardColor,
  ChatMessage,
  EmoteBurst,
  HouseRules,
  NudgeBurst,
  SanitizedRoomState,
  ServerPublicConfig,
  SoundboardBurst,
  SoundboardKey,
  TauntBurst,
} from '@uno/shared';
import { getSocket, type UnoSocket } from '../lib/socket.ts';
import { soundEngine } from '../lib/sound.ts';

export function useRoom(token: string | null) {
  const [room, setRoom] = useState<SanitizedRoomState | null>(null);
  const [emotes, setEmotes] = useState<EmoteBurst[]>([]);
  const [taunts, setTaunts] = useState<TauntBurst[]>([]);
  const [soundboard, setSoundboard] = useState<SoundboardBurst | null>(null);
  const [nudge, setNudge] = useState<NudgeBurst | null>(null);
  const [announcement, setAnnouncement] = useState<string | null | undefined>(undefined);
  const [liveServerConfig, setLiveServerConfig] = useState<ServerPublicConfig | null>(null);
  const [roomsVersion, setRoomsVersion] = useState(0);
  const [closedReason, setClosedReason] = useState<string | null>(null);
  const [takenOver, setTakenOver] = useState(false);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<UnoSocket | null>(null);
  const roomRef = useRef<SanitizedRoomState | null>(null);
  const timeoutsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    setRoom(null);
    setConnected(false);
    setEmotes([]);
    setTaunts([]);
    setSoundboard(null);
    setNudge(null);
    setClosedReason(null);
    setTakenOver(false);

    if (!token) {
      socketRef.current = null;
      return;
    }
    const socket = getSocket(token);
    socketRef.current = socket;

    const scheduleTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timeoutsRef.current.delete(id);
        fn();
      }, ms);
      timeoutsRef.current.add(id);
    };

    const onConnect = () => {
      setConnected(true);
      setTakenOver(false);
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onState = (next: SanitizedRoomState) => {
      setRoom(next);
      setClosedReason(null);
    };
    const onClosed = (payload?: { reason?: string }) => {
      setRoom(null);
      setClosedReason(payload?.reason ?? 'HOST_CLOSED');
    };
    const onChat = (msg: ChatMessage) => {
      setRoom((prev) => (prev ? { ...prev, chat: [...prev.chat.slice(-49), msg] } : prev));
    };
    const onEmote = (burst: EmoteBurst) => {
      setEmotes((prev) => [...prev, burst]);
      scheduleTimeout(() => {
        setEmotes((prev) => prev.filter((e) => e.id !== burst.id));
      }, 2300);
    };
    const onTaunt = (burst: TauntBurst) => {
      setTaunts((prev) => [...prev.filter((t) => t.senderId !== burst.senderId), burst]);
      scheduleTimeout(() => {
        setTaunts((prev) => prev.filter((t) => t.id !== burst.id));
      }, 3200);
    };
    const onSoundboard = (burst: SoundboardBurst) => {
      setSoundboard(burst);
      soundEngine.play(`sb_${burst.sound}`);
      scheduleTimeout(() => {
        setSoundboard((prev) => (prev?.id === burst.id ? null : prev));
      }, 2600);
    };
    const onSfx = ({ sound }: { sound: string }) => {
      soundEngine.play(sound);
    };
    const onTakenOver = () => {
      setTakenOver(true);
    };
    const onAnnouncement = (payload: { message: string | null }) => {
      setAnnouncement(payload.message ?? null);
    };
    const onServerConfig = (cfg: ServerPublicConfig) => {
      setLiveServerConfig(cfg);
      setAnnouncement(cfg.announcement ?? null);
    };
    const onRoomsChanged = () => {
      setRoomsVersion((v) => v + 1);
    };
    const onNudged = (burst: NudgeBurst) => {
      setNudge(burst);
      if (burst.targetPlayerId === roomRef.current?.myPlayerId) {
        soundEngine.play('nudge');
        navigator.vibrate?.([40, 30, 40]);
        if (
          typeof document !== 'undefined' &&
          document.hidden &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            const notif = new Notification(`🔔 ${burst.fromName} — UNO Tabletop`, {
              body: 'Nudged you to ready up!',
              tag: 'uno-nudge',
            });
            notif.onclick = () => {
              window.focus();
              notif.close();
            };
          } catch {
            // Ignore notification errors on unsupported mobile contexts
          }
        }
      }
      scheduleTimeout(() => {
        setNudge((prev) => (prev?.id === burst.id ? null : prev));
      }, 4200);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onState);
    socket.on('room:closed', onClosed);
    socket.on('chat:message', onChat);
    socket.on('emote:burst', onEmote);
    socket.on('taunt:burst', onTaunt);
    socket.on('soundboard:burst', onSoundboard);
    socket.on('game:sfx', onSfx);
    socket.on('session:taken_over', onTakenOver);
    socket.on('room:nudged', onNudged);
    socket.on('server:announcement', onAnnouncement);
    socket.on('server:config', onServerConfig);
    socket.on('rooms:changed', onRoomsChanged);

    if (socket.connected) {
      setConnected(true);
    }

    return () => {
      for (const id of timeoutsRef.current) {
        clearTimeout(id);
      }
      timeoutsRef.current.clear();
      socketRef.current = null;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onState);
      socket.off('room:closed', onClosed);
      socket.off('chat:message', onChat);
      socket.off('emote:burst', onEmote);
      socket.off('taunt:burst', onTaunt);
      socket.off('soundboard:burst', onSoundboard);
      socket.off('game:sfx', onSfx);
      socket.off('session:taken_over', onTakenOver);
      socket.off('room:nudged', onNudged);
      socket.off('server:announcement', onAnnouncement);
      socket.off('server:config', onServerConfig);
      socket.off('rooms:changed', onRoomsChanged);
    };
  }, [token]);

  const emitAsync = useCallback(<T = void>(fn: (s: UnoSocket, cb: (r: { ok: boolean; error?: string; data?: T }) => void) => void) => {
    return new Promise<T>((resolve, reject) => {
      const sock = socketRef.current;
      if (!sock) {
        reject(new Error('Socket not connected'));
        return;
      }
      fn(sock, (res) => {
        if (res.ok) resolve(res.data as T);
        else reject(new Error(res.error || 'Action failed'));
      });
    });
  }, []);

  const createRoom = useCallback(
    (rules?: Partial<HouseRules>, isPublic = true, name?: string, password?: string) =>
      emitAsync<{ code: string }>((s, cb) =>
        s.emit('room:create', { rules, isPublic, name, password }, cb),
      ),
    [emitAsync],
  );

  const quickPlay = useCallback(
    () => emitAsync<{ code: string }>((s, cb) => s.emit('room:quick_play', cb)),
    [emitAsync],
  );

  const joinRoom = useCallback(
    (code: string, password?: string, inviteToken?: string) =>
      emitAsync<{ code: string }>((s, cb) =>
        s.emit('room:join', { code, password, inviteToken }, cb),
      ),
    [emitAsync],
  );

  const nudgePlayer = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('room:nudge', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const leaveRoom = useCallback(async () => {
    await emitAsync((s, cb) => s.emit('room:leave', cb)).catch(() => undefined);
    setRoom(null);
  }, [emitAsync]);

  const updateRules = useCallback(
    (rules: Partial<HouseRules>) =>
      emitAsync((s, cb) => s.emit('room:update_rules', { rules }, cb)),
    [emitAsync],
  );

  const updateVisibility = useCallback(
    (isPublic: boolean) =>
      emitAsync((s, cb) => s.emit('room:update_visibility', { isPublic }, cb)),
    [emitAsync],
  );

  const updateRoomName = useCallback(
    (name: string) =>
      emitAsync((s, cb) => s.emit('room:update_name', { name }, cb)),
    [emitAsync],
  );

  const shuffleSeats = useCallback(
    () => emitAsync((s, cb) => s.emit('room:shuffle_seats', cb)),
    [emitAsync],
  );

  const transferHost = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('room:transfer_host', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const addBot = useCallback(
    (difficulty: BotDifficulty) =>
      emitAsync((s, cb) => s.emit('room:add_bot', { difficulty }, cb)),
    [emitAsync],
  );

  const updateBotDifficulty = useCallback(
    (targetPlayerId: string, difficulty: BotDifficulty) =>
      emitAsync((s, cb) =>
        s.emit('room:update_bot_difficulty', { targetPlayerId, difficulty }, cb),
      ),
    [emitAsync],
  );

  const removePlayer = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('room:remove_player', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const startGame = useCallback(
    (force = false) => emitAsync((s, cb) => s.emit('room:start', { force }, cb)),
    [emitAsync],
  );

  const toggleReady = useCallback(
    () => emitAsync((s, cb) => s.emit('room:toggle_ready', cb)),
    [emitAsync],
  );

  const updatePassword = useCallback(
    (password: string) =>
      emitAsync((s, cb) => s.emit('room:update_password', { password }, cb)),
    [emitAsync],
  );

  const rematch = useCallback(
    () => emitAsync((s, cb) => s.emit('room:rematch', cb)),
    [emitAsync],
  );

  const returnLobby = useCallback(
    () => emitAsync((s, cb) => s.emit('room:return_lobby', cb)),
    [emitAsync],
  );

  const togglePause = useCallback(
    () => emitAsync((s, cb) => s.emit('room:toggle_pause', cb)),
    [emitAsync],
  );

  const endGame = useCallback(
    () => emitAsync((s, cb) => s.emit('room:end_game', cb)),
    [emitAsync],
  );

  const closeRoom = useCallback(async () => {
    await emitAsync((s, cb) => s.emit('room:close', cb));
    setRoom(null);
  }, [emitAsync]);

  const kickMidGame = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('room:kick_midgame', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const toggleSpectatorQueue = useCallback(
    (wantsToJoin: boolean) =>
      emitAsync((s, cb) => s.emit('spectator:queue_next', { wantsToJoin }, cb)),
    [emitAsync],
  );

  const cheerPlayer = useCallback(
    (targetPlayerId: string | null) =>
      emitAsync((s, cb) => s.emit('spectator:cheer', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const predictWinner = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('spectator:predict', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const playCard = useCallback(
    (cardId: string, chosenColor?: CardColor) =>
      emitAsync((s, cb) => s.emit('game:play_card', { cardId, chosenColor }, cb)),
    [emitAsync],
  );

  const playCards = useCallback(
    (cardIds: string[], chosenColor?: CardColor) =>
      emitAsync((s, cb) => s.emit('game:play_cards', { cardIds, chosenColor }, cb)),
    [emitAsync],
  );

  const jumpIn = useCallback(
    (cardId: string) =>
      emitAsync((s, cb) => s.emit('game:jump_in', { cardId }, cb)),
    [emitAsync],
  );

  const toggleAutoPlay = useCallback(
    (enabled: boolean) =>
      emitAsync((s, cb) => s.emit('game:toggle_autoplay', { enabled }, cb)),
    [emitAsync],
  );

  const drawCard = useCallback(
    () => emitAsync((s, cb) => s.emit('game:draw_card', cb)),
    [emitAsync],
  );

  const passTurn = useCallback(
    () => emitAsync((s, cb) => s.emit('game:pass_turn', cb)),
    [emitAsync],
  );

  const chooseColor = useCallback(
    (color: CardColor) =>
      emitAsync((s, cb) => s.emit('game:choose_color', { color }, cb)),
    [emitAsync],
  );

  const chooseSwap = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('game:choose_swap', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const chooseTarget4 = useCallback(
    (color: CardColor, targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('game:choose_target4', { color, targetPlayerId }, cb)),
    [emitAsync],
  );

  const respondWild4 = useCallback(
    (action: 'accept' | 'challenge') =>
      emitAsync((s, cb) => s.emit('game:wild4_response', { action }, cb)),
    [emitAsync],
  );

  const callUno = useCallback(
    () => emitAsync((s, cb) => s.emit('game:call_uno', cb)),
    [emitAsync],
  );

  const catchUno = useCallback(
    (targetPlayerId: string) =>
      emitAsync((s, cb) => s.emit('game:catch_uno', { targetPlayerId }, cb)),
    [emitAsync],
  );

  const sendChat = useCallback(
    (text: string) => emitAsync((s, cb) => s.emit('chat:send', { text }, cb)),
    [emitAsync],
  );

  const sendEmote = useCallback(
    (emoji: string) => emitAsync((s, cb) => s.emit('emote:send', { emoji }, cb)),
    [emitAsync],
  );

  const sendTaunt = useCallback(
    (phraseKey: string) => emitAsync((s, cb) => s.emit('taunt:send', { phraseKey }, cb)),
    [emitAsync],
  );

  const sendSoundboard = useCallback(
    (sound: SoundboardKey) => emitAsync((s, cb) => s.emit('soundboard:send', { sound }, cb)),
    [emitAsync],
  );

  return {
    room,
    emotes,
    taunts,
    soundboard,
    nudge,
    announcement,
    liveServerConfig,
    roomsVersion,
    setAnnouncement,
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
  };
}
