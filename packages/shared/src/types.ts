export type CardColor = 'red' | 'blue' | 'green' | 'yellow';
export type WildColor = CardColor | 'wild';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type ActionValue = 'skip' | 'reverse' | 'draw2' | 'discard_all' | 'flip' | 'draw5' | 'skip_all';
export type WildValue = 'wild' | 'wild4' | 'wild5' | 'wild6' | 'wild10' | 'wild_target4';
export type CardValue = NumberValue | ActionValue | WildValue;

export type FlipSide = 'light' | 'dark';

export interface CardFace {
  color: WildColor;
  value: CardValue;
}

export interface Card {
  id: string;
  color: WildColor;
  value: CardValue;
  alt?: CardFace;
}

export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type BotSpeed = 'slow' | 'normal' | 'fast';
export type GameMode = 'ffa' | 'team2v2';
export type TargetScore = number;
export type CardBackSkin = 'classic' | 'gold' | 'cyber' | 'sakura' | 'galaxy' | 'prism' | 'obsidian';
export type AvatarFrameId = 'none' | 'emerald' | 'gold' | 'neon' | 'flame' | 'cosmic';

export interface ServerPublicConfig {
  allowAvatarUpload: boolean;
  allowGuestPlay: boolean;
  allowRegistration: boolean;
  maxPublicRooms: number;
  announcement?: string | null;
}

export type DisruptionType =
  | 'ban_color'
  | 'double_draw'
  | 'reverse_storm'
  | 'gift_card'
  | 'chaos_draw_all';

export interface ActiveDisruption {
  type: DisruptionType;
  bannedColor?: CardColor;
  turnsRemaining: number;
}

export interface DisruptionEvent {
  id: string;
  type: DisruptionType;
  bannedColor?: CardColor;
  turnsRemaining?: number;
  timestamp: number;
}

export type AchievementId =
  | 'first_win'
  | 'streak_3'
  | 'high_scorer'
  | 'bluff_buster'
  | 'combo_master'
  | 'jump_in_winner'
  | 'eagle_eye'
  | 'veteran_10';

export type DailyQuestId =
  | 'play_2'
  | 'win_1'
  | 'play_actions_5'
  | 'play_special_mode'
  | 'call_uno_1';

export interface DailyQuestProgress {
  id: DailyQuestId;
  progress: number;
  target: number;
  xpReward: number;
  completed: boolean;
}

export interface RoundXpSummary {
  xpGained: number;
  oldLevel: number;
  newLevel: number;
  leveledUp: boolean;
  completedQuestIds: DailyQuestId[];
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  bestStreak: number;
  highestRoundScore: number;
  achievements?: AchievementId[];
  xp?: number;
  level?: number;
  dailyQuests?: DailyQuestProgress[];
}

export interface PlayerRoundStats {
  penaltiesDealt: number;
  unoCatches: number;
  maxCombo: number;
  maxHandSize: number;
  challengeWins: number;
  jumpIns: number;
  actionsPlayed?: number;
  unoCalls?: number;
}

export type MatchAwardId =
  | 'award_villain'
  | 'award_eagle'
  | 'award_combo'
  | 'award_comeback'
  | 'award_ninja'
  | 'award_detective';

export interface MatchAward {
  id: MatchAwardId;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  value: number;
}

export interface MatchHighlights {
  durationSec: number;
  totalTurns: number;
  actionCardsPlayed: number;
  biggestDrawHit: { victimName: string; count: number } | null;
  comebackPeak: { playerName: string; maxHand: number } | null;
}

export interface NudgeBurst {
  id: string;
  fromName: string;
  targetPlayerId: string;
  timestamp: number;
}

export interface TauntBurst {
  id: string;
  senderId: string;
  senderName: string;
  phraseKey: string;
  timestamp: number;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  avatar: string;
  wins: number;
  gamesPlayed: number;
  bestStreak: number;
}

export type SeriesTargetWins = 0 | 2 | 3;

export interface HandHistoryPoint {
  turn: number;
  counts: Record<string, number>;
}

export interface MatchTimelineEvent {
  id: string;
  turn: number;
  kind: 'draw_hit' | 'target4' | 'uno_catch' | 'swap' | 'flip' | 'chaos' | 'ko' | 'win';
  key: string;
  params?: Record<string, string | number>;
}

export interface HouseRules {
  stackDraw2: boolean;
  stackDraw4: boolean;
  drawUntilPlayable: boolean;
  sevenZeroSwap: boolean;
  multiPlayNumbers: boolean;
  jumpIn: boolean;
  allowAutoPlay: boolean;
  botSpeed: BotSpeed;
  botDelaySeconds?: number;
  turnTimerSeconds: number;
  gameMode: GameMode;
  targetScore: TargetScore;
  seriesTargetWins?: SeriesTargetWins;
  chaosMode: boolean;
  noMercyMode: boolean;
  flipMode?: boolean;
  flipShowOppositeSide?: boolean;
  wildTarget4?: boolean;
  botBanter?: boolean;
  startingHandSize: number;
}

