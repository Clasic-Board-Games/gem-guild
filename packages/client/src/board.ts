import { GEMS, PATRONS, STAR, card } from '@gemguild/rules';
import type { Ctx } from './table.js';
import { $, ask, esc } from './ui.js';

export const AV_GAME = 'gemguild';

interface Hooks { get(): Ctx | null; act(a: object): void; render(): void; burst(text: string, delay?: number): void }
let H: Hooks;
let pick: number[] = [];
let lastN = 0;
let shown = '';
export function reset() { pick = []; lastN = 0; shown = ''; }

const GC = ['#e11d48', '#2563eb', '#059669', '#f59e0b', '#334155', '#facc15'];
const LETTER = ['R', 'S', 'E', 'T', 'O', '★'];
const NAME = [...GEMS, 'gold star'];

function gem(g: number, size: number, c: Ctx | null, n?: number | string) {
  const col = GC[g];
  const body = g === STAR
    ? `<path d="M12 2l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17l-6 3.4 1.3-6.7-5-4.7 6.8-.8z" fill="${col}" stroke="#a16207" stroke-width="1.2"/>`
    : `<path d="M12 2l8 6-3 12H7L4 8z" fill="${col}"/><path d="M12 2l3 6H9zM4 8h16M9 8l3 12 3-12" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1"/>`;
  return `<span class="gm" style="--s:${size}px"><svg viewBox="0 0 24 24">${body}</svg>${c?.help ? `<i>${LETTER[g]}</i>` : ''}${n !== undefined ? `<b>${n}</b>` : ''}</span>`;
}

function cardHtml(id: number, c: Ctx, cls = '', can = false) {
  if (id < 0) return `<div class="cd back t${-id}"><span>${'I'.repeat(-id)}</span></div>`;
  const k = card(id);
  return `<button class="cd t${k.tier}${cls}${can ? ' can' : ''}" data-card="${id}" style="--gc:${GC[k.gem]}" aria-label="Tier ${k.tier} ${GEMS[k.gem]} workshop, ${k.points} points">
    <span class="top"><b>${k.points || ''}</b>${gem(k.gem, 22, c)}</span>
    <span class="art"></span>
    <span class="cost">${k.cost.map((n, g) => (n ? `<span class="pip" style="--gc:${GC[g]}">${n}${c.help ? `<i>${LETTER[g]}</i>` : ''}</span>` : '')).join('')}</span></button>`;
}

function patronHtml(id: number, c: Ctx, small = false) {
  const p = PATRONS[id];
  return `<div class="pt${small ? ' sm' : ''}" title="${esc(p.name)}"><b>${p.points}</b><span class="nm">${esc(p.name)}</span><span class="need">${p.need.map((n, g) => (n ? `<span class="pip sq" style="--gc:${GC[g]}">${n}${c.help ? `<i>${LETTER[g]}</i>` : ''}</span>` : '')).join('')}</span></div>`;
}

function seatPanel(c: Ctx, i: number) {
  const p = c.v.players[i], me = i === c.me, on = c.v.cur === i && c.v.phase.k !== 'over';
  const can = new Set(me ? c.v.you?.affordable ?? [] : []);
  return `<div class="ps${on ? ' on' : ''}${me ? ' me' : ''}" style="--pc:${c.cols[i]}">
    <div class="pshead"><b>${esc(c.nameOf(i))}</b><span class="pts">${p.score}</span></div>
    <div class="pgems">${[0, 1, 2, 3, 4, 5].map(g => `<span class="pg${p.tokens[g] || (g < 5 && p.bonus[g]) ? '' : ' none'}">${gem(g, 18, c, p.tokens[g])}${g < 5 ? `<span class="bn" style="--gc:${GC[g]}">${p.bonus[g]}</span>` : ''}</span>`).join('')}</div>
    ${p.reserved.length ? `<div class="pres">${p.reserved.map(id => cardHtml(id, c, ' mini', can.has(id))).join('')}</div>` : ''}
    ${p.patrons.length ? `<div class="ppat">${p.patrons.map(id => patronHtml(id, c, true)).join('')}</div>` : ''}</div>`;
}

