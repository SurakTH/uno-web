import { CARD_COLORS, createUnoDeck, drawCardsFromPiles, NUMBER_VALUES, shuffle } from './deck.js';
import type {
  Card,
  CardColor,
  CardFace,
  DisruptionEvent,
  DisruptionType,
  GameLogEntry,
  GameState,
  HandHistoryPoint,
  HouseRules,
  MatchAward,
  MatchHighlights,
  MatchTimelineEvent,
  PlayerRoundStats,
  PlayerSeat,
  RoomState,
  SanitizedGameState,
  SanitizedPlayerSeat,
  SanitizedRoomState,
  SeriesTargetWins,
} from './types.js';

export const DEFAULT_HOUSE_RULES: HouseRules = {
  stackDraw2: true,
  stackDraw4: false,
  drawUntilPlayable: false,
  sevenZeroSwap: false,
  multiPlayNumbers: false,
  jumpIn: false,
  allowAutoPlay: true,
  botSpeed: 'normal',
  botDelaySeconds: 3,
  turnTimerSeconds: 30,
  gameMode: 'ffa',
  targetScore: 0,
  seriesTargetWins: 0,
  chaosMode: false,
  noMercyMode: false,
  flipMode: false,
  flipShowOppositeSide: true,
  wildTarget4: false,
  botBanter: true,
  startingHandSize: 7,
};

export function clampRules(
  patch: Partial<HouseRules>,
  base: HouseRules = DEFAULT_HOUSE_RULES,
): HouseRules {
  const safePatch = patch && typeof patch === 'object' ? patch : ({} as Partial<HouseRules>);

  const merged: HouseRules = {
    stackDraw2: Boolean(safePatch.stackDraw2 ?? base.stackDraw2),
    stackDraw4: Boolean(safePatch.stackDraw4 ?? base.stackDraw4),
    drawUntilPlayable: Boolean(safePatch.drawUntilPlayable ?? base.drawUntilPlayable),
    sevenZeroSwap: Boolean(safePatch.sevenZeroSwap ?? base.sevenZeroSwap),
    multiPlayNumbers: Boolean(safePatch.multiPlayNumbers ?? base.multiPlayNumbers),
    jumpIn: Boolean(safePatch.jumpIn ?? base.jumpIn),
    allowAutoPlay: Boolean(safePatch.allowAutoPlay ?? base.allowAutoPlay),
    botSpeed:
      safePatch.botSpeed === 'slow' ||
      safePatch.botSpeed === 'normal' ||
      safePatch.botSpeed === 'fast'
        ? safePatch.botSpeed
        : base.botSpeed,
    botDelaySeconds: safePatch.botDelaySeconds ?? base.botDelaySeconds,
    turnTimerSeconds: safePatch.turnTimerSeconds ?? base.turnTimerSeconds,
    gameMode:
      safePatch.gameMode === 'team2v2' || safePatch.gameMode === 'ffa'
        ? safePatch.gameMode
        : base.gameMode,
    targetScore: safePatch.targetScore ?? base.targetScore,
    seriesTargetWins: safePatch.seriesTargetWins ?? base.seriesTargetWins,
    chaosMode: Boolean(safePatch.chaosMode ?? base.chaosMode),
    noMercyMode: Boolean(safePatch.noMercyMode ?? base.noMercyMode),
    flipMode: Boolean(safePatch.flipMode ?? base.flipMode),
    flipShowOppositeSide: (safePatch.flipShowOppositeSide ?? base.flipShowOppositeSide) !== false,
    wildTarget4: Boolean(safePatch.wildTarget4 ?? base.wildTarget4),
    botBanter: (safePatch.botBanter ?? base.botBanter) !== false,
    startingHandSize: safePatch.startingHandSize ?? base.startingHandSize,
  };

  // startingHandSize: 2..12
  const rawHand = Number(merged.startingHandSize);
  merged.startingHandSize = Number.isFinite(rawHand)
    ? Math.max(2, Math.min(12, Math.round(rawHand)))
    : 7;

  // turnTimerSeconds: 0 or 5..180
  const rawTimer = Number(merged.turnTimerSeconds);
  if (!Number.isFinite(rawTimer) || rawTimer <= 0) {
    merged.turnTimerSeconds = 0;
  } else {
    merged.turnTimerSeconds = Math.max(5, Math.min(180, Math.round(rawTimer)));
  }

  // targetScore: 0 or 50..2000
  const rawTarget = Number(merged.targetScore);
  if (!Number.isFinite(rawTarget) || rawTarget <= 0) {
    merged.targetScore = 0;
  } else {
    merged.targetScore = Math.max(50, Math.min(2000, Math.round(rawTarget)));
  }

  // seriesTargetWins: 0 | 2 | 3 (mutually exclusive with targetScore > 0)
  const rawSeries = Number(merged.seriesTargetWins ?? 0);
  let seriesTargetWins: SeriesTargetWins = rawSeries === 2 ? 2 : rawSeries === 3 ? 3 : 0;
  if (safePatch.seriesTargetWins === 2 || safePatch.seriesTargetWins === 3) {
    merged.targetScore = 0;
  } else if (safePatch.targetScore !== undefined && merged.targetScore > 0) {
    seriesTargetWins = 0;
  } else if (merged.targetScore > 0) {
    seriesTargetWins = 0;
  }
  merged.seriesTargetWins = seriesTargetWins;

  // botDelaySeconds (0.5..10.0) & botSpeed sync
  if (safePatch.botDelaySeconds !== undefined) {
    const rawDelay = Number(safePatch.botDelaySeconds);
    const clamped = Number.isFinite(rawDelay)
      ? Math.max(0.5, Math.min(10, Math.round(rawDelay * 10) / 10))
      : 3;
    merged.botDelaySeconds = clamped;
    merged.botSpeed = clamped <= 2 ? 'fast' : clamped >= 4 ? 'slow' : 'normal';
  } else if (
    safePatch.botSpeed === 'slow' ||
    safePatch.botSpeed === 'normal' ||
    safePatch.botSpeed === 'fast'
  ) {
    merged.botDelaySeconds =
      safePatch.botSpeed === 'fast' ? 1.5 : safePatch.botSpeed === 'slow' ? 4.5 : 3;
  } else if (merged.botDelaySeconds === undefined) {
    merged.botDelaySeconds =
      merged.botSpeed === 'fast' ? 1.5 : merged.botSpeed === 'slow' ? 4.5 : 3;
  }

  // Mutually exclusive special deck modes
  if (safePatch.flipMode === true) {
    merged.noMercyMode = false;
  } else if (safePatch.noMercyMode === true) {
    merged.flipMode = false;
  }
  merged.flipMode = Boolean(merged.flipMode && !merged.noMercyMode);

  return merged;
}

export function calculateCardPoints(card: Card): number {
  if (
    card.value === 'wild' ||
    card.value === 'wild4' ||
    card.value === 'wild5' ||
    card.value === 'wild6' ||
    card.value === 'wild10' ||
    card.value === 'wild_target4'
  ) {
    return 50;
  }
  if (card.value === 'discard_all' || card.value === 'skip_all') return 30;
  if (card.value === 'draw5') return 25;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2' || card.value === 'flip') return 20;
  const n = Number.parseInt(card.value, 10);
  return Number.isNaN(n) ? 0 : n;
}

export function calculateHandPoints(hand: readonly Card[]): number {
  return hand.reduce((sum, c) => sum + calculateCardPoints(c), 0);
}

function createInitialRoundStats(players: readonly PlayerSeat[]): Record<string, PlayerRoundStats> {
  const stats: Record<string, PlayerRoundStats> = {};
  for (const p of players) {
    stats[p.id] = {
      penaltiesDealt: 0,
      unoCatches: 0,
      maxCombo: 0,
      maxHandSize: p.hand.length,
      challengeWins: 0,
      jumpIns: 0,
      actionsPlayed: 0,
      unoCalls: 0,
    };
  }
  return stats;
}

export function nextActivePlayerIndex(
  players: readonly PlayerSeat[],
  currentIndex: number,
  direction: 1 | -1,
  steps = 1,
): number {
  const n = players.length;
  if (n === 0) return 0;
  const activeCount = players.filter((p) => !p.eliminated).length;
  if (activeCount === 0) return nextPlayerIndex(currentIndex, direction, n, steps);

  let idx = currentIndex;
  let remaining = steps;
  let guard = 0;
  while (remaining > 0 && guard < n * (steps + 2)) {
    idx = (idx + direction + n) % n;
    guard++;
    if (!players[idx]?.eliminated) {
      remaining--;
    }
  }
  return idx;
}

function drawCardRank(val: Card['value'] | GameState['pendingDrawType']): number {
  if (val === 'draw2') return 2;
  if (val === 'wild4') return 4;
  if (val === 'draw5' || val === 'wild5') return 5;
  if (val === 'wild6') return 6;
  if (val === 'wild10') return 10;
  return 0;
}

function flipCardFace(card: Card): Card {
  if (!card.alt) return card;
  return {
    id: card.id,
    color: card.alt.color,
    value: card.alt.value,
    alt: { color: card.color, value: card.value },
  };
}

function isActionOrWild(card: Card): boolean {
  return (
    card.color === 'wild' ||
    card.value === 'skip' ||
    card.value === 'skip_all' ||
    card.value === 'reverse' ||
    card.value === 'draw2' ||
    card.value === 'draw5' ||
    card.value === 'discard_all' ||
    card.value === 'flip'
  );
}

function classifyTimelineEvent(log: GameLogEntry | undefined, turn: number): MatchTimelineEvent | null {
  if (!log) return null;
  const k = log.key;
  let kind: MatchTimelineEvent['kind'] | null = null;
  if (k === 'played_wild_target4') kind = 'target4';
  else if (k === 'caught_uno') kind = 'uno_catch';
  else if (k === 'played_seven_swap' || k === 'played_zero_rotate') kind = 'swap';
  else if (k === 'played_flip_dark' || k === 'played_flip_light') kind = 'flip';
  else if (k.startsWith('disruption_')) kind = 'chaos';
  else if (k === 'player_eliminated') kind = 'ko';
  else if (k === 'player_won' || k === 'player_won_mercy') kind = 'win';
  else if (
    (k === 'drew_penalty' ||
      k === 'accepted_wild4' ||
      k === 'challenge_won' ||
      k === 'challenge_lost' ||
      k === 'played_draw2_hit' ||
      k === 'played_draw5_hit') &&
    Number(log.params?.count ?? 0) >= 4
  ) {
    kind = 'draw_hit';
  }
  if (!kind) return null;
  return {
    id: `tl_${log.id}`,
    turn,
    kind,
    key: k,
    params: log.params,
  };
}

