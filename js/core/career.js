// La temporada inventada. Clubes, plantillas y calendario reales; los resultados los decide el juego.
// Hay una sola temporada para todo el mundo (data/temporada.json). Cada `step` ms arranca una jornada.
// Los partidos ajenos se juegan solos en directo (LIVE ms); los del club de una persona la esperan y se
// acumulan hasta que vence el plazo. Pasado el plazo los dirige el segundo entrenador.
import { state, save } from './store.js';
import { D, P, POS_PLURAL, teamPlayers } from './data.js';
import { money, rng, randomSeed, hash32, desc, sum, clamp } from './util.js';
import { quick } from './sim.js';
import { baseBudget, cash, free } from './finanzas.js';
import { arrange, bestFormation, FORMATIONS, slotPos } from './lineup.js';

export { baseBudget, cash };
export const LIVE = 9 * 6e4;
/** Tiempo para jugar un partido propio antes de que lo dirija el segundo entrenador. */
export const limit = () => (D.cfg?.horasParaJugar || 72) * 36e5;
export const C = () => state.careers[state.active] || null;
export const isShared = (c = C()) => !!c?.code;
export const roster = { list: [], me: null }; // participantes de la liga compartida activa (lo rellena net.js)

export function startCareer({ club, code = null, seed = randomSeed(), start = Date.now(), step = 6 * 36e5 }) {
  const key = code || 'solo';
  state.careers[key] = { key, code, club, seed, start, step, f: null, xi: [], ment: 'eq', results: {}, en: {}, inj: {}, ban: {}, yel: {}, mood: {}, moves: [], tries: {}, offers: [], nope: [], stories: [], read: 0, cat: Date.now() };
  state.active = key;
  autoXI(); save('career');
  return state.careers[key];
}

// --- Reloj y calendario -------------------------------------------------------
export const kickoff = (n, c = C()) => c.start + (n - 1) * c.step;
export const openRound = (c = C(), now = Date.now()) => clamp(Math.floor((now - c.start) / c.step) + 1, 0, 38);
const offset = (m, i, c) => (m.h === c.club || m.a === c.club ? 0 : (i % 4) * 4 * 6e4);
const human = (tid, c) => (tid === c.club ? 'me' : isShared(c) ? roster.list.find((x) => x.club === tid && x.pk !== roster.me) || null : null);
/** Jornadas cerradas antes de que esa persona entrase en la liga: las jugó la máquina. */
const before = (n, h, c) => isShared(c) && kickoff(n, c) + c.step < (h === 'me' ? c.cat : h.cat);
const humanAt = (n, tid, c) => { const h = human(tid, c); return h && !before(n, h, c) ? h : null; };
export const humanOf = (tid, c = C()) => { const h = human(tid, c); return h && h !== 'me' ? h : null; };

