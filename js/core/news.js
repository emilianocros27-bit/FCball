// Periódico de la temporada: todo es inventado. Nace de los resultados del juego, de data/noticias.json
// y de lo que escriben los participantes.
import { D, P, teamPlayers } from './data.js';
import { C, squadAt, kickoff, openRound, matchNow, table, ledger, roster, isShared, squad, powerRank, objective, LIVE } from './career.js';
import { state } from './store.js';
import { rng, money, sum, low } from './util.js';

const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const memo = new Map();
function roundNews(n, c, now) {
  const key = `${c.seed}:${n}`, ko = kickoff(n, c), done = now > ko + LIVE + 13 * 6e4, res = D.R[n].matches.map((m) => ({ m, x: matchNow(n, m, c, now) })).filter((o) => o.x.state === 'post');
  const sig = `${key}:${c.start}:${c.club}:${c.results[n]?.at || 0}:${c.moves.length}:${res.map((o) => `${o.m.id}=${o.x.hs}-${o.x.as}`).join()}:${done}`; if (memo.has(sig)) return memo.get(sig);
  const R = rng(`${key}:prensa`), out = [], add = (a, o) => out.push({ id: `${n}-${out.length}`, n, at: ko + LIVE + a * 6e4, ...o });
  for (const { m, x } of res) {
    const h = D.T[m.h], a = D.T[m.a], d = Math.abs(x.hs - x.as), w = x.hs > x.as ? h : a, l = w === h ? a : h, sc = `${x.hs}-${x.as}`, my = m.h === c.club || m.a === c.club, by = {};
    x.goals.forEach((g) => { by[g[2]] = (by[g[2]] || 0) + 1; });
    const star = Object.entries(by).sort((p, q) => q[1] - p[1])[0], sp = star ? P(star[0]) : null, late = x.goals.at(-1)?.[0] >= 88 && d === 1, q = rng(`${key}:${m.id}`);
    if (my) {
      const me = c.results[n]; const win = d && w.id === c.club, o = { w: w.short, l: l.short, s: sc, p: sp?.n || '' };
      const when = me?.at ? { at: me.at } : {}; add(1, { ...when, k: 'portada', big: 1, p: me?.mvp && D.P[me.mvp] ? me.mvp : star?.[0], team: c.club, t: fill(!d ? q.pick(['{s}: un punto que sabe a poco', 'Reparto de puntos en un partido sin dueño', 'Empate, y cada uno a su casa', 'Nadie quiso perder y nadie ganó', '{s}: mucho ruido y un punto', 'Un punto para el álbum y poco más']) : win ? q.pick(d > 2 ? ['Festival del {w}: {s} y la grada en pie', 'El {w} se da un banquete: {s}', '{s}: el {w} no tuvo piedad', 'Recital del {w} de los que se cuentan'] : ['El {w} gana y sueña', 'Tres puntos de oro para el {w}', 'El {w} sufre, aprieta los dientes y gana', 'Victoria del {w} con sabor a bocadillo en la grada', 'El {w} sabe ganar: {s}', 'Otra alegría: el {w} suma tres', 'El {w} tira de oficio y se lleva el partido']) : q.pick(d > 2 ? ['Día para olvidar: {s}', 'Naufragio del {l}: {s}', '{s}: mejor no encender la tele hoy'] : ['El {l} se queda sin premio', 'Derrota que escuece en el vestuario', 'El {l} lo intentó todo menos el gol', 'Se escapan tres puntos por la rendija', '{s}: el {l} vuelve a casa de vacío', 'Faltó una pizca de suerte y otra de puntería']), o), x: `${h.short} ${x.hs}, ${a.short} ${x.as}.${sp ? ` ${sp.n} ${star[1] > 1 ? `firmó ${star[1]} goles` : 'fue de los que marcaron'}.` : ' Los porteros mandaron de principio a fin.'}` });
      for (const e of me?.note || []) add(3, { ...when, k: 'parte', p: e.p, team: c.club, t: e.k === 'inj' ? `${P(e.p).n} cae lesionado: ${e.r === 1 ? 'una jornada' : `${e.r} jornadas`} fuera` : `${P(e.p).n} se pierde el próximo partido`, x: e.k === 'inj' ? 'El cuerpo médico pide paciencia. El jugador, un mando y una manta.' : e.k === 'red' ? 'La roja le deja fuera. Dice que tocó balón. Dice que siempre toca balón.' : 'Cinco amarillas tienen la culpa.' });
    } else if (star?.[1] >= 3) add(2 + q() * 9, { k: 'cronica', p: star[0], team: sp.t, t: `${sp.n} hace ${star[1]} y se lleva el balón a casa`, x: `${!d ? `Ni con esas ganó nadie (${sc}).` : sp.t === w.id || x.goals.filter((g) => g[2] === star[0])[0][1] === (w === h ? 0 : 1) ? `Victoria del ${w.short} (${sc}).` : `Y aun así ganó el ${w.short} (${sc}).`} El balón, firmado por todos, ya tiene sitio en el salón.` });
    else if (d >= 4) add(2 + q() * 9, { k: 'cronica', p: star[0], team: w.id, t: `Paliza del ${w.short} al ${l.short}: ${sc}`, x: 'El marcador dejó de funcionar un rato, no se sabe si por avería o por pena.' });
    else if (late && q() < 0.6) add(2 + q() * 9, { k: 'cronica', p: x.goals.at(-1)[2], team: w.id, t: `Locura final: ${P(x.goals.at(-1)[2]).n} decide en el ${x.goals.at(-1)[0]}`, x: `${h.short} ${x.hs}, ${a.short} ${x.as}. Media grada ya estaba en el aparcamiento.` });
  }
  if (done && res.length > 6) {
    const tb = table(c, now, n), last = n > 1 ? table(c, now, n - 1) : null;
    if (last && last[0].t !== tb[0].t) add(24, { k: 'tabla', team: tb[0].t.id, t: `Nuevo líder: el ${tb[0].t.short} se sube a lo más alto`, x: `Adelanta al ${last[0].t.short} con ${tb[0].pts} puntos en ${tb[0].pj} partidos.` });
    const cr = tb.find((r) => r.form.slice(-4).join('') === 'PPPP'); if (cr) add(26, { k: 'tabla', team: cr.t.id, t: `El ${cr.t.short} encadena cuatro derrotas y el silencio se puede cortar`, x: 'La directiva pide calma. La afición pide goles. El utillero, vacaciones.' });
    const st = tb.find((r) => r.pj >= 5 && r.form.slice(-5).join('') === 'GGGGG'); if (st) add(25, { k: 'tabla', team: st.t.id, t: `Quinta seguida del ${st.t.short}: nadie le encuentra las cosquillas`, x: `Ya suma ${st.pts} puntos y mira a todos con otra cara.` });
  }
  // Dos historias inventadas por jornada, sin repetir hasta agotarlas.
  const bank = D.news.length ? rng(`${c.seed}:banco`).shuffle(D.news) : [];
  for (let i = 0; i < 2 && bank.length; i++) { const s = bank[((n - 1) * 2 + i) % bank.length], t = i === 0 && R() < 0.5 ? D.T[c.club] : R.pick(D.teams), p = R.pick(squadAt(t.id, n, c).slice(0, 12)), o = { e: t.short, j: p.n }; out.push({ id: `${n}-b${i}`, n, at: ko + (i ? Math.min(c.step * 0.55, 3 * 36e5) : 0) + 6e4, k: s.k, p: p.id, team: t.id, t: fill(s.t, o).replace(/\bdel el\b/gi, 'del'), x: fill(s.x, o) }); }
  if (memo.size > 120) memo.clear();
  memo.set(sig, out); return out;
}
export const SECTION = { portada: 'Tu equipo', parte: 'Parte médico', cronica: 'Crónica', tabla: 'Clasificación', vestuario: 'Vestuario', aficion: 'Afición', rumor: 'Rumor', club: 'Club', fichaje: 'Fichajes', tuya: 'Tu firma', amigo: 'De tus amigos' };
export function feed(limit = 60, c = C(), now = Date.now()) {
  const out = [], o = openRound(c, now);
  for (let n = o; n >= 1 && out.length < limit; n--) out.push(...roundNews(n, c, now).filter((x) => x.at <= now));
  if (out.length < limit) {
    const t = D.T[c.club], star = squad(c.club, c)[0], riv = D.teams.filter((x) => x.id !== c.club).sort((a, b) => powerRank(a.id) - powerRank(b.id))[0], rs = teamPlayers(riv.id).sort((a, b) => b.ovr - a.ovr)[0], at = c.start - 36e5;
    out.push({ id: 'p0', at: at + 3e3, k: 'portada', team: t.id, p: star?.id, t: `Nuevo míster en el ${t.short}: «Vengo a ganar y a comer bien»`, x: `${state.profile?.name || 'El entrenador'} se estrena en el banquillo. La directiva lo tiene claro: ${low(objective(c.club).text)}.` },
      { id: 'p1', at: at + 2e3, k: 'rumor', team: riv.id, p: rs?.id, t: `El ${riv.short} sale como favorito y ya ha reservado restaurante`, x: 'El dueño del local pide una señal. En agosto todos son campeones.' },
      { id: 'p2', at: at + 1e3, k: 'aficion', team: t.id, p: null, t: 'Colas para el primer partido: un señor lleva tres días y ha venido a por pan', x: 'Dice que ya que está, se queda. Le han dado una bufanda.' });
  }
  for (const m of ledger(c).ok) out.push({ id: `f${m.p}${m.at}`, at: m.at, k: 'fichaje', p: m.p, team: m.t, t: `Oficial: ${P(m.p).n} ficha por el ${D.T[m.t].short}`, x: `El ${D.T[m.f].short} recibe ${money(m.v)}. ${m.v > 5e7 ? 'La tienda ya no tiene letras para más camisetas.' : 'Se presentó con bufanda y una sonrisa de foto de carné.'}`, n: m.n });
  for (const s of c.stories) out.push({ ...s, k: 'tuya', mine: 1 });
  if (isShared(c)) for (const x of roster.list) if (x.pk !== roster.me) for (const s of x.stories || []) out.push({ ...s, id: `${x.pk.slice(0, 8)}${s.id}`, k: 'amigo', by: x.name });
  return out.filter((x) => x.at <= now).sort((a, b) => b.at - a.at).slice(0, limit);
}
export const unread = (c = C()) => feed(40, c).filter((x) => x.at > c.read && !x.mine).length;
export const totalGoals = (r) => sum(r.s);