function finalizeTurnTracking(result: EngineResult): EngineResult {
  const { players, game, log } = result;
  const counts: Record<string, number> = {};
  let hasLowHand = false;
  for (const p of players) {
    counts[p.id] = p.hand.length;
    if (!p.eliminated && p.hand.length <= 2) {
      hasLowHand = true;
    }
  }

  let handHistory: HandHistoryPoint[] = game.handHistory ? [...game.handHistory] : [];
  const lastPoint = handHistory[handHistory.length - 1];
  if (!lastPoint || lastPoint.turn !== game.turnSeq || game.phase === 'finished') {
    if (lastPoint && lastPoint.turn === game.turnSeq) {
      handHistory[handHistory.length - 1] = { turn: game.turnSeq, counts };
    } else {
      handHistory.push({ turn: game.turnSeq, counts });
    }
    if (handHistory.length > 120) {
      // Keep start, evenly spaced middle points, and latest point
      const step = Math.ceil(handHistory.length / 100);
      handHistory = handHistory.filter((_, idx) => idx === 0 || idx === handHistory.length - 1 || idx % step === 0);
    }
  }

  const timelineEvents: MatchTimelineEvent[] = game.timelineEvents ? [...game.timelineEvents] : [];
  const evt = classifyTimelineEvent(log, game.turnSeq);
  if (evt && timelineEvents[timelineEvents.length - 1]?.id !== evt.id) {
    timelineEvents.push(evt);
    if (timelineEvents.length > 25) {
      timelineEvents.shift();
    }
  }

  return {
    ...result,
    game: {
      ...game,
      predictionsLocked: Boolean(game.predictionsLocked || hasLowHand || game.phase === 'finished'),
      handHistory,
      timelineEvents,
    },
  };
}

function recordBiggestDrawHit(
  prev: { victimName: string; count: number } | null | undefined,
  victimName: string,
  count: number,
): { victimName: string; count: number } | null {
  if (count < 2) return prev ?? null;
  if (!prev || count > prev.count) {
    return { victimName, count };
  }
  return prev;
}

function applyMercyEliminations(
  result: EngineResult,
  rules: HouseRules,
  rng: () => number,
): EngineResult {
  if (!rules.noMercyMode || result.game.phase === 'finished') {
    return finalizeTurnTracking(result);
  }
  const players = result.players;
  let game = result.game;
  let drawPile = [...game.drawPile];
  let unoVulnerablePlayerId = game.unoVulnerablePlayerId;
  let sfx = result.sfx;
  let log = result.log;
  let eliminatedSomeone = false;
  const preClearHands = new Map<string, Card[]>();

  for (const p of players) {
    preClearHands.set(p.id, p.hand);
    if (!p.eliminated && p.hand.length >= 25) {
      p.eliminated = true;
      p.calledUno = false;
      if (unoVulnerablePlayerId === p.id) unoVulnerablePlayerId = null;
      drawPile = shuffle([...drawPile, ...p.hand], rng);
      p.hand = [];
      eliminatedSomeone = true;
      sfx = 'eliminated';
      log = makeLog('player_eliminated', { player: p.displayName });
    }
  }

  if (!eliminatedSomeone) {
    return finalizeTurnTracking(result);
  }

  // Ensure currentPlayerIndex points to an active player
  let currentPlayerIndex = game.currentPlayerIndex;
  let turnAdvanced = false;
  if (players[currentPlayerIndex]?.eliminated) {
    currentPlayerIndex = nextActivePlayerIndex(players, currentPlayerIndex, game.direction, 1);
    turnAdvanced = true;
  }

  const survivors = players.filter((p) => !p.eliminated);
  let shouldFinish = false;
  let winner: PlayerSeat | undefined;

  if (rules.gameMode === 'team2v2') {
    const aliveTeams = new Set(survivors.map((p) => p.team).filter(Boolean));
    if (aliveTeams.size <= 1) {
      shouldFinish = true;
      winner = survivors[0] ?? players[0];
    }
  } else if (survivors.length <= 1) {
    shouldFinish = true;
    winner = survivors[0] ?? players[0];
  }

  if (shouldFinish && winner) {
    const scoringPlayers = players.map((p) => ({
      ...p,
      hand: preClearHands.get(p.id) ?? p.hand,
    }));
    const scoring = computeWinScoring(scoringPlayers, winner, rules);
    const winLog = makeLog('player_won_mercy', { player: winner.displayName });
    return finalizeTurnTracking({
      players,
      game: {
        ...game,
        phase: 'finished',
        drawPile,
        currentPlayerIndex,
        hasDrawnThisTurn: false,
        lastDrawnCardId: null,
        pendingDraw: 0,
        pendingDrawType: null,
        unoVulnerablePlayerId: null,
        winnerId: winner.id,
        winningTeam: scoring.winningTeam,
        lastRoundPoints: scoring.lastRoundPoints,
        finishedAtMs: Date.now(),
        turnDeadlineMs: null,
        lastActionSummary: winLog,
      },
      sfx: 'victory',
      log: winLog,
    });
  }

  return finalizeTurnTracking({
    players,
    game: {
      ...game,
      drawPile,
      currentPlayerIndex,
      hasDrawnThisTurn: turnAdvanced ? false : game.hasDrawnThisTurn,
      lastDrawnCardId: turnAdvanced ? null : game.lastDrawnCardId,
      unoVulnerablePlayerId,
      lastActionSummary: log ?? game.lastActionSummary,
    },
    sfx,
    log,
  });
}

function cloneRoundStats(
  players: readonly PlayerSeat[],
  existing?: Record<string, PlayerRoundStats>,
): Record<string, PlayerRoundStats> {
  const next: Record<string, PlayerRoundStats> = {};
  for (const p of players) {
    const prev = existing?.[p.id];
    next[p.id] = prev
      ? { ...prev, maxHandSize: Math.max(prev.maxHandSize, p.hand.length) }
      : {
          penaltiesDealt: 0,
          unoCatches: 0,
          maxCombo: 0,
          maxHandSize: p.hand.length,
          challengeWins: 0,
          jumpIns: 0,
          actionsPlayed: 0,
          unoCalls: 0,
        };
  }
  return next;
}

function syncMaxHandSizes(
  players: readonly PlayerSeat[],
  stats: Record<string, PlayerRoundStats>,
): void {
  for (const p of players) {
    const entry = stats[p.id];
    if (entry) {
      entry.maxHandSize = Math.max(entry.maxHandSize, p.hand.length);
    }
  }
}

export function computeMatchAwards(
  players: readonly PlayerSeat[],
  game: GameState,
): MatchAward[] {
  if (game.phase !== 'finished' || !game.roundStats) return [];
  const stats = game.roundStats;
  const awards: MatchAward[] = [];

  const pickBest = (
    id: MatchAward['id'],
    selector: (s: PlayerRoundStats, p: PlayerSeat) => number,
    minThreshold: number,
  ) => {
    let bestPlayer: PlayerSeat | null = null;
    let bestVal = minThreshold - 1;
    for (const p of players) {
      const s = stats[p.id];
      if (!s) continue;
      const val = selector(s, p);
      if (val >= minThreshold && val > bestVal) {
        bestVal = val;
        bestPlayer = p;
      }
    }
    if (bestPlayer) {
      awards.push({
        id,
        playerId: bestPlayer.id,
        playerName: bestPlayer.displayName,
        playerAvatar: bestPlayer.avatar,
        value: bestVal,
      });
    }
  };

  pickBest('award_villain', (s) => s.penaltiesDealt, 2);
  pickBest('award_combo', (s) => s.maxCombo, 2);
  pickBest('award_eagle', (s) => s.unoCatches, 1);
  pickBest('award_detective', (s) => s.challengeWins, 1);
  pickBest('award_ninja', (s) => s.jumpIns, 1);

  if (game.winnerId) {
    const winner = players.find((p) => p.id === game.winnerId);
    const winStats = stats[game.winnerId];
    if (winner && winStats && winStats.maxHandSize >= 9) {
      awards.push({
        id: 'award_comeback',
        playerId: winner.id,
        playerName: winner.displayName,
        playerAvatar: winner.avatar,
        value: winStats.maxHandSize,
      });
    }
  }

  return awards.slice(0, 4);
}

export function computeMatchHighlights(
  players: readonly PlayerSeat[],
  game: GameState,
): MatchHighlights {
  const started = game.startedAtMs ?? Date.now();
  const finished = game.finishedAtMs ?? Date.now();
  const durationSec = Math.max(1, Math.round((finished - started) / 1000));
  const totalTurns = Math.max(1, game.turnSeq);
  const actionCardsPlayed = game.actionCardsPlayed ?? 0;
  const biggestDrawHit = game.biggestDrawHit ?? null;
  let comebackPeak: { playerName: string; maxHand: number } | null = null;
  if (game.winnerId && game.roundStats) {
    const winner = players.find((p) => p.id === game.winnerId);
    const maxHand = game.roundStats[game.winnerId]?.maxHandSize ?? 0;
    if (winner && maxHand >= 9) {
      comebackPeak = { playerName: winner.displayName, maxHand };
    }
  }
  return {
    durationSec,
    totalTurns,
    actionCardsPlayed,
    biggestDrawHit,
    comebackPeak,
  };
}

function computeWinScoring(
  players: readonly PlayerSeat[],
  winner: PlayerSeat,
  rules: HouseRules,
): { winningTeam: 'A' | 'B' | null; lastRoundPoints: number } {
  if (rules.gameMode === 'team2v2' && winner.team) {
    const winningTeam = winner.team;
    const pts = players
      .filter((p) => p.team !== winningTeam)
      .reduce((sum, p) => sum + calculateHandPoints(p.hand), 0);
    return { winningTeam, lastRoundPoints: pts };
  }
  const pts = players
    .filter((p) => p.id !== winner.id)
    .reduce((sum, p) => sum + calculateHandPoints(p.hand), 0);
  return { winningTeam: null, lastRoundPoints: pts };
}

