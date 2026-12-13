import { CARD_COLORS, createUnoDeck, drawCardsFromPiles, NUMBER_VALUES, shuffle } from './deck.js';
import type {
  Card,
  CardColor,
  GameLogEntry,
  GameState,
  HouseRules,
  PlayerSeat,
  RoomState,
  SanitizedGameState,
  SanitizedPlayerSeat,
  SanitizedRoomState,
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
  turnTimerSeconds: 30,
};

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

  let deck = shuffle(createUnoDeck(), rng);
  const players = clonePlayers(playersInput);

  for (const player of players) {
    player.hand = deck.splice(0, 7);
    player.calledUno = false;
  }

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
    hasDrawnThisTurn: false,
    lastDrawnCardId: null,
    pendingWildCardId: null,
    pendingWildWasBluff: false,
    wild4PlayerId: null,
    wild4Bluff: false,
    wild4CanChallenge: false,
    unoVulnerablePlayerId: null,
    winnerId: null,
    turnSeq: 1,
    turnDeadlineMs: computeDeadline(rules),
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
  if (!current || current.id !== playerId) return [];

  if (game.phase === 'awaiting_wild4_response') {
    if (!rules.stackDraw4) return [];
    return current.hand.filter((c) => c.value === 'wild4').map((c) => c.id);
  }

  if (game.phase !== 'playing') return [];

  if (game.pendingDraw > 0) {
    if (game.pendingDrawType === 'draw2') {
      return current.hand
        .filter((c) => {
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
    return [];
  }

  const topCard = game.discardPile[game.discardPile.length - 1];
  if (game.hasDrawnThisTurn && !rules.drawUntilPlayable) {
    if (!game.lastDrawnCardId) return [];
    const drawn = current.hand.find((c) => c.id === game.lastDrawnCardId);
    if (!drawn) return [];
    return canPlayCardOnTop(drawn, topCard, game.activeColor) ? [drawn.id] : [];
  }

  return current.hand
    .filter((c) => canPlayCardOnTop(c, topCard, game.activeColor))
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
  let direction = gameInput.direction;
  let pendingDraw = gameInput.pendingDraw;
  let pendingDrawType = gameInput.pendingDrawType;
  let activeColor: CardColor = card.color === 'wild' ? previousActiveColor : card.color;
  let phase: GameState['phase'] = 'playing';
  let nextIdx = playerIdx;
  let pendingWildCardId: string | null = null;
  let pendingWildWasBluff = false;
  let wild4PlayerId: string | null = gameInput.wild4PlayerId;
  let wild4Bluff = gameInput.wild4Bluff;
  let wild4CanChallenge = false;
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

    return {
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
        wild4CanChallenge: false,
        unoVulnerablePlayerId: null,
        winnerId,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: null,
        lastActionSummary: log,
      },
      sfx,
      log,
    };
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
    nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 2);
    sfx = 'action';
    log = makeLog('played_skip', { player: player.displayName });
  } else if (card.value === 'reverse') {
    if (players.length === 2) {
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 2);
    } else {
      direction = direction === 1 ? -1 : 1;
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
    }
    sfx = 'action';
    log = makeLog('played_reverse', { player: player.displayName });
  } else if (card.value === 'draw2') {
    pendingDraw += 2;
    pendingDrawType = 'draw2';
    sfx = 'penalty';

    if (rules.stackDraw2) {
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
      log = makeLog('played_draw2_stack', { player: player.displayName, total: pendingDraw });
    } else {
      const victimIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
      const res = drawCardsFromPiles(drawPile, discardPile, pendingDraw, rng);
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[victimIdx].hand.push(...res.drawn);
      players[victimIdx].calledUno = false;
      log = makeLog('played_draw2_hit', {
        player: player.displayName,
        target: players[victimIdx].displayName,
        count: res.drawn.length,
      });
      pendingDraw = 0;
      pendingDrawType = null;
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 2);
    }
  } else if (card.value === 'wild') {
    sfx = 'action';
    if (chosenColor) {
      activeColor = chosenColor;
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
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
      (c) => c.id !== card.id && c.color === previousActiveColor,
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
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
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
  } else if (card.value === '0' && rules.sevenZeroSwap) {
    // Rotate all hands in play direction
    const n = players.length;
    const oldHands = players.map((p) => p.hand);
    for (let i = 0; i < n; i++) {
      const targetIdx = nextPlayerIndex(i, direction, n, 1);
      players[targetIdx].hand = oldHands[i];
      players[targetIdx].calledUno = players[targetIdx].hand.length === 1;
    }
    if (unoVulnerablePlayerId) {
      unoVulnerablePlayerId = null;
    }
    nextIdx = nextPlayerIndex(playerIdx, direction, n, 1);
    sfx = 'action';
    log = makeLog('played_zero_rotate', { player: player.displayName });
  } else if (card.value === '7' && rules.sevenZeroSwap) {
    sfx = 'action';
    if (players.length === 2) {
      const otherIdx = (playerIdx + 1) % 2;
      const tmp = players[playerIdx].hand;
      players[playerIdx].hand = players[otherIdx].hand;
      players[otherIdx].hand = tmp;
      players[playerIdx].calledUno = players[playerIdx].hand.length === 1;
      players[otherIdx].calledUno = players[otherIdx].hand.length === 1;
      unoVulnerablePlayerId = null;
      nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
      log = makeLog('played_seven_swap', {
        player: player.displayName,
        target: players[otherIdx].displayName,
      });
    } else {
      phase = 'awaiting_swap_target';
      nextIdx = playerIdx;
      log = makeLog('choosing_swap', { player: player.displayName });
    }
  } else {
    nextIdx = nextPlayerIndex(playerIdx, direction, players.length, 1);
  }

  return {
    players,
    game: {
      ...gameInput,
      phase,
      drawPile,
      discardPile,
      activeColor,
      direction,
      currentPlayerIndex: nextIdx,
      pendingDraw,
      pendingDrawType,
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
}

export function chooseWildColor(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  color: CardColor,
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

  const players = clonePlayers(playersInput);
  const topCard = gameInput.discardPile[gameInput.discardPile.length - 1];
  const isWild4 = topCard?.value === 'wild4';
  const nextIdx = nextPlayerIndex(gameInput.currentPlayerIndex, gameInput.direction, players.length, 1);
  const phase: GameState['phase'] = isWild4 ? 'awaiting_wild4_response' : 'playing';
  const log = isWild4
    ? makeLog('played_wild4', {
        player: current.displayName,
        color,
        total: gameInput.pendingDraw,
      })
    : makeLog('played_wild', { player: current.displayName, color });

  return {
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
  };
}

export function chooseSwapTarget(
  playersInput: readonly PlayerSeat[],
  gameInput: GameState,
  rules: HouseRules,
  playerId: string,
  targetPlayerId: string,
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
  const targetIdx = playersInput.findIndex((p) => p.id === targetPlayerId);
  if (targetIdx === -1) {
    throw new Error('Target player not found');
  }

  const players = clonePlayers(playersInput);
  const tmp = players[currentIdx].hand;
  players[currentIdx].hand = players[targetIdx].hand;
  players[targetIdx].hand = tmp;
  players[currentIdx].calledUno = players[currentIdx].hand.length === 1;
  players[targetIdx].calledUno = players[targetIdx].hand.length === 1;

  const nextIdx = nextPlayerIndex(currentIdx, gameInput.direction, players.length, 1);
  const log = makeLog('played_seven_swap', {
    player: players[currentIdx].displayName,
    target: players[targetIdx].displayName,
  });

  return {
    players,
    game: {
      ...gameInput,
      phase: 'playing',
      currentPlayerIndex: nextIdx,
      unoVulnerablePlayerId: null,
      turnSeq: gameInput.turnSeq + 1,
      turnDeadlineMs: computeDeadline(rules),
      lastActionSummary: log,
    },
    sfx: 'action',
    log,
  };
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
  let nextIdx = victimIdx;
  let sfx = 'penalty';
  let log: GameLogEntry;

  if (action === 'accept') {
    const res = drawCardsFromPiles(drawPile, discardPile, gameInput.pendingDraw, rng);
    drawPile = res.drawPile;
    discardPile = res.discardPile;
    players[victimIdx].hand.push(...res.drawn);
    players[victimIdx].calledUno = false;
    nextIdx = nextPlayerIndex(victimIdx, gameInput.direction, players.length, 1);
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
      const res = drawCardsFromPiles(drawPile, discardPile, gameInput.pendingDraw, rng);
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[culpritIdx].hand.push(...res.drawn);
      players[culpritIdx].calledUno = false;
      nextIdx = victimIdx;
      sfx = 'challenge';
      log = makeLog('challenge_won', {
        challenger: players[victimIdx].displayName,
        culprit: players[culpritIdx].displayName,
        count: res.drawn.length,
      });
    } else {
      // Challenger loses: victim draws pendingDraw + 2 (6) and loses turn
      const res = drawCardsFromPiles(drawPile, discardPile, gameInput.pendingDraw + 2, rng);
      drawPile = res.drawPile;
      discardPile = res.discardPile;
      players[victimIdx].hand.push(...res.drawn);
      players[victimIdx].calledUno = false;
      nextIdx = nextPlayerIndex(victimIdx, gameInput.direction, players.length, 1);
      log = makeLog('challenge_lost', {
        challenger: players[victimIdx].displayName,
        count: res.drawn.length,
      });
    }
  }

  return {
    players,
    game: {
      ...gameInput,
      phase: 'playing',
      drawPile,
      discardPile,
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
  };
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

  // Accepting a pending stacked penalty (+2 / +4)
  if (gameInput.pendingDraw > 0) {
    const res = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, gameInput.pendingDraw, rng);
    player.hand.push(...res.drawn);
    player.calledUno = false;
    const nextIdx = nextPlayerIndex(playerIdx, gameInput.direction, players.length, 1);
    const log = makeLog('drew_penalty', { player: player.displayName, count: res.drawn.length });

    return {
      players,
      game: {
        ...gameInput,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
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
    };
  }

  if (gameInput.hasDrawnThisTurn && !rules.drawUntilPlayable) {
    throw new Error('Already drew a card this turn');
  }

  const res = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, 1, rng);
  if (res.drawn.length === 0) {
    // Deck completely exhausted — pass turn gracefully
    const nextIdx = nextPlayerIndex(playerIdx, gameInput.direction, players.length, 1);
    const log = makeLog('deck_empty_pass', { player: player.displayName });
    return {
      players,
      game: {
        ...gameInput,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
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
    };
  }

  const drawnCard = res.drawn[0];
  player.hand.push(drawnCard);
  player.calledUno = false;

  const topCard = res.discardPile[res.discardPile.length - 1];
  const isPlayable = canPlayCardOnTop(drawnCard, topCard, gameInput.activeColor);

  if (rules.drawUntilPlayable) {
    const log = makeLog('drew_card', { player: player.displayName });
    return {
      players,
      game: {
        ...gameInput,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
        currentPlayerIndex: playerIdx,
        hasDrawnThisTurn: false,
        lastDrawnCardId: isPlayable ? drawnCard.id : null,
        unoVulnerablePlayerId: null,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      sfx: 'draw',
      log,
    };
  }

  // Classic: draw 1, play immediately if playable, otherwise auto-pass
  if (isPlayable) {
    const log = makeLog('drew_playable', { player: player.displayName });
    return {
      players,
      game: {
        ...gameInput,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
        currentPlayerIndex: playerIdx,
        hasDrawnThisTurn: true,
        lastDrawnCardId: drawnCard.id,
        unoVulnerablePlayerId: null,
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: computeDeadline(rules),
        lastActionSummary: log,
      },
      sfx: 'draw',
      log,
    };
  }

  const nextIdx = nextPlayerIndex(playerIdx, gameInput.direction, players.length, 1);
  const log = makeLog('drew_and_passed', { player: player.displayName });
  return {
    players,
    game: {
      ...gameInput,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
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
  };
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
  const nextIdx = nextPlayerIndex(playerIdx, gameInput.direction, players.length, 1);
  const log = makeLog('passed_turn', { player: current.displayName });

  return {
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
  };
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

  const selectedCards: Card[] = [];
  for (const id of cardIds) {
    const found = current.hand.find((c) => c.id === id);
    if (!found) throw new Error('Card not found in hand');
    if (!isNumberCard(found)) throw new Error('Multi-play only supports number cards (0-9)');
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

  const discardPile = [...gameInput.discardPile, ...selectedCards];
  const lastCard = selectedCards[selectedCards.length - 1];
  const activeColor = lastCard.color as CardColor;

  if (player.hand.length === 0) {
    const log = makeLog('player_won', { player: player.displayName });
    return {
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
        turnSeq: gameInput.turnSeq + 1,
        turnDeadlineMs: null,
        lastActionSummary: log,
      },
      sfx: 'victory',
      log,
    };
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
  let nextIdx = nextPlayerIndex(playerIdx, gameInput.direction, players.length, 1);
  let log = makeLog('played_combo', {
    player: player.displayName,
    value: targetValue,
    count: selectedCards.length,
    color: activeColor,
  });

  if (lastCard.value === '0' && rules.sevenZeroSwap) {
    const n = players.length;
    const oldHands = players.map((p) => p.hand);
    for (let i = 0; i < n; i++) {
      const targetIdx = nextPlayerIndex(i, gameInput.direction, n, 1);
      players[targetIdx].hand = oldHands[i];
      players[targetIdx].calledUno = players[targetIdx].hand.length === 1;
    }
    unoVulnerablePlayerId = null;
    log = makeLog('played_zero_rotate', { player: player.displayName });
  } else if (lastCard.value === '7' && rules.sevenZeroSwap) {
    if (players.length === 2) {
      const otherIdx = (playerIdx + 1) % 2;
      const tmp = players[playerIdx].hand;
      players[playerIdx].hand = players[otherIdx].hand;
      players[otherIdx].hand = tmp;
      players[playerIdx].calledUno = players[playerIdx].hand.length === 1;
      players[otherIdx].calledUno = players[otherIdx].hand.length === 1;
      unoVulnerablePlayerId = null;
      log = makeLog('played_seven_swap', {
        player: player.displayName,
        target: players[otherIdx].displayName,
      });
    } else {
      phase = 'awaiting_swap_target';
      nextIdx = playerIdx;
      log = makeLog('choosing_swap', { player: player.displayName });
    }
  }

  return {
    players,
    game: {
      ...gameInput,
      phase,
      discardPile,
      activeColor,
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
  };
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
  if (!seat) return [];

  const topCard = game.discardPile[game.discardPile.length - 1];
  if (!topCard || topCard.color === 'wild') return [];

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
  if (res.game.phase !== 'finished') {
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
  const isCurrentTurn = gameInput.currentPlayerIndex === idx;
  const isCurrentTurnPreCall = isCurrentTurn && player.hand.length === 2;
  const isPostCall = player.hand.length === 1 && !player.calledUno;

  let isComboPreCall = false;
  if (rules?.multiPlayNumbers && isCurrentTurn && player.hand.length >= 2) {
    const playable = new Set(getPlayableCardIds(playersInput, gameInput, rules, playerId));
    const countsByVal = new Map<string, Card[]>();
    for (const c of player.hand) {
      if (isNumberCard(c)) {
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

  if (!isCurrentTurnPreCall && !isPostCall && !isComboPreCall) {
    throw new Error('Cannot call UNO right now');
  }

  player.calledUno = true;
  const unoVulnerablePlayerId =
    gameInput.unoVulnerablePlayerId === playerId ? null : gameInput.unoVulnerablePlayerId;
  const log = makeLog('called_uno', { player: player.displayName });

  return {
    players,
    game: {
      ...gameInput,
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
  if (!catcher || !target) {
    throw new Error('Player not found');
  }
  if (target.hand.length !== 1 || target.calledUno) {
    throw new Error('Target is no longer vulnerable');
  }

  const res = drawCardsFromPiles(gameInput.drawPile, gameInput.discardPile, 2, rng);
  target.hand.push(...res.drawn);
  target.calledUno = false;

  const log = makeLog('caught_uno', {
    catcher: catcher.displayName,
    target: target.displayName,
    count: res.drawn.length,
  });

  return {
    players,
    game: {
      ...gameInput,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      unoVulnerablePlayerId: null,
      lastActionSummary: log,
    },
    sfx: 'penalty',
    log,
  };
}

export function sanitizeRoomForViewer(room: RoomState, viewerId: string): SanitizedRoomState {
  const viewerSeat = room.players.find((p) => p.id === viewerId);
  const isSpectator = !viewerSeat;

  const players: SanitizedPlayerSeat[] = room.players.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    avatar: p.avatar,
    isBot: p.isBot,
    botDifficulty: p.botDifficulty,
    isHost: p.isHost,
    connected: p.connected,
    botControlled: p.botControlled,
    cardCount: p.hand.length,
    calledUno: p.calledUno,
    wins: p.wins ?? 0,
  }));

  let sanitizedGame: SanitizedGameState | null = null;
  let playableCardIds: string[] = [];
  let jumpInCardIds: string[] = [];

  if (room.game) {
    const g = room.game;
    const topCard = g.discardPile[g.discardPile.length - 1];
    const previousCard =
      g.discardPile.length >= 2 ? g.discardPile[g.discardPile.length - 2] : null;

    sanitizedGame = {
      phase: g.phase,
      drawPileCount: g.drawPile.length,
      topCard,
      previousCard,
      activeColor: g.activeColor,
      direction: g.direction,
      currentPlayerIndex: g.currentPlayerIndex,
      pendingDraw: g.pendingDraw,
      pendingDrawType: g.pendingDrawType,
      hasDrawnThisTurn: g.hasDrawnThisTurn,
      lastDrawnCardId: g.lastDrawnCardId,
      wild4PlayerId: g.wild4PlayerId,
      wild4CanChallenge: g.wild4CanChallenge,
      unoVulnerablePlayerId: g.unoVulnerablePlayerId,
      winnerId: g.winnerId,
      turnSeq: g.turnSeq,
      turnDeadlineMs: g.turnDeadlineMs,
      lastActionSummary: g.lastActionSummary,
    };

    if (viewerSeat) {
      playableCardIds = getPlayableCardIds(room.players, g, room.rules, viewerId);
      jumpInCardIds = getJumpInCardIds(room.players, g, room.rules, viewerId);
    }
  }

  return {
    code: room.code,
    isPublic: room.isPublic ?? false,
    status: room.status,
    rules: room.rules,
    players,
    spectators: room.spectators,
    game: sanitizedGame,
    myPlayerId: viewerId,
    myHand: viewerSeat ? viewerSeat.hand : [],
    playableCardIds,
    jumpInCardIds,
    isSpectator,
    chat: room.chat,
    eventLog: room.eventLog,
  };
}