export type GamePhase =
  | 'playing'
  | 'awaiting_wild_color'
  | 'awaiting_swap_target'
  | 'awaiting_target4'
  | 'awaiting_wild4_response'
  | 'finished';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface PlayerSeat {
  id: string;
  displayName: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  cardBack?: CardBackSkin;
  level?: number;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isHost: boolean;
  connected: boolean;
  botControlled: boolean;
  hand: Card[];
  calledUno: boolean;
  ready?: boolean;
  eliminated?: boolean;
  wins?: number;
  team?: 'A' | 'B';
  score?: number;
}

export interface Spectator {
  id: string;
  displayName: string;
  avatar: string;
  wantsToJoinNext: boolean;
  cheeredPlayerId?: string | null;
  predictedWinnerId?: string | null;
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
  pendingDrawType: 'draw2' | 'wild4' | 'draw5' | 'wild5' | 'wild6' | 'wild10' | null;
  flipSide?: FlipSide;
  flipSeq?: number;
  hasDrawnThisTurn: boolean;
  lastDrawnCardId: string | null;
  pendingWildCardId: string | null;
  pendingWildWasBluff: boolean;
  pendingTarget4CardId?: string | null;
  wild4PlayerId: string | null;
  wild4Bluff: boolean;
  wild4CanChallenge: boolean;
  unoVulnerablePlayerId: string | null;
  winnerId: string | null;
  winningTeam?: 'A' | 'B' | null;
  lastRoundPoints?: number;
  activeDisruption?: ActiveDisruption | null;
  turnsUntilDisruption?: number;
  lastDisruptionEvent?: DisruptionEvent | null;
  turnSeq: number;
  turnDeadlineMs: number | null;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  reshuffleSeq?: number;
  roundStats?: Record<string, PlayerRoundStats>;
  wonByJumpIn?: boolean;
  startedAtMs?: number;
  finishedAtMs?: number;
  actionCardsPlayed?: number;
  biggestDrawHit?: { victimName: string; count: number } | null;
  handHistory?: HandHistoryPoint[];
  timelineEvents?: MatchTimelineEvent[];
  predictionsLocked?: boolean;
  lastActionSummary: GameLogEntry | null;
}

