import { CARD_COLORS } from './deck.js';
import { getJumpInCardIds, getPlayableCardIds, isNumberCard, nextActivePlayerIndex } from './engine.js';
import type { BotDifficulty, Card, CardColor, GameState, HouseRules, PlayerSeat } from './types.js';

export type BotDecision =
  | { type: 'play_card'; cardId: string; chosenColor?: CardColor; callUnoFirst?: boolean }
  | { type: 'play_cards'; cardIds: string[]; callUnoFirst?: boolean }
  | { type: 'draw_card' }
  | { type: 'pass_turn' }
  | { type: 'choose_color'; color: CardColor }
  | { type: 'choose_swap'; targetPlayerId: string }
  | { type: 'choose_target4'; color: CardColor; targetPlayerId: string }
  | { type: 'wild4_response'; action: 'accept' | 'challenge' };

function pickMostCommonColor(
  hand: readonly Card[],
  rng: () => number,
  bannedColor?: CardColor,
): CardColor {
  const counts: Record<CardColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const card of hand) {
    if (card.color !== 'wild' && card.color !== bannedColor) {
      counts[card.color]++;
    }
  }
  const allowed = CARD_COLORS.filter((c) => c !== bannedColor);
  let bestCount = -1;
  let bestColors: CardColor[] = [];
  for (const color of allowed) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColors = [color];
    } else if (counts[color] === bestCount) {
      bestColors.push(color);
    }
  }
  return bestColors[Math.floor(rng() * bestColors.length)] ?? allowed[0] ?? 'red';
}

function cardScore(
  card: Card,
  nextOpponentCardCount: number,
  difficulty: BotDifficulty,
  hand: readonly Card[],
): number {
  if (difficulty === 'easy') return 1;

  if (card.value === 'discard_all') {
    const sameColorCount = hand.filter((c) => c.color === card.color).length;
    return 55 + sameColorCount * 15;
  }
  if (card.value === 'wild10') {
    return nextOpponentCardCount <= 3 ? 99 : 28;
  }
  if (card.value === 'wild6') {
    return nextOpponentCardCount <= 3 ? 97 : 25;
  }
  if (card.value === 'wild5') {
    return nextOpponentCardCount <= 3 ? 96 : 24;
  }
  if (card.value === 'wild_target4') {
    return nextOpponentCardCount <= 3 ? 95 : 42;
  }
  if (card.value === 'wild4') {
    return difficulty === 'hard' ? (nextOpponentCardCount <= 2 ? 95 : 15) : 35;
  }
  if (card.value === 'wild') {
    return difficulty === 'hard' ? 20 : 30;
  }
  if (card.value === 'draw5') {
    return nextOpponentCardCount <= 3 ? 94 : 78;
  }
  if (card.value === 'skip_all') {
    return 88;
  }
  if (card.value === 'flip') {
    return 62;
  }
  if (card.value === 'draw2') {
    return nextOpponentCardCount <= 2 ? 90 : 70;
  }
  if (card.value === 'skip' || card.value === 'reverse') {
    return nextOpponentCardCount <= 2 ? 85 : 65;
  }
  const num = Number.parseInt(card.value, 10);
  return Number.isNaN(num) ? 40 : 40 + num;
}

export function shouldBotPreCallUno(difficulty: BotDifficulty, rng: () => number = Math.random): boolean {
  const chance = difficulty === 'hard' ? 0.98 : difficulty === 'medium' ? 0.88 : 0.65;
  return rng() < chance;
}

export function shouldBotCatchUno(difficulty: BotDifficulty, rng: () => number = Math.random): boolean {
  const chance = difficulty === 'hard' ? 0.9 : difficulty === 'medium' ? 0.65 : 0.3;
  return rng() < chance;
}

export function findBotJumpIn(
  players: readonly PlayerSeat[],
  game: GameState,
  rules: HouseRules,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number = Math.random,
): string | null {
  const valid = getJumpInCardIds(players, game, rules, botId);
  if (valid.length === 0) return null;
  const chance = difficulty === 'hard' ? 0.8 : difficulty === 'medium' ? 0.55 : 0.25;
  return rng() < chance ? valid[0] : null;
}