/** Estado de un partido ahora mismo: {state: pre|in|post|wait, hs, as, min, goals} */
export function matchNow(n, m, c = C(), now = Date.now()) {
  const i = D.R[n].matches.indexOf(m), ko = kickoff(n, c) + offset(m, i, c), h = humanAt(n, m.h, c), a = humanAt(n, m.a, c);
  if (now < ko) return { state: 'pre', ko };
  if (h || a) {
    const r = official(n, m, c, now);
    return r ? { state: 'post', ko, hs: r.s[0], as: r.s[1], goals: r.g } : { state: 'wait', ko, who: h || a };
  }
  const r = aiResult(n, m, c), min = Math.floor(((now - ko) / LIVE) * 94);
  if (min >= 94) return { state: 'post', ko, hs: r.s[0], as: r.s[1], goals: r.g };
  const g = r.g.filter((x) => x[0] <= min);
  return { state: 'in', ko, min: Math.min(90, min), hs: g.filter((x) => !x[1]).length, as: g.filter((x) => x[1]).length, goals: g };
}
const humanResult = (n, h, c) => (h === 'me' ? c.results[n] : h?.results?.[n]) || null;
/** Resultado jugado por una persona: el del club de casa y, si no lo jugó, el del visitante. */
const played = (n, m, c) => humanResult(n, humanAt(n, m.h, c), c) || humanResult(n, humanAt(n, m.a, c), c);
/** Resultado que vale en un partido con personas. Si se pasa el plazo, el del segundo entrenador. */
export const official = (n, m, c = C(), now = Date.now()) => played(n, m, c) || (now > kickoff(n, c) + (humanAt(n, m.h, c) || humanAt(n, m.a, c) ? limit() : 0) ? aiResult(n, m, c) : null);
/** Guarda en mi partida los duelos que jugó antes el rival, para que no se pierdan si se va de la liga. */
export function adopt(c = C()) {
  if (!isShared(c)) return;
  let k = 0;
  for (let n = 1; n <= openRound(c); n++) { if (c.results[n]) continue; const m = myMatch(n, c), r = played(n, m, c); if (r) { c.results[n] = { s: r.s, g: r.g, home: m.h === c.club, note: [], mvp: null, pen: 0, from: 1, at: Date.now() }; k++; } }
  if (k) save('adopt');
}
const cache = new Map();
/** Partido entre clubes de la máquina: sale igual en todos los dispositivos con la misma semilla. */
export function aiResult(n, m, c = C()) {
  const k = `${c.seed}:${n}:${m.h}:${m.a}`, mv = ledger(c).ok.filter((x) => x.n < n && [x.f, x.t].some((t) => t === m.h || t === m.a)), key = k + mv.map((x) => `,${x.p}>${x.t}`).join('');
  if (!cache.has(key)) { const r = quick({ name: '', xi: aiXI(m.h, `${k}h`, squadAt(m.h, n, c)) }, { name: '', xi: aiXI(m.a, `${k}a`, squadAt(m.a, n, c)) }, k); cache.set(key, pack(r)); }
  return cache.get(key);
}
export const pack = (m) => ({ s: [...m.score], g: m.goals.map((g) => [g.min, g.side, g.p.id, g.a?.id || 0]) });
/** Mejor once real de un equipo. `cut` rebaja su nivel. */
export function realXI(tid, cut = 0, score = (p) => p.ovr, list = teamPlayers(tid)) {
  const f = bestFormation(list, score, ['4-3-3', '4-4-2', '3-5-2', '4-5-1']) || '4-4-2', xi = arrange(f, list, score).xi.filter(Boolean);
  for (const p of [...list].sort(desc(score))) { if (xi.length >= 11) break; if (!xi.includes(p)) xi.push(p); }
  return cut ? xi.map((p) => ({ ...p, ovr: p.ovr - cut, att: p.att.map((a) => Math.max(20, a - cut)) })) : xi;
}
/** Once de la máquina con algo de rotación y días buenos y malos. */
export function aiXI(tid, key, list) { const R = rng(key), jit = new Map(), day = Math.round(R() * 5 - 2.5); return realXI(tid, -day, (p) => { if (!jit.has(p.id)) jit.set(p.id, R() * 5); return p.ovr + jit.get(p.id); }, list || teamPlayers(tid)); }

