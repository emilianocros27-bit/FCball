// El dinero del club. Todo se deduce de la temporada: no se guarda ningún saldo que se pueda desajustar.
import { D, P, teamPlayers } from './data.js';
import { rng, sum, clamp } from './util.js';
import { C, squadAt, squad, ledger, openRound, kickoff, myMatch, official, powerRank, reserved, limit } from './career.js';

// Aforo aproximado de cada estadio, en miles.
const SEATS = { BAR: 62, RMA: 83, ATM: 70, BET: 60, SEV: 43, RSO: 39, ATH: 53, VIL: 23, ALA: 20, RAC: 22, DEP: 32, OSA: 23, ESP: 40, RAY: 14, VAL: 49, CEL: 25, LEV: 26, GET: 16, ELC: 31, MCF: 30 };
export const KIND = { tv: 'Derechos de televisión', spon: 'Patrocinadores', gate: 'Entradas', shop: 'Tienda y bares', prize: 'Primas por resultados', sale: 'Ventas de jugadores', wage: 'Sueldos de la plantilla', ops: 'Cantera, estadio y viajes', buy: 'Fichajes' };
/** Sueldo bruto al año que cobra un jugador, estimado por su valor de mercado. */
export const wage = (p) => Math.round((0.5e6 + p.price * 0.2) / 1e4) * 1e4;
export const value = (list) => sum(list, (p) => p.price);
export const payroll = (list) => sum(list, wage);
export const baseBudget = (tid) => Math.round(clamp(value(teamPlayers(tid)) * 0.14, 5e6, 60e6) / 5e5) * 5e5;
const plans = new Map();
function plan(tid) {
  if (!plans.has(tid)) {
    const v = value(teamPlayers(tid)), tv = 30e6 + v * 0.2, spon = 4e6 + v * 0.12, gate = SEATS[D.T[tid].abbr] * 1e3 * 0.85 * 27, total = tv + spon + 19 * gate * 1.25;
    plans.set(tid, { tv: tv / 38, spon: spon / 38, ops: Math.max(total * 0.15, total * 0.98 - payroll(teamPlayers(tid))) / 38 });
  }
  return plans.get(tid);
}
const memo = new WeakMap();
/** Todos los movimientos de dinero, del más antiguo al más nuevo: {n, at, k, v, text}. */
export function movements(c = C(), now = Date.now()) {
  const L = ledger(c), o = openRound(c, now), key = `${c.club}:${o}:${openRound(c, now - limit())}:${Object.keys(c.results).length}`, hit = memo.get(L);
  if (hit?.key === key) return hit.v;
  const pl = plan(c.club), out = [], add = (n, at, k, v, text = '') => out.push({ n, at, k, v: Math.round(v / 1e3) * 1e3, text });
  for (let n = 1; n <= o; n++) {
    const ko = kickoff(n, c), m = myMatch(n, c), r = official(n, m, c, now), home = m.h === c.club, rival = D.T[home ? m.a : m.h];
    add(n, ko, 'tv', pl.tv); add(n, ko, 'spon', pl.spon); add(n, ko, 'wage', -payroll(squadAt(c.club, n, c)) / 38); add(n, ko, 'ops', -pl.ops);
    if (!r) continue;
    const at = c.results[n]?.at || ko + 1;
    if (home) { const big = powerRank(rival.id) <= 3, full = big ? 0.98 : 0.74 + rng(`${c.seed}:aforo:${n}:${c.club}`)() * 0.22, people = Math.round(SEATS[D.T[c.club].abbr] * 1e3 * full); add(n, at, 'gate', people * (big ? 38 : 27), `${people.toLocaleString('es-ES')} espectadores contra el ${rival.short}`); add(n, at, 'shop', people * 6.8, `Contra el ${rival.short}`); }
    const d = (r.s[0] - r.s[1]) * (home ? 1 : -1); if (d >= 0) add(n, at, 'prize', d > 0 ? 9e5 : 3.5e5, `${d > 0 ? 'Victoria' : 'Empate'} contra el ${rival.short}`);
  }
  for (const m of L.ok) { if (m.t === c.club) add(m.n, m.at, 'buy', -m.v, `${P(m.p).n}, del ${D.T[m.f].short}`); else if (m.f === c.club) add(m.n, m.at, 'sale', m.v, `${P(m.p).n}, al ${D.T[m.t].short}`); }
  out.sort((a, b) => a.at - b.at);
  memo.set(L, { key, v: out });
  return out;
}
/** Dinero en caja. */
export const cash = (c = C()) => baseBudget(c.club) + sum(movements(c), (x) => x.v);
/** Dinero libre para fichar: la caja menos lo comprometido en ofertas a otros entrenadores. */
export const free = (c = C()) => cash(c) - reserved(c);
export function summaryOf(c = C()) {
  const mv = movements(c), by = {}; for (const x of mv) by[x.k] = (by[x.k] || 0) + x.v;
  const inc = Object.entries(by).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), exp = Object.entries(by).filter((x) => x[1] < 0).sort((a, b) => a[1] - b[1]), list = squad(c.club, c);
  return { mv, inc, exp, tin: sum(inc, (x) => x[1]), tout: -sum(exp, (x) => x[1]), start: baseBudget(c.club), cash: cash(c), free: free(c), value: value(list), wages: payroll(list), list };
}