function applyChaosTick(
  result: EngineResult,
  rules: HouseRules,
  rng: () => number,
): EngineResult {
  if (!rules.chaosMode || result.game.phase !== 'playing') {
    return finalizeTurnTracking(result);
  }

  let { players, game } = result;
  let activeDisruption = game.activeDisruption ? { ...game.activeDisruption } : null;
  if (activeDisruption) {
    activeDisruption.turnsRemaining -= 1;
    if (activeDisruption.turnsRemaining <= 0) {
      activeDisruption = null;
    }
  }

  let turnsUntil = (game.turnsUntilDisruption ?? 6) - 1;
  let sfx = result.sfx;
  let log = result.log;
  let lastDisruptionEvent: DisruptionEvent | null | undefined = game.lastDisruptionEvent;

  if (turnsUntil <= 0) {
    turnsUntil = 6;
    const roll = Math.floor(rng() * 5);
    sfx = 'chaos';
    let evType: DisruptionType = 'chaos_draw_all';
    let evBanned: CardColor | undefined;
    let evTurns: number | undefined;

    if (roll === 0) {
      const candidates = CARD_COLORS.filter((c) => c !== game.activeColor);
      const bannedColor = candidates[Math.floor(rng() * candidates.length)] ?? 'yellow';
      activeDisruption = { type: 'ban_color', bannedColor, turnsRemaining: 4 };
      log = makeLog('disruption_ban_color', { color: bannedColor });
      evType = 'ban_color';
      evBanned = bannedColor;
      evTurns = 4;
    } else if (roll === 1) {
      activeDisruption = { type: 'double_draw', turnsRemaining: 4 };
      log = makeLog('disruption_double_draw');
      evType = 'double_draw';
      evTurns = 4;
    } else if (roll === 2) {
      game = { ...game, direction: game.direction === 1 ? -1 : 1 };
      log = makeLog('disruption_reverse_storm');
      evType = 'reverse_storm';
    } else if (roll === 3) {
      // Gift 1 random card from each active player holding >=2 cards to next active player
      const activeIndices = players
        .map((p, idx) => (!p.eliminated ? idx : -1))
        .filter((idx) => idx !== -1);
      if (activeIndices.length >= 2) {
        const gifts: Array<{ toIdx: number; card: Card }> = [];
        for (let k = 0; k < activeIndices.length; k++) {
          const fromIdx = activeIndices[k];
          if (players[fromIdx].hand.length >= 2) {
            const pickIdx = Math.floor(rng() * players[fromIdx].hand.length);
            const [gifted] = players[fromIdx].hand.splice(pickIdx, 1);
            const toIdx =
              game.direction === 1
                ? activeIndices[(k + 1) % activeIndices.length]
                : activeIndices[(k - 1 + activeIndices.length) % activeIndices.length];
            gifts.push({ toIdx, card: gifted });
          }
        }
        for (const g of gifts) {
          players[g.toIdx].hand.push(g.card);
        }
        for (const p of players) {
          if (!p.eliminated) {
            p.calledUno = p.hand.length === 1;
          }
        }
      }
      if (game.unoVulnerablePlayerId) {
        const vuln = players.find((p) => p.id === game.unoVulnerablePlayerId);
        if (!vuln || vuln.eliminated || vuln.hand.length !== 1 || vuln.calledUno) {
          game = { ...game, unoVulnerablePlayerId: null };
        }
      }
      log = makeLog('disruption_gift_card');
      evType = 'gift_card';
    } else {
      // Everyone draws 1 card (active players only)
      let drawPile = [...game.drawPile];
      let discardPile = [...game.discardPile];
      let reshuffleSeq = game.reshuffleSeq ?? 0;
      for (const p of players) {
        if (p.eliminated) continue;
        const drawnRes = drawCardsFromPiles(drawPile, discardPile, 1, rng);
        if (drawnRes.reshuffled) reshuffleSeq += 1;
        drawPile = drawnRes.drawPile;
        discardPile = drawnRes.discardPile;
        p.hand.push(...drawnRes.drawn);
        if (drawnRes.drawn.length > 0) {
          p.calledUno = false;
        }
      }
      let unoVulnerablePlayerId = game.unoVulnerablePlayerId;
      if (unoVulnerablePlayerId) {
        const vuln = players.find((p) => p.id === unoVulnerablePlayerId);
        if (!vuln || vuln.eliminated || vuln.hand.length !== 1 || vuln.calledUno) {
          unoVulnerablePlayerId = null;
        }
      }
      game = { ...game, drawPile, discardPile, reshuffleSeq, unoVulnerablePlayerId };
      log = makeLog('disruption_draw_all');
      evType = 'chaos_draw_all';
    }

    lastDisruptionEvent = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: evType,
      bannedColor: evBanned,
      turnsRemaining: evTurns,
      timestamp: Date.now(),
    };
  }

  const nextRoundStats = cloneRoundStats(players, game.roundStats);
  syncMaxHandSizes(players, nextRoundStats);

  return applyMercyEliminations(
    {
      players,
      game: {
        ...game,
        activeDisruption,
        turnsUntilDisruption: turnsUntil,
        lastDisruptionEvent,
        roundStats: nextRoundStats,
        lastActionSummary: log ?? game.lastActionSummary,
      },
      sfx,
      log,
    },
    rules,
    rng,
  );
}

export interface EngineResult {
  players: PlayerSeat[];
  game: GameState;
  sfx?: string;
  log?: GameLogEntry;
}

function makeLog(key: string, params?: Record<string, string | number>): GameLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key,
    params,
    timestamp: Date.now(),
  };
}

export function isNumberCard(card: Card): boolean {
  return card.color !== 'wild' && (NUMBER_VALUES as readonly string[]).includes(card.value);
}

export function nextPlayerIndex(
  currentIndex: number,
  direction: 1 | -1,
  playerCount: number,
  steps = 1,
): number {
  const offset = (direction * steps) % playerCount;
  return (currentIndex + offset + playerCount * 10) % playerCount;
}

function computeDeadline(rules: HouseRules): number | null {
  return rules.turnTimerSeconds > 0 ? Date.now() + rules.turnTimerSeconds * 1000 : null;
}

function clonePlayers(players: readonly PlayerSeat[]): PlayerSeat[] {
  return players.map((p) => ({ ...p, hand: [...p.hand] }));
}

export function startNewGame(
  playersInput: readonly PlayerSeat[],
  rules: HouseRules,
  rng: () => number = Math.random,
): EngineResult {
  if (playersInput.length < 2 || playersInput.length > 8) {
    throw new Error('UNO requires 2 to 8 players');
  }
  if (rules.gameMode === 'team2v2' && playersInput.length !== 4) {
    throw new Error('TEAM_2V2_REQUIRES_4');
  }

  let deck = shuffle(
    createUnoDeck(rules.noMercyMode, Boolean(rules.flipMode), rng, Boolean(rules.wildTarget4)),
    rng,
  );
  const players = clonePlayers(playersInput);
  const rawHand = Number(rules.startingHandSize || 7);
  const handCount = Number.isFinite(rawHand) ? Math.max(2, Math.min(12, Math.round(rawHand))) : 7;

  players.forEach((player, idx) => {
    player.hand = deck.splice(0, handCount);
    player.calledUno = false;
    player.eliminated = false;
    player.team = rules.gameMode === 'team2v2' ? (idx % 2 === 0 ? 'A' : 'B') : undefined;
  });

  // Pick a colored number card to start the discard pile fairly
  let firstIndex = deck.findIndex(isNumberCard);
  if (firstIndex === -1) {
    firstIndex = 0;
  }
  const [firstCard] = deck.splice(firstIndex, 1);
  deck = shuffle(deck, rng);

  const activeColor: CardColor = firstCard.color === 'wild' ? 'red' : firstCard.color;
  const log = makeLog('game_started', { count: players.length });

  const game: GameState = {
    phase: 'playing',
    drawPile: deck,
    discardPile: [firstCard],
    activeColor,
    direction: 1,
    currentPlayerIndex: 0,
    pendingDraw: 0,
    pendingDrawType: null,
    flipSide: 'light',
    flipSeq: 0,
    hasDrawnThisTurn: false,
    lastDrawnCardId: null,
    pendingWildCardId: null,
    pendingWildWasBluff: false,
    pendingTarget4CardId: null,
    wild4PlayerId: null,
    wild4Bluff: false,
    wild4CanChallenge: false,
    unoVulnerablePlayerId: null,
    winnerId: null,
    winningTeam: null,
    lastRoundPoints: 0,
    activeDisruption: null,
    turnsUntilDisruption: rules.chaosMode ? 6 : 0,
    lastDisruptionEvent: null,
    turnSeq: 1,
    turnDeadlineMs: computeDeadline(rules),
    paused: false,
    pausedRemainingMs: null,
    reshuffleSeq: 0,
    roundStats: createInitialRoundStats(players),
    wonByJumpIn: false,
    startedAtMs: Date.now(),
    actionCardsPlayed: 0,
    biggestDrawHit: null,
    handHistory: [
      {
        turn: 0,
        counts: Object.fromEntries(players.map((p) => [p.id, p.hand.length])),
      },
    ],
    timelineEvents: [],
    predictionsLocked: false,
    lastActionSummary: log,
  };

  return { players, game, sfx: 'deal', log };
}

export function canPlayCardOnTop(card: Card, topCard: Card, activeColor: CardColor): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

export function getPlayableCardIds(
  players: readonly PlayerSeat[],
  game: GameState,
  rules: HouseRules,
  playerId: string,
): string[] {
  if (game.phase === 'finished') return [];
  const current = players[game.currentPlayerIndex];
  if (!current || current.id !== playerId || current.eliminated) return [];

  const bannedColor =
    game.activeDisruption?.type === 'ban_color' ? game.activeDisruption.bannedColor : undefined;

  if (game.phase === 'awaiting_wild4_response') {
    if (rules.noMercyMode) {
      return current.hand
        .filter((c) => drawCardRank(c.value) >= drawCardRank('wild4'))
        .map((c) => c.id);
    }
    if (!rules.stackDraw4) return [];
    return current.hand.filter((c) => c.value === 'wild4').map((c) => c.id);
  }

  if (game.phase !== 'playing') return [];

  if (game.pendingDraw > 0) {
    if (rules.noMercyMode) {
      const minRank = drawCardRank(game.pendingDrawType);
      return current.hand
        .filter((c) => {
          if (bannedColor && c.color === bannedColor) return false;
          return drawCardRank(c.value) >= minRank && drawCardRank(c.value) > 0;
        })
        .map((c) => c.id);
    }
    if (game.pendingDrawType === 'draw2') {
      return current.hand
        .filter((c) => {
          if (bannedColor && c.color === bannedColor) return false;
          if (rules.stackDraw2 && c.value === 'draw2') return true;
          if (rules.stackDraw2 && rules.stackDraw4 && c.value === 'wild4') return true;
          return false;
        })
        .map((c) => c.id);
    }
    if (game.pendingDrawType === 'wild4') {
      if (!rules.stackDraw4) return [];
      return current.hand.filter((c) => c.value === 'wild4').map((c) => c.id);
    }
    if (game.pendingDrawType === 'draw5') {
      return current.hand
        .filter((c) => {
          if (bannedColor && c.color === bannedColor) return false;
          if (rules.stackDraw2 && c.value === 'draw5') return true;
          if (rules.stackDraw2 && rules.stackDraw4 && c.value === 'wild5') return true;
          return false;
        })
        .map((c) => c.id);
    }
    if (game.pendingDrawType === 'wild5') {
      if (!rules.stackDraw4) return [];
      return current.hand.filter((c) => c.value === 'wild5').map((c) => c.id);
    }
    return [];
  }

  const topCard = game.discardPile[game.discardPile.length - 1];
  if (game.hasDrawnThisTurn && !rules.drawUntilPlayable) {
    if (!game.lastDrawnCardId) return [];
    const drawn = current.hand.find((c) => c.id === game.lastDrawnCardId);
    if (!drawn) return [];
    if (bannedColor && drawn.color === bannedColor) return [];
    return canPlayCardOnTop(drawn, topCard, game.activeColor) ? [drawn.id] : [];
  }

  return current.hand
    .filter((c) => {
      if (bannedColor && c.color === bannedColor) return false;
      return canPlayCardOnTop(c, topCard, game.activeColor);
    })
    .map((c) => c.id);
}

