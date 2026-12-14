import type { Card, CardColor, CardFace, CardValue, NumberValue } from './types.js';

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
 * Generates:
 * - Standard 108-card UNO deck
 * - No Mercy 120-card deck (`noMercyMode = true`)
 * - UNO Flip! 116-card dual-sided deck (`flipMode = true`)
 */
export function createUnoDeck(
  noMercyMode = false,
  flipMode = false,
  rng: () => number = Math.random,
  wildTarget4 = false,
): Card[] {
  const deck: Card[] = [];
  let seq = 1;

  const pushCard = (color: Card['color'], value: CardValue) => {
    const salt = Math.floor(rng() * 1e9)
      .toString(36)
      .padStart(6, '0');
    deck.push({
      id: `c_${seq++}_${salt}`,
      color,
      value,
    });
  };

  if (flipMode && !noMercyMode) {
    for (const color of CARD_COLORS) {
      pushCard(color, '0');
      for (const num of NUMBER_VALUES.slice(1)) {
        pushCard(color, num);
        pushCard(color, num);
      }
      for (const action of ['skip', 'reverse', 'draw2', 'flip'] as const) {
        pushCard(color, action);
        pushCard(color, action);
      }
    }
    for (let i = 0; i < 4; i++) {
      pushCard('wild', 'wild');
      pushCard('wild', 'wild4');
    }
    if (wildTarget4) {
      for (let i = 0; i < 2; i++) {
        pushCard('wild', 'wild_target4');
      }
    }

    // Build matching Dark Side faces (116 total, or 118 with wildTarget4)
    const darkFaces: CardFace[] = [];
    for (const color of CARD_COLORS) {
      darkFaces.push({ color, value: '0' });
      for (const num of NUMBER_VALUES.slice(1)) {
        darkFaces.push({ color, value: num });
        darkFaces.push({ color, value: num });
      }
      for (const action of ['reverse', 'skip_all', 'draw5', 'flip'] as const) {
        darkFaces.push({ color, value: action });
        darkFaces.push({ color, value: action });
      }
    }
    for (let i = 0; i < 4; i++) {
      darkFaces.push({ color: 'wild', value: 'wild' });
      darkFaces.push({ color: 'wild', value: 'wild5' });
    }
    if (wildTarget4) {
      for (let i = 0; i < 2; i++) {
        darkFaces.push({ color: 'wild', value: 'wild5' });
      }
    }

    const shuffledDark = shuffle(darkFaces, rng);
    for (let i = 0; i < deck.length; i++) {
      deck[i].alt = shuffledDark[i];
    }
    return deck;
  }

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
    if (noMercyMode) {
      pushCard(color, 'discard_all');
      pushCard(color, 'discard_all');
    }
  }

  for (let i = 0; i < 4; i++) {
    pushCard('wild', 'wild');
    pushCard('wild', 'wild4');
  }

  if (noMercyMode) {
    for (let i = 0; i < 2; i++) {
      pushCard('wild', 'wild6');
      pushCard('wild', 'wild10');
    }
  }

  if (wildTarget4) {
    for (let i = 0; i < 2; i++) {
      pushCard('wild', 'wild_target4');
    }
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
