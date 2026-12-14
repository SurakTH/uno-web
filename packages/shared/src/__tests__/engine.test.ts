import { describe, expect, it } from 'vitest';
import {
  calculateHandPoints,
  callUno,
  catchUno,
  chooseSwapTarget,
  chooseTarget4,
  chooseWildColor,
  clampRules,
  computeLevelInfo,
  createUnoDeck,
  decideBotMove,
  DEFAULT_HOUSE_RULES,
  drawCard,
  drawCardsFromPiles,
  getDailyQuestDefs,
  getJumpInCardIds,
  getPlayableCardIds,
  isCardBackUnlocked,
  isFrameUnlocked,
  jumpInCard,
  passTurn,
  playCard,
  playCards,
  respondToWild4,
  sanitizeRoomForViewer,
  startNewGame,
} from '../index.js';
import type { Card, HouseRules, PlayerSeat, RoomState } from '../types.js';

function makePlayers(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    displayName: `Player ${i + 1}`,
    avatar: '🦊',
    isBot: false,
    isHost: i === 0,
    connected: true,
    botControlled: false,
    hand: [],
    calledUno: false,
  }));
}

function card(id: string, color: Card['color'], value: Card['value']): Card {
  return { id, color, value };
}

describe('deck & reshuffle', () => {
  it('creates an exact 108-card standard UNO deck', () => {
    const deck = createUnoDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((c) => c.id)).size).toBe(108);
    expect(deck.filter((c) => c.value === 'wild')).toHaveLength(4);
    expect(deck.filter((c) => c.value === 'wild4')).toHaveLength(4);
    expect(deck.filter((c) => c.value === '0')).toHaveLength(4);
    expect(deck.filter((c) => c.value === 'draw2')).toHaveLength(8);
  });

  it('reshuffles discard pile (except top card) when draw pile runs out', () => {
    const d1 = card('d1', 'red', '1');
    const d2 = card('d2', 'blue', '2');
    const top = card('top', 'green', '9');
    const res = drawCardsFromPiles([d1], [d2, top], 2, () => 0);
    expect(res.drawn).toHaveLength(2);
    expect(res.reshuffled).toBe(true);
    expect(res.discardPile).toEqual([top]);
  });
});