export function playCard(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  cardId: string,
  chosenColor?: CardColor,
  rng: () => number = Math.random,
): EngineResult {
  const playable = getPlayableCardIds(playersInput, gameInput, rules, playerId);
  if (!playable.includes(cardId)) {
    throw new Error('Card is not playable right now');
  }

  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color'
      ? gameInput.activeDisruption.bannedColor
      : undefined;
  if (chosenColor !== undefined) {
    if (!CARD_COLORS.includes(chosenColor)) {
      throw new Error('Invalid color');
    }
    if (bannedColor && chosenColor === bannedColor) {
      throw new Error('COLOR_BANNED');
    }
  }

  const players = clonePlayers(playersInput);
  const playerIdx = gameInput.currentPlayerIndex;
  const player = players[playerIdx];
  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    throw new Error('Card not found in hand');
  }

  const handBeforePlay = [...player.hand];
  const [card] = player.hand.splice(cardIdx, 1);
  const previousActiveColor = gameInput.activeColor;

  let drawPile = [...gameInput.drawPile];
  let discardPile = [...gameInput.discardPile, card];
  let reshuffleSeq = gameInput.reshuffleSeq ?? 0;
  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  if (isActionOrWild(card)) {
    roundStats[player.id].actionsPlayed = (roundStats[player.id].actionsPlayed ?? 0) + 1;
  }
  if (card.value === 'draw2') {
    roundStats[player.id].penaltiesDealt += 2;
  } else if (card.value === 'draw5') {
    roundStats[player.id].penaltiesDealt += 5;
  } else if (card.value === 'wild4') {
    roundStats[player.id].penaltiesDealt += 4;
  } else if (card.value === 'wild5') {
    roundStats[player.id].penaltiesDealt += 5;
  } else if (card.value === 'wild6') {
    roundStats[player.id].penaltiesDealt += 6;
  } else if (card.value === 'wild10') {
    roundStats[player.id].penaltiesDealt += 10;
  }
  let direction = gameInput.direction;
  let pendingDraw = gameInput.pendingDraw;
  let pendingDrawType = gameInput.pendingDrawType;
  let flipSide = gameInput.flipSide ?? 'light';
  let flipSeq = gameInput.flipSeq ?? 0;
  let actionCardsPlayed = (gameInput.actionCardsPlayed ?? 0) + (isActionOrWild(card) ? 1 : 0);
  let biggestDrawHit = gameInput.biggestDrawHit ?? null;
  let activeColor: CardColor = card.color === 'wild' ? previousActiveColor : card.color;
  let phase: GameState['phase'] = 'playing';
  let nextIdx = playerIdx;
  let pendingWildCardId: string | null = null;
  let pendingWildWasBluff = false;
  let wild4PlayerId: string | null = card.value === 'wild4' ? gameInput.wild4PlayerId : null;
  let wild4Bluff = card.value === 'wild4' ? gameInput.wild4Bluff : false;
  let wild4CanChallenge = false;
  const wasCalledUno = player.calledUno;
  const drawMult = gameInput.activeDisruption?.type === 'double_draw' ? 2 : 1;
  let unoVulnerablePlayerId: string | null = null;
  let winnerId: string | null = null;
  let sfx = 'play';
  let log = makeLog('played_card', { player: player.displayName, value: card.value, color: card.color });

  // Immediate win check (never enter wild/swap/challenge prompts on final card)
  if (player.hand.length === 0) {
    phase = 'finished';
    winnerId = player.id;
    pendingDraw = 0;
    pendingDrawType = null;
    sfx = 'victory';
    log = makeLog('player_won', { player: player.displayName });
    const scoring = computeWinScoring(players, player, rules);

    return finalizeTurnTracking({
      players,
      game: {
        ...gameInput,
        phase,
        drawPile,
        discardPile,
        activeColor: chosenColor ?? activeColor,
        direction,
        currentPlayerIndex: playerIdx,
        pendingDraw: 0,
        pendingDrawType: null,
        hasDrawnThisTurn: false,
        lastDrawnCardId: null,
        pendingWildCardId: null,
        pendingWildWasBluff: false,
        pendingTarget4CardId: null,
        wild4CanChallenge: false,
        unoVulnerablePlayerId: null,
        winnerId,
        winningTeam: scoring.winningTeam,
        lastRoundPoints: scoring.lastRoundPoints,
        reshuffleSeq,
        roundStats,
        actionCardsPlayed,
        biggestDrawHit,
        finishedAtMs: Date.now(),
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: null,
        lastActionSummary: log,
      },
      sfx,
      log,
    });
  }

  // UNO vulnerability check when dropping to 1 card
  if (player.hand.length === 1) {
    if (!player.calledUno) {
      unoVulnerablePlayerId = player.id;
    }
  } else {
    player.calledUno = false;
  }

  if (card.value === 'skip') {
    nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 2);
    sfx = 'action';
    log = makeLog('played_skip', { player: player.displayName });
  } else if (card.value === 'skip_all') {
    nextIdx = playerIdx;
    sfx = 'action';
    log = makeLog('played_skip_all', { player: player.displayName });
  } else if (card.value === 'flip') {
    flipSide = flipSide === 'dark' ? 'light' : 'dark';
    flipSeq += 1;
    drawPile = drawPile.map(flipCardFace);
    discardPile = discardPile.map(flipCardFace);
    for (const p of players) {
      p.hand = p.hand.map(flipCardFace);
    }
    const newTop = discardPile[discardPile.length - 1];
    if (newTop && newTop.color !== 'wild') {
      activeColor =
        bannedColor && newTop.color === bannedColor
          ? (CARD_COLORS.find((c) => c !== bannedColor) ?? 'red')
          : newTop.color;
    }
    nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
    sfx = 'flip';
    log = makeLog(flipSide === 'dark' ? 'played_flip_dark' : 'played_flip_light', {
      player: player.displayName,
    });
  } else if (card.value === 'reverse') {
    const activeCount = players.filter((p) => !p.eliminated).length;
    if (activeCount <= 2) {
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 2);
    } else {
      direction = direction === 1 ? -1 : 1;
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
    }
    sfx = 'action';
    log = makeLog('played_reverse', { player: player.displayName });
  } else if (card.value === 'discard_all') {
    const sameColorCards = player.hand.filter((c) => c.color === card.color);
    player.hand = player.hand.filter((c) => c.color !== card.color);
    // Keep played card on top of discardPile
    discardPile = [...gameInput.discardPile, ...sameColorCards, card];
    if (player.hand.length === 0) {
      phase = 'finished';
      winnerId = player.id;
      pendingDraw = 0;
      pendingDrawType = null;
      sfx = 'victory';
      log = makeLog('player_won', { player: player.displayName });
      const scoring = computeWinScoring(players, player, rules);
      syncMaxHandSizes(players, roundStats);
      return finalizeTurnTracking({
        players,
        game: {
          ...gameInput,
          phase,
          drawPile,
          discardPile,
          activeColor,
          direction,
          currentPlayerIndex: playerIdx,
          pendingDraw: 0,
          pendingDrawType: null,
          hasDrawnThisTurn: false,
          lastDrawnCardId: null,
          pendingWildCardId: null,
          pendingWildWasBluff: false,
          wild4CanChallenge: false,
          unoVulnerablePlayerId: null,
          winnerId,
          winningTeam: scoring.winningTeam,
          lastRoundPoints: scoring.lastRoundPoints,
          reshuffleSeq,
          roundStats,
          actionCardsPlayed,
          biggestDrawHit,
          finishedAtMs: Date.now(),
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: null,
          lastActionSummary: log,
        },
        sfx,
        log,
      });
    }
    if (player.hand.length === 1 && wasCalledUno) {
      player.calledUno = true;
    } else if (player.hand.length !== 1) {
      player.calledUno = false;
    }
    unoVulnerablePlayerId = player.hand.length === 1 && !player.calledUno ? player.id : null;
    nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
    sfx = 'combo';
    log = makeLog('played_discard_all', {
      player: player.displayName,
      color: card.color,
      count: sameColorCards.length + 1,
    });
  } else if (card.value === 'draw2') {
    pendingDraw += 2;
    pendingDrawType = 'draw2';
    sfx = 'penalty';

    if (rules.stackDraw2 || rules.noMercyMode) {
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      log = makeLog('played_draw2_stack', { player: player.displayName, total: pendingDraw });
    } else {
      const victimIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      const res = drawCardsFromPiles(drawPile, discardPile, pendingDraw * drawMult, rng);
      if (res.reshuffled) reshuffleSeq += 1;
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[victimIdx].hand.push(...res.drawn);
      if (res.drawn.length > 0) {
        players[victimIdx].calledUno = false;
      }
      biggestDrawHit = recordBiggestDrawHit(
        biggestDrawHit,
        players[victimIdx].displayName,
        res.drawn.length,
      );
      log = makeLog('played_draw2_hit', {
        player: player.displayName,
        target: players[victimIdx].displayName,
        count: res.drawn.length,
      });
      pendingDraw = 0;
      pendingDrawType = null;
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 2);
    }
  } else if (card.value === 'draw5') {
    pendingDraw += 5;
    pendingDrawType = 'draw5';
    sfx = 'penalty';

    if (rules.stackDraw2) {
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      log = makeLog('played_draw5_stack', { player: player.displayName, total: pendingDraw });
    } else {
      const victimIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      const res = drawCardsFromPiles(drawPile, discardPile, pendingDraw * drawMult, rng);
      if (res.reshuffled) reshuffleSeq += 1;
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[victimIdx].hand.push(...res.drawn);
      if (res.drawn.length > 0) {
        players[victimIdx].calledUno = false;
      }
      biggestDrawHit = recordBiggestDrawHit(
        biggestDrawHit,
        players[victimIdx].displayName,
        res.drawn.length,
      );
      log = makeLog('played_draw5_hit', {
        player: player.displayName,
        target: players[victimIdx].displayName,
        count: res.drawn.length,
      });
      pendingDraw = 0;
      pendingDrawType = null;
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 2);
    }
  } else if (card.value === 'wild') {
    sfx = 'action';
    if (chosenColor) {
      activeColor = chosenColor;
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      log = makeLog('played_wild', { player: player.displayName, color: chosenColor });
    } else {
      phase = 'awaiting_wild_color';
      pendingWildCardId = card.id;
      nextIdx = playerIdx;
      log = makeLog('choosing_color', { player: player.displayName });
    }
  } else if (card.value === 'wild4') {
    sfx = 'penalty';
    const wasBluff = handBeforePlay.some(
      (c) =>
        c.id !== card.id &&
        c.color === previousActiveColor &&
        (!bannedColor || c.color !== bannedColor),
    );
    const isInitialWild4 = gameInput.pendingDraw === 0;
    wild4PlayerId = player.id;
    wild4Bluff = wasBluff;
    wild4CanChallenge = isInitialWild4;
    pendingDraw += 4;
    pendingDrawType = 'wild4';

    if (chosenColor) {
      activeColor = chosenColor;
      phase = 'awaiting_wild4_response';
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      log = makeLog('played_wild4', {
        player: player.displayName,
        color: chosenColor,
        total: pendingDraw,
      });
    } else {
      phase = 'awaiting_wild_color';
      pendingWildCardId = card.id;
      pendingWildWasBluff = wasBluff;
      nextIdx = playerIdx;
      log = makeLog('choosing_color', { player: player.displayName });
    }
  } else if (card.value === 'wild_target4') {
    const hasTarget = players.some((p) => p.id !== player.id && !p.eliminated);
    if (!hasTarget) {
      sfx = 'action';
      if (chosenColor) {
        activeColor = chosenColor;
        nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
        log = makeLog('played_wild', { player: player.displayName, color: chosenColor });
      } else {
        phase = 'awaiting_wild_color';
        pendingWildCardId = card.id;
        nextIdx = playerIdx;
        log = makeLog('choosing_color', { player: player.displayName });
      }
    } else {
      sfx = 'wild';
      phase = 'awaiting_target4';
      pendingWildCardId = card.id;
      nextIdx = playerIdx;
      log = makeLog('choosing_target4', { player: player.displayName });
    }
  } else if (card.value === 'wild5' || card.value === 'wild6' || card.value === 'wild10') {
    const addAmt = card.value === 'wild5' ? 5 : card.value === 'wild6' ? 6 : 10;
    sfx = 'penalty';
    pendingDraw += addAmt;
    pendingDrawType = card.value;
    if (chosenColor) {
      activeColor = chosenColor;
      phase = 'playing';
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
      log = makeLog(
        card.value === 'wild5' ? 'played_wild5' : card.value === 'wild6' ? 'played_wild6' : 'played_wild10',
        {
          player: player.displayName,
          color: chosenColor,
          total: pendingDraw,
        },
      );
    } else {
      phase = 'awaiting_wild_color';
      pendingWildCardId = card.id;
      nextIdx = playerIdx;
      log = makeLog('choosing_color', { player: player.displayName });
    }
  } else if (card.value === '0' && rules.sevenZeroSwap) {
    // Rotate hands among active players in play direction
    const activeIndices = players
      .map((p, idx) => (!p.eliminated ? idx : -1))
      .filter((idx) => idx !== -1);
    const oldHands = activeIndices.map((idx) => players[idx].hand);
    for (let k = 0; k < activeIndices.length; k++) {
      const fromIdx = activeIndices[k];
      const toIdx =
        direction === 1
          ? activeIndices[(k + 1) % activeIndices.length]
          : activeIndices[(k - 1 + activeIndices.length) % activeIndices.length];
      players[toIdx].hand = oldHands[k];
      players[toIdx].calledUno = players[toIdx].hand.length === 1;
      void fromIdx;
    }
    if (unoVulnerablePlayerId) {
      unoVulnerablePlayerId = null;
    }
    nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
    sfx = 'action';
    log = makeLog('played_zero_rotate', { player: player.displayName });
  } else if (card.value === '7' && rules.sevenZeroSwap) {
    sfx = 'action';
    const others = players.filter((p) => p.id !== player.id && !p.eliminated);
    if (others.length <= 1) {
      const targetPlayer = others[0];
      if (targetPlayer) {
        const tmp = player.hand;
        player.hand = targetPlayer.hand;
        targetPlayer.hand = tmp;
        player.calledUno = player.hand.length === 1;
        targetPlayer.calledUno = targetPlayer.hand.length === 1;
        unoVulnerablePlayerId = null;
        log = makeLog('played_seven_swap', {
          player: player.displayName,
          target: targetPlayer.displayName,
        });
      }
      nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
    } else {
      phase = 'awaiting_swap_target';
      nextIdx = playerIdx;
      log = makeLog('choosing_swap', { player: player.displayName });
    }
  } else {
    nextIdx = nextActivePlayerIndex(players, playerIdx, direction, 1);
  }

  syncMaxHandSizes(players, roundStats);

  const result: EngineResult = {
    players,
    game: {
      ...gameInput,
      phase,
      drawPile,
      discardPile,
      reshuffleSeq,
      roundStats,
      actionCardsPlayed,
      biggestDrawHit,
      activeColor,
      direction,
      currentPlayerIndex: nextIdx,
      pendingDraw,
      pendingDrawType,
      flipSide,
      flipSeq,
      hasDrawnThisTurn: false,
      lastDrawnCardId: null,
      pendingWildCardId,
      pendingWildWasBluff,
      wild4PlayerId,
      wild4Bluff,
      wild4CanChallenge,
      unoVulnerablePlayerId,
      winnerId: null,
      turnSeq: gameInput.turnSeq + 1,
      turnDeadlineMs: computeDeadline(rules),
      lastActionSummary: log,
    },
    sfx,
    log,
  };
  return applyMercyEliminations(applyChaosTick(result, rules, rng), rules, rng);
}