export function renderBoard(c: Ctx) {
  const { v } = c;
  const host = $('#board');
  const box = host.getBoundingClientRect();
  const wide = box.width > 760;
  const cw = Math.floor(Math.max(54, Math.min(112, (wide ? box.width * 0.6 : box.width - 30) / 5.4, (box.height - (wide ? 120 : 330)) / 4.6)));
  const turn = c.myTurn && v.phase.k === 'turn';
  if (!turn) pick = [];
  const can = new Set(v.you?.affordable ?? []);
  const fresh = v.last && v.last.n !== lastN ? v.last : null;
  const rows = [2, 1, 0].map(t => `<div class="mrow"><button class="cd back t${t + 1} deck" data-deck="${t + 1}" ${turn && v.deckLeft[t] ? '' : 'disabled'} aria-label="Tier ${t + 1} deck, ${v.deckLeft[t]} left"><span>${'I'.repeat(t + 1)}</span><small>${v.deckLeft[t]}</small></button>${v.market[t].map(id => cardHtml(id, c, fresh?.kind !== 'buy' && false ? '' : '', turn && can.has(id))).join('')}</div>`).join('');
  const bank = [0, 1, 2, 3, 4, 5].map(g => {
    const n = v.bank[g] - pick.filter(x => x === g).length;
    const sel = pick.filter(x => x === g).length;
    return `<button class="bk${sel ? ' sel' : ''}" data-gem="${g}" ${turn && g < 5 && v.bank[g] > 0 ? '' : 'disabled'} aria-label="${NAME[g]}, ${v.bank[g]} left">${gem(g, cw * 0.42, c)}<b>${n}</b>${sel ? `<i class="pk">+${sel}</i>` : ''}</button>`;
  }).join('');
  const order = c.me === null ? v.players.map((_, i) => i) : [...v.players.map((_, i) => i).filter(i => i !== c.me), c.me];
  host.innerHTML = `<div class="gg ${wide ? 'wide' : 'tall'}" style="--cw:${cw}px">
    <div class="left"><div class="patrons">${v.patrons.map(id => patronHtml(id, c)).join('')}</div><div class="market">${rows}</div></div>
    <div class="right"><div class="bank">${bank}</div><div class="seats">${order.map(i => seatPanel(c, i)).join('')}</div></div></div>`;
  if (fresh) { lastN = fresh.n; if (fresh.patron !== undefined) H.burst(`${PATRONS[fresh.patron].name.toUpperCase()} VISITS!`); }
  const acts: string[] = [];
  if (turn) {
    const ok = validPick(c);
    acts.push(`<span class="hint">${pick.length ? pick.map(g => NAME[g]).join(', ') : 'Tap gems to take, or tap a card'}</span>`);
    if (pick.length) acts.push('<button data-a="clear">Clear</button>');
    acts.push(`<button data-a="take" class="${ok ? 'go' : ''}" ${ok ? '' : 'disabled'}>Take gems</button>`);
  }
  $('#acts').innerHTML = acts.join('');
  // Put gems back when holding more than 10.
  const pop = $('#pop');
  let html = '';
  if (v.phase.k === 'discard' && c.myTurn) {
    const me = v.players[c.me!];
    html = `<div class="box"><b class="t">Too many gems</b><p>You can hold 10. Tap ${v.phase.n} to put back.</p><div class="disc">${[0, 1, 2, 3, 4, 5].filter(g => me.tokens[g]).map(g => `<button data-back="${g}">${gem(g, 34, c, me.tokens[g] - discard.filter(x => x === g).length)}</button>`).join('')}</div>
      <p class="note">Putting back: ${discard.map(g => NAME[g]).join(', ') || 'nothing yet'}</p><div class="row2"><button data-dclear="1">Start over</button><button class="pri" data-dgo="1" ${discard.length === v.phase.n ? '' : 'disabled'}>Put back</button></div></div>`;
  } else discard = [];
  if (pop.dataset.html !== html) { pop.innerHTML = html; pop.dataset.html = html; }
  pop.hidden = !html;
  if (v.phase.k === 'over' && shown !== 'over') { shown = 'over'; H.burst(v.final?.find(f => f.place === 1)?.seat === c.me ? 'GUILD MASTER!' : 'GOOD GAME'); }
}
let discard: number[] = [];

function validPick(c: Ctx) {
  const v = c.v;
  if (!pick.length) return false;
  if (pick.length === 2 && pick[0] === pick[1]) return v.bank[pick[0]] >= 4;
  const avail = [0, 1, 2, 3, 4].filter(g => v.bank[g] > 0).length;
  return new Set(pick).size === pick.length && pick.length === Math.min(3, avail);
}