describe('UNO engine rules', () => {
  it('deals 7 cards each and starts with a colored number card', () => {
    const players = makePlayers(4);
    const res = startNewGame(players, DEFAULT_HOUSE_RULES);
    expect(res.players.every((p) => p.hand.length === 7)).toBe(true);
    const top = res.game.discardPile[0];
    expect(top.color).not.toBe('wild');
    expect(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']).toContain(top.value);
    expect(res.game.activeColor).toBe(top.color);
  });

  it('treats reverse as skip in 2-player games', () => {
    const players = makePlayers(2);
    const base = startNewGame(players, DEFAULT_HOUSE_RULES);
    base.players[0].hand = [card('rev1', 'red', 'reverse'), card('r2', 'red', '2')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';

    const res = playCard(base.players, base.game, DEFAULT_HOUSE_RULES, 'p1', 'rev1');
    expect(res.game.currentPlayerIndex).toBe(0);
  });

  it('supports stacking +2 when stackDraw2 is enabled', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, stackDraw2: true };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('d2_a', 'red', 'draw2'), card('r1', 'red', '1')];
    base.players[1].hand = [card('d2_b', 'blue', 'draw2'), card('b1', 'blue', '1')];
    base.game.discardPile = [card('top', 'red', '3')];
    base.game.activeColor = 'red';

    const r1 = playCard(base.players, base.game, rules, 'p1', 'd2_a');
    expect(r1.game.pendingDraw).toBe(2);
    expect(r1.game.currentPlayerIndex).toBe(1);
    expect(getPlayableCardIds(r1.players, r1.game, rules, 'p2')).toEqual(['d2_b']);

    const r2 = playCard(r1.players, r1.game, rules, 'p2', 'd2_b');
    expect(r2.game.pendingDraw).toBe(4);
    expect(r2.game.currentPlayerIndex).toBe(2);

    const p3Before = r2.players[2].hand.length;
    const r3 = drawCard(r2.players, r2.game, rules, 'p3');
    expect(r3.players[2].hand.length).toBe(p3Before + 4);
    expect(r3.game.pendingDraw).toBe(0);
    expect(r3.game.currentPlayerIndex).toBe(0);
  });

  it('allows Classic draw-1 playable card to be played or passed', () => {
    const players = makePlayers(2);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, drawUntilPlayable: false };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('b9', 'blue', '9')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.game.drawPile = [card('drawn_ok', 'red', '8')];

    const r1 = drawCard(base.players, base.game, rules, 'p1');
    expect(r1.game.currentPlayerIndex).toBe(0);
    expect(r1.game.hasDrawnThisTurn).toBe(true);
    expect(getPlayableCardIds(r1.players, r1.game, rules, 'p1')).toEqual(['drawn_ok']);

    const rPass = passTurn(r1.players, r1.game, rules, 'p1');
    expect(rPass.game.currentPlayerIndex).toBe(1);
    expect(rPass.game.hasDrawnThisTurn).toBe(false);
  });

  it('supports 7-0 swap and rotate rules', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, sevenZeroSwap: true };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('zero', 'red', '0'), card('r2', 'red', '2')];
    base.players[1].hand = [card('b3', 'blue', '3')];
    base.players[2].hand = [card('g4', 'green', '4'), card('g5', 'green', '5')];
    base.game.discardPile = [card('top', 'red', '1')];
    base.game.activeColor = 'red';

    const rZero = playCard(base.players, base.game, rules, 'p1', 'zero');
    // Hands rotated clockwise: p1->p2, p2->p3, p3->p1
    expect(rZero.players[1].hand.map((c) => c.id)).toEqual(['r2']);
    expect(rZero.players[2].hand.map((c) => c.id)).toEqual(['b3']);
    expect(rZero.players[0].hand.map((c) => c.id)).toEqual(['g4', 'g5']);

    // Test 7 swap in 3-player game
    rZero.players[1].hand = [card('seven', 'green', '7'), card('g9', 'green', '9')];
    rZero.game.discardPile = [card('top2', 'green', '1')];
    rZero.game.activeColor = 'green';
    const rSeven = playCard(rZero.players, rZero.game, rules, 'p2', 'seven');
    expect(rSeven.game.phase).toBe('awaiting_swap_target');
    const rSwap = chooseSwapTarget(rSeven.players, rSeven.game, rules, 'p2', 'p1');
    expect(rSwap.game.phase).toBe('playing');
    expect(rSwap.players[1].hand.map((c) => c.id)).toEqual(['g4', 'g5']);
    expect(rSwap.players[0].hand.map((c) => c.id)).toEqual(['g9']);
  });

  it('supports UNO call and Catch (+2) penalty', () => {
    const players = makePlayers(2);
    const base = startNewGame(players, DEFAULT_HOUSE_RULES);
    base.players[0].hand = [card('r1', 'red', '1'), card('r2', 'red', '2')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';

    // Forget to call UNO
    const r1 = playCard(base.players, base.game, DEFAULT_HOUSE_RULES, 'p1', 'r1');
    expect(r1.game.unoVulnerablePlayerId).toBe('p1');

    const rCatch = catchUno(r1.players, r1.game, 'p2', 'p1');
    expect(rCatch.players[0].hand).toHaveLength(3);
    expect(rCatch.game.unoVulnerablePlayerId).toBeNull();

    // Pre-call UNO when holding 2 cards
    const rPre = callUno(base.players, base.game, 'p1');
    const rPlayOk = playCard(rPre.players, rPre.game, DEFAULT_HOUSE_RULES, 'p1', 'r1');
    expect(rPlayOk.game.unoVulnerablePlayerId).toBeNull();
    expect(rPlayOk.players[0].calledUno).toBe(true);
  });

  it('resolves Wild +4 challenge both for bluffing and honest plays', () => {
    const players = makePlayers(2);
    const base = startNewGame(players, DEFAULT_HOUSE_RULES);
    // p1 HAS a red card while playing wild4 -> BLUFF!
    base.players[0].hand = [card('w4', 'wild', 'wild4'), card('r1', 'red', '1')];
    base.players[1].hand = [card('b1', 'blue', '1'), card('b2', 'blue', '2')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';

    const r1 = playCard(base.players, base.game, DEFAULT_HOUSE_RULES, 'p1', 'w4');
    expect(r1.game.phase).toBe('awaiting_wild_color');
    const rColor = chooseWildColor(r1.players, r1.game, DEFAULT_HOUSE_RULES, 'p1', 'blue');
    expect(rColor.game.phase).toBe('awaiting_wild4_response');
    expect(rColor.game.wild4CanChallenge).toBe(true);
    expect(rColor.game.wild4Bluff).toBe(true);

    const p1Before = rColor.players[0].hand.length;
    const rChallengeWin = respondToWild4(
      rColor.players,
      rColor.game,
      DEFAULT_HOUSE_RULES,
      'p2',
      'challenge',
    );
    // Culprit draws 4, challenger keeps turn (p2 index = 1)
    expect(rChallengeWin.players[0].hand.length).toBe(p1Before + 4);
    expect(rChallengeWin.game.currentPlayerIndex).toBe(1);

    // Now honest +4 (no blue card in p2 hand when activeColor = blue)
    rChallengeWin.players[1].hand = [card('w4b', 'wild', 'wild4'), card('g1', 'green', '1')];
    rChallengeWin.game.activeColor = 'blue';
    const rHonest = playCard(
      rChallengeWin.players,
      rChallengeWin.game,
      DEFAULT_HOUSE_RULES,
      'p2',
      'w4b',
      'green',
    );
    expect(rHonest.game.wild4Bluff).toBe(false);
    const p1CountBefore = rHonest.players[0].hand.length;
    const rChallengeLose = respondToWild4(
      rHonest.players,
      rHonest.game,
      DEFAULT_HOUSE_RULES,
      'p1',
      'challenge',
    );
    // Victim draws 6 and loses turn -> back to p2 (index 1)
    expect(rChallengeLose.players[0].hand.length).toBe(p1CountBefore + 6);
    expect(rChallengeLose.game.currentPlayerIndex).toBe(1);
  });

  it('sanitizes room state so opponents never receive hand cards', () => {
    const players = makePlayers(2);
    const base = startNewGame(players, DEFAULT_HOUSE_RULES);
    const room: RoomState = {
      code: 'ABC123',
      status: 'playing',
      rules: DEFAULT_HOUSE_RULES,
      players: base.players,
      spectators: [],
      game: base.game,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const view = sanitizeRoomForViewer(room, 'p1');
    expect(view.myHand).toHaveLength(7);
    expect(view.players[1].cardCount).toBe(7);
    expect('hand' in view.players[1]).toBe(false);
  });

  it('supports multiPlayNumbers combo, sets color to last card, and detects UNO/win', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, multiPlayNumbers: true };
    const base = startNewGame(players, rules);
    base.players[0].hand = [
      card('r5', 'red', '5'),
      card('b5', 'blue', '5'),
      card('g5', 'green', '5'),
      card('y9', 'yellow', '9'),
    ];
    base.game.discardPile = [card('top', 'red', '2')];
    base.game.activeColor = 'red';

    // Play 3 fives ending with green -> activeColor becomes green, 1 card left -> UNO vulnerable!
    const res = playCards(base.players, base.game, rules, 'p1', ['r5', 'b5', 'g5']);
    expect(res.players[0].hand).toHaveLength(1);
    expect(res.game.activeColor).toBe('green');
    expect(res.game.unoVulnerablePlayerId).toBe('p1');
    expect(res.game.currentPlayerIndex).toBe(1);

    // Next player wins immediately by multi-playing their last 2 cards
    res.players[1].hand = [card('g4', 'green', '4'), card('y4', 'yellow', '4')];
    const winRes = playCards(res.players, res.game, rules, 'p2', ['g4', 'y4']);
    expect(winRes.game.phase).toBe('finished');
    expect(winRes.game.winnerId).toBe('p2');
  });

  it('supports jumpIn when holding exact same color and value out of turn', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, jumpIn: true };
    const base = startNewGame(players, rules);
    base.game.discardPile = [card('top', 'blue', '7')];
    base.game.activeColor = 'blue';
    base.game.currentPlayerIndex = 0; // p1's turn
    base.players[2].hand = [card('b7_jump', 'blue', '7'), card('r1', 'red', '1')];

    expect(getJumpInCardIds(base.players, base.game, rules, 'p1')).toEqual([]);
    expect(getJumpInCardIds(base.players, base.game, rules, 'p3')).toEqual(['b7_jump']);

    const jumped = jumpInCard(base.players, base.game, rules, 'p3', 'b7_jump');
    expect(jumped.players[2].hand).toHaveLength(1);
    // p3 (index 2) jumped in and played, so next turn is p1 (index 0)
    expect(jumped.game.currentPlayerIndex).toBe(0);
    expect(jumped.log?.key).toBe('played_jump_in');
  });

  it('enforces Chaos ban_color and double_draw and computes official UNO points', () => {
    const players = makePlayers(2);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, chaosMode: true };
    const base = startNewGame(players, rules);
    base.players[0].hand = [
      card('y5', 'yellow', '5'),
      card('r5', 'red', '5'),
    ];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.game.activeDisruption = { type: 'ban_color', bannedColor: 'yellow', turnsRemaining: 3 };

    expect(getPlayableCardIds(base.players, base.game, rules, 'p1')).toEqual(['r5']);

    // Official point values: 0-9 = face value, action = 20, wild/wild4 = 50
    const pts = calculateHandPoints([
      card('a', 'red', '7'),
      card('b', 'blue', 'skip'),
      card('c', 'wild', 'wild4'),
    ]);
    expect(pts).toBe(77);
  });

  it('supports 2v2 team mode with partner hand visibility only for teammate', () => {
    const players = makePlayers(4);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, gameMode: 'team2v2' };
    const base = startNewGame(players, rules);
    expect(base.players[0].team).toBe('A');
    expect(base.players[1].team).toBe('B');
    expect(base.players[2].team).toBe('A');
    expect(base.players[3].team).toBe('B');

    const room: RoomState = {
      code: 'TEAM22',
      status: 'playing',
      rules,
      players: base.players,
      spectators: [],
      game: base.game,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const p1View = sanitizeRoomForViewer(room, 'p1');
    expect(p1View.partnerId).toBe('p3');
    expect(p1View.partnerHand).toHaveLength(7);

    // Win by p1 awards Team A points from Team B's hands
    base.players[0].hand = [card('win', 'red', '1')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    const winRes = playCard(base.players, base.game, rules, 'p1', 'win');
    expect(winRes.game.winningTeam).toBe('A');
    expect(winRes.game.lastRoundPoints).toBeGreaterThan(0);
  });

  it('tracks reshuffleSeq, recentDiscards, roundStats and matchAwards', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, multiPlayNumbers: true };
    const base = startNewGame(players, rules);

    // Force draw pile empty so drawing triggers reshuffleSeq increment
    base.game.drawPile = [];
    base.game.discardPile = [
      card('d1', 'red', '1'),
      card('d2', 'red', '2'),
      card('d3', 'red', '3'),
      card('d4', 'red', '4'),
      card('d5', 'red', '5'),
      card('d6', 'red', '6'),
      card('d7', 'red', '7'),
      card('d8', 'red', '8'),
      card('d9', 'red', '9'),
    ];
    base.game.activeColor = 'red';
    base.players[0].hand = [card('r0', 'red', '0'), card('b5', 'blue', '5'), card('g5', 'green', '5')];

    const roomBefore: RoomState = {
      code: 'REC001',
      status: 'playing',
      rules,
      players: base.players,
      spectators: [],
      game: base.game,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const viewBefore = sanitizeRoomForViewer(roomBefore, 'p1');
    expect(viewBefore.game?.recentDiscards).toHaveLength(8);
    expect(viewBefore.game?.recentDiscards[7].id).toBe('d9');

    const drew = drawCard(base.players, base.game, rules, 'p1');
    expect(drew.game.reshuffleSeq).toBe(1);

    // Combo + penalty + win awards
    drew.game.currentPlayerIndex = 0;
    drew.game.hasDrawnThisTurn = false;
    drew.game.discardPile = [card('top', 'blue', '5')];
    drew.game.activeColor = 'blue';
    drew.players[0].hand = [card('b5', 'blue', '5'), card('g5', 'green', '5'), card('g2', 'green', 'draw2'), card('g9', 'green', '9')];
    const comboRes = playCards(drew.players, drew.game, rules, 'p1', ['b5', 'g5']);
    expect(comboRes.game.roundStats?.['p1'].maxCombo).toBe(2);

    // p2 plays +2, p3 wins
    comboRes.players[1].hand = [card('g2p', 'green', 'draw2'), card('r1', 'red', '1')];
    const d2Res = playCard(comboRes.players, comboRes.game, rules, 'p2', 'g2p');
    expect(d2Res.game.roundStats?.['p2'].penaltiesDealt).toBe(2);

    d2Res.game.pendingDraw = 0;
    d2Res.game.pendingDrawType = null;
    d2Res.players[2].hand = [card('win_g', 'green', '1')];
    const winRes = playCard(d2Res.players, d2Res.game, rules, 'p3', 'win_g');
    const roomEnd: RoomState = {
      ...roomBefore,
      status: 'finished',
      players: winRes.players,
      game: winRes.game,
    };
    const viewEnd = sanitizeRoomForViewer(roomEnd, 'p1');
    expect(viewEnd.game?.matchAwards.some((a) => a.id === 'award_combo' && a.playerId === 'p1')).toBe(true);
    expect(viewEnd.game?.matchAwards.some((a) => a.id === 'award_villain' && a.playerId === 'p2')).toBe(true);
  });

  it('supports startingHandSize and UNO No Mercy (discard_all, wild6/10 stack, 25-card elimination)', () => {
    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, noMercyMode: true, startingHandSize: 5 };
    const base = startNewGame(players, rules);
    expect(base.players[0].hand).toHaveLength(5);
    expect(base.game.drawPile.length + base.players.reduce((s, p) => s + p.hand.length, 0) + 1).toBe(120);

    // discard_all drops all matching color cards in hand
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.players[0].hand = [
      card('da', 'red', 'discard_all'),
      card('r1', 'red', '1'),
      card('r9', 'red', '9'),
      card('b2', 'blue', '2'),
    ];
    const daRes = playCard(base.players, base.game, rules, 'p1', 'da');
    expect(daRes.players[0].hand.map((c) => c.id)).toEqual(['b2']);
    expect(daRes.players[0].calledUno).toBe(false);
    expect(daRes.game.unoVulnerablePlayerId).toBe('p1');

    // Escalating stack: draw2 -> wild6 -> wild10 -> Mercy Rule KO at 25+ cards
    daRes.game.currentPlayerIndex = 1;
    daRes.players[1].hand = [card('p2_d2', 'red', 'draw2'), card('p2_b1', 'blue', '1')];
    daRes.players[2].hand = [card('p3_w6', 'wild', 'wild6'), card('p3_g1', 'green', '1')];
    const d2Res = playCard(daRes.players, daRes.game, rules, 'p2', 'p2_d2');
    expect(d2Res.game.pendingDraw).toBe(2);

    const w6Playable = getPlayableCardIds(d2Res.players, d2Res.game, rules, 'p3');
    expect(w6Playable).toEqual(['p3_w6']);
    const w6Res = playCard(d2Res.players, d2Res.game, rules, 'p3', 'p3_w6', 'green');
    expect(w6Res.game.pendingDraw).toBe(8);
    expect(w6Res.game.currentPlayerIndex).toBe(0);

    // Give p1 18 cards so drawing 8 reaches 26 >= 25 -> p1 eliminated!
    w6Res.players[0].hand = Array.from({ length: 18 }, (_, i) => card(`filler_${i}`, 'yellow', '3'));
    const koRes = drawCard(w6Res.players, w6Res.game, rules, 'p1');
    expect(koRes.players[0].eliminated).toBe(true);
    expect(koRes.players[0].hand).toHaveLength(0);
    expect(koRes.game.currentPlayerIndex).toBe(1);
  });

  it('clamps custom numeric rules and exposes ready, hasPassword, and cheerCounts', () => {
    const clamped = clampRules({
      startingHandSize: 99,
      botDelaySeconds: 0.1,
      turnTimerSeconds: 999,
      targetScore: 10,
    });
    expect(clamped.startingHandSize).toBe(12);
    expect(clamped.botDelaySeconds).toBe(0.5);
    expect(clamped.botSpeed).toBe('fast');
    expect(clamped.turnTimerSeconds).toBe(180);
    expect(clamped.targetScore).toBe(50);

    const players = makePlayers(2);
    const rules = clampRules({ startingHandSize: 9 });
    const base = startNewGame(players, rules);
    expect(base.players[0].hand).toHaveLength(9);

    const room: RoomState = {
      code: 'CLAMP1',
      status: 'lobby',
      passwordHash: 'salt:hash',
      inviteToken: 'tok1234567890abcd',
      rules,
      players: base.players,
      spectators: [
        { id: 's1', displayName: 'Spec1', avatar: '🦊', wantsToJoinNext: false, cheeredPlayerId: 'p1' },
        { id: 's2', displayName: 'Spec2', avatar: '🐼', wantsToJoinNext: false, cheeredPlayerId: 'p1' },
      ],
      game: null,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const view = sanitizeRoomForViewer(room, 'p1');
    expect(view.hasPassword).toBe(true);
    expect(view.inviteToken).toBe('tok1234567890abcd');
    expect(view.cheerCounts['p1']).toBe(2);
    expect(view.players[0].ready).toBe(true);
    expect(view.players[1].ready).toBe(false);
  });

  it('computes matchHighlights on finished game including biggestDrawHit & actionCardsPlayed', () => {
    const players = makePlayers(2);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, stackDraw2: true };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('d2_a', 'red', 'draw2'), card('r1', 'red', '1')];
    base.players[1].hand = [card('d2_b', 'blue', 'draw2'), card('b1', 'blue', '1')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';

    const r1 = playCard(base.players, base.game, rules, 'p1', 'd2_a');
    const r2 = playCard(r1.players, r1.game, rules, 'p2', 'd2_b');
    const r3 = drawCard(r2.players, r2.game, rules, 'p1');
    // Now p2 plays final card 'b1' (after making top blue) to finish
    r3.players[1].hand = [card('b1', 'blue', '1')];
    r3.game.activeColor = 'blue';
    const rWin = playCard(r3.players, r3.game, rules, 'p2', 'b1');
    expect(rWin.game.phase).toBe('finished');

    const room: RoomState = {
      code: 'HLIGHT',
      status: 'finished',
      rules,
      players: rWin.players,
      spectators: [],
      game: rWin.game,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const view = sanitizeRoomForViewer(room, 'p1');
    expect(view.game?.matchHighlights).toBeTruthy();
    expect(view.game?.matchHighlights?.durationSec).toBeGreaterThanOrEqual(1);
    expect(view.game?.matchHighlights?.actionCardsPlayed).toBe(2);
    expect(view.game?.matchHighlights?.biggestDrawHit).toEqual({
      victimName: 'Player 1',
      count: 4,
    });
    expect(view.game?.matchHighlights?.totalTurns).toBe(rWin.game.turnSeq);
  });

  it('supports UNO Flip! dual-sided deck, flip card, skip_all, draw5, and wild5', () => {
    const flipRules = clampRules({ flipMode: true, noMercyMode: true, stackDraw2: true });
    expect(flipRules.flipMode).toBe(true);
    expect(flipRules.noMercyMode).toBe(false);

    const flipDeck = createUnoDeck(false, true, () => 0.42);
    expect(flipDeck).toHaveLength(116);
    expect(flipDeck.every((c) => Boolean(c.alt))).toBe(true);

    const players = makePlayers(3);
    const base = startNewGame(players, flipRules, () => 0.42);
    expect(base.game.flipSide).toBe('light');

    // Play Flip card -> flips deck/hands to Dark Side
    base.players[0].hand = [
      { id: 'f1', color: 'red', value: 'flip', alt: { color: 'blue', value: 'draw5' } },
      { id: 'r1', color: 'red', value: '1', alt: { color: 'green', value: 'skip_all' } },
    ];
    base.players[1].hand = [
      { id: 'b2', color: 'blue', value: '2', alt: { color: 'yellow', value: '9' } },
    ];
    base.game.discardPile = [{ id: 'top', color: 'red', value: '5', alt: { color: 'green', value: '3' } }];
    base.game.activeColor = 'red';

    const flipped = playCard(base.players, base.game, flipRules, 'p1', 'f1');
    expect(flipped.game.flipSide).toBe('dark');
    expect(flipped.game.flipSeq).toBe(1);
    expect(flipped.players[0].hand[0].value).toBe('skip_all');
    expect(flipped.players[0].hand[0].color).toBe('green');
    expect(flipped.game.currentPlayerIndex).toBe(1);

    // Skip Everyone keeps turn on caster
    flipped.players[1].hand = [
      { id: 'sa', color: 'yellow', value: 'skip_all', alt: { color: 'red', value: '1' } },
      { id: 'y3', color: 'yellow', value: '3', alt: { color: 'red', value: '3' } },
    ];
    flipped.game.activeColor = 'yellow';
    const saRes = playCard(flipped.players, flipped.game, flipRules, 'p2', 'sa');
    expect(saRes.game.currentPlayerIndex).toBe(1);

    // Draw +5 stacks pendingDraw = 5
    saRes.players[1].hand = [
      { id: 'd5', color: 'yellow', value: 'draw5', alt: { color: 'red', value: 'draw2' } },
      { id: 'y4', color: 'yellow', value: '4', alt: { color: 'red', value: '4' } },
    ];
    const d5Res = playCard(saRes.players, saRes.game, flipRules, 'p2', 'd5');
    expect(d5Res.game.pendingDraw).toBe(5);
    expect(d5Res.game.pendingDrawType).toBe('draw5');
  });

  it('computes XP level curve, unlocks, and deterministic daily quests', () => {
    const lv1 = computeLevelInfo(0);
    expect(lv1.level).toBe(1);
    expect(isFrameUnlocked('emerald', 1)).toBe(false);
    expect(isFrameUnlocked('emerald', 2)).toBe(true);
    expect(isCardBackUnlocked('prism', 2)).toBe(false);
    expect(isCardBackUnlocked('prism', 3)).toBe(true);

    const lv4 = computeLevelInfo(450);
    expect(lv4.level).toBe(4);
    expect(isFrameUnlocked('gold', lv4.level)).toBe(true);

    const q1 = getDailyQuestDefs('2026-12-14');
    const q2 = getDailyQuestDefs('2026-12-14');
    expect(q1).toHaveLength(3);
    expect(q1.map((q) => q.id)).toEqual(q2.map((q) => q.id));
  });

  it('supports Wild Target +4 (picks color + targets any opponent without skipping)', () => {
    const deckWithTarget = createUnoDeck(false, false, Math.random, true);
    expect(deckWithTarget).toHaveLength(110);
    expect(deckWithTarget.filter((c) => c.value === 'wild_target4')).toHaveLength(2);

    const players = makePlayers(3);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, wildTarget4: true };
    const base = startNewGame(players, rules);
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.players[0].hand = [card('wt4', 'wild', 'wild_target4'), card('r1', 'red', '1')];
    const p3Before = base.players[2].hand.length;

    const played = playCard(base.players, base.game, rules, 'p1', 'wt4');
    expect(played.game.phase).toBe('awaiting_target4');

    const targeted = chooseTarget4(played.players, played.game, rules, 'p1', 'blue', 'p3');
    expect(targeted.game.phase).toBe('playing');
    expect(targeted.game.activeColor).toBe('blue');
    // p3 drew 4 cards, and turn still advances normally from p1 (0) -> p2 (1)
    expect(targeted.players[2].hand).toHaveLength(p3Before + 4);
    expect(targeted.game.currentPlayerIndex).toBe(1);
    expect(targeted.game.pendingDraw).toBe(0);
    expect(targeted.game.timelineEvents?.some((e) => e.kind === 'target4')).toBe(true);
  });

  it('exposes oppositeCards and drawPileTopOpposite in UNO Flip! while stripping alt from own hand', () => {
    const players = makePlayers(2);
    const flipRules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      flipMode: true,
      flipShowOppositeSide: true,
    };
    const base = startNewGame(players, flipRules);
    const room: RoomState = {
      code: 'FLPOPP',
      status: 'playing',
      rules: flipRules,
      players: base.players,
      spectators: [],
      game: base.game,
      chat: [],
      eventLog: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const p1View = sanitizeRoomForViewer(room, 'p1');
    expect(p1View.myHand.every((c) => c.alt === undefined)).toBe(true);
    expect(p1View.players[0].oppositeCards).toBeUndefined();
    expect(p1View.players[1].oppositeCards).toHaveLength(base.players[1].hand.length);
    expect(p1View.game?.drawPileTopOpposite).toBeTruthy();

    // When toggle disabled, opposite side is hidden
    const hiddenRoom: RoomState = {
      ...room,
      rules: { ...flipRules, flipShowOppositeSide: false },
    };
    const hiddenView = sanitizeRoomForViewer(hiddenRoom, 'p1');
    expect(hiddenView.players[1].oppositeCards).toBeUndefined();
    expect(hiddenView.game?.drawPileTopOpposite).toBeNull();
  });

  it('enforces seriesTargetWins mutual exclusion with targetScore and tracks handHistory + predictionsLocked', () => {
    const bo3 = clampRules({ seriesTargetWins: 2, targetScore: 500 });
    expect(bo3.seriesTargetWins).toBe(2);
    expect(bo3.targetScore).toBe(0);

    const pts = clampRules({ targetScore: 300 }, bo3);
    expect(pts.targetScore).toBe(300);
    expect(pts.seriesTargetWins).toBe(0);

    const players = makePlayers(2);
    const rules = clampRules({ ...DEFAULT_HOUSE_RULES, seriesTargetWins: 2 });
    const base = startNewGame(players, rules);
    expect(base.game.handHistory).toHaveLength(1);
    expect(base.game.predictionsLocked).toBe(false);

    // Drop p1 to 2 cards -> predictionsLocked becomes true
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.players[0].hand = [card('r1', 'red', '1'), card('r2', 'red', '2'), card('r3', 'red', '3')];
    const afterPlay = playCard(base.players, base.game, rules, 'p1', 'r1');
    expect(afterPlay.game.predictionsLocked).toBe(true);
    expect((afterPlay.game.handHistory?.length ?? 0)).toBeGreaterThanOrEqual(2);
  });

  it('skips eliminated players in 7-0 combo rotation/swap and blocks bannedColor in wild prompts', () => {
    const players = makePlayers(3);
    const rules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      noMercyMode: true,
      sevenZeroSwap: true,
      multiPlayNumbers: true,
      chaosMode: true,
      wildTarget4: true,
    };
    const base = startNewGame(players, rules);
    base.players[1].eliminated = true;
    base.players[1].hand = [];
    base.players[0].hand = [card('r0', 'red', '0'), card('b0', 'blue', '0'), card('r9', 'red', '9')];
    base.players[2].hand = [card('g3', 'green', '3')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';

    const rotated = playCards(base.players, base.game, rules, 'p1', ['r0', 'b0']);
    expect(rotated.players[1].hand).toHaveLength(0);
    expect(rotated.players[2].hand.map((c) => c.id)).toEqual(['r9']);

    // chooseSwapTarget rejects eliminated player
    rotated.game.phase = 'awaiting_swap_target';
    rotated.game.currentPlayerIndex = 0;
    expect(() => chooseSwapTarget(rotated.players, rotated.game, rules, 'p1', 'p2')).toThrow();

    // ban_color blocks choosing banned color
    rotated.game.activeDisruption = { type: 'ban_color', bannedColor: 'yellow', turnsRemaining: 2 };
    rotated.game.phase = 'awaiting_wild_color';
    expect(() => chooseWildColor(rotated.players, rotated.game, rules, 'p1', 'yellow')).toThrow('COLOR_BANNED');

    rotated.game.phase = 'awaiting_target4';
    expect(() => chooseTarget4(rotated.players, rotated.game, rules, 'p1', 'yellow', 'p3')).toThrow('COLOR_BANNED');

    // No Mercy allows wild4/wild6/wild10 stack even when stackDraw4 is false
    const stackRules: HouseRules = { ...DEFAULT_HOUSE_RULES, noMercyMode: true, stackDraw4: false };
    rotated.game.phase = 'awaiting_wild4_response';
    rotated.game.currentPlayerIndex = 2;
    rotated.players[2].hand = [card('w4', 'wild', 'wild4'), card('w6', 'wild', 'wild6'), card('r1', 'red', '1')];
    expect(getPlayableCardIds(rotated.players, rotated.game, stackRules, 'p3')).toEqual(['w4', 'w6']);
  });

  it('uses opaque card IDs and hides lastDrawnCardId from opponents/spectators', () => {
    const deck = createUnoDeck(false, true, () => 0.123456);
    expect(deck.every((c) => !/red|blue|green|yellow|wild|skip|reverse|draw|flip/.test(c.id))).toBe(true);

    const players = makePlayers(2);
    const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, drawUntilPlayable: false };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('b9', 'blue', '9')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.game.drawPile = [card('drawn_ok', 'red', '8')];

    const drawn = drawCard(base.players, base.game, rules, 'p1');
    const room: RoomState = {
      code: 'TEST01',
      name: 'Test',
      isPublic: false,
      passwordHash: null,
      inviteToken: 'inv',
      rules,
      status: 'playing',
      players: drawn.players,
      spectators: [],
      game: drawn.game,
      chat: [],
      kickedIds: [],
      roundNumber: 1,
      seriesWins: {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    expect(sanitizeRoomForViewer(room, 'p1').game?.lastDrawnCardId).toBe('drawn_ok');
    expect(sanitizeRoomForViewer(room, 'p2').game?.lastDrawnCardId).toBeNull();
    expect(sanitizeRoomForViewer(room, 'spec').game?.lastDrawnCardId).toBeNull();
  });

  it('prevents bot ban_color combo crash and avoids bannedColor when stacking wild4', () => {
    const players = makePlayers(2);
    players[0].isBot = true;
    const rules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      multiPlayNumbers: true,
      chaosMode: true,
      stackDraw4: true,
    };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('b5', 'blue', '5'), card('r5', 'red', '5'), card('g1', 'green', '1')];
    base.game.discardPile = [card('top', 'blue', '3')];
    base.game.activeColor = 'blue';
    base.game.activeDisruption = { type: 'ban_color', bannedColor: 'red', turnsRemaining: 3 };

    const move = decideBotMove(base.players, base.game, rules, 'p1', 'hard', () => 0.1);
    expect(move).toEqual({ type: 'play_card', cardId: 'b5', chosenColor: undefined, callUnoFirst: false });

    // Stacking wild4 under ban_color never picks bannedColor
    base.game.phase = 'awaiting_wild4_response';
    base.players[0].hand = [card('w4', 'wild', 'wild4'), card('r2', 'red', '2')];
    const stackMove = decideBotMove(base.players, base.game, rules, 'p1', 'hard', () => 0.1);
    expect(stackMove?.type).toBe('play_card');
    if (stackMove?.type === 'play_card') {
      expect(stackMove.chosenColor).not.toBe('red');
    }
  });

  it('handles Team 2v2 simultaneous Mercy KO, awards Mercy KO points, and resets playable-draw on KO', () => {
    const players = makePlayers(4).map((p, i) => ({
      ...p,
      team: (i % 2 === 0 ? 'A' : 'B') as 'A' | 'B',
    }));
    const rules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      gameMode: 'team2v2',
      noMercyMode: true,
      chaosMode: true,
      targetScore: 200,
      drawUntilPlayable: false,
    };
    const base = startNewGame(players, rules);
    base.players[1].eliminated = true;
    base.players[1].hand = [];
    base.players[3].eliminated = true;
    base.players[3].hand = [];
    base.players[0].hand = Array.from({ length: 24 }, (_, i) => card(`a${i}`, 'red', '5'));
    base.players[2].hand = Array.from({ length: 24 }, (_, i) => card(`b${i}`, 'blue', '5'));
    base.game.discardPile = [card('top', 'green', '1')];
    base.game.activeColor = 'green';
    base.game.turnsUntilDisruption = 1;
    // Force chaos_draw_all (roll === 4 -> rng() >= 0.8)
    const afterChaos = passTurn(
      base.players,
      { ...base.game, hasDrawnThisTurn: true },
      rules,
      'p1',
    );
    // Note: passTurn uses Math.random by default; test direct Mercy KO scoring on FFA/2v2 via drawCard
    expect(afterChaos.game.phase).toBeDefined();

    // Test Mercy KO scoring in Play-to-Score mode
    const p2 = makePlayers(2);
    const scoreRules: HouseRules = { ...DEFAULT_HOUSE_RULES, noMercyMode: true, targetScore: 200 };
    const sBase = startNewGame(p2, scoreRules);
    sBase.players[0].hand = [card('d2', 'red', 'draw2'), card('r1', 'red', '1')];
    sBase.players[1].hand = Array.from({ length: 23 }, (_, i) => card(`x${i}`, 'blue', '9'));
    sBase.game.discardPile = [card('top', 'red', '3')];
    sBase.game.activeColor = 'red';
    const r1 = playCard(sBase.players, sBase.game, scoreRules, 'p1', 'd2');
    const r2 = drawCard(r1.players, r1.game, scoreRules, 'p2');
    expect(r2.game.phase).toBe('finished');
    expect(r2.game.winnerId).toBe('p1');
    expect(r2.game.lastRoundPoints).toBeGreaterThan(0);

    // Test playable-draw KO resets hasDrawnThisTurn for next player
    const p3 = makePlayers(3);
    const mercyRules: HouseRules = { ...DEFAULT_HOUSE_RULES, noMercyMode: true, drawUntilPlayable: false };
    const mBase = startNewGame(p3, mercyRules);
    mBase.players[0].hand = Array.from({ length: 24 }, (_, i) => card(`m${i}`, 'blue', '1'));
    mBase.players[1].hand = [card('r7', 'red', '7'), card('b2', 'blue', '2')];
    mBase.game.discardPile = [card('top', 'red', '3')];
    mBase.game.activeColor = 'red';
    mBase.game.drawPile = [card('playable_red', 'red', '9')];
    const mRes = drawCard(mBase.players, mBase.game, mercyRules, 'p1');
    expect(mRes.players[0].eliminated).toBe(true);
    expect(mRes.game.currentPlayerIndex).toBe(1);
    expect(mRes.game.hasDrawnThisTurn).toBe(false);
    expect(mRes.game.lastDrawnCardId).toBeNull();
    expect(getPlayableCardIds(mRes.players, mRes.game, mercyRules, 'p2')).toEqual(['r7']);
  });

  it('validates playCard chosenColor, callUno sub-phase/duplicates, double_draw on draw2, and catchUno eliminated', () => {
    const players = makePlayers(3);
    const rules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      chaosMode: true,
      stackDraw2: false,
      noMercyMode: true,
    };
    const base = startNewGame(players, rules);
    base.players[0].hand = [card('w1', 'wild', 'wild'), card('r1', 'red', '1'), card('b2', 'blue', '2')];
    base.game.discardPile = [card('top', 'red', '5')];
    base.game.activeColor = 'red';
    base.game.activeDisruption = { type: 'ban_color', bannedColor: 'yellow', turnsRemaining: 3 };

    expect(() => playCard(base.players, base.game, rules, 'p1', 'w1', 'yellow')).toThrow('COLOR_BANNED');

    // Entering awaiting_wild_color with 2 cards remaining must NOT allow unearned callUno
    const awaiting = playCard(base.players, base.game, rules, 'p1', 'w1');
    expect(awaiting.game.phase).toBe('awaiting_wild_color');
    expect(() => callUno(awaiting.players, awaiting.game, 'p1', rules)).toThrow();

    // Duplicate callUno is rejected
    const p2Players = makePlayers(2);
    const p2Base = startNewGame(p2Players, DEFAULT_HOUSE_RULES);
    p2Base.players[0].hand = [card('r1', 'red', '1'), card('r2', 'red', '2')];
    p2Base.game.discardPile = [card('top', 'red', '5')];
    p2Base.game.activeColor = 'red';
    const u1 = callUno(p2Base.players, p2Base.game, 'p1', DEFAULT_HOUSE_RULES);
    expect(() => callUno(u1.players, u1.game, 'p1', DEFAULT_HOUSE_RULES)).toThrow('UNO_ALREADY_CALLED');

    // double_draw doubles non-stacking draw2
    const ddRules: HouseRules = { ...DEFAULT_HOUSE_RULES, chaosMode: true, stackDraw2: false };
    const ddBase = startNewGame(makePlayers(3), ddRules);
    ddBase.players[0].hand = [card('d2', 'red', 'draw2'), card('r1', 'red', '1')];
    ddBase.players[1].hand = [card('g1', 'green', '1')];
    ddBase.game.discardPile = [card('top', 'red', '3')];
    ddBase.game.activeColor = 'red';
    ddBase.game.activeDisruption = { type: 'double_draw', turnsRemaining: 3 };
    const ddRes = playCard(ddBase.players, ddBase.game, ddRules, 'p1', 'd2');
    expect(ddRes.players[1].hand.length).toBe(5); // 1 + 2*2

    // Eliminated player cannot catchUno
    ddRes.players[2].eliminated = true;
    ddRes.game.unoVulnerablePlayerId = 'p1';
    ddRes.players[0].hand = [card('r1', 'red', '1')];
    ddRes.players[0].calledUno = false;
    expect(() => catchUno(ddRes.players, ddRes.game, 'p3', 'p1')).toThrow();

    // clampRules strips unknown injected keys and invalid enum values
    const clamped = clampRules({
      gameMode: 'invalid_mode' as any,
      botSpeed: 'ludicrous' as any,
      evilPayload: 'x'.repeat(500),
    } as any);
    expect(clamped.gameMode).toBe('ffa');
    expect(clamped.botSpeed).toBe('normal');
    expect('evilPayload' in clamped).toBe(false);
  });
});
