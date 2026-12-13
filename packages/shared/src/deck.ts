import type { Card, CardColor, CardValue, NumberValue } from './types.js';

export const CARD_COLORS: readonly CardColor[] = ['red', 'blue', 'green', 'yellow'];

export const NUMBER_VALUES: readonly NumberValue[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];

/**
 * Generates a standard 108-card UNO deck:
 * - For each of the 4 colors: one '0', two each of '1'-'9', 'skip', 'reverse', 'draw2' (25 * 4 = 100)
 * - Four 'wild' and four 'wild4' cards (8)
 */
export function createUnoDeck(): Card[] {
  const deck: Card[] = [];
  let seq = 1;

  const pushCard = (color: Card['color'], value: CardValue) => {
    deck.push({
      id: `c_${seq++}_${color}_${value}`,
      color,
      value,
    });
  };

  for (const color of CARD_COLORS) {
    pushCard(color, '0');
    for (const num of NUMBER_VALUES.slice(1)) {
      pushCard(color, num);
      pushCard(color, num);
    }
    for (const action of ['skip', 'reverse', 'draw2'] as const) {
      pushCard(color, action);
      pushCard(color, action);
    }
  }

  for (let i = 0; i < 4; i++) {
    pushCard('wild', 'wild');
    pushCard('wild', 'wild4');
  }

  return deck;
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Draws up to `count` cards from `drawPile`, reshuffling `discardPile` (except top card)
 * back into `drawPile` when `drawPile` runs out.
 */
export function drawCardsFromPiles(
  drawPile: readonly Card[],
  discardPile: readonly Card[],
  count: number,
  rng: () => number = Math.random,
): { drawn: Card[]; drawPile: Card[]; discardPile: Card[]; reshuffled: boolean } {
  let currentDraw = [...drawPile];
  let currentDiscard = [...discardPile];
  const drawn: Card[] = [];
  let reshuffled = false;

  for (let i = 0; i < count; i++) {
    if (currentDraw.length === 0) {
      if (currentDiscard.length <= 1) {
        break;
      }
      const topCard = currentDiscard[currentDiscard.length - 1];
      const recycled = currentDiscard.slice(0, -1);
      currentDraw = shuffle(recycled, rng);
      currentDiscard = [topCard];
      reshuffled = true;
    }
    const card = currentDraw.pop();
    if (card) {
      drawn.push(card);
    }
  }

  return {
    drawn,
    drawPile: currentDraw,
    discardPile: currentDiscard,
    reshuffled,
  };
}
