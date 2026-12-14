import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  EmoteBurst,
  RoomState,
  ServerToClientEvents,
  TauntBurst,
} from '@uno/shared';

export type BotBanterTrigger =
  | 'bot_hit_heavy'
  | 'bot_dealt_heavy'
  | 'bot_uno'
  | 'bot_caught_someone'
  | 'bot_won';

const BANTER_PHRASES: Record<BotBanterTrigger, string[]> = {
  bot_hit_heavy: ['banter_hit_1', 'banter_hit_2', 'banter_hit_3'],
  bot_dealt_heavy: ['banter_dealt_1', 'banter_dealt_2', 'banter_dealt_3'],
  bot_uno: ['banter_uno_1', 'banter_uno_2'],
  bot_caught_someone: ['banter_catch_1', 'banter_catch_2'],
  bot_won: ['banter_win_1', 'banter_win_2'],
};

const BANTER_EMOTES: Record<BotBanterTrigger, string[]> = {
  bot_hit_heavy: ['😭', '💀', '🤯'],
  bot_dealt_heavy: ['😈', '🎯', '💥'],
  bot_uno: ['🔥', '😎'],
  bot_caught_someone: ['👀', '🚨'],
  bot_won: ['🏆', '🎉'],
};

const lastBotBanterAt = new Map<string, number>();

export function clearRoomBanterCooldowns(roomCode: string): void {
  const prefix = `${roomCode}:`;
  for (const key of lastBotBanterAt.keys()) {
    if (key.startsWith(prefix)) {
      lastBotBanterAt.delete(key);
    }
  }
}

export function maybeEmitBotBanter(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  room: RoomState,
  botId: string,
  trigger: BotBanterTrigger,
): void {
  if (room.rules.botBanter === false) return;
  const bot = room.players.find((p) => p.id === botId && (p.isBot || p.botControlled));
  if (!bot) return;

  const now = Date.now();
  const cooldownKey = `${room.code}:${botId}`;
  const lastAt = lastBotBanterAt.get(cooldownKey) ?? 0;
  if (now - lastAt < 8000) return;

  const chance = trigger === 'bot_won' || trigger === 'bot_hit_heavy' ? 0.8 : 0.48;
  if (Math.random() > chance) return;

  lastBotBanterAt.set(cooldownKey, now);

  const phrases = BANTER_PHRASES[trigger];
  const phraseKey = phrases[Math.floor(Math.random() * phrases.length)];
  const taunt: TauntBurst = {
    id: `bt_${now}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: bot.id,
    senderName: bot.displayName,
    phraseKey,
    timestamp: now,
  };
  io.to(room.code).emit('taunt:burst', taunt);

  if (Math.random() < 0.6) {
    const emojis = BANTER_EMOTES[trigger];
    const emoji = emojis[Math.floor(Math.random() * emojis.length)];
    const emote: EmoteBurst = {
      id: `be_${now}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: bot.id,
      senderName: bot.displayName,
      emoji,
      timestamp: now,
    };
    io.to(room.code).emit('emote:burst', emote);
  }
}