// --- Fichajes: un registro único del que se deduce quién está dónde -------------
/** Movimientos válidos de toda la liga, por orden de llegada. Si dos quieren al mismo, gana el primero. */
const books = new WeakMap();
export function ledger(c = C()) {
  const b = books.get(c), others = isShared(c) ? roster.list : null, k = `${c.club}:${c.moves.length}:${(c.offers || []).length}`;
  if (b && b.k === k && b.last === c.moves.at(-1) && b.others === others) return b.v;
  const v = readLedger(c); books.set(c, { k, last: c.moves.at(-1), others, v }); return v;
}
/** Plantilla de un club al empezar la jornada n: solo cuentan los fichajes de jornadas anteriores. */
export function squadAt(tid, n, c = C()) {
  const mv = ledger(c).ok.filter((m) => m.n < n && (m.f === tid || m.t === tid)); if (!mv.length) return teamPlayers(tid);
  const ids = new Set(teamPlayers(tid).map((p) => p.id)); for (const m of mv) if (m.t === tid) ids.add(m.p); else ids.delete(m.p);
  return [...ids].map(P).sort(desc((p) => p.ovr));
}
function readLedger(c) {
  const mine = { club: c.club, cat: c.cat, offers: c.offers || [], moves: c.moves, me: 1 }, people = [mine, ...(isShared(c) ? roster.list.filter((x) => x.pk !== roster.me && x.club) : [])];
  const all = people.flatMap((x) => (x.moves || []).map((m) => ({ ...m, by: x }))).sort((a, b) => a.at - b.at || (a.p < b.p ? -1 : 1)), where = {}, ok = [];
  for (const m of all) {
    const cur = where[m.p] ?? D.P[m.p]?.t; if (!D.P[m.p] || cur !== m.f || m.f === m.t) continue;
    // Con otro entrenador solo vale si él lo ha querido: vende el dueño y el comprador había hecho esa oferta.
    const buy = m.t === m.by.club, h = people.find((x) => x !== m.by && x.club === (buy ? m.f : m.t));
    if (h && m.at > h.cat && (buy || !(h.offers || []).some((o) => o.p === m.p && o.v === m.v && o.at <= m.at))) continue;
    where[m.p] = m.t; ok.push(m);
  }
  return { where, ok };
}
export const teamOf = (id, c = C()) => (c ? ledger(c).where[id] : null) ?? P(id).t;
export function squad(tid = C().club, c = C()) { const { where } = ledger(c); return D.players.filter((p) => (where[p.id] ?? p.t) === tid && (p.status !== 'baja' || where[p.id])).sort(desc((p) => p.ovr)); }
const strengthRank = () => { const v = D.teams.map((t) => [t.id, sum(realXI(t.id), (p) => p.ovr) / 11]).sort((a, b) => b[1] - a[1]); return v.map((x) => x[0]); };
let sr = null;
export const powerRank = (tid) => (sr ||= strengthRank()).indexOf(tid) + 1;
/** Lo que pide un club por su jugador. Los titulares clave salen caros. */
export function asking(id, c = C()) { const p = P(id), top = squad(teamOf(id, c), c).slice(0, 4).some((x) => x.id === id), R = rng(`${c.seed}:pide:${id}`); return Math.ceil((p.price * (top ? 1.45 : 1.08) * (0.94 + R() * 0.22)) / 1e5) * 1e5; }
const MIN = { POR: 2, DEF: 5, MED: 5, DEL: 3 };
/** Fichado o vendido por mi club hace menos de cinco jornadas. */
const recent = (id, c) => ledger(c).ok.some((m) => m.p === id && (m.t === c.club || m.f === c.club) && m.n > Math.max(1, openRound(c)) - 5);
export function offer(id, amount, c = C()) {
  const n = Math.max(1, openRound(c)), k = `${id}:${n}`, tries = c.tries[k] || 0, from = teamOf(id, c), p = P(id);
  if (humanOf(from, c)) return offerTo(id, amount, c);
  if (amount > free(c)) return { ok: false, text: 'No tienes tanto dinero.' };
  if (full(c)) return { ok: false, text: 'Tu plantilla está llena: 30 jugadores como máximo.' };
  if (tries >= 3) return { ok: false, text: 'Se han cansado de negociar. Vuelve a intentarlo en la próxima jornada.' };
  if (recent(id, c)) return { ok: false, text: 'Acabas de moverlo. Espera cinco jornadas para volver a negociar por él.' };
  const left = squad(from, c), need = MIN[p.pos];
  if (left.length <= 18 || left.filter((x) => x.pos === p.pos).length <= need) return { ok: false, text: `El ${D.T[from].short} se quedaría sin gente. No puede vender a nadie más ahí.` };
  const ask = asking(id, c), min = ask * (0.9 + rng(`${c.seed}:${k}`)() * 0.08);
  if (amount >= min) { c.moves.push({ p: id, f: from, t: c.club, v: amount, at: Date.now(), n: openRound(c) }); state.counters.signings++; save('career'); return { ok: true }; }
  c.tries[k] = tries + 1; save('tries');
  return { ok: false, left: 2 - tries, text: amount < ask * 0.7 ? `Ni se sientan a hablar. El ${D.T[from].short} pide ${money(ask)}.` : `Se lo piensan, pero no. Quieren algo más cerca de ${money(ask)}.` };
}
/** Ofertas por un jugador propio: cambian cada jornada. */
export function bids(id, c = C()) {
  const n = Math.max(1, openRound(c)), R = rng(`${c.seed}:of:${id}:${n}`), p = P(id), list = R.shuffle(D.teams.filter((t) => t.id !== c.club && !human(t.id, c) && baseBudget(t.id) > p.price * 0.35)).slice(0, 3);
  return list.map((t) => ({ t, v: Math.round((p.price * (0.7 + R() * 0.22)) / 1e5) * 1e5 })).sort(desc((x) => x.v));
}
/** Motivo por el que no se puede vender a un jugador propio, o null. */
function keep(id, c) {
  const s = squad(c.club, c), p = P(id), min = MIN;
  if (recent(id, c)) return 'Acabas de ficharlo. Podrás venderlo cinco jornadas después.';
  if (s.length <= 18) return 'Necesitas al menos 18 jugadores.';
  if (s.filter((x) => x.pos === p.pos).length <= min[p.pos]) return `Te quedarías con pocos ${POS_PLURAL[p.pos].toLowerCase()}. Ficha antes a otro.`;
  return null;
}
export function sell(id, b, c = C()) {
  const no = keep(id, c); if (no) return no;
  c.moves.push({ p: id, f: c.club, t: b.t.id, v: b.v, at: Date.now(), n: openRound(c) });
  fixXI(c); save('career'); return null;
}

