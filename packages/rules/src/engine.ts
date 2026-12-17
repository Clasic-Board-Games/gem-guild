import { OK, fail, newSeed, placesBy, rng, shuffle, type BotLevel, type FinalSeat, type LogLine, type PlayerInfo, type Result } from './kit.js';
import { CARDS, GEMS, PATRONS, STAR, card, shuffledDecks } from './cards.js';
import { gemsFor, type LadderId, type Rules } from './modes.js';

export type Phase = { k: 'turn' } | { k: 'discard'; n: number } | { k: 'over'; reason: string };

export type Action =
  | { t: 'take'; gems: number[] }
  | { t: 'reserve'; card?: number; tier?: 1 | 2 | 3 }
  | { t: 'buy'; card: number }
  | { t: 'discard'; gems: number[] };

export interface Seat extends PlayerInfo { tokens: number[]; owned: number[]; reserved: number[]; patrons: number[]; points: number }
export interface Stats { bought: number; reserved: number; gemsTaken: number; patrons: number; starsUsed: number }

export interface GameState {
  rules: Rules;
  ladder: LadderId | null;
  players: Seat[];
  bank: number[];
  decks: number[][];
  market: number[][];
  patrons: number[];
  /** Cards reserved blind from a deck: only their owner sees them. */
  blind: number[];
  cur: number;
  phase: Phase;
  round: number;
  /** Someone reached the target: the game ends when play gets back to seat 0. */
  lastRound: boolean;
  turns: number;
  last: { seat: number; kind: 'take' | 'reserve' | 'buy'; card?: number; gems?: number[]; patron?: number; n: number } | null;
  stats: Stats[];
  log: LogLine[];
  final: FinalSeat[] | null;
  seed: number;
  startedAt: number;
  endedAt: number | null;
}

export interface NewGame { rules: Rules; ladder?: LadderId | null; players: { id: string; name: string; bot: boolean; level: BotLevel }[]; seed?: number }
export const MAX_TURNS = 500;

export function createGame(o: NewGame, now = Date.now()): GameState {
  const seed = o.seed ?? newSeed();
  const n = o.players.length, g = gemsFor(n);
  const decks = shuffledDecks(seed);
  const s: GameState = {
    rules: o.rules, ladder: o.ladder ?? null,
    players: o.players.map(p => ({ ...p, tokens: [0, 0, 0, 0, 0, 0], owned: [], reserved: [], patrons: [], points: 0 })),
    bank: [g, g, g, g, g, 5], decks, market: decks.map(d => d.splice(0, 4)),
    patrons: shuffle(PATRONS.map(p => p.id), rng(seed + 1)).slice(0, n + 1), blind: [],
    cur: 0, phase: { k: 'turn' }, round: 1, lastRound: false, turns: 0, last: null,
    stats: o.players.map(() => ({ bought: 0, reserved: 0, gemsTaken: 0, patrons: 0, starsUsed: 0 })),
    log: [], final: null, seed, startedAt: now, endedAt: null,
  };
  say(s, -1, `The guild opens. ${s.players[0].name} goes first.`, now);
  return s;
}

function say(s: GameState, seat: number, text: string, at = Date.now()) {
  s.log.push({ at: Math.max(at, (s.log[s.log.length - 1]?.at ?? 0) + 1), seat, text });
  if (s.log.length > 200) s.log.shift();
}

export const bonuses = (p: Seat) => { const b = [0, 0, 0, 0, 0]; for (const id of p.owned) b[card(id).gem]++; return b; };
export const tokenCount = (p: Seat) => p.tokens.reduce((a, b) => a + b, 0);

/** What buying this card costs this player, gem by gem, and how many stars cover the gap. null if they can't. */
export function payFor(p: Seat, id: number): { gems: number[]; stars: number } | null {
  const b = bonuses(p), c = card(id).cost;
  const gems = [0, 0, 0, 0, 0];
  let stars = 0;
  for (let i = 0; i < 5; i++) {
    const need = Math.max(0, c[i] - b[i]);
    gems[i] = Math.min(need, p.tokens[i]);
    stars += need - gems[i];
  }
  return stars <= p.tokens[STAR] ? { gems, stars } : null;
}

export function canAct(s: GameState, seat: number) { return (s.phase.k === 'turn' || s.phase.k === 'discard') && s.cur === seat; }
const inMarket = (s: GameState, id: number) => s.market.some(row => row.includes(id));