export function chooseWildColor(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  color: CardColor,
  rng: () => number = Math.random,
): EngineResult {
  if (gameInput.phase !== 'awaiting_wild_color') {
    throw new Error('Not awaiting wild color');
  }
  const current = playersInput[gameInput.currentPlayerIndex];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn to choose color');
  }
  if (!CARD_COLORS.includes(color)) {
    throw new Error('Invalid color');
  }
  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color' ? gameInput.activeDisruption.bannedColor : undefined;
  if (bannedColor && color === bannedColor) {
    throw new Error('COLOR_BANNED');
  }

  const players = clonePlayers(playersInput);
  const topCard = gameInput.discardPile[gameInput.discardPile.length - 1];
  const isWild4 = topCard?.value === 'wild4';
  const isWild5 = topCard?.value === 'wild5';
  const isWild6 = topCard?.value === 'wild6';
  const isWild10 = topCard?.value === 'wild10';
  const nextIdx = nextActivePlayerIndex(players, gameInput.currentPlayerIndex, gameInput.direction, 1);
  const phase: GameState['phase'] = isWild4 ? 'awaiting_wild4_response' : 'playing';
  const log = isWild4
    ? makeLog('played_wild4', {
        player: current.displayName,
        color,
        total: gameInput.pendingDraw,
      })
    : isWild5
      ? makeLog('played_wild5', {
          player: current.displayName,
          color,
          total: gameInput.pendingDraw,
        })
      : isWild6
      ? makeLog('played_wild6', {
          player: current.displayName,
          color,
          total: gameInput.pendingDraw,
        })
      : isWild10
        ? makeLog('played_wild10', {
            player: current.displayName,
            color,
            total: gameInput.pendingDraw,
          })
        : makeLog('played_wild', { player: current.displayName, color });

  return applyChaosTick(
    {
      players,
      game: {
        ...gameInput,
        phase,
        activeColor: color,
        currentPlayerIndex: nextIdx,
        pendingWildCardId: null,
        pendingWildWasBluff: false,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      sfx: 'action',
      log,
    },
    rules,
    rng,
  );
}

export function chooseTarget4(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  color: CardColor,
  targetPlayerId: string,
  rng: () => number = Math.random,
): EngineResult {
  if (gameInput.phase !== 'awaiting_target4') {
    throw new Error('Not awaiting Target +4 choice');
  }
  const currentIdx = gameInput.currentPlayerIndex;
  const current = playersInput[currentIdx];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn to choose Target +4');
  }
  if (!CARD_COLORS.includes(color)) {
    throw new Error('Invalid color');
  }
  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color' ? gameInput.activeDisruption.bannedColor : undefined;
  if (bannedColor && color === bannedColor) {
    throw new Error('COLOR_BANNED');
  }
  if (targetPlayerId === playerId) {
    throw new Error('INVALID_TARGET');
  }
  const targetIdx = playersInput.findIndex((p) => p.id === targetPlayerId && !p.eliminated);
  if (targetIdx === -1) {
    throw new Error('INVALID_TARGET');
  }

  const players = clonePlayers(playersInput);
  const drawMult = gameInput.activeDisruption?.type === 'double_draw' ? 2 : 1;
  const drawRes = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, 4 * drawMult, rng);
  const reshuffleSeq = (gameInput.reshuffleSeq ?? 0) + (drawRes.reshuffled ? 1 : 0);

  const target = players[targetIdx];
  target.hand.push(...drawRes.drawn);
  if (drawRes.drawn.length > 0) {
    target.calledUno = false;
  }

  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  roundStats[current.id].penaltiesDealt += drawRes.drawn.length;
  syncMaxHandSizes(players, roundStats);
  const biggestDrawHit = recordBiggestDrawHit(
    gameInput.biggestDrawHit,
    target.displayName,
    drawRes.drawn.length,
  );

  const nextIdx = nextActivePlayerIndex(players, currentIdx, gameInput.direction, 1);
  const log = makeLog('played_wild_target4', {
    player: players[currentIdx].displayName,
    target: target.displayName,
    color,
    count: drawRes.drawn.length,
  });

  return applyMercyEliminations(
    applyChaosTick(
      {
        players,
        game: {
          ...gameInput,
          phase: 'playing',
          drawPile: drawRes.drawPile,
          discardPile: drawRes.discardPile,
          activeColor: color,
          currentPlayerIndex: nextIdx,
          pendingWildCardId: null,
          pendingTarget4CardId: null,
          reshuffleSeq,
          roundStats,
          biggestDrawHit,
          unoVulnerablePlayerId:
            gameInput.unoVulnerablePlayerId === target.id ? null : gameInput.unoVulnerablePlayerId,
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: computeDeadline(rules),
          lastActionSummary: log,
        },
        sfx: 'penalty',
        log,
      },
      rules,
      rng,
    ),
    rules,
    rng,
  );
}

