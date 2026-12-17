import { rng, shuffle } from './kit.js';

/** Gems: 0 ruby, 1 sapphire, 2 emerald, 3 topaz, 4 onyx. 5 is the gold star (wild). */
export const GEMS = ['ruby', 'sapphire', 'emerald', 'topaz', 'onyx'] as const;
export const STAR = 5;
export interface Card { id: number; tier: 1 | 2 | 3; gem: number; points: number; cost: number[] }
export interface Patron { id: number; name: string; points: number; need: number[] }

/**
 * Gem Guild's own card list, built from a fixed recipe (not copied from any printed game): every tier has the same
 * number of cards per gem, costs never use the card's own gem much, and points climb with total cost.
 */
const RECIPES: Record<1 | 2 | 3, { per: number; shapes: number[][]; points: number[] }> = {
  1: { per: 8, shapes: [[1, 1, 1], [2, 1], [3], [1, 1, 1, 1], [2, 2], [2, 1, 1], [4], [1, 2, 1, 1]], points: [0, 0, 0, 0, 0, 0, 1, 0] },
  2: { per: 6, shapes: [[3, 2, 2], [5], [4, 2, 1], [3, 3], [6], [5, 3]], points: [1, 2, 2, 1, 3, 2] },
  3: { per: 4, shapes: [[7], [3, 3, 3, 5], [6, 3, 3], [7, 3]], points: [4, 3, 4, 5] },
};

export const CARDS: Card[] = (() => {
  const out: Card[] = [];
  for (const tier of [1, 2, 3] as const) {
    const R = RECIPES[tier];
    for (let gem = 0; gem < 5; gem++) for (let k = 0; k < R.per; k++) {
      const cost = [0, 0, 0, 0, 0];
      // The biggest part of the cost goes to the gem after this one, then around the wheel, skipping this gem.
      const shape = R.shapes[k];
      shape.forEach((amt, i) => { cost[(gem + 1 + ((i + k) % 4)) % 5] += amt; });
      out.push({ id: out.length, tier, gem, points: R.points[k], cost });
    }
  }
  return out;
})();
export const card = (id: number) => CARDS[id];

const PATRON_NAMES = ['Lady Marrow', 'Captain Vell', 'Old Brannock', 'Sister Ilsa', 'Duke Orrin', 'Madame Quill', 'Master Tobin', 'The Twins', 'Widow Senna', 'Admiral Pike'];
export const PATRONS: Patron[] = PATRON_NAMES.map((name, i) => {
  const need = [0, 0, 0, 0, 0];
  if (i < 5) { need[i] = 4; need[(i + 2) % 5] = 4; } else { need[i % 5] = 3; need[(i + 1) % 5] = 3; need[(i + 3) % 5] = 3; }
  return { id: i, name, points: 3, need };
});

export function shuffledDecks(seed: number): number[][] {
  const r = rng(seed);
  return [1, 2, 3].map(t => shuffle(CARDS.filter(c => c.tier === t).map(c => c.id), r));
}
