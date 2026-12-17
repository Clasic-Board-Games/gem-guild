import { card } from './cards.js';
import type { FinalSeat, LogLine } from './kit.js';
import { bonuses, canAct, payFor, type GameState, type Phase } from './engine.js';
import type { LadderId, Rules } from './modes.js';

export interface SeatView {
  id: string; name: string; bot: boolean; level: number; score: number;
  tokens: number[]; bonus: number[]; owned: number[]; patrons: number[];
  /** Reserved cards; -tier for a card reserved blind from a deck, which only its owner sees. */
  reserved: number[];
}
export interface YourView { seat: number; canAct: boolean; affordable: number[] }

export interface GameView {
  rules: Rules;
  ladder: LadderId | null;
  players: SeatView[];
  you: YourView | null;
  bank: number[];
  market: number[][];
  deckLeft: number[];
  patrons: number[];
  cur: number;
  phase: Phase;
  round: number;
  lastRound: boolean;
  last: GameState['last'];
  log: LogLine[];
  final: FinalSeat[] | null;
}

export function viewFor(s: GameState, seat: number | null): GameView {
  const over = s.phase.k === 'over';
  return {
    rules: s.rules, ladder: s.ladder,
    players: s.players.map((p, i) => ({
      id: p.id, name: p.name, bot: p.bot, level: p.level, score: p.points,
      tokens: p.tokens.slice(), bonus: bonuses(p), owned: p.owned.slice(), patrons: p.patrons.slice(),
      reserved: p.reserved.map(id => (i === seat || over || !s.blind.includes(id) ? id : -cardTier(id))),
    })),
    you: seat === null ? null : {
      seat, canAct: canAct(s, seat),
      affordable: s.cur === seat && s.phase.k === 'turn' ? [...s.market.flat(), ...s.players[seat].reserved].filter(id => payFor(s.players[seat], id)) : [],
    },
    bank: s.bank.slice(), market: s.market.map(r => r.slice()), deckLeft: s.decks.map(d => d.length), patrons: s.patrons.slice(),
    cur: s.cur, phase: s.phase, round: s.round, lastRound: s.lastRound, last: s.last, log: s.log.slice(-60), final: s.final,
  };
}

const cardTier = (id: number) => card(id).tier;