// --- Ofertas entre entrenadores: caducan a los dos días -----------------------------
const OFFER = 48 * 36e5;
/** viva | ok | no | cad */
export function offerState(o, buyer, c = C()) {
  if (ledger(c).ok.some((m) => m.p === o.p && m.f === o.f && m.t === buyer && m.v === o.v && m.at >= o.at)) return 'ok';
  const nope = o.f === c.club ? c.nope : humanOf(o.f, c)?.nope; if (nope?.includes(o.id)) return 'no';
  return Date.now() > o.at + OFFER || teamOf(o.p, c) !== o.f || !(o.f === c.club || humanOf(o.f, c)) ? 'cad' : 'viva';
}
export const sent = (c = C()) => [...(c.offers || [])].reverse().map((o) => ({ ...o, st: offerState(o, c.club, c) }));
const live = (c) => sent(c).filter((o) => o.st === 'viva');
export const reserved = (c = C()) => sum(live(c), (o) => o.v);
const full = (c) => squad(c.club, c).length + live(c).length >= 30;
/** Ofertas de otros entrenadores por mis jugadores. */
export const received = (c = C()) => roster.list.filter((x) => x.pk !== roster.me && x.club && humanOf(x.club, c) === x).flatMap((x) => (x.offers || []).filter((o) => o.f === c.club).map((o) => ({ ...o, by: x }))).filter((o) => offerState(o, o.by.club, c) === 'viva').sort((a, b) => b.at - a.at);
export const floorOf = (id) => Math.max(1e5, Math.ceil((P(id).price * 0.5) / 1e5) * 1e5);
function offerTo(id, v, c) {
  const f = teamOf(id, c), h = humanOf(f, c);
  if (v > free(c)) return { ok: false, text: 'No tienes tanto dinero libre.' };
  if (v < floorOf(id)) return { ok: false, text: `La oferta mínima es la mitad de su valor: ${money(floorOf(id))}.` };
  if (full(c)) return { ok: false, text: 'Tu plantilla está llena contando tus ofertas: 30 jugadores como máximo.' };
  if (live(c).some((o) => o.p === id)) return { ok: false, text: `Ya tienes una oferta pendiente por ${P(id).n}.` };
  if (recent(id, c)) return { ok: false, text: 'Acabas de moverlo. Espera cinco jornadas para volver a negociar por él.' };
  c.offers = [...(c.offers || []), { id: randomSeed().toString(36), p: id, f, v, at: Date.now() }].slice(-60); save('career');
  return { ok: true, wait: h.name };
}
export function withdraw(id, c = C()) { c.offers = c.offers.filter((o) => o.id !== id); save('career'); }
export function reject(id, c = C()) { c.nope = [...(c.nope || []), id].slice(-60); save('career'); }
export function accept(o, c = C()) {
  const no = keep(o.p, c); if (no) return no;
  if (squad(o.by.club, c).length >= 30) return `El ${D.T[o.by.club].short} tiene la plantilla llena.`;
  c.moves.push({ p: o.p, f: c.club, t: o.by.club, v: o.v, at: Date.now(), n: openRound(c) }); fixXI(c); save('career'); return null;
}

