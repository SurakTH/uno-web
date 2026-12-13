export type CardColor = 'red' | 'blue' | 'green' | 'yellow';
export type WildColor = CardColor | 'wild';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type ActionValue = 'skip' | 'reverse' | 'draw2';
export type WildValue = 'wild' | 'wild4';
export type CardValue = NumberValue | ActionValue | WildValue;

export interface Card {
  id: string;
  color: WildColor;
  value: CardValue;
}

export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type BotSpeed = 'slow' | 'normal' | 'fast';

export interface HouseRules {
  stackDraw2: boolean;
  stackDraw4: boolean;
  drawUntilPlayable: boolean;
  sevenZeroSwap: boolean;
  multiPlayNumbers: boolean;
  jumpIn: boolean;
  allowAutoPlay: boolean;
  botSpeed: BotSpeed;
  turnTimerSeconds: 0 | 15 | 30 | 60;
}

export type GamePhase =
  | 'playing'
  | 'awaiting_wild_color'
  | 'awaiting_swap_target'
  | 'awaiting_wild4_response'
  | 'finished';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface PlayerSeat {
  id: string;
  displayName: string;
  avatar: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isHost: boolean;
  connected: boolean;
  botControlled: boolean;
  hand: Card[];
  calledUno: boolean;
  wins?: number;
}

export interface Spectator {
  id: string;
  displayName: string;
  avatar: string;
  wantsToJoinNext: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  timestamp: number;
}

export interface GameLogEntry {
  id: string;
  key: string;
  params?: Record<string, string | number>;
  timestamp: number;
}

export interface GameState {
  phase: GamePhase;
  drawPile: Card[];
  discardPile: Card[];
  activeColor: CardColor;
  direction: 1 | -1;
  currentPlayerIndex: number;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  hasDrawnThisTurn: boolean;
  lastDrawnCardId: string | null;
  pendingWildCardId: string | null;
  pendingWildWasBluff: boolean;
  wild4PlayerId: string | null;
  wild4Bluff: boolean;
  wild4CanChallenge: boolean;
  unoVulnerablePlayerId: string | null;
  winnerId: string | null;
  turnSeq: number;
  turnDeadlineMs: number | null;
  lastActionSummary: GameLogEntry | null;
}

export interface RoomState {
  code: string;
  isPublic?: boolean;
  status: RoomStatus;
  rules: HouseRules;
  players: PlayerSeat[];
  spectators: Spectator[];
  game: GameState | null;
  chat: ChatMessage[];
  eventLog: GameLogEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface PublicRoomSummary {
  code: string;
  status: RoomStatus;
  hostName: string;
  hostAvatar: string;
  playerCount: number;
  maxPlayers: number;
  spectatorCount: number;
  rules: HouseRules;
  createdAt: number;
}

export interface SanitizedPlayerSeat {
  id: string;
  displayName: string;
  avatar: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isHost: boolean;
  connected: boolean;
  botControlled: boolean;
  cardCount: number;
  calledUno: boolean;
  wins: number;
}

export interface SanitizedGameState {
  phase: GamePhase;
  drawPileCount: number;
  topCard: Card;
  previousCard: Card | null;
  activeColor: CardColor;
  direction: 1 | -1;
  currentPlayerIndex: number;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  hasDrawnThisTurn: boolean;
  lastDrawnCardId: string | null;
  wild4PlayerId: string | null;
  wild4CanChallenge: boolean;
  unoVulnerablePlayerId: string | null;
  winnerId: string | null;
  turnSeq: number;
  turnDeadlineMs: number | null;
  lastActionSummary: GameLogEntry | null;
}

export interface SanitizedRoomState {
  code: string;
  isPublic: boolean;
  status: RoomStatus;
  rules: HouseRules;
  players: SanitizedPlayerSeat[];
  spectators: Spectator[];
  game: SanitizedGameState | null;
  myPlayerId: string;
  myHand: Card[];
  playableCardIds: string[];
  jumpInCardIds: string[];
  isSpectator: boolean;
  chat: ChatMessage[];
  eventLog: GameLogEntry[];
}

export interface AuthUser {
  id: string;
  username: string | null;
  displayName: string;
  avatar: string;
  isGuest: boolean;
}

export interface EmoteBurst {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
}

export interface ActionResponse<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { rules?: Partial<HouseRules>; isPublic?: boolean },
    cb: (res: ActionResponse<{ code: string }>) => void,
  ) => void;
  'room:join': (
    payload: { code: string },
    cb: (res: ActionResponse<{ code: string }>) => void,
  ) => void;
  'room:leave': (cb?: (res: ActionResponse) => void) => void;
  'room:update_rules': (
    payload: { rules: Partial<HouseRules> },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:update_visibility': (
    payload: { isPublic: boolean },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:add_bot': (
    payload: { difficulty: BotDifficulty },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:remove_player': (
    payload: { targetPlayerId: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:update_bot_difficulty': (
    payload: { targetPlayerId: string; difficulty: BotDifficulty },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:start': (cb?: (res: ActionResponse) => void) => void;
  'room:rematch': (cb?: (res: ActionResponse) => void) => void;
  'room:return_lobby': (cb?: (res: ActionResponse) => void) => void;
  'spectator:queue_next': (
    payload: { wantsToJoin: boolean },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:play_card': (
    payload: { cardId: string; chosenColor?: CardColor },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:play_cards': (
    payload: { cardIds: string[]; chosenColor?: CardColor },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:jump_in': (
    payload: { cardId: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:toggle_autoplay': (
    payload: { enabled: boolean },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:draw_card': (cb?: (res: ActionResponse) => void) => void;
  'game:pass_turn': (cb?: (res: ActionResponse) => void) => void;
  'game:choose_color': (
    payload: { color: CardColor },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:choose_swap': (
    payload: { targetPlayerId: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:wild4_response': (
    payload: { action: 'accept' | 'challenge' },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'game:call_uno': (cb?: (res: ActionResponse) => void) => void;
  'game:catch_uno': (
    payload: { targetPlayerId: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'chat:send': (
    payload: { text: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'emote:send': (
    payload: { emoji: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: SanitizedRoomState) => void;
  'room:closed': (payload: { reason: string }) => void;
  'chat:message': (msg: ChatMessage) => void;
  'emote:burst': (burst: EmoteBurst) => void;
  'game:sfx': (payload: { sound: string }) => void;
  'session:taken_over': (payload: { message: string }) => void;
}
