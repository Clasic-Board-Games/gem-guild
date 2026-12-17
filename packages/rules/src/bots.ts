import type { BotLevel } from './kit.js';
import { PATRONS, STAR, card } from './cards.js';
import { bonuses, payFor, tokenCount, type Action, type GameState, type Seat } from './engine.js';

const market = (s: GameState) => s.market.flat();

/** Gems still missing for a card, after workshops and gems in hand (stars not counted). */
function missing(p: Seat, id: number) {
  const b = bonuses(p), c = card(id).cost;
  return c.map((n, i) => Math.max(0, n - b[i] - p.tokens[i]));
}
function turnsAway(p: Seat, id: number) {
  const m = missing(p, id).reduce((a, b) => a + b, 0) - p.tokens[STAR];
  return Math.max(0, Math.ceil(m / 3));
}

/** How much a card helps: its points, plus the workshop gem towards patrons still on the table. */
function worth(s: GameState, p: Seat, id: number, level: BotLevel) {
  const c = card(id), b = bonuses(p);
  let v = c.points * (level >= 2 ? 1.4 : 1);
  if (level >= 2) for (const pid of s.patrons) { const need = PATRONS[pid].need[c.gem]; if (b[c.gem] < need) v += 0.55; }
  const early = p.owned.length < 8 ? 0.5 : 0.15;
  v += early; // early on, any workshop makes later cards cheaper
  return v;
}

function pickGems(s: GameState, need: number[], extraOrder: number[]): number[] {
  const avail = [0, 1, 2, 3, 4].filter(i => s.bank[i] > 0);
  const want = avail.filter(i => need[i] > 0).sort((a, b) => need[b] - need[a]);
  if (want.length === 1 && need[want[0]] >= 2 && s.bank[want[0]] >= 4) return [want[0], want[0]];
  const out = want.slice(0, 3);
  for (const i of [...extraOrder, ...avail]) { if (out.length >= Math.min(3, avail.length)) break; if (avail.includes(i) && !out.includes(i)) out.push(i); }
  return out;
}

/** The bot's move for this seat, or null if it has nothing to do. */
export function botAction(s: GameState, level: BotLevel, seat = s.cur, rnd: () => number = Math.random): Action | null {
  if (s.cur !== seat) return null;
  const p = s.players[seat];
  if (s.phase.k === 'discard') {
    // Put back the gems it needs least (stars last).
    const opts = [...market(s), ...p.reserved];
    const need = [0, 0, 0, 0, 0, 0];
    for (const id of opts) card(id).cost.forEach((n, i) => { if (n > bonuses(p)[i]) need[i]++; });
    const order = [0, 1, 2, 3, 4].filter(i => p.tokens[i] > 0).sort((a, b) => need[a] - need[b]);
    const out: number[] = [], t = p.tokens.slice();
    while (out.length < s.phase.n) {
      const g = order.find(i => t[i] > 0) ?? STAR;
      out.push(g); t[g]--;
    }
    return { t: 'discard', gems: out };
  }
  if (s.phase.k !== 'turn') return null;
  const choices = [...market(s), ...p.reserved];
  const affordable = choices.filter(id => payFor(p, id));
  if (level === 0) {
    // Easy buys whatever it can afford about half the time, without thinking about what it gets.
    if (affordable.length && rnd() < 0.5) return { t: 'buy', card: affordable[Math.floor(rnd() * affordable.length)] };
    const avail = [0, 1, 2, 3, 4].filter(i => s.bank[i] > 0);
    if (!avail.length) return affordable.length ? { t: 'buy', card: affordable[0] } : { t: 'reserve', tier: 1 };
    const g = avail.sort(() => rnd() - 0.5).slice(0, 3);
    return { t: 'take', gems: g };
  }
  // Expert: block a card that would win the game, or a big one, for the next player.
  if (level === 3 && p.reserved.length < 3) {
    const nxt = s.players[(seat + 1) % s.players.length];
    const threat = market(s).filter(id => payFor(nxt, id) && (nxt.points + card(id).points >= s.rules.target || card(id).points >= 4) && !payFor(p, id));
    if (threat.length) return { t: 'reserve', card: threat[0] };
  }
  // Buy the best card it can afford, if it is worth a turn.
  const score = (id: number) => worth(s, p, id, level);
  if (affordable.length) {
    const best = affordable.sort((a, b) => score(b) - score(a))[0];
    if (card(best).points > 0 || p.owned.length < 10 || level === 1) return { t: 'buy', card: best };
  }
  // Otherwise aim at the best card per turn of saving, and take gems toward it.
  const ranked = choices.map(id => ({ id, v: score(id) / (1 + turnsAway(p, id)) })).sort((a, b) => b.v - a.v);
  const target = ranked[0]?.id;
  const totalBank = [0, 1, 2, 3, 4].reduce((a, i) => a + s.bank[i], 0);
  if (target !== undefined) {
    const need = missing(p, target);
    const second = ranked[1] ? missing(p, ranked[1].id) : [0, 0, 0, 0, 0];
    const extra = [0, 1, 2, 3, 4].sort((a, b) => second[b] - second[a]);
    const useful = need.some((n, i) => n > 0 && s.bank[i] > 0);
    // Hard and up reserve a strong card when gems can't help, or when holding lots of gems.
    if (level >= 2 && p.reserved.length < 3 && (!useful || tokenCount(p) >= 9) && !p.reserved.includes(target) && card(target).points >= 2 && market(s).includes(target)) return { t: 'reserve', card: target };
    if (totalBank > 0) {
      const g = pickGems(s, need, extra);
      if (g.length) return { t: 'take', gems: g };
    }
  }
  if (affordable.length) return { t: 'buy', card: affordable[0] };
  if (p.reserved.length < 3) {
    const tier = ([3, 2, 1] as const).find(t => s.market[t - 1].length || s.decks[t - 1].length);
    if (tier && s.market[tier - 1].length) return { t: 'reserve', card: s.market[tier - 1][0] };
    if (tier) return { t: 'reserve', tier };
  }
  const avail = [0, 1, 2, 3, 4].filter(i => s.bank[i] > 0);
  return { t: 'take', gems: avail.slice(0, 3) };
}
