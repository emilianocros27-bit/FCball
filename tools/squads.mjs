// Cruce ESPN ↔ FutbolFantasy y selección de plantillas.
import { norm } from './lib.mjs';

export const LIMIT = 25;
export const MINIMUM = { POR: 2, DEF: 6, MED: 6, DEL: 3 };

const words = (...s) => new Set(s.flatMap((x) => norm(x).split(' ')).filter((x) => x.length > 1));

/** Parecido entre una ficha FF y un jugador de ESPN del mismo equipo. */
export function similarity(p, e) {
  const A = words(p.name, p.short, p.slug.replace(/-\d+$/, '').replace(/-/g, ' '));
  const B = words(e.n, e.full);
  let s = 0;
  for (const x of A) {
    if (B.has(x)) s += x.length >= 4 ? 2 : 1;
    else if (x.length >= 5 && [...B].some((y) => y.length >= 5 && x.slice(0, 5) === y.slice(0, 5))) s += 1;
  }
  if (norm(p.name) === norm(e.n) || norm(p.short) === norm(e.n)) s += 4;
  if (e.age && p.age) {
    const d = Math.abs(e.age - p.age);
    s += d === 0 ? 1.5 : d === 1 ? 0 : -0.75 * d;
  }
  return s;
}

/** Empareja listas del mismo equipo. `alias`: ff → id ESPN. Devuelve Map ff → id. */
export function matchTeam(ffPlayers, espnPlayers, alias = {}) {
  const res = new Map();
  const used = new Set();
  for (const p of ffPlayers) if (alias[p.ff]) { res.set(p.ff, String(alias[p.ff])); used.add(String(alias[p.ff])); }
  const all = [];
  for (const p of ffPlayers) for (const e of espnPlayers) {
    const s = similarity(p, e);
    if (s >= 2.5) all.push([s, p.ff, e.id]);
  }
  all.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
  for (const [, ff, id] of all) if (!res.has(ff) && !used.has(id)) { res.set(ff, id); used.add(id); }
  return res;
}

/** Elige como máximo LIMIT jugadores: primero los mínimos por puesto, luego los más relevantes. */
export function selectSquad(list, kept = new Set(), minutes = () => 0) {
  const rank = (p) => (kept.has(p.id) ? 1e5 : 0) + minutes(p.id) + Math.min(900, (p.val || 0) / 1e4) + (p.rk || 0) * 4 + (p.ph ? 40 : 0)
    + (p.num && p.num <= 25 ? 250 : 0) + (p.rep ? (p.rep - 68) * 60 : 0);
  const sorted = [...list].sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1));
  const pick = new Set();
  for (const pos of Object.keys(MINIMUM)) sorted.filter((p) => p.pos === pos).slice(0, MINIMUM[pos]).forEach((p) => pick.add(p));
  for (const p of sorted) if (pick.size < LIMIT) pick.add(p);
  return sorted.filter((p) => pick.has(p));
}