// --- Vestuario ------------------------------------------------------------------
/** Siguiente jornada que le toca jugar a mi club. */
export const myNext = (c = C()) => D.rounds.find((r) => !result(r.n, c))?.n || null;
export const myMatch = (n, c = C()) => D.R[n]?.matches.find((m) => m.h === c.club || m.a === c.club);
export const result = (n, c = C()) => official(n, myMatch(n, c), c) || (before(n, 'me', c) ? { s: [], g: [], old: 1 } : null);
/** Momento en que vence el plazo para jugar una jornada. */
export const deadline = (n, c = C()) => kickoff(n, c) + limit();
/** Partidos de mi club ya desbloqueados y sin jugar. */
export const pending = (c = C()) => D.rounds.filter((r) => r.n <= openRound(c) && !result(r.n, c)).map((r) => r.n);
export const energy = (id, c = C()) => c.en[id] ?? 100;
export const out = (id, c = C(), n = myNext(c) || 38) => ((c.inj[id] || 0) >= n ? 'lesion' : c.ban[id] === n ? 'sancion' : null);
export const mood = (id, c = C(), n = myNext(c) || 38) => { const m = c.mood[id]; return m && m.to >= n ? m.v : 0; };
/** El jugador tal y como llega al próximo partido: cansancio y moral mueven su media. */
export function fit(id, c = C()) {
  const p = P(id), e = energy(id, c), d = Math.round(mood(id, c) - Math.max(0, 75 - e) * 0.13), o = out(id, c);
  const st = o || (e < 45 ? 'cansado' : 'ok');
  return { ...p, t: c.club, team: D.T[c.club], ovr: clamp(p.ovr + d, 30, 99), att: p.att.map((a) => clamp(a + d, 10, 99)), delta: d, en: e, status: st, note: o === 'lesion' ? `Vuelve en la jornada ${c.inj[id] + 1}` : o === 'sancion' ? 'Se pierde el próximo partido' : '' };
}
const val = (c) => (p) => (out(p.id, c) ? -50 : 0) + fit(p.id, c).ovr;
export function autoXI(c = C()) { const s = squad(c.club, c), v = val(c), f = bestFormation(s, v, FORMATIONS) || '4-4-2'; c.f = f; c.xi = arrange(f, s, v).xi.map((p) => p?.id || null); }
export function setForm(f, c = C()) { const s = squad(c.club, c), cur = new Set(c.xi), v = val(c); c.f = f; c.xi = arrange(f, s, (p) => v(p) + (cur.has(p.id) ? 30 : 0)).xi.map((p) => p?.id || null); save('career'); }
/** Quita del once a vendidos y bajas, y tapa los huecos con lo mejor que haya. */
export function fixXI(c = C()) {
  const s = squad(c.club, c), has = new Set(s.map((p) => p.id)), pos = slotPos(c.f), v = val(c); let ch = 0;
  c.xi = c.xi.map((id, i) => (id && has.has(id) && !out(id, c) && P(id).pos === pos[i] ? id : (ch++, null)));
  c.xi = c.xi.map((id, i) => { if (id) return id; const l = s.filter((p) => !c.xi.includes(p.id) && !out(p.id, c)), same = l.filter((p) => p.pos === pos[i]).sort(desc(v))[0], any = l.filter((p) => p.pos !== 'POR').sort(desc(v))[0]; const p = same || (pos[i] === 'POR' ? null : any); if (p) c.xi[i] = p.id; return p?.id || null; });
  return ch;
}
export const bench = (c = C()) => squad(c.club, c).filter((p) => !c.xi.includes(p.id));