export function chooseSwapTarget(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  targetPlayerId: string,
  rng: () => number = Math.random,
): EngineResult {
  if (gameInput.phase !== 'awaiting_swap_target') {
    throw new Error('Not awaiting swap target');
  }
  const currentIdx = gameInput.currentPlayerIndex;
  const current = playersInput[currentIdx];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn to choose swap target');
  }
  if (targetPlayerId === playerId) {
    throw new Error('Cannot swap hands with yourself');
  }
  const targetIdx = playersInput.findIndex((p) => p.id === targetPlayerId && !p.eliminated);
  if (targetIdx === -1) {
    throw new Error('Target player not found');
  }

  const players = clonePlayers(playersInput);
  const tmp = players[currentIdx].hand;
  players[currentIdx].hand = players[targetIdx].hand;
  players[targetIdx].hand = tmp;
  players[currentIdx].calledUno = players[currentIdx].hand.length === 1;
  players[targetIdx].calledUno = players[targetIdx].hand.length === 1;

  const nextIdx = nextActivePlayerIndex(players, currentIdx, gameInput.direction, 1);
  const log = makeLog('played_seven_swap', {
    player: players[currentIdx].displayName,
    target: players[targetIdx].displayName,
  });

  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  syncMaxHandSizes(players, roundStats);

  return applyChaosTick(
    {
      players,
      game: {
        ...gameInput,
        phase: 'playing',
        currentPlayerIndex: nextIdx,
        unoVulnerablePlayerId: null,
        roundStats,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      sfx: 'action',
      log,
    },
    rules,
    rng,
  );
}

export function respondToWild4(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  action: 'accept' | 'challenge',
  rng: () => number = Math.random,
): EngineResult {
  if (gameInput.phase !== 'awaiting_wild4_response') {
    throw new Error('Not awaiting Wild +4 response');
  }
  const victimIdx = gameInput.currentPlayerIndex;
  const victim = playersInput[victimIdx];
  if (!victim || victim.id !== playerId) {
    throw new Error('Not your turn to respond');
  }

  const players = clonePlayers(playersInput);
  let drawPile = [...gameInput.drawPile];
  let discardPile = [...gameInput.discardPile];
  let reshuffleSeq = gameInput.reshuffleSeq ?? 0;
  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  let nextIdx = victimIdx;
  let sfx = 'penalty';
  let log: GameLogEntry;
  let biggestDrawHit = gameInput.biggestDrawHit ?? null;

  const drawMult = gameInput.activeDisruption?.type === 'double_draw' ? 2 : 1;

  if (action === 'accept') {
    const res = drawCardsFromPiles(drawPile, discardPile, gameInput.pendingDraw * drawMult, rng);
    if (res.reshuffled) reshuffleSeq += 1;
    drawPile = res.drawPile;
    discardPile = res.discardPile;
    players[victimIdx].hand.push(...res.drawn);
    if (res.drawn.length > 0) {
      players[victimIdx].calledUno = false;
    }
    biggestDrawHit = recordBiggestDrawHit(
      biggestDrawHit,
      players[victimIdx].displayName,
      res.drawn.length,
    );
    nextIdx = nextActivePlayerIndex(players, victimIdx, gameInput.direction, 1);
    log = makeLog('accepted_wild4', {
      player: players[victimIdx].displayName,
      count: res.drawn.length,
    });
  } else {
    if (!gameInput.wild4CanChallenge) {
      throw new Error('Challenge is not available on stacked +4');
    }
    const culpritIdx = players.findIndex((p) => p.id === gameInput.wild4PlayerId);
    if (gameInput.wild4Bluff && culpritIdx !== -1) {
      // Challenger wins: culprit draws pendingDraw (4), challenger keeps turn
      const res = drawCardsFromPiles(drawPile, discardPile, gameInput.pendingDraw * drawMult, rng);
      if (res.reshuffled) reshuffleSeq += 1;
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[culpritIdx].hand.push(...res.drawn);
      if (res.drawn.length > 0) {
        players[culpritIdx].calledUno = false;
      }
      biggestDrawHit = recordBiggestDrawHit(
        biggestDrawHit,
        players[culpritIdx].displayName,
        res.drawn.length,
      );
      roundStats[players[victimIdx].id].challengeWins += 1;
      nextIdx = victimIdx;
      sfx = 'challenge';
      log = makeLog('challenge_won', {
        challenger: players[victimIdx].displayName,
        culprit: players[culpritIdx].displayName,
        count: res.drawn.length,
      });
    } else {
      // Challenger loses: victim draws pendingDraw + 2 (6) and loses turn
      const res = drawCardsFromPiles(
        drawPile,
        discardPile,
        (gameInput.pendingDraw + 2) * drawMult,
        rng,
      );
      if (res.reshuffled) reshuffleSeq += 1;
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[victimIdx].hand.push(...res.drawn);
      if (res.drawn.length > 0) {
        players[victimIdx].calledUno = false;
      }
      biggestDrawHit = recordBiggestDrawHit(
        biggestDrawHit,
        players[victimIdx].displayName,
        res.drawn.length,
      );
      nextIdx = nextActivePlayerIndex(players, victimIdx, gameInput.direction, 1);
      log = makeLog('challenge_lost', {
        challenger: players[victimIdx].displayName,
        count: res.drawn.length,
      });
    }
  }

  syncMaxHandSizes(players, roundStats);

  return applyMercyEliminations(
    applyChaosTick(
      {
        players,
        game: {
          ...gameInput,
          phase: 'playing',
          drawPile,
          discardPile,
          reshuffleSeq,
          roundStats,
          biggestDrawHit,
          currentPlayerIndex: nextIdx,
          pendingDraw: 0,
          pendingDrawType: null,
          wild4PlayerId: null,
          wild4Bluff: false,
          wild4CanChallenge: false,
          unoVulnerablePlayerId: null,
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: computeDeadline(rules),
          lastActionSummary: log,
        },
        sfx,
        log,
      },
      rules,
      rng,
    ),
    rules,
    rng,
  );
}

export function drawCard(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  rng: () => number = Math.random,
): EngineResult {
  if (gameInput.phase !== 'playing') {
    throw new Error('Cannot draw in current phase');
  }
  const playerIdx = gameInput.currentPlayerIndex;
  const current = playersInput[playerIdx];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn');
  }

  const players = clonePlayers(playersInput);
  const player = players[playerIdx];
  const drawMult = gameInput.activeDisruption?.type === 'double_draw' ? 2 : 1;
  let reshuffleSeq = gameInput.reshuffleSeq ?? 0;
  const roundStats = cloneRoundStats(players, gameInput.roundStats);

  // Accepting a pending stacked penalty (+2 / +4)
  if (gameInput.pendingDraw > 0) {
    const res = drawCardsFromPiles(
      gameInput.drawPile,
      gameInput.discardPile,
      gameInput.pendingDraw * drawMult,
      rng,
    );
    if (res.reshuffled) reshuffleSeq += 1;
    player.hand.push(...res.drawn);
    if (res.drawn.length > 0) {
      player.calledUno = false;
    }
    syncMaxHandSizes(players, roundStats);
    const biggestDrawHit = recordBiggestDrawHit(
      gameInput.biggestDrawHit,
      player.displayName,
      res.drawn.length,
    );
    const nextIdx = nextActivePlayerIndex(players, playerIdx, gameInput.direction, 1);
    const log = makeLog('drew_penalty', { player: player.displayName, count: res.drawn.length });

    return applyMercyEliminations(
      applyChaosTick(
        {
          players,
          game: {
            ...gameInput,
            drawPile: res.drawPile,
            discardPile: res.discardPile,
            reshuffleSeq,
            roundStats,
            biggestDrawHit,
            currentPlayerIndex: nextIdx,
            pendingDraw: 0,
            pendingDrawType: null,
            hasDrawnThisTurn: false,
            lastDrawnCardId: null,
            unoVulnerablePlayerId: null,
            turnSeq: gameInput.turnSeq + 1,
            turnDeadlineMs: computeDeadline(rules),
            lastActionSummary: log,
          },
          sfx: 'penalty',
          log,
        },
        rules,
        rng,
      ),
      rules,
      rng,
    );
  }

  if (gameInput.hasDrawnThisTurn && !rules.drawUntilPlayable) {
    throw new Error('Already drew a card this turn');
  }

  const normalCount = rules.drawUntilPlayable ? 1 : drawMult;
  const res = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, normalCount, rng);
  if (res.reshuffled) reshuffleSeq += 1;
  if (res.drawn.length === 0) {
    // Deck completely exhausted — pass turn gracefully
    const nextIdx = nextActivePlayerIndex(players, playerIdx, gameInput.direction, 1);
    const log = makeLog('deck_empty_pass', { player: player.displayName });
    return applyMercyEliminations(
      applyChaosTick(
        {
          players,
          game: {
            ...gameInput,
            drawPile: res.drawPile,
            discardPile: res.discardPile,
            reshuffleSeq,
            roundStats,
            currentPlayerIndex: nextIdx,
            hasDrawnThisTurn: false,
            lastDrawnCardId: null,
            unoVulnerablePlayerId: null,
            turnSeq: gameInput.turnSeq + 1,
            turnDeadlineMs: computeDeadline(rules),
            lastActionSummary: log,
          },
          sfx: 'draw',
          log,
        },
        rules,
        rng,
      ),
      rules,
      rng,
    );
  }

  const drawnCard = res.drawn[res.drawn.length - 1];
  player.hand.push(...res.drawn);
  player.calledUno = false;
  syncMaxHandSizes(players, roundStats);

  const topCard = res.discardPile[res.discardPile.length - 1];
  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color'
      ? gameInput.activeDisruption.bannedColor
      : undefined;
  const playableDrawn = res.drawn.filter(
    (c) => !(bannedColor && c.color === bannedColor) && canPlayCardOnTop(c, topCard, gameInput.activeColor),
  );
  const playableCard = playableDrawn[playableDrawn.length - 1] ?? null;
  const isPlayable = playableCard !== null;

  if (rules.drawUntilPlayable) {
    const log = makeLog('drew_card', { player: player.displayName });
    return applyMercyEliminations(
      {
        players,
        game: {
          ...gameInput,
          drawPile: res.drawPile,
          discardPile: res.discardPile,
          reshuffleSeq,
          roundStats,
          currentPlayerIndex: playerIdx,
          hasDrawnThisTurn: false,
          lastDrawnCardId: playableCard ? playableCard.id : null,
          unoVulnerablePlayerId: null,
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: computeDeadline(rules),
          lastActionSummary: log,
        },
        sfx: 'draw',
        log,
      },
      rules,
      rng,
    );
  }

  // Classic: draw 1, play immediately if playable, otherwise auto-pass
  if (isPlayable && playableCard) {
    const log = makeLog('drew_playable', { player: player.displayName });
    return applyMercyEliminations(
      {
        players,
        game: {
          ...gameInput,
          drawPile: res.drawPile,
          discardPile: res.discardPile,
          reshuffleSeq,
          roundStats,
          currentPlayerIndex: playerIdx,
          hasDrawnThisTurn: true,
          lastDrawnCardId: playableCard.id,
          unoVulnerablePlayerId: null,
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: computeDeadline(rules),
          lastActionSummary: log,
        },
        sfx: 'draw',
        log,
      },
      rules,
      rng,
    );
  }

  const nextIdx = nextActivePlayerIndex(players, playerIdx, gameInput.direction, 1);
  const log = makeLog('drew_and_passed', { player: player.displayName });
  return applyMercyEliminations(
    applyChaosTick(
      {
        players,
        game: {
          ...gameInput,
          drawPile: res.drawPile,
          discardPile: res.discardPile,
          reshuffleSeq,
          roundStats,
          currentPlayerIndex: nextIdx,
          hasDrawnThisTurn: false,
          lastDrawnCardId: null,
          unoVulnerablePlayerId: null,
          turnSeq: gameInput.turnSeq + 1,
          turnDeadlineMs: computeDeadline(rules),
          lastActionSummary: log,
        },
        sfx: 'draw',
        log,
      },
      rules,
      rng,
    ),
    rules,
    rng,
  );
}