export function apply(s: GameState, seat: number, a: Action, now = Date.now()): Result {
  if (!a || typeof a !== 'object') return fail('Bad move');
  if (s.phase.k === 'over') return fail('The game is over');
  if (s.cur !== seat) return fail('It is not your turn');
  const p = s.players[seat];
  if (s.phase.k === 'discard') {
    if (a.t !== 'discard') return fail(`Put back ${s.phase.n} gem${s.phase.n === 1 ? '' : 's'} first`);
    const g = (a.gems ?? []).map(Number);
    if (g.length !== s.phase.n || g.some(x => !(x >= 0 && x <= 5))) return fail(`Put back exactly ${s.phase.n}`);
    const t = p.tokens.slice();
    for (const x of g) { if (t[x] <= 0) return fail('You don\'t have that gem'); t[x]--; }
    p.tokens = t; g.forEach(x => s.bank[x]++);
    say(s, seat, `${p.name} put back ${g.length} gem${g.length === 1 ? '' : 's'}.`, now);
    return endTurn(s, now);
  }
  switch (a.t) {
    case 'take': {
      const g = (a.gems ?? []).map(Number);
      if (!g.length || g.some(x => !(x >= 0 && x <= 4) || !Number.isInteger(x))) return fail('Pick ruby, sapphire, emerald, topaz or onyx gems');
      if (g.length === 2 && g[0] === g[1]) {
        if (s.bank[g[0]] < 4) return fail('You can take two of a gem only from a pile of 4 or more');
      } else {
        if (g.length > 3 || new Set(g).size !== g.length) return fail('Take up to 3 different gems, or 2 of the same');
        if (g.some(x => s.bank[x] <= 0)) return fail('That pile is empty');
        const avail = [0, 1, 2, 3, 4].filter(x => s.bank[x] > 0).length;
        if (g.length < Math.min(3, avail)) return fail(`Take ${Math.min(3, avail)} different gems`);
      }
      g.forEach(x => { s.bank[x]--; p.tokens[x]++; });
      s.stats[seat].gemsTaken += g.length;
      s.last = { seat, kind: 'take', gems: g, n: ++s.turns };
      say(s, seat, `${p.name} took ${g.map(x => GEMS[x]).join(', ')}.`, now);
      return afterMain(s, seat, now);
    }
    case 'reserve': {
      if (p.reserved.length >= 3) return fail('You can hold at most 3 reserved cards');
      let id: number;
      if (a.card !== undefined) {
        id = Number(a.card);
        if (!inMarket(s, id)) return fail('That card is not in the market');
        replace(s, id);
      } else {
        const tier = Number(a.tier);
        const d = s.decks[tier - 1];
        if (!d?.length) return fail('That deck is empty');
        id = d.shift()!;
        s.blind.push(id);
      }
      p.reserved.push(id);
      if (s.bank[STAR] > 0) { s.bank[STAR]--; p.tokens[STAR]++; }
      s.stats[seat].reserved++;
      s.last = { seat, kind: 'reserve', card: s.blind.includes(id) ? undefined : id, n: ++s.turns };
      say(s, seat, `${p.name} reserved a ${s.blind.includes(id) ? `tier ${card(id).tier} card from the deck` : 'card'}${p.tokens[STAR] ? ' and took a gold star' : ''}.`, now);
      return afterMain(s, seat, now);
    }
    case 'buy': {
      const id = Number(a.card);
      const fromRes = p.reserved.includes(id);
      if (!fromRes && !inMarket(s, id)) return fail('You can buy a card from the market or your reserved cards');
      const pay = payFor(p, id);
      if (!pay) return fail('You can\'t afford that card yet');
      pay.gems.forEach((n, i) => { p.tokens[i] -= n; s.bank[i] += n; });
      p.tokens[STAR] -= pay.stars; s.bank[STAR] += pay.stars;
      s.stats[seat].starsUsed += pay.stars;
      if (fromRes) { p.reserved.splice(p.reserved.indexOf(id), 1); s.blind = s.blind.filter(x => x !== id); } else replace(s, id);
      p.owned.push(id);
      p.points += card(id).points;
      s.stats[seat].bought++;
      s.last = { seat, kind: 'buy', card: id, n: ++s.turns };
      say(s, seat, `${p.name} bought a ${GEMS[card(id).gem]} workshop${card(id).points ? ` (+${card(id).points})` : ''}.`, now);
      return afterMain(s, seat, now);
    }
  }
  return fail('Unknown move');
}

/** Take a bought or reserved card out of the market and deal the next one into its place. */
function replace(s: GameState, id: number) {
  const tier = card(id).tier - 1, row = s.market[tier], i = row.indexOf(id);
  const next = s.decks[tier].shift();
  if (next === undefined) row.splice(i, 1); else row[i] = next;
}

function afterMain(s: GameState, seat: number, now: number): Result {
  const p = s.players[seat], over = tokenCount(p) - 10;
  if (over > 0) { s.phase = { k: 'discard', n: over }; return OK; }
  return endTurn(s, now);
}

function endTurn(s: GameState, now: number): Result {
  const seat = s.cur, p = s.players[seat];
  // A patron visits if your workshops match. If several could, the first one comes.
  const b = bonuses(p);
  const pi = s.patrons.findIndex(id => PATRONS[id].need.every((n, i) => b[i] >= n));
  if (pi >= 0) {
    const id = s.patrons.splice(pi, 1)[0];
    p.patrons.push(id); p.points += PATRONS[id].points; s.stats[seat].patrons++;
    if (s.last) s.last.patron = id;
    say(s, seat, `${PATRONS[id].name} visits ${p.name}! +${PATRONS[id].points}`, now);
  }
  if (p.points >= s.rules.target && !s.lastRound) { s.lastRound = true; say(s, seat, `${p.name} reached ${s.rules.target} points. This is the last round.`, now); }
  s.phase = { k: 'turn' };
  s.cur = (seat + 1) % s.players.length;
  if (s.cur === 0) s.round++;
  if ((s.lastRound && s.cur === 0) || s.turns >= MAX_TURNS) return finish(s, now);
  return OK;
}

function finish(s: GameState, now: number): Result {
  // Most points; on a tie, fewer cards bought.
  const score = s.players.map(p => p.points * 100 - p.owned.length);
  const pl = placesBy(score);
  s.final = pl.map(f => ({ ...f, total: s.players[f.seat].points }));
  const w = s.players[pl[0].seat];
  s.phase = { k: 'over', reason: `${w.name} won with ${w.points} points` };
  s.endedAt = now;
  say(s, -1, `${w.name} won with ${w.points} points.`, now);
  return OK;
}

export function seatStats(s: GameState, seat: number): Record<string, number> {
  const st = s.stats[seat], p = s.players[seat];
  return { points: p.points, cardsBought: st.bought, reserved: st.reserved, gemsTaken: st.gemsTaken, patrons: st.patrons, starsUsed: st.starsUsed };
}
void CARDS;
