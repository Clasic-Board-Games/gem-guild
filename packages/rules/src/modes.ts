import { clamp, cleanName, type BotLevel, type LadderInfo, type RuleField, type RuleSet } from './kit.js';

export const GAME_TITLE = 'Gem Guild';

/** Table rules. Official: first to 15 points (finish the round). Only that can be ranked. */
export interface Rules { target: 10 | 15 | 21 }
export interface TableSettings extends Rules { name: string; players: number; ranked: boolean }

export const OFFICIAL: Rules = { target: 15 };
export const CASUAL_DEFAULT: Rules = { target: 10 };
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export type LadderId = 'duel' | 'table';
export const LADDERS: Record<LadderId, LadderInfo> = {
  duel: { label: 'Duel', desc: 'One on one', blurb: 'Head to head for the patrons.', color: '#9f1239', min: 2, max: 2, quick: 2 },
  table: { label: 'Table', desc: '3 or 4 players', blurb: 'A full guild hall.', color: '#0e7490', min: 3, max: 4, quick: 4 },
};
export const PRESETS: Record<LadderId, { label: string; desc: string; players: number; rules: Rules }> = {
  duel: { label: 'Duel', desc: 'One on one', players: 2, rules: OFFICIAL },
  table: { label: 'Table', desc: '3 or 4 players', players: 4, rules: OFFICIAL },
};
export const RULE_SETS: RuleSet<Rules>[] = [
  { id: 'official', label: 'Official', blurb: 'First to 15 points, then finish the round. Can be ranked.', color: '#9f1239', rules: OFFICIAL },
  { id: 'quick', label: 'Quick game', blurb: 'First to 10 points. About half as long.', color: '#0e7490', rules: CASUAL_DEFAULT },
  { id: 'long', label: 'Long game', blurb: 'First to 21 points, for big engines.', color: '#7c3aed', rules: { target: 21 } },
];
export const RULE_FIELDS: RuleField[] = [{ k: 'target', label: 'Points to win', opts: [[15, '15 points (official)'], [10, '10 points (quick)'], [21, '21 points (long)']] }];

export const BOT_BLURB: Record<BotLevel, string> = {
  0: 'Easy: grabs gems, buys what it can',
  1: 'Normal: saves up for points',
  2: 'Hard: builds an engine, chases patrons',
  3: 'Expert: plans ahead and blocks you',
};

export function sanitizeRules(i: any): Rules { const t = Number(i?.target); return { target: t === 10 || t === 21 ? t : 15 }; }
export function sanitizeTable(input: any): TableSettings {
  return { ...sanitizeRules(input), name: cleanName(input?.name, 'My table'), players: clamp(input?.players, MIN_PLAYERS, MAX_PLAYERS, 4), ranked: input?.ranked !== false };
}
export const isOfficial = (r: Rules) => r.target === 15;
export function ladderFor(r: Rules & { players: number }): LadderId | null { return isOfficial(r) ? (r.players <= 2 ? 'duel' : 'table') : null; }

export const gemsFor = (players: number) => (players <= 2 ? 4 : players === 3 ? 5 : 7);

export function rulesSummary(r: Rules): string[] {
  return [
    'On your turn do one thing: take 3 different gems, take 2 of the same gem (only from a pile of 4 or more), reserve a card, or buy a card.',
    'Workshop cards give a lasting gem of their colour: every card you own makes that gem cheaper. Many also give points.',
    'Reserve a card from the market or the top of a deck to buy later (at most 3), and take a gold star. Stars pay for any gem.',
    'You may hold at most 10 gems. A patron visits you (3 points) once your workshops match what they want.',
    `First to ${r.target} points ends the game at the end of that round. Most points wins; on a tie, fewer cards bought wins.`,
  ];
}