export function passTurn(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
): EngineResult {
  if (gameInput.phase !== 'playing' || !gameInput.hasDrawnThisTurn) {
    throw new Error('Cannot pass turn right now');
  }
  const playerIdx = gameInput.currentPlayerIndex;
  const current = playersInput[playerIdx];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn');
  }

  const players = clonePlayers(playersInput);
  const nextIdx = nextActivePlayerIndex(players, playerIdx, gameInput.direction, 1);
  const log = makeLog('passed_turn', { player: current.displayName });

  return applyChaosTick(
    {
      players,
      game: {
        ...gameInput,
        currentPlayerIndex: nextIdx,
        hasDrawnThisTurn: false,
        lastDrawnCardId: null,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      log,
    },
    rules,
    Math.random,
  );
}

export function playCards(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  cardIds: readonly string[],
  chosenColor?: CardColor,
  rng: () => number = Math.random,
): EngineResult {
  if (cardIds.length === 0) {
    throw new Error('Must select at least one card');
  }
  if (cardIds.length === 1) {
    return playCard(playersInput, gameInput, rules, playerId, cardIds[0], chosenColor, rng);
  }
  if (!rules.multiPlayNumbers) {
    throw new Error('Multi-play numbers rule is disabled');
  }
  if (gameInput.phase !== 'playing' || gameInput.pendingDraw > 0 || gameInput.hasDrawnThisTurn) {
    throw new Error('Multi-play not allowed right now');
  }

  const uniqueIds = new Set(cardIds);
  if (uniqueIds.size !== cardIds.length) {
    throw new Error('Duplicate card IDs in multi-play');
  }

  const playerIdx = gameInput.currentPlayerIndex;
  const current = playersInput[playerIdx];
  if (!current || current.id !== playerId) {
    throw new Error('Not your turn');
  }

  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color'
      ? gameInput.activeDisruption.bannedColor
      : undefined;

  const selectedCards: Card[] = [];
  for (const id of cardIds) {
    const found = current.hand.find((c) => c.id === id);
    if (!found) throw new Error('Card not found in hand');
    if (!isNumberCard(found)) throw new Error('Multi-play only supports number cards (0-9)');
    if (bannedColor && found.color === bannedColor) throw new Error('Card color is banned');
    selectedCards.push(found);
  }

  const targetValue = selectedCards[0].value;
  if (!selectedCards.every((c) => c.value === targetValue)) {
    throw new Error('All cards in multi-play must share the same number');
  }

  const topCard = gameInput.discardPile[gameInput.discardPile.length - 1];
  if (!canPlayCardOnTop(selectedCards[0], topCard, gameInput.activeColor)) {
    throw new Error('First card in multi-play cannot be played on current top card');
  }

  const players = clonePlayers(playersInput);
  const player = players[playerIdx];
  player.hand = player.hand.filter((c) => !uniqueIds.has(c.id));

  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  roundStats[player.id].maxCombo = Math.max(roundStats[player.id].maxCombo, selectedCards.length);

  const discardPile = [...gameInput.discardPile, ...selectedCards];
  const lastCard = selectedCards[selectedCards.length - 1];
  const activeColor = lastCard.color as CardColor;

  if (player.hand.length === 0) {
    const log = makeLog('player_won', { player: player.displayName });
    const scoring = computeWinScoring(players, player, rules);
    return finalizeTurnTracking({
      players,
      game: {
        ...gameInput,
        phase: 'finished',
        discardPile,
        activeColor,
        pendingDraw: 0,
        pendingDrawType: null,
        hasDrawnThisTurn: false,
        lastDrawnCardId: null,
        pendingWildCardId: null,
        pendingWildWasBluff: false,
        wild4CanChallenge: false,
        unoVulnerablePlayerId: null,
        winnerId: player.id,
        winningTeam: scoring.winningTeam,
        lastRoundPoints: scoring.lastRoundPoints,
        roundStats,
        finishedAtMs: Date.now(),
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: null,
        lastActionSummary: log,
      },
      sfx: 'victory',
      log,
    });
  }

  let unoVulnerablePlayerId: string | null = null;
  if (player.hand.length === 1) {
    if (!player.calledUno) {
      unoVulnerablePlayerId = player.id;
    }
  } else {
    player.calledUno = false;
  }

  let phase: GameState['phase'] = 'playing';
  let nextIdx = nextActivePlayerIndex(players, playerIdx, gameInput.direction, 1);
  let log = makeLog('played_combo', {
    player: player.displayName,
    value: targetValue,
    count: selectedCards.length,
    color: activeColor,
  });

  if (lastCard.value === '0' && rules.sevenZeroSwap) {
    const activeIndices = players
      .map((p, idx) => (!p.eliminated ? idx : -1))
      .filter((idx) => idx !== -1);
    const oldHands = activeIndices.map((idx) => players[idx].hand);
    for (let k = 0; k < activeIndices.length; k++) {
      const toIdx =
        gameInput.direction === 1
          ? activeIndices[(k + 1) % activeIndices.length]
          : activeIndices[(k - 1 + activeIndices.length) % activeIndices.length];
      players[toIdx].hand = oldHands[k];
      players[toIdx].calledUno = players[toIdx].hand.length === 1;
    }
    unoVulnerablePlayerId = null;
    log = makeLog('played_zero_rotate', { player: player.displayName });
  } else if (lastCard.value === '7' && rules.sevenZeroSwap) {
    const others = players.filter((p) => p.id !== player.id && !p.eliminated);
    if (others.length <= 1) {
      const targetPlayer = others[0];
      if (targetPlayer) {
        const tmp = player.hand;
        player.hand = targetPlayer.hand;
        targetPlayer.hand = tmp;
        player.calledUno = player.hand.length === 1;
        targetPlayer.calledUno = targetPlayer.hand.length === 1;
        unoVulnerablePlayerId = null;
        log = makeLog('played_seven_swap', {
          player: player.displayName,
          target: targetPlayer.displayName,
        });
      }
    } else {
      phase = 'awaiting_swap_target';
      nextIdx = playerIdx;
      log = makeLog('choosing_swap', { player: player.displayName });
    }
  }

  syncMaxHandSizes(players, roundStats);

  return applyChaosTick(
    {
      players,
      game: {
        ...gameInput,
        phase,
        discardPile,
        activeColor,
        roundStats,
        currentPlayerIndex: nextIdx,
        hasDrawnThisTurn: false,
        lastDrawnCardId: null,
        pendingWildCardId: null,
        pendingWildWasBluff: false,
        wild4CanChallenge: false,
        unoVulnerablePlayerId,
        winnerId: null,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      sfx: 'combo',
      log,
    },
    rules,
    rng,
  );
}

export function getJumpInCardIds(
  players: readonly PlayerSeat[],
  game: GameState,
  rules: HouseRules,
  playerId: string,
): string[] {
  if (!rules.jumpIn || game.phase !== 'playing' || game.pendingDraw > 0) return [];
  const current = players[game.currentPlayerIndex];
  if (!current || current.id === playerId) return [];

  const seat = players.find((p) => p.id === playerId);
  if (!seat || seat.eliminated) return [];

  const topCard = game.discardPile[game.discardPile.length - 1];
  if (!topCard || topCard.color === 'wild') return [];

  const bannedColor =
    game.activeDisruption?.type === 'ban_color' ? game.activeDisruption.bannedColor : undefined;
  if (bannedColor && topCard.color === bannedColor) return [];

  return seat.hand
    .filter((c) => c.color !== 'wild' && c.color === topCard.color && c.value === topCard.value)
    .map((c) => c.id);
}

export function jumpInCard(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  cardId: string,
  rng: () => number = Math.random,
): EngineResult {
  const validIds = getJumpInCardIds(playersInput, gameInput, rules, playerId);
  if (!validIds.includes(cardId)) {
    throw new Error('Card cannot jump in right now');
  }

  const jumperIdx = playersInput.findIndex((p) => p.id === playerId);
  const jumper = playersInput[jumperIdx];
  const card = jumper.hand.find((c) => c.id === cardId)!;

  const adjustedGame: GameState = {
    ...gameInput,
    currentPlayerIndex: jumperIdx,
    hasDrawnThisTurn: false,
    lastDrawnCardId: null,
  };

  const res = playCard(playersInput, adjustedGame, rules, playerId, cardId, undefined, rng);
  const roundStats = cloneRoundStats(res.players, res.game.roundStats);
  roundStats[playerId].jumpIns += 1;
  res.game.roundStats = roundStats;
  if (res.game.phase === 'finished' && res.game.winnerId === playerId) {
    res.game.wonByJumpIn = true;
  } else if (res.game.phase !== 'finished') {
    const log = makeLog('played_jump_in', {
      player: jumper.displayName,
      color: card.color,
      value: card.value,
    });
    res.log = log;
    res.game.lastActionSummary = log;
    res.sfx = 'jumpIn';
  }
  return res;
}

export function callUno(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  playerId: string,
  rules?: HouseRules,
): EngineResult {
  if (gameInput.phase === 'finished') {
    throw new Error('Game already finished');
  }
  const players = clonePlayers(playersInput);
  const idx = players.findIndex((p) => p.id === playerId);
  if (idx === -1) {
    throw new Error('Player not found');
  }
  const player = players[idx];
  if (player.calledUno) {
    throw new Error('UNO_ALREADY_CALLED');
  }
  const isCurrentTurn = gameInput.currentPlayerIndex === idx;
  const bannedColor =
    gameInput.activeDisruption?.type === 'ban_color'
      ? gameInput.activeDisruption.bannedColor
      : undefined;
  const canPreCallWild4Stack =
    gameInput.phase === 'awaiting_wild4_response' &&
    Boolean(rules && getPlayableCardIds(playersInput, gameInput, rules, playerId).length > 0);
  const isCurrentTurnPreCall =
    isCurrentTurn &&
    player.hand.length === 2 &&
    (gameInput.phase === 'playing' || canPreCallWild4Stack);
  const isPostCall = player.hand.length === 1 && !player.calledUno;

  let isComboPreCall = false;
  if (rules?.multiPlayNumbers && isCurrentTurn && gameInput.phase === 'playing' && player.hand.length >= 2) {
    const playable = new Set(getPlayableCardIds(playersInput, gameInput, rules, playerId));
    const countsByVal = new Map<string, Card[]>();
    for (const c of player.hand) {
      if (isNumberCard(c) && (!bannedColor || c.color !== bannedColor)) {
        const list = countsByVal.get(c.value) ?? [];
        list.push(c);
        countsByVal.set(c.value, list);
      }
    }
    for (const list of countsByVal.values()) {
      if (player.hand.length - list.length === 1 && list.some((c) => playable.has(c.id))) {
        isComboPreCall = true;
        break;
      }
    }
  }

  let isDiscardAllPreCall = false;
  if (rules?.noMercyMode && isCurrentTurn && gameInput.phase === 'playing' && player.hand.length >= 2) {
    const playable = new Set(getPlayableCardIds(playersInput, gameInput, rules, playerId));
    for (const c of player.hand) {
      if (c.value === 'discard_all' && playable.has(c.id)) {
        const remaining = player.hand.filter((x) => x.color !== c.color);
        if (remaining.length === 1) {
          isDiscardAllPreCall = true;
          break;
        }
      }
    }
  }

  if (!isCurrentTurnPreCall && !isPostCall && !isComboPreCall && !isDiscardAllPreCall) {
    throw new Error('Cannot call UNO right now');
  }

  player.calledUno = true;
  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  roundStats[playerId].unoCalls = (roundStats[playerId].unoCalls ?? 0) + 1;
  const unoVulnerablePlayerId =
    gameInput.unoVulnerablePlayerId === playerId ? null : gameInput.unoVulnerablePlayerId;
  const log = makeLog('called_uno', { player: player.displayName });

  return {
    players,
    game: {
      ...gameInput,
      roundStats,
      unoVulnerablePlayerId,
      lastActionSummary: log,
    },
    sfx: 'uno',
    log,
  };
}

export function catchUno(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  catcherId: string,
  targetPlayerId: string,
  rng: () => number = Math.random,
  rules: HouseRules = DEFAULT_HOUSE_RULES,
): EngineResult {
  if (gameInput.phase === 'finished') {
    throw new Error('Game already finished');
  }
  if (catcherId === targetPlayerId) {
    throw new Error('Cannot catch yourself');
  }
  if (gameInput.unoVulnerablePlayerId !== targetPlayerId) {
    throw new Error('Target is not vulnerable to UNO catch');
  }

  const players = clonePlayers(playersInput);
  const catcher = players.find((p) => p.id === catcherId);
  const target = players.find((p) => p.id === targetPlayerId);
  if (!catcher || !target || catcher.eliminated) {
    throw new Error('Player not found');
  }
  if (target.hand.length !== 1 || target.calledUno) {
    throw new Error('Target is no longer vulnerable');
  }

  const res = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, 2, rng);
  const reshuffleSeq = (gameInput.reshuffleSeq ?? 0) + (res.reshuffled ? 1 : 0);
  target.hand.push(...res.drawn);
  target.calledUno = false;

  const roundStats = cloneRoundStats(players, gameInput.roundStats);
  roundStats[catcherId].unoCatches += 1;
  syncMaxHandSizes(players, roundStats);

  const log = makeLog('caught_uno', {
    catcher: catcher.displayName,
    target: target.displayName,
    count: res.drawn.length,
  });

  return applyMercyEliminations(
    {
      players,
      game: {
        ...gameInput,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
        reshuffleSeq,
        roundStats,
        unoVulnerablePlayerId: null,
        lastActionSummary: log,
      },
      sfx: 'penalty',
      log,
    },
    rules,
    rng,
  );
}

