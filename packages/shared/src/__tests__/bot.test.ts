import { describe, expect, it } from 'vitest';
import {
  callUno,
  chooseSwapTarget,
  chooseWildColor,
  decideBotMove,
  DEFAULT_HOUSE_RULES,
  drawCard,
  passTurn,
  playCard,
  playCards,
  respondToWild4,
  startNewGame,
} from '../index.js';
import type { BotDifficulty, HouseRules, PlayerSeat } from '../types.js';

function makeBots(difficulties: BotDifficulty[]): PlayerSeat[] {
  return difficulties.map((diff, i) => ({
    id: `bot_${i + 1}`,
    displayName: `Bot ${i + 1}`,
    avatar: '🤖',
    isBot: true,
    botDifficulty: diff,
    isHost: i === 0,
    connected: true,
    botControlled: false,
    hand: [],
    calledUno: false,
  }));
}

function simulateGame(difficulties: BotDifficulty[], rules: HouseRules, seedStart = 1) {
  let seed = seedStart;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let state = startNewGame(makeBots(difficulties), rules, rng);
  let steps = 0;

  while (state.game.phase !== 'finished' && steps < 2000) {
    steps++;
    const current = state.players[state.game.currentPlayerIndex];
    const diff = current.botDifficulty ?? 'medium';
    const decision = decideBotMove(state.players, state.game, rules, current.id, diff, rng);
    if (!decision) break;

    if (decision.type === 'play_card') {
      if (decision.callUnoFirst && current.hand.length === 2) {
        state = callUno(state.players, state.game, current.id, rules);
      }
      state = playCard(
        state.players,
        state.game,
        rules,
        current.id,
        decision.cardId,
        decision.chosenColor,
        rng,
      );
    } else if (decision.type === 'play_cards') {
      if (decision.callUnoFirst) {
        state = callUno(state.players, state.game, current.id, rules);
      }
      state = playCards(state.players, state.game, rules, current.id, decision.cardIds, undefined, rng);
    } else if (decision.type === 'draw_card') {
      state = drawCard(state.players, state.game, rules, current.id, rng);
    } else if (decision.type === 'pass_turn') {
      state = passTurn(state.players, state.game, rules, current.id);
    } else if (decision.type === 'choose_color') {
      state = chooseWildColor(state.players, state.game, rules, current.id, decision.color);
    } else if (decision.type === 'choose_swap') {
      state = chooseSwapTarget(
        state.players,
        state.game,
        rules,
        current.id,
        decision.targetPlayerId,
      );
    } else if (decision.type === 'wild4_response') {
      state = respondToWild4(state.players, state.game, rules, current.id, decision.action, rng);
    }
  }

  return state;
}

describe('Bot AI simulations', () => {
  it('completes 2-player, 4-player, and 8-player games with mixed difficulties and preserves all 108 cards', () => {
    const configs: Array<{ bots: BotDifficulty[]; rules: HouseRules }> = [
      { bots: ['easy', 'hard'], rules: DEFAULT_HOUSE_RULES },
      {
        bots: ['easy', 'medium', 'hard', 'medium'],
        rules: { ...DEFAULT_HOUSE_RULES, stackDraw2: true, stackDraw4: true, sevenZeroSwap: true },
      },
      {
        bots: ['hard', 'hard', 'medium', 'easy'],
        rules: { ...DEFAULT_HOUSE_RULES, drawUntilPlayable: true },
      },
      {
        bots: ['easy', 'medium', 'hard', 'easy', 'medium', 'hard', 'easy', 'hard'],
        rules: { ...DEFAULT_HOUSE_RULES, stackDraw4: true, sevenZeroSwap: true },
      },
      {
        bots: ['hard', 'medium', 'hard', 'medium'],
        rules: { ...DEFAULT_HOUSE_RULES, multiPlayNumbers: true, jumpIn: true, botSpeed: 'fast' },
      },
      {
        bots: ['easy', 'medium', 'hard', 'medium'],
        rules: { ...DEFAULT_HOUSE_RULES, chaosMode: true, gameMode: 'team2v2' },
      },
    ];

    configs.forEach((cfg, idx) => {
      const finalState = simulateGame(cfg.bots, cfg.rules, 100 + idx * 37);
      expect(finalState.game.phase).toBe('finished');
      expect(finalState.game.winnerId).toBeTruthy();

      const totalCards =
        finalState.game.drawPile.length +
        finalState.game.discardPile.length +
        finalState.players.reduce((sum, p) => sum + p.hand.length, 0);
      expect(totalCards).toBe(108);
    });
  });
});