export function decideBotMove(
  players: readonly PlayerSeat[],
  game: GameState,
  rules: HouseRules,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number = Math.random,
): BotDecision | null {
  const botIdx = players.findIndex((p) => p.id === botId);
  const bot = players[botIdx];
  if (!bot) {
    throw new Error('Bot seat not found');
  }

  const bannedColor =
    game.activeDisruption?.type === 'ban_color' ? game.activeDisruption.bannedColor : undefined;
  const allowedColors = CARD_COLORS.filter((c) => c !== bannedColor);

  if (game.phase === 'awaiting_wild_color') {
    const color =
      difficulty === 'easy'
        ? allowedColors[Math.floor(rng() * allowedColors.length)] ?? 'red'
        : pickMostCommonColor(bot.hand, rng, bannedColor);
    return { type: 'choose_color', color };
  }

  if (game.phase === 'awaiting_swap_target') {
    const others = players.filter((p) => p.id !== botId && !p.eliminated);
    if (others.length === 0) return null;
    if (difficulty === 'easy') {
      const target = others[Math.floor(rng() * others.length)];
      return target ? { type: 'choose_swap', targetPlayerId: target.id } : null;
    }
    const sorted = [...others].sort((a, b) => a.hand.length - b.hand.length);
    return { type: 'choose_swap', targetPlayerId: sorted[0].id };
  }

  if (game.phase === 'awaiting_target4') {
    const color =
      difficulty === 'easy'
        ? allowedColors[Math.floor(rng() * allowedColors.length)] ?? 'red'
        : pickMostCommonColor(bot.hand, rng, bannedColor);
    const others = players.filter((p) => {
      if (p.id === botId || p.eliminated) return false;
      if (rules.gameMode === 'team2v2' && bot.team && p.team === bot.team) return false;
      return true;
    });
    const fallbackPool = others.length > 0 ? others : players.filter((p) => p.id !== botId && !p.eliminated);
    if (fallbackPool.length === 0) return null;
    if (difficulty === 'easy') {
      const target = fallbackPool[Math.floor(rng() * fallbackPool.length)];
      return target ? { type: 'choose_target4', color, targetPlayerId: target.id } : null;
    }
    const sorted = [...fallbackPool].sort((a, b) => a.hand.length - b.hand.length);
    return { type: 'choose_target4', color, targetPlayerId: sorted[0].id };
  }

  if (game.phase === 'awaiting_wild4_response') {
    if (rules.stackDraw4 || rules.noMercyMode) {
      const stackCard = bot.hand.find(
        (c) =>
          c.value === 'wild4' ||
          (rules.flipMode && c.value === 'wild5') ||
          (rules.noMercyMode && (c.value === 'wild6' || c.value === 'wild10')),
      );
      if (stackCard) {
        const chosenColor =
          difficulty === 'easy'
            ? allowedColors[Math.floor(rng() * allowedColors.length)] ?? 'red'
            : pickMostCommonColor(
                bot.hand.filter((c) => c.id !== stackCard.id),
                rng,
                bannedColor,
              );
        return {
          type: 'play_card',
          cardId: stackCard.id,
          chosenColor,
          callUnoFirst: bot.hand.length === 2 && shouldBotPreCallUno(difficulty, rng),
        };
      }
    }

    if (game.wild4CanChallenge) {
      const culprit = players.find((p) => p.id === game.wild4PlayerId);
      const culpritCards = culprit?.hand.length ?? 5;
      const challengeChance =
        difficulty === 'hard'
          ? culpritCards >= 4
            ? 0.45
            : 0.15
          : difficulty === 'medium'
            ? 0.3
            : 0.2;
      if (rng() < challengeChance) {
        return { type: 'wild4_response', action: 'challenge' };
      }
    }

    return { type: 'wild4_response', action: 'accept' };
  }

  const playableIds = getPlayableCardIds(players, game, rules, botId);
  if (playableIds.length === 0) {
    if (game.hasDrawnThisTurn && !rules.drawUntilPlayable) {
      return { type: 'pass_turn' };
    }
    return { type: 'draw_card' };
  }

  const playableCards = bot.hand.filter((c) => playableIds.includes(c.id));
  const nextIdx = nextActivePlayerIndex(players, botIdx, game.direction, 1);
  const nextOpponentCards = players[nextIdx]?.hand.length ?? 7;

  let chosen: Card;
  if (difficulty === 'easy') {
    chosen = playableCards[Math.floor(rng() * playableCards.length)];
  } else {
    const scored = [...playableCards].sort(
      (a, b) =>
        cardScore(b, nextOpponentCards, difficulty, bot.hand) -
        cardScore(a, nextOpponentCards, difficulty, bot.hand),
    );
    chosen = scored[0];
  }

  // Multi-play combo when enabled
  if (
    rules.multiPlayNumbers &&
    game.phase === 'playing' &&
    game.pendingDraw === 0 &&
    !game.hasDrawnThisTurn &&
    isNumberCard(chosen)
  ) {
    const extras = bot.hand.filter(
      (c) => c.id !== chosen.id && c.value === chosen.value && (!bannedColor || c.color !== bannedColor),
    );
    const shouldCombo = extras.length > 0 && (difficulty !== 'easy' || rng() < 0.5);
    if (shouldCombo) {
      const cardIds = [chosen.id, ...extras.map((c) => c.id)];
      const remainingAfterCombo = bot.hand.filter((c) => !cardIds.includes(c.id));
      const preferredEndColor = pickMostCommonColor(remainingAfterCombo, rng, bannedColor);
      const orderedExtras = [...extras].sort((a, b) => {
        if (a.color === preferredEndColor) return 1;
        if (b.color === preferredEndColor) return -1;
        return 0;
      });
      const orderedIds = [chosen.id, ...orderedExtras.map((c) => c.id)];
      return {
        type: 'play_cards',
        cardIds: orderedIds,
        callUnoFirst:
          remainingAfterCombo.length === 1 && shouldBotPreCallUno(difficulty, rng),
      };
    }
  }

  const remainingHand = bot.hand.filter((c) => c.id !== chosen.id);
  const chosenColor =
    chosen.color === 'wild'
      ? difficulty === 'easy'
        ? allowedColors[Math.floor(rng() * allowedColors.length)] ?? 'red'
        : pickMostCommonColor(remainingHand, rng, bannedColor)
      : undefined;

  return {
    type: 'play_card',
    cardId: chosen.id,
    chosenColor,
    callUnoFirst: bot.hand.length === 2 && shouldBotPreCallUno(difficulty, rng),
  };
}