export interface RoomState {
  code: string;
  name?: string;
  isPublic?: boolean;
  passwordHash?: string | null;
  inviteToken?: string;
  status: RoomStatus;
  rules: HouseRules;
  players: PlayerSeat[];
  spectators: Spectator[];
  game: GameState | null;
  roundNumber?: number;
  teamScores?: { A: number; B: number };
  seriesWins?: Record<string, number>;
  teamSeriesWins?: { A: number; B: number };
  matchWinnerId?: string | null;
  matchWinnerTeam?: 'A' | 'B' | null;
  roundUnlockedByUser?: Record<string, AchievementId[]>;
  roundXpByUser?: Record<string, RoundXpSummary>;
  roundPredictionWinners?: Array<{ userId: string; displayName: string; xpAwarded: number }>;
  kickedIds?: string[];
  chat: ChatMessage[];
  eventLog: GameLogEntry[];
  emptySince?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PublicRoomSummary {
  code: string;
  name: string;
  status: RoomStatus;
  hasPassword: boolean;
  hostName: string;
  hostAvatar: string;
  playerCount: number;
  onlineCount: number;
  maxPlayers: number;
  spectatorCount: number;
  rules: HouseRules;
  createdAt: number;
  updatedAt: number;
}

export interface SanitizedPlayerSeat {
  id: string;
  displayName: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  cardBack: CardBackSkin;
  level?: number;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isHost: boolean;
  connected: boolean;
  botControlled: boolean;
  cardCount: number;
  calledUno: boolean;
  ready: boolean;
  eliminated: boolean;
  wins: number;
  seriesWins?: number;
  team?: 'A' | 'B';
  score: number;
  oppositeCards?: CardFace[];
}

export interface SanitizedGameState {
  phase: GamePhase;
  drawPileCount: number;
  drawPileTopOpposite?: CardFace | null;
  topCard: Card;
  previousCard: Card | null;
  activeColor: CardColor;
  direction: 1 | -1;
  currentPlayerIndex: number;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild4' | 'draw5' | 'wild5' | 'wild6' | 'wild10' | null;
  flipSide?: FlipSide;
  flipSeq?: number;
  hasDrawnThisTurn: boolean;
  lastDrawnCardId: string | null;
  wild4PlayerId: string | null;
  wild4CanChallenge: boolean;
  unoVulnerablePlayerId: string | null;
  winnerId: string | null;
  winningTeam: 'A' | 'B' | null;
  lastRoundPoints: number;
  activeDisruption: ActiveDisruption | null;
  turnsUntilDisruption: number;
  lastDisruptionEvent?: DisruptionEvent | null;
  turnSeq: number;
  turnDeadlineMs: number | null;
  paused: boolean;
  pausedRemainingMs: number | null;
  recentDiscards: Card[];
  reshuffleSeq: number;
  matchAwards: MatchAward[];
  matchHighlights?: MatchHighlights | null;
  handHistory?: HandHistoryPoint[];
  timelineEvents?: MatchTimelineEvent[];
  predictionsLocked?: boolean;
  lastActionSummary: GameLogEntry | null;
}

export interface SanitizedRoomState {
  code: string;
  name: string;
  isPublic: boolean;
  hasPassword: boolean;
  inviteToken?: string;
  status: RoomStatus;
  rules: HouseRules;
  players: SanitizedPlayerSeat[];
  spectators: Spectator[];
  cheerCounts: Record<string, number>;
  game: SanitizedGameState | null;
  roundNumber: number;
  teamScores: { A: number; B: number };
  teamSeriesWins?: { A: number; B: number };
  matchWinnerId: string | null;
  matchWinnerTeam: 'A' | 'B' | null;
  newlyUnlockedAchievements: AchievementId[];
  myRoundXp?: RoundXpSummary | null;
  myPredictedWinnerId?: string | null;
  myPredictionResult?: { correct: boolean; xpAwarded: number } | null;
  predictionWinners?: Array<{ userId: string; displayName: string; xpAwarded: number }>;
  myPlayerId: string;
  myHand: Card[];
  partnerId: string | null;
  partnerHand: Card[];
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
  avatarFrame?: AvatarFrameId;
  cardBack?: CardBackSkin;
  isGuest: boolean;
  isAdmin?: boolean;
  stats?: UserStats;
}

export interface EmoteBurst {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
}

export type SoundboardKey = 'airhorn' | 'rimshot' | 'applause' | 'dramatic';

export interface SoundboardBurst {
  id: string;
  senderId: string;
  senderName: string;
  sound: SoundboardKey;
  timestamp: number;
}

export interface MatchHistoryEntry {
  id: string;
  timestamp: number;
  won: boolean;
  mode: GameMode;
  noMercy: boolean;
  chaos: boolean;
  flipMode?: boolean;
  seriesLabel?: string;
  points: number;
  playerCount: number;
  winnerName: string;
  durationSec?: number;
  totalTurns?: number;
  timelineSummary?: MatchTimelineEvent[];
}

export interface ActionResponse<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { rules?: Partial<HouseRules>; isPublic?: boolean; name?: string; password?: string },
    cb: (res: ActionResponse<{ code: string }>) => void,
  ) => void;
  'room:quick_play': (
    cb: (res: ActionResponse<{ code: string }>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; password?: string; inviteToken?: string },
    cb: (res: ActionResponse<{ code: string }>) => void,
  ) => void;
  'room:nudge': (
    payload: { targetPlayerId: string },
    cb?: (res: ActionResponse) => void,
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
  'room:update_name': (
    payload: { name: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:shuffle_seats': (cb?: (res: ActionResponse) => void) => void;
  'room:transfer_host': (
    payload: { targetPlayerId: string },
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
  'room:start': (
    payloadOrCb?: { force?: boolean } | ((res: ActionResponse) => void),
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:toggle_ready': (cb?: (res: ActionResponse) => void) => void;
  'room:update_password': (
    payload: { password: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'room:rematch': (cb?: (res: ActionResponse) => void) => void;
  'room:return_lobby': (cb?: (res: ActionResponse) => void) => void;
  'room:toggle_pause': (cb?: (res: ActionResponse) => void) => void;
  'room:end_game': (cb?: (res: ActionResponse) => void) => void;
  'room:close': (cb?: (res: ActionResponse) => void) => void;
  'room:kick_midgame': (
    payload: { targetPlayerId: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'spectator:queue_next': (
    payload: { wantsToJoin: boolean },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'spectator:cheer': (
    payload: { targetPlayerId: string | null },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'spectator:predict': (
    payload: { targetPlayerId: string },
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
  'game:choose_target4': (
    payload: { color: CardColor; targetPlayerId: string },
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
  'taunt:send': (
    payload: { phraseKey: string },
    cb?: (res: ActionResponse) => void,
  ) => void;
  'soundboard:send': (
    payload: { sound: SoundboardKey },
    cb?: (res: ActionResponse) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: SanitizedRoomState) => void;
  'room:closed': (payload: { reason: string }) => void;
  'room:nudged': (payload: NudgeBurst) => void;
  'chat:message': (msg: ChatMessage) => void;
  'emote:burst': (burst: EmoteBurst) => void;
  'taunt:burst': (burst: TauntBurst) => void;
  'soundboard:burst': (burst: SoundboardBurst) => void;
  'game:sfx': (payload: { sound: string }) => void;
  'session:taken_over': (payload: { message: string }) => void;
  'server:announcement': (payload: { message: string | null }) => void;
  'server:config': (cfg: ServerPublicConfig) => void;
  'rooms:changed': () => void;
}