/** Prepara el próximo partido de mi club para jugarlo. */
export function setup(n, c = C()) {
  fixXI(c);
  const m = myMatch(n, c), home = m.h === c.club, rid = home ? m.a : m.h, o = humanOf(rid, c), T = D.T;
  const mine = { name: T[c.club].short, team: T[c.club], xi: c.xi.filter(Boolean).map((id) => fit(id, c)), ment: c.ment, bench: bench(c).filter((p) => !out(p.id, c)).map((p) => fit(p.id, c)), user: true };
  const list = squad(rid, c), theirs = { name: T[rid].short, team: T[rid], xi: o?.xi?.length === 11 ? o.xi.map(P) : aiXI(rid, `${c.seed}:${n}:${rid}`, list) };
  return { home: home ? mine : theirs, away: home ? theirs : mine, seed: `${c.seed}:${n}:${m.h}:${m.a}`, tactics: !o, mySide: home ? 0 : 1, title: `Jornada ${n}`, rival: o };
}
/** Guarda el resultado y sus consecuencias: cansancio, lesiones, tarjetas y moral. */
export function finishMatch(n, m, side, c = C()) {
  if (c.results[n]) return [];
  const R = rng(`${c.seed}:post:${n}`), note = [], S = m.sides[side], mins = (id) => ([...S.xi, ...(S.gone || [])].some((p) => p?.id === id) ? ((S.outAt?.[id] ?? 90) - (S.inAt?.[id] || 0)) / 90 : 0);
  for (const id of Object.keys(c.ban)) if (c.ban[id] <= n) delete c.ban[id];
  for (const p of squad(c.club, c)) {
    const e = energy(p.id, c), f = mins(p.id), cost = (p.pos === 'POR' ? 10 : 15 + R() * 9) + (p.age > 32 ? 4 : 0) - 13;
    c.en[p.id] = clamp(Math.round(e + 30 * (1 - f) - cost * f), 20, 100);
    if (f && R() < (0.013 + Math.max(0, 60 - e) * 0.002) * Math.max(0.3, f)) { const k = 1 + Math.floor(R() ** 2 * 6); c.inj[p.id] = n + k; note.push({ k: 'inj', p: p.id, r: k }); }
  }
  for (const [id, k] of Object.entries(m.sides[side].cards)) { if (k >= 2) { c.ban[id] = n + 1; note.push({ k: 'red', p: id }); } else { c.yel[id] = (c.yel[id] || 0) + 1; if (c.yel[id] % 5 === 0) { c.ban[id] = n + 1; note.push({ k: 'yel', p: id }); } } }
  for (const g of m.goals) if (g.side === side && R() < 0.5) c.mood[g.p.id] = { v: 2, to: n + 2 };
  c.results[n] = { ...pack(m), home: side === 0, note, mvp: m.mvp, pen: 0, at: Date.now() };
  delete c.live;
  const d = m.score[side] - m.score[1 - side]; state.counters.league++; if (d > 0) state.counters.leagueWins++;
  fixXI(c); save('career');
  return note;
}
// --- Tabla y estadísticas ---------------------------------------------------------
export function table(c = C(), now = Date.now(), upto = 38) {
  const rows = Object.fromEntries(D.teams.map((t) => [t.id, { t, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, pts: 0, form: [] }]));
  for (const r of D.rounds) {
    if (r.n > upto || kickoff(r.n, c) > now) break;
    for (const m of r.matches) {
      const x = matchNow(r.n, m, c, now); if (x.hs == null) continue;
      for (const [id, f, k] of [[m.h, x.hs, x.as], [m.a, x.as, x.hs]]) { const q = rows[id]; q.pj++; q.gf += f; q.gc += k; const w = f > k ? 'G' : f === k ? 'E' : 'P'; q[w.toLowerCase()]++; q.pts += w === 'G' ? 3 : w === 'E' ? 1 : 0; q.form.push(w); }
    }
  }
  return Object.values(rows).sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || powerRank(a.t.id) - powerRank(b.t.id));
}
export function scorers(c = C(), now = Date.now()) {
  const g = {}, a = {};
  for (const r of D.rounds) { if (kickoff(r.n, c) > now) break; for (const m of r.matches) for (const x of matchNow(r.n, m, c, now).goals || []) { g[x[2]] = (g[x[2]] || 0) + 1; if (x[3]) a[x[3]] = (a[x[3]] || 0) + 1; } }
  const top = (o) => Object.entries(o).filter(([id]) => D.P[id]).map(([id, n]) => ({ p: P(id), n })).sort((x, y) => y.n - x.n || y.p.ovr - x.p.ovr);
  return { goals: top(g), assists: top(a), g, a };
}
/** Objetivo de la directiva según lo fuerte que sea el club. */
export function objective(tid = C().club) { const r = powerRank(tid); return r <= 3 ? { pos: r === 1 ? 1 : 2, text: r === 1 ? 'Ganar la liga' : 'Pelear la liga hasta el final' } : r <= 6 ? { pos: 5, text: 'Entrar en Europa' } : r <= 12 ? { pos: 10, text: 'Acabar entre los diez primeros' } : { pos: 17, text: 'Salvar la categoría' }; }
export function trust(c = C(), tb = table(c)) { const i = tb.findIndex((x) => x.t.id === c.club), r = tb[i]; if (!r.pj) return 60; const f = r.form.slice(-5); return clamp(Math.round(60 + (objective(c.club).pos - i - 1) * 4 + f.filter((x) => x === 'G').length * 4 - f.filter((x) => x === 'P').length * 5), 5, 100); }
export const finished = (c = C()) => openRound(c) === 38 && !pending(c).length && D.R[38].matches.every((m) => ['post', 'wait'].includes(matchNow(38, m, c).state));
export const seedOf = (code) => hash32(`liga:${code}`);