function stripCardAlt(card: Card): Card {
  return { id: card.id, color: card.color, value: card.value };
}

export function sanitizeRoomForViewer(room: RoomState, viewerId: string): SanitizedRoomState {
  const viewerSeat = room.players.find((p) => p.id === viewerId);
  const viewerSpec = room.spectators.find((s) => s.id === viewerId);
  const isSpectator = !viewerSeat;
  const showFlipOpposite = Boolean(
    room.game && room.rules.flipMode && room.rules.flipShowOppositeSide !== false,
  );

  const players: SanitizedPlayerSeat[] = room.players.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    avatar: p.avatar,
    avatarFrame: p.avatarFrame ?? 'none',
    cardBack: p.cardBack ?? 'classic',
    level: p.level,
    isBot: p.isBot,
    botDifficulty: p.botDifficulty,
    isHost: p.isHost,
    connected: p.connected,
    botControlled: p.botControlled,
    cardCount: p.hand.length,
    calledUno: p.calledUno,
    ready: Boolean(p.isHost || p.isBot || p.ready),
    eliminated: Boolean(p.eliminated),
    wins: p.wins ?? 0,
    seriesWins: room.seriesWins?.[p.id] ?? 0,
    team: p.team,
    score: p.score ?? 0,
    oppositeCards:
      showFlipOpposite && (isSpectator || p.id !== viewerId)
        ? p.hand.map((c) => c.alt).filter((a): a is CardFace => Boolean(a))
        : undefined,
  }));

  let sanitizedGame: SanitizedGameState | null = null;
  let playableCardIds: string[] = [];
  let jumpInCardIds: string[] = [];

  if (room.game) {
    const g = room.game;
    const rawTop = g.discardPile[g.discardPile.length - 1];
    const rawPrev = g.discardPile.length >= 2 ? g.discardPile[g.discardPile.length - 2] : null;
    const drawTop = g.drawPile.length > 0 ? g.drawPile[g.drawPile.length - 1] : null;
    const isViewerTurn = !isSpectator && room.players[g.currentPlayerIndex]?.id === viewerId;

    sanitizedGame = {
      phase: g.phase,
      drawPileCount: g.drawPile.length,
      drawPileTopOpposite: showFlipOpposite ? (drawTop?.alt ?? null) : null,
      topCard: stripCardAlt(rawTop),
      previousCard: rawPrev ? stripCardAlt(rawPrev) : null,
      activeColor: g.activeColor,
      direction: g.direction,
      currentPlayerIndex: g.currentPlayerIndex,
      pendingDraw: g.pendingDraw,
      pendingDrawType: g.pendingDrawType,
      flipSide: g.flipSide ?? 'light',
      flipSeq: g.flipSeq ?? 0,
      hasDrawnThisTurn: g.hasDrawnThisTurn,
      lastDrawnCardId: isViewerTurn ? g.lastDrawnCardId : null,
      wild4PlayerId: g.wild4PlayerId,
      wild4CanChallenge: g.wild4CanChallenge,
      unoVulnerablePlayerId: g.unoVulnerablePlayerId,
      winnerId: g.winnerId,
      winningTeam: g.winningTeam ?? null,
      lastRoundPoints: g.lastRoundPoints ?? 0,
      activeDisruption: g.activeDisruption ?? null,
      turnsUntilDisruption: g.turnsUntilDisruption ?? 0,
      lastDisruptionEvent: g.lastDisruptionEvent ?? null,
      turnSeq: g.turnSeq,
      turnDeadlineMs: g.turnDeadlineMs,
      paused: Boolean(g.paused),
      pausedRemainingMs: g.pausedRemainingMs ?? null,
      recentDiscards: g.discardPile.slice(-8).map(stripCardAlt),
      reshuffleSeq: g.reshuffleSeq ?? 0,
      matchAwards: g.phase === 'finished' ? computeMatchAwards(room.players, g) : [],
      matchHighlights: g.phase === 'finished' ? computeMatchHighlights(room.players, g) : null,
      handHistory: g.phase === 'finished' ? (g.handHistory ?? []) : undefined,
      timelineEvents: g.phase === 'finished' ? (g.timelineEvents ?? []) : undefined,
      predictionsLocked: Boolean(g.predictionsLocked),
      lastActionSummary: g.lastActionSummary,
    };

    if (viewerSeat) {
      playableCardIds = getPlayableCardIds(room.players, g, room.rules, viewerId);
      jumpInCardIds = getJumpInCardIds(room.players, g, room.rules, viewerId);
    }
  }

  let partnerId: string | null = null;
  let partnerHand: Card[] = [];
  if (room.rules.gameMode === 'team2v2' && viewerSeat?.team) {
    const partner = room.players.find((p) => p.id !== viewerId && p.team === viewerSeat.team);
    if (partner) {
      partnerId = partner.id;
      partnerHand = partner.hand.map(stripCardAlt);
    }
  }

  const cheerCounts: Record<string, number> = {};
  for (const s of room.spectators) {
    if (s.cheeredPlayerId) {
      cheerCounts[s.cheeredPlayerId] = (cheerCounts[s.cheeredPlayerId] ?? 0) + 1;
    }
  }

  const myPredictedWinnerId = viewerSpec?.predictedWinnerId ?? null;
  const predictionWinners = room.roundPredictionWinners ?? [];
  const myWinnerRec = predictionWinners.find((w) => w.userId === viewerId);
  const myPredictionResult =
    room.game?.phase === 'finished' && myPredictedWinnerId
      ? { correct: Boolean(myWinnerRec), xpAwarded: myWinnerRec?.xpAwarded ?? 0 }
      : null;

  return {
    code: room.code,
    name: room.name || `UNO #${room.code}`,
    isPublic: room.isPublic ?? false,
    hasPassword: Boolean(room.passwordHash),
    inviteToken: room.inviteToken,
    status: room.status,
    rules: room.rules,
    players,
    spectators: room.spectators,
    cheerCounts,
    game: sanitizedGame,
    roundNumber: room.roundNumber ?? 1,
    teamScores: room.teamScores ?? { A: 0, B: 0 },
    teamSeriesWins: room.teamSeriesWins ?? { A: 0, B: 0 },
    matchWinnerId: room.matchWinnerId ?? null,
    matchWinnerTeam: room.matchWinnerTeam ?? null,
    newlyUnlockedAchievements: room.roundUnlockedByUser?.[viewerId] ?? [],
    myRoundXp: room.roundXpByUser?.[viewerId] ?? null,
    myPredictedWinnerId,
    myPredictionResult,
    predictionWinners,
    myPlayerId: viewerId,
    myHand: viewerSeat ? viewerSeat.hand.map(stripCardAlt) : [],
    partnerId,
    partnerHand,
    playableCardIds,
    jumpInCardIds,
    isSpectator,
    chat: room.chat,
    eventLog: room.eventLog,
  };
}
