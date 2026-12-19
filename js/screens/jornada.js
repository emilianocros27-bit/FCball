import { esc, untilText, hour, day, low } from '../core/util.js';
import { state, earn } from '../core/store.js';
import { D, P, POS, POS_PLURAL } from '../core/data.js';
import { C, openRound, kickoff, matchNow, pending, setup, finishMatch, advance, table, scorers, humanOf, myMatch, squad, isShared, result, finished, nextSeason, objective } from '../core/career.js';
import { mount, card, teamCrest, photo, formChips, modal, toast, icon, confetti } from '../core/ui.js';
import { sheet, now as nowP } from '../core/players.js';
import { playMatch } from './partido.js';
import { winner, quick } from '../core/sim.js';
import { sfx } from '../core/audio.js';

let playing = false;
/** Juega el partido pendiente más antiguo. Devuelve true si se ha jugado. */
export async function playNext() {
  const c = C(), n = pending(c)[0];
  if (!n || playing) return false;
  playing = true;
  try {
    const lv = c.live?.n === n && c.live.log.length ? c.live : (c.live = { n, log: [] });
    if (lv.log.length) { c.f = lv.f; c.xi = [...lv.xi]; c.ment = lv.ment; }
    const s = setup(n, c); if (!lv.log.length) Object.assign(lv, { f: c.f, xi: [...c.xi], ment: c.ment });
    const r = await playMatch({ ...s, live: lv });
    if (!r) return false;
    if (result(n, c)) { toast(`${s.rival?.name || 'Tu rival'} ya había jugado este partido. Vale su resultado.`); return true; }
    const note = finishMatch(n, r, s.mySide, c), w = winner(r), prize = w === s.mySide ? 300 : w < 0 ? 150 : 80;
    earn(prize, 'career');
    toast(`${w === s.mySide ? 'Tres puntos' : w < 0 ? 'Un punto' : 'Sin puntos'} y ${prize} monedas.${note.some((x) => x.k === 'inj') ? ` ${P(note.find((x) => x.k === 'inj').p).n} se ha lesionado.` : ''}`, 'coin');
    return true;
  } finally { playing = false; }
}
/** Resuelve sin verlos todos los pendientes menos el último. */
function simAll(c) {
  let k = 0;
  while (pending(c).length > 1) { const n = pending(c)[0]; delete c.live; const s = setup(n, c), r = quick(s.home, s.away, s.seed), w = winner(r); finishMatch(n, r, s.mySide, c); earn(w === s.mySide ? 150 : w < 0 ? 80 : 40, 'career'); k++; }
  return k;
}
export default function (el, [arg]) {
  const c = C(), first = Math.max(1, openRound(c));
  let n = D.R[+arg] ? +arg : first, tab = ['tabla', 'goles'].includes(arg) ? arg : 'partidos', open = null;
  const goalList = (x, side) => x.goals.filter((g) => g[1] === side).map((g) => `<button data-act="open" data-id="${g[2]}"><span class="av" style="--c1:${P(g[2]).team.c1};--c2:${P(g[2]).team.c2}">${photo(P(g[2]))}</span><span class="grow"><strong>${esc(P(g[2]).n)}</strong><small>Minuto ${g[0]}${g[3] ? `, pase de ${esc(P(g[3]).n)}` : ''}</small></span></button>`).join('');
  const row = (m, now) => {
    const h = D.T[m.h], a = D.T[m.a], x = matchNow(n, m, c, now), my = m.h === c.club || m.a === c.club, who = x.state === 'wait' && !my ? x.who?.name : '';
    const mid = x.state === 'pre' ? `<b>${hour(x.ko)}</b><small>${day(x.ko)}</small>` : x.state === 'wait' ? `<b>${my ? 'Te toca' : '–'}</b><small>${my ? 'Pulsa jugar' : `Espera a ${esc(who || '')}`}</small>` : `<b>${x.hs} - ${x.as}</b><small>${x.state === 'in' ? `${x.min}’` : 'Final'}</small>`;
    const hu = (t) => { const o = humanOf(t, c); return o ? `<small class="own">${esc(o.name)}</small>` : t === c.club ? '<small class="own">Tú</small>' : ''; };
    return `<li class="k-${x.state} ${my ? 'mio' : ''}"><button class="m-row" data-act="match" data-id="${m.id}" aria-expanded="${open === m.id}"><span class="tm"><span>${esc(h.short)}${hu(m.h)}</span>${teamCrest(h)}</span><span class="sc num">${mid}</span><span class="tm r">${teamCrest(a)}<span>${esc(a.short)}${hu(m.a)}</span></span></button>${open === m.id ? `<div class="m-det">${x.goals?.length ? `<div>${goalList(x, 0)}</div><div>${goalList(x, 1)}</div>` : `<p class="note">${x.state === 'pre' ? `Empieza en ${untilText(x.ko - now)}.` : x.state === 'wait' ? 'Todavía no se ha jugado.' : 'Sin goles por ahora.'}</p>`}</div>` : ''}</li>`;
  };
  const V = {
    partidos: (now) => {
      const r = D.R[n], o = openRound(c, now), pend = pending(c), nx = o < 38 ? kickoff(o + 1, c) : 0, ms = [...r.matches].sort((a, b) => (b.h === c.club || b.a === c.club) - (a.h === c.club || a.a === c.club)), liveN = r.matches.filter((m) => matchNow(n, m, c, now).state === 'in').length;
      const pm = pend.length ? myMatch(pend[0], c) : null;
      return `<div class="team-g jor-g"><section class="panel"><div class="row between"><h2>${liveN ? `${liveN} en directo` : 'Partidos'}</h2><div class="row"><button class="ib" data-act="go" data-id="-1" aria-label="Jornada anterior"${n <= 1 ? ' disabled' : ''}>‹</button><label><span class="sr">Ir a la jornada</span><select id="jn" data-in="jn">${D.rounds.map((x) => `<option value="${x.n}"${x.n === n ? ' selected' : ''}>Jornada ${x.n}</option>`).join('')}</select></label><button class="ib" data-act="go" data-id="1" aria-label="Jornada siguiente"${n >= 38 ? ' disabled' : ''}>›</button></div></div><ul class="matches">${ms.map((m) => row(m, now)).join('')}</ul></section>
      <aside class="side"><section class="panel turn">${pm ? `<h2>${pend.length > 1 ? `Tienes ${pend.length} partidos sin jugar` : 'Tienes partido'}</h2><div class="duel">${teamCrest(D.T[pm.h])}<span>Jornada ${pend[0]}</span>${teamCrest(D.T[pm.a])}</div><button class="btn big" data-act="play">${icon('play')}Jugar ${pend.length > 1 ? 'el primero' : 'ahora'}</button>${pend.length > 1 ? '<button class="btn sec" data-act="all">Jugar todos seguidos</button><button class="btn ghost" data-act="sim">Simular y jugar solo el último</button>' : ''}<p class="note">No caducan: se acumulan hasta que los juegues.</p>` : finished(c) ? `<h2>Temporada terminada</h2><button class="btn big gold" data-act="end">Ver el resumen</button>` : `<h2>Estás al día</h2><p>${nx ? `La jornada ${o + 1} empieza en ${untilText(nx - now)}.` : 'Solo faltan los partidos de los demás.'}</p>${nx && !isShared(c) ? '<button class="btn" data-act="adv">Adelantarla y jugar ya</button>' : ''}`}</section>
      <section class="panel clock"><h2>El reloj</h2><p class="muted">Arranca una jornada cada ${c.step / 36e5} horas, estés o no. Los otros partidos duran ${9} minutos y puedes verlos en directo.</p></section></aside></div>`;
    },
    tabla: (now) => { const tb = table(c, now); return `<section class="panel"><div style="overflow-x:auto"><table class="big-t"><thead><tr><th></th><th>Equipo</th><th class="n">PJ</th><th class="n">G</th><th class="n">E</th><th class="n">P</th><th class="n hide-s">GF</th><th class="n hide-s">GC</th><th class="n">DG</th><th class="hide-s">Últimos 5</th><th class="n">Pts</th></tr></thead><tbody>${tb.map((x, i) => `<tr class="${i < 4 ? 'z-ch' : i < 6 ? 'z-eu' : i > 16 ? 'z-de' : ''} ${x.t.id === c.club ? 'me-row' : ''}"><td class="num">${i + 1}</td><td><button class="lnk" data-act="team" data-id="${x.t.id}">${teamCrest(x.t)}<span>${esc(x.t.short)}${humanOf(x.t.id, c) ? ` <small class="own">${esc(humanOf(x.t.id, c).name)}</small>` : ''}</span></button></td><td class="n">${x.pj}</td><td class="n">${x.g}</td><td class="n">${x.e}</td><td class="n">${x.p}</td><td class="n hide-s">${x.gf}</td><td class="n hide-s">${x.gc}</td><td class="n">${x.gf - x.gc}</td><td class="hide-s">${formChips(x.form)}</td><td class="n"><b>${x.pts}</b></td></tr>`).join('')}</tbody></table></div><p class="note">Azul, puestos de Champions. Celeste, puestos europeos. Rojo, descenso. Toca un equipo para ver su plantilla.</p></section>`; },
    goles: (now) => { const s = scorers(c, now), col = (t, l, u) => `<section class="panel"><h2>${t}</h2>${l.length ? `<div class="tops">${l.slice(0, 15).map(({ p, n: k }, i) => `<button data-act="open" data-id="${p.id}"><b class="num" style="width:22px">${i + 1}</b><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="grow"><strong>${esc(p.n)}</strong><small>${esc(nowP(p.id).team.short)}</small></span><b class="num pts" aria-label="${k} ${u}">${k}</b></button>`).join('')}</div>` : '<p class="empty">Todavía no hay.</p>'}</section>`; return `<div class="two">${col('Goleadores', s.goals, 'goles')}${col('Asistentes', s.assists, 'asistencias')}</div>`; },
  };
  const render = () => `<div class="head"><h1>${{ partidos: `Jornada ${n}`, tabla: 'Clasificación', goles: 'Goles y asistencias' }[tab]}</h1><div class="chips" role="group" aria-label="Vista">${[['partidos', 'Partidos'], ['tabla', 'Clasificación'], ['goles', 'Goles']].map(([k, t]) => `<button class="chip" data-act="tab" data-id="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div></div>${V[tab](Date.now())}`;
  const M = mount(el, render, {
    tab: (d) => { tab = d.id; sfx('move'); M.draw(); }, go: (d) => { n = Math.min(38, Math.max(1, n + +d.id)); open = null; sfx('move'); M.draw(); }, jn: (_, b) => { n = +b.value; open = null; M.draw(); },
    match: (d) => { open = open === d.id ? null : d.id; sfx('move'); M.draw(); }, open: (d) => sheet(d.id), team: (d) => squadModal(d.id),
    play: async () => { n = pending(c)[0]; await playNext(); M.draw(); }, all: async () => { while (pending(c).length) { n = pending(c)[0]; if (!(await playNext())) break; } M.draw(); },
    sim: () => { const k = simAll(c); n = pending(c)[0] || n; toast(`${k} ${k === 1 ? 'partido simulado' : 'partidos simulados'}, a mitad de monedas. Te queda el último.`); M.draw(); },
    adv: async () => { if (!advance(c)) return; n = openRound(c); sfx('whistle'); M.draw(); await playNext(); M.draw(); }, end: () => summary(() => { location.hash = 'inicio'; }),
  });
  const iv = setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]') && document.activeElement?.tagName !== 'SELECT') M.draw(); }, 5000);
  return () => { clearInterval(iv); M.off(); };
}
export function squadModal(id) {
  const t = D.T[id], ps = squad(id);
  modal(`<div class="row"><span class="big-crest">${teamCrest(t)}</span><div><h2>${esc(t.name)}</h2><p class="muted">${esc(t.venue || '')}</p></div></div>${POS.map((k) => `<h3 class="sep">${POS_PLURAL[k]}</h3><div class="cards wrap">${ps.filter((p) => p.pos === k).map((p) => `<button class="pk" data-act="open" data-id="${p.id}" aria-label="${esc(p.n)}">${card(nowP(p.id), { size: 's' })}</button>`).join('')}</div>`).join('')}`, { cls: 'wide', label: t.name, acts: { open: (d) => sheet(d.id) } });
}
export function summary(done) {
  const c = C(), tb = table(c), i = tb.findIndex((x) => x.t.id === c.club), s = scorers(c), o = objective(c.club), champ = i === 0, good = i + 1 <= o.pos, coins = champ ? 6000 : good ? 2500 : 800, pichi = s.goals[0];
  if (champ) confetti();
  modal(`<div class="signed"><h2>${champ ? 'Campeones de liga' : `${i + 1}.º de la liga`}</h2><span class="big-crest xl">${teamCrest(D.T[c.club])}</span><p>${good ? 'Objetivo cumplido' : 'No se cumplió el objetivo'}: ${low(o.text)}. ${tb[i].pts} puntos, ${tb[i].g} victorias y ${tb[i].gf} goles.</p>${pichi ? `<p>Máximo goleador: ${esc(pichi.p.n)}, con ${pichi.n}.</p>` : ''}<p>El campeón es el ${esc(tb[0].t.short)}.</p>${isShared(c) ? (c.paid ? '' : `<button class="btn big gold" data-act="pay">Cobrar ${coins} monedas</button>`) : `<button class="btn big gold" data-act="next">Cobrar ${coins} y empezar otra temporada</button>`}</div>`, { label: 'Resumen de la temporada', acts: {
    pay: (_, __, m) => { c.paid = 1; if (champ) state.counters.titles++; earn(coins, 'career'); m.close(); toast(`${coins} monedas.`, 'coin'); done(); },
    next: (_, __, m) => { if (champ) state.counters.titles++; nextSeason(); earn(coins, 'career'); m.close(); toast('Nueva temporada. Todos a cero.', 'coin'); done(); },
  } });
}
