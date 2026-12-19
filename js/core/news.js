// La Gaceta: cuenta con sobriedad lo que pasa en la temporada del juego (resultados, lesiones, tabla y fichajes)
// y publica además las noticias aprobadas de data/gaceta.json. Los jugadores no pueden escribir aquí.
import { D, P } from './data.js';
import { C, kickoff, openRound, matchNow, table, scorers, ledger, squad, powerRank, objective, roster, LIVE } from './career.js';
import { state } from './store.js';
import { rng, money, sum, low } from './util.js';

const memo = new Map();
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a.at(-1)}`);
/** «Budimir (12’ y 40’) y Raphinha (71’)» */
function goalsText(goals) { const by = new Map(); for (const g of goals) by.set(g[2], [...(by.get(g[2]) || []), `${g[0]}’`]); return list([...by].map(([id, m]) => `${P(id).n} (${list(m)})`)); }
function roundNews(n, c, now) {
  const key = `${c.seed}:${n}`, ko = kickoff(n, c), done = now > ko + LIVE + 13 * 6e4, res = D.R[n].matches.map((m) => ({ m, x: matchNow(n, m, c, now) })).filter((o) => o.x.state === 'post');
  const sig = `${key}:${c.start}:${c.club}:${c.results[n]?.at || 0}:${res.map((o) => `${o.m.id}=${o.x.hs}-${o.x.as}`).join()}:${done}`; if (memo.has(sig)) return memo.get(sig);
  const out = [], add = (a, o) => out.push({ id: `${n}-${o.id}`, n, at: ko + LIVE + a * 6e4, ...o, id: `${n}-${o.id}` });
  for (const { m, x } of res) {
    const h = D.T[m.h], a = D.T[m.a], d = Math.abs(x.hs - x.as), w = x.hs > x.as ? h : a, l = w === h ? a : h, sc = `${Math.max(x.hs, x.as)}-${Math.min(x.hs, x.as)}`, my = m.h === c.club || m.a === c.club, q = rng(`${key}:${m.id}`), by = {};
    x.goals.forEach((g) => { by[g[2]] = (by[g[2]] || 0) + 1; });
    const star = Object.entries(by).sort((u, v) => v[1] - u[1])[0], sp = star && P(star[0]), last = x.goals.at(-1), late = last?.[0] >= 85 && d === 1 && last[1] === (w === h ? 0 : 1);
    const gh = x.goals.filter((g) => !g[1]), ga = x.goals.filter((g) => g[1]), text = `${h.short} ${x.hs}, ${a.short} ${x.as}. ${x.goals.length ? `${new Set(x.goals.map((g) => g[2])).size > 1 ? 'Marcaron' : 'Marcó'} ${[gh.length ? `${goalsText(gh)} para el ${h.short}` : '', ga.length ? `${goalsText(ga)} para el ${a.short}` : ''].filter(Boolean).join('; ')}.` : `Ningún equipo encontró el gol en ${h.venue || 'el estadio local'}.`}`;
    const title = !d ? (x.hs ? q.pick([`${h.short} y ${a.short} empatan a ${x.hs}`, `Reparto de puntos entre el ${h.short} y el ${a.short} (${x.hs}-${x.as})`]) : `${h.short} y ${a.short} firman un empate sin goles`)
      : star[1] >= 3 && sp ? `${sp.n} marca ${star[1]} goles en el ${h.short}-${a.short}`
        : late ? `${P(last[2]).n} da la victoria al ${w.short} en el minuto ${last[0]}`
          : d >= 3 ? q.pick([`El ${w.short} golea al ${l.short} (${sc})`, `Contundente victoria del ${w.short} ante el ${l.short} (${sc})`])
            : w === a ? q.pick([`El ${w.short} gana a domicilio al ${l.short} (${sc})`, `El ${w.short} se lleva los tres puntos del campo del ${l.short}`]) : q.pick([`El ${w.short} se impone al ${l.short} (${sc})`, `El ${w.short} hace valer su campo ante el ${l.short} (${sc})`, `Victoria del ${w.short} contra el ${l.short} (${sc})`]);
    const me = my && c.results[n], when = me ? { at: me.at } : {};
    if (my || d >= 3 || star?.[1] >= 3 || (late && q() < 0.7)) add(2 + q() * 9, { id: m.id, k: my ? 'portada' : 'cronica', p: late ? last[2] : star?.[0], team: d ? w.id : h.id, t: title, x: text, ...when });
    for (const e of me?.note || []) add(0, { id: `e${e.p}`, at: me.at + 1e3, k: 'parte', p: e.p, team: c.club, t: e.k === 'inj' ? `Parte médico: ${P(e.p).n}, baja ${e.r === 1 ? 'una jornada' : `${e.r} jornadas`}` : `${P(e.p).n} se perderá el próximo partido por sanción`, x: e.k === 'inj' ? `El jugador se lesionó en la jornada ${n}. El ${D.T[c.club].short} prevé que vuelva en la jornada ${Math.min(38, n + e.r + 1)}.` : e.k === 'red' ? `Vio la tarjeta roja en la jornada ${n}.` : 'Cumple ciclo de cinco tarjetas amarillas.' });
  }
  if (done && res.length > 6) {
    const tb = table(c, now, n), before = n > 1 ? table(c, now, n - 1) : null, S = rng(`${key}:tabla`);
    add(22, { id: 'res', k: 'cronica', team: tb[0].t.id, p: null, t: `Resultados de la jornada ${n}`, x: `${res.map(({ m, x }) => `${D.T[m.h].short} ${x.hs}-${x.as} ${D.T[m.a].short}`).join(', ')}.` });
    if (before && before[0].t !== tb[0].t) add(24, { id: 'lid', k: 'tabla', team: tb[0].t.id, t: `El ${tb[0].t.short}, nuevo líder de LaLiga`, x: `Suma ${tb[0].pts} puntos en ${tb[0].pj} partidos y supera al ${before[0].t.short}, que tiene ${tb.find((r) => r.t === before[0].t).pts}.` });
    const cr = tb.find((r) => r.form.slice(-4).join('') === 'PPPP'), st = tb.find((r) => r.pj >= 5 && r.form.slice(-5).join('') === 'GGGGG'), pos = (r) => tb.indexOf(r) + 1;
    if (cr) add(26, { id: 'cr', k: 'tabla', team: cr.t.id, t: `El ${cr.t.short} suma cuatro derrotas seguidas`, x: `Es ${pos(cr)}.º con ${cr.pts} puntos. ${pos(cr) > 17 ? 'Está en puestos de descenso.' : `El descenso queda a ${cr.pts - tb[17].pts} puntos.`}` });
    if (st) add(25, { id: 'st', k: 'tabla', team: st.t.id, t: `Quinta victoria consecutiva del ${st.t.short}`, x: `Es ${pos(st)}.º con ${st.pts} puntos, ${st.gf} goles a favor y ${st.gc} en contra.` });
    if (n % 5 === 0) { const g = scorers(c, now).goals.slice(0, 3); if (g.length === 3) add(28, { id: 'pic', k: 'tabla', p: g[0].p.id, team: g[0].p.t, t: `${g[0].p.n} lidera la tabla de goleadores con ${g[0].n}`, x: `Le siguen ${g[1].p.n}, con ${g[1].n}, y ${g[2].p.n}, con ${g[2].n}.` }); }
    if (n < 38) { const nx = D.R[n + 1].matches.map((m) => ({ m, v: tb.findIndex((r) => r.t.id === m.h) + tb.findIndex((r) => r.t.id === m.a) + S() })).sort((u, v) => u.v - v.v)[0].m, h = D.T[nx.h], a = D.T[nx.a], ph = tb.findIndex((r) => r.t === h), pa = tb.findIndex((r) => r.t === a); add(40, { id: 'pre', k: 'previa', team: h.id, p: null, t: `${h.short}-${a.short}, el partido destacado de la jornada ${n + 1}`, x: `El ${h.short} llega ${ph + 1}.º con ${tb[ph].pts} puntos y el ${a.short}, ${pa + 1}.º con ${tb[pa].pts}. Se juega en ${h.venue || 'casa del primero'}.` }); }
  }
  if (memo.size > 120) memo.clear();
  memo.set(sig, out); return out;
}
export const SECTION = { portada: 'Tu equipo', parte: 'Parte médico', cronica: 'Crónica', tabla: 'Clasificación', previa: 'Previa', fichaje: 'Fichajes', rumor: 'Mercado', club: 'Club', entrevista: 'Declaraciones', economia: 'Economía', liga: 'LaLiga' };
export function feed(limit = 60, c = C(), now = Date.now()) {
  const out = [], o = openRound(c, now), t = D.T[c.club], team = (a) => D.teams.find((x) => x.abbr === a)?.id;
  for (let n = o; n >= 1 && out.length < limit; n--) out.push(...roundNews(n, c, now).filter((x) => x.at <= now));
  // Noticias aprobadas una a una: {id, at, k, t, x, e?: abreviatura del club, p?: id del jugador}
  for (const s of D.news) out.push({ id: `g${s.id}`, at: Date.parse(s.at), k: s.k || 'liga', t: s.t, x: s.x, p: s.p || null, team: team(s.e) || (s.p && P(s.p).t) || null, red: 1 });
  const fav = [...D.teams].sort((a, b) => powerRank(a.id) - powerRank(b.id)), first = Math.min(c.cat, c.start);
  out.push({ id: 'p0', at: c.cat, k: 'club', team: t.id, p: squad(c.club, c)[0]?.id, t: `${state.profile?.name || 'El nuevo entrenador'}, nuevo entrenador del ${t.short}`, x: `El club le pide ${low(objective(c.club).text)}.` },
    { id: 'p1', at: first - 36e5, k: 'liga', team: fav[0].id, p: null, t: `${fav[0].short}, ${fav[1].short} y ${fav[2].short} parten como favoritos`, x: `Son las tres plantillas con más nivel de la competición. La liga tiene 38 jornadas y arranca a la vez para todos los clubes.` });
  for (const h of roster.list) if (h.pk !== roster.me && h.club) out.push({ id: `h${h.pk.slice(0, 8)}`, at: h.cat, k: 'club', team: h.club, p: null, t: `${h.name} entrenará al ${D.T[h.club].short}`, x: 'Se incorpora a la temporada como entrenador.' });
  for (const m of ledger(c).ok) { const p = P(m.p), x = m.v / p.price - 1; out.push({ id: `f${m.p}${m.at}`, at: m.at, k: 'fichaje', p: m.p, team: m.t, t: `Oficial: ${p.n} ficha por el ${D.T[m.t].short}`, x: `El ${D.T[m.f].short} recibe ${money(m.v)} por el traspaso. ${Math.abs(x) < 0.05 ? 'La cifra coincide con su valor de mercado' : `La cifra queda un ${Math.round(Math.abs(x) * 100)} % por ${x > 0 ? 'encima' : 'debajo'} de su valor de mercado`}, ${money(p.price)}.`, n: m.n }); }
  return out.filter((x) => x.at <= now).sort((a, b) => b.at - a.at).slice(0, limit);
}
export const unread = (c = C()) => feed(40, c).filter((x) => x.at > c.read).length;
export const totalGoals = (r) => sum(r.s);
