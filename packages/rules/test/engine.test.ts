import { describe, expect, it } from 'vitest';
import { CARDS, OFFICIAL, PATRONS, apply, botAction, card, createGame, ladderFor, payFor, rng, viewFor, type BotLevel, type GameState, type Rules } from '../src/index.js';

const game = (rules: Partial<Rules> = {}, levels: BotLevel[] = [1, 1], seed = 4) =>
  createGame({ rules: { ...OFFICIAL, ...rules }, players: levels.map((l, i) => ({ id: `p${i}`, name: `P${i}`, bot: true, level: l })), seed });

function gemsTotal(s: GameState) { return s.bank.reduce((a, b) => a + b, 0) + s.players.reduce((a, p) => a + p.tokens.reduce((x, y) => x + y, 0), 0); }

function playOut(s: GameState, r = rng(1)) {
  const total = gemsTotal(s);
  for (let i = 0; i < 2000 && s.phase.k !== 'over'; i++) {
    const a = botAction(s, s.players[s.cur].level, s.cur, r)!;
    expect(apply(s, s.cur, a), JSON.stringify(a)).toEqual({ ok: true });
    expect(gemsTotal(s)).toBe(total);
    expect(s.players.every(p => p.tokens.reduce((x, y) => x + y, 0) <= 10 || s.phase.k === 'discard')).toBe(true);
  }
  expect(s.phase.k).toBe('over');
  return s;
}

describe('cards', () => {
  it('has 90 workshops (40/30/20), balanced by gem, and 10 patrons', () => {
    expect(CARDS).toHaveLength(90);
    for (const t of [1, 2, 3]) for (let g = 0; g < 5; g++) expect(CARDS.filter(c => c.tier === t && c.gem === g)).toHaveLength([8, 6, 4][t - 1]);
    expect(CARDS.every(c => c.cost[c.gem] === 0)).toBe(true);
    expect(PATRONS).toHaveLength(10);
  });
});

describe('rules', () => {
  it('ranks 15-point games by table size', () => {
    expect(ladderFor({ ...OFFICIAL, players: 2 })).toBe('duel');
    expect(ladderFor({ ...OFFICIAL, players: 3 })).toBe('table');
    expect(ladderFor({ target: 10, players: 3 })).toBeNull();
  });
  it('sets out 4 of each gem for 2 players, 4 cards a tier and 3 patrons', () => {
    const s = game();
    expect(s.bank).toEqual([4, 4, 4, 4, 4, 5]);
    expect(s.market.map(r => r.length)).toEqual([4, 4, 4]);
    expect(s.patrons).toHaveLength(3);
  });
  it('takes 3 different gems, or 2 of a kind only from a pile of 4', () => {
    const s = game();
    expect(apply(s, 0, { t: 'take', gems: [0, 1] }).ok).toBe(false);
    expect(apply(s, 0, { t: 'take', gems: [0, 1, 2] })).toEqual({ ok: true });
    expect(apply(s, 1, { t: 'take', gems: [0, 0] }).ok).toBe(false); // ruby pile has 3
    expect(apply(s, 1, { t: 'take', gems: [3, 3] })).toEqual({ ok: true });
    expect(s.players[1].tokens[3]).toBe(2);
  });
  it('reserving gives a gold star, and stars pay for missing gems', () => {
    const s = game();
    const id = s.market[0][0];
    expect(apply(s, 0, { t: 'reserve', card: id })).toEqual({ ok: true });
    expect(s.players[0].tokens[5]).toBe(1);
    expect(s.market[0]).not.toContain(id);
    expect(s.market[0]).toHaveLength(4);
    const p = s.players[0];
    p.tokens = [...card(id).cost.map(n => n), 1];
    const k = card(id).cost.findIndex(n => n > 0);
    p.tokens[k]--;
    expect(payFor(p, id)).toMatchObject({ stars: 1 });
  });
  it('a blind reservation stays hidden from the others', () => {
    const s = game();
    apply(s, 0, { t: 'reserve', tier: 3 });
    const mine = viewFor(s, 0).players[0].reserved[0], theirs = viewFor(s, 1).players[0].reserved[0];
    expect(mine).toBeGreaterThanOrEqual(0);
    expect(theirs).toBe(-3);
  });
  it('workshops discount, patrons visit, and more than 10 gems must be put back', () => {
    const s = game();
    const p = s.players[0];
    const pid = s.patrons[0];
    // Give enough workshops to meet the first patron.
    PATRONS[pid].need.forEach((n, g) => { for (let k = 0; k < n; k++) p.owned.push(CARDS.find(c => c.gem === g && c.tier === 1 && !p.owned.includes(c.id))!.id); });
    p.tokens = [3, 3, 3, 0, 0, 0];
    apply(s, 0, { t: 'take', gems: [0, 1, 2] });
    expect(s.phase).toEqual({ k: 'discard', n: 2 });
    expect(apply(s, 0, { t: 'discard', gems: [0, 0] })).toEqual({ ok: true });
    expect(p.patrons).toContain(pid);
    expect(p.points).toBe(3);
  });
  it('bots finish games at every level and table size', { timeout: 60000 }, () => {
    for (const lv of [[0, 1], [2, 3], [0, 1, 2, 3], [3, 3, 3], [1, 1, 1, 1]] as BotLevel[][]) playOut(game({}, lv, 40 + lv.length), rng(lv.length));
    playOut(game({ target: 21 }, [2, 3], 3));
  });
  it('stronger bots win more', { timeout: 60000 }, () => {
    let hard = 0;
    for (let i = 0; i < 12; i++) { const s = playOut(game({}, i % 2 ? [3, 0] : [0, 3], 200 + i), rng(i)); if (s.players[s.final!.find(f => f.place === 1)!.seat].level === 3) hard++; }
    expect(hard).toBeGreaterThanOrEqual(11);
  });
});