export function turnText(c: Ctx) {
  const { v, me } = c;
  if (me === null || v.cur !== me) return `${v.players[v.cur].name.toUpperCase()}'S TURN${v.lastRound ? ' · LAST ROUND' : ''}`;
  if (v.phase.k === 'discard') return 'PUT GEMS BACK';
  return `YOUR TURN${v.lastRound ? ' · LAST ROUND' : ''}`;
}

export function seatNote(c: Ctx, i: number) {
  const p = c.v.players[i];
  return `${p.score} pts · ${p.owned.length} cards`;
}

export function scoreHtml(c: Ctx) {
  const { v } = c;
  return `<span>${v.ladder ? `Ranked · ${v.ladder === 'duel' ? 'Duel' : 'Table'}` : 'Casual'}</span><b>First to ${v.rules.target}</b><span>Round ${v.round}</span>`;
}

export function resultCols(c: Ctx) {
  return { head: ['Points', 'Cards', 'Patrons'], cells: (seat: number) => { const p = c.v.players[seat]; return [String(p.score), String(p.owned.length), String(p.patrons.length)]; } };
}

export function initBoard(h: Hooks) {
  H = h;
  const host = $('#board');
  host.addEventListener('click', async e => {
    const t = e.target as HTMLElement;
    const c = H.get();
    if (!c?.myTurn || c.v.phase.k !== 'turn') return;
    const g = t.closest<HTMLElement>('[data-gem]');
    if (g) {
      const n = +g.dataset.gem!;
      const have = pick.filter(x => x === n).length;
      if (have) pick.splice(pick.indexOf(n), 1);
      else if (pick.length === 1 && pick[0] !== n || pick.length === 0 || (pick.length === 2 && pick[0] !== pick[1])) pick.push(n);
      // Tapping the same gem twice asks for two of it.
      if (have === 1 && pick.length === 0 && c.v.bank[n] >= 4) pick = [n, n];
      pick = pick.slice(0, 3);
      H.render();
      return;
    }
    const d = t.closest<HTMLElement>('[data-deck]');
    if (d) {
      const tier = +d.dataset.deck!;
      if ((await ask(`Reserve from the tier ${tier} deck?`, `<p>You take the top card without showing it to the others${c.v.bank[STAR] ? ', and a gold star' : ''}. You can buy it later.</p><div class="row"><button class="pri" data-v="go">Reserve it</button><button data-v="x">Cancel</button></div>`)) === 'go') H.act({ t: 'reserve', tier });
      return;
    }
    const cd = t.closest<HTMLElement>('[data-card]');
    if (cd) {
      const id = +cd.dataset.card!, k = card(id);
      const mine = c.v.players[c.me!].reserved.includes(id);
      const canBuy = c.v.you?.affordable.includes(id);
      const canRes = !mine && c.v.players[c.me!].reserved.length < 3;
      const r = await ask(`${GEMS[k.gem][0].toUpperCase() + GEMS[k.gem].slice(1)} workshop`, `<div class="ggpop">${cardHtml(id, c)}<div><p>${k.points ? `${k.points} point${k.points > 1 ? 's' : ''}. ` : ''}Every card like this makes ${GEMS[k.gem]} one cheaper, for good.</p><p class="note">${canBuy ? 'You can afford it.' : 'You can\'t afford it yet.'}</p></div></div><div class="row">${canBuy ? '<button class="pri" data-v="buy">Buy it</button>' : ''}${canRes ? `<button data-v="res">Reserve${c.v.bank[STAR] ? ' (+ gold star)' : ''}</button>` : ''}<button data-v="x">Close</button></div>`);
      if (r === 'buy') H.act({ t: 'buy', card: id }); else if (r === 'res') H.act({ t: 'reserve', card: id });
    }
  });
  $('#acts').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'clear') { pick = []; H.render(); }
    else if (b.dataset.a === 'take') { H.act({ t: 'take', gems: pick }); pick = []; }
  });
  $('#pop').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const c = H.get();
    if (!c || c.v.phase.k !== 'discard') return;
    const b = t.closest<HTMLElement>('[data-back]');
    const me = c.v.players[c.me!];
    if (b) { const g = +b.dataset.back!; if (discard.length < c.v.phase.n && me.tokens[g] - discard.filter(x => x === g).length > 0) discard.push(g); H.render(); }
    else if (t.closest('[data-dclear]')) { discard = []; H.render(); }
    else if (t.closest('[data-dgo]')) { H.act({ t: 'discard', gems: discard }); discard = []; }
  });
}
