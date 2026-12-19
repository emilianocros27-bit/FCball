import { esc, untilText, int, hour } from '../core/util.js';
import { state } from '../core/store.js';
import { D, P } from '../core/data.js';
import { C, openRound, kickoff, pending, myMatch, myNext, matchNow, table, scorers, squad, realXI, isShared, finished, roster, humanOf } from '../core/career.js';
import { feed } from '../core/news.js';
import { mount, card, photo, teamCrest, icon, coins, toast, formChips } from '../core/ui.js';
import { dailyStatus, claimDaily, goalsView, claimGoal } from '../core/rewards.js';
import { owned } from '../core/packs.js';
import { sheet, now as nowP } from '../core/players.js';
import { playNext } from './jornada.js';
import { art, ago } from './noticias.js';

export default function (el) {
  const c = C();
  function hero(tb) {
    const now = Date.now(), pend = pending(c), o = openRound(c, now), t = D.T[c.club], i = tb.findIndex((x) => x.t.id === c.club), n = pend[0] || myNext(c), m = n && myMatch(n, c), rv = m && D.T[m.h === c.club ? m.a : m.h];
    const xi = c.xi.filter(Boolean).map(P), top = (xi.length > 3 ? xi : realXI(c.club)).filter((p) => p.photo).sort((a, b) => b.ovr - a.ovr).slice(0, 3), where = m && (m.h === c.club ? 'en casa' : 'fuera');
    const face = `<span class="hero-f">${[top[1], top[0], top[2]].filter(Boolean).map((p) => photo(p)).join('')}</span>`, pos = tb[i].pj ? `Vas ${i + 1}.º con ${tb[i].pts} puntos. ` : '';
    const st = `style="--c1:${t.c1};--c2:${t.c2}"`;
    if (pend.length) return `<button class="tile hero" data-act="play" data-first ${st}>${face}<span class="t-txt">${teamCrest(rv, 'h-c')}<strong>${pend.length > 1 ? `${pend.length} partidos te esperan` : `Contra el ${esc(rv.short)}`}</strong><span>${pend.length > 1 ? `El primero, contra el ${esc(rv.short)} ${where}. ` : `Jornada ${n}, ${where}. `}${pos}</span><span class="btn big">${icon('play')}Jugar ahora</span></span></button>`;
    if (finished(c)) return `<a class="tile hero" href="#jornada" data-first ${st}>${face}<span class="t-txt"><strong>Temporada terminada: ${i + 1}.º</strong><span>Mira el resumen y cobra el premio.</span><span class="btn big">Ver el resumen</span></span></a>`;
    const nx = o < 38 ? kickoff(o + 1, c) : 0;
    return `<a class="tile hero" href="#jornada" data-first ${st}>${face}<span class="t-txt">${rv ? teamCrest(rv, 'h-c') : ''}<strong>${rv ? `${esc(rv.short)}, en ${untilText(nx - now)}` : 'Has jugado todo'}</strong><span>${pos}${rv ? `Jornada ${n}, ${where}. ${isShared(c) ? 'Prepara el once mientras.' : 'Puedes adelantarla si no quieres esperar.'}` : 'Faltan los partidos de los demás.'}</span><span class="btn big">Ver la jornada</span></span></a>`;
  }
  function jornada() {
    const now = Date.now(), n = Math.max(1, openRound(c, now)), k = { in: 0, wait: 1, post: 2, pre: 3 }, my = (o) => +(o.m.h === c.club || o.m.a === c.club), ms = D.R[n].matches.map((m) => ({ m, x: matchNow(n, m, c, now) })).sort((a, b) => my(b) - my(a) || k[a.x.state] - k[b.x.state]), live = ms.filter((o) => o.x.state === 'in').length;
    return `<a class="tile t-jor" href="#jornada"><span class="t-txt"><strong>${live ? `${live} en directo` : `Jornada ${n}`}</strong><span class="mini ms">${ms.slice(0, 4).map(({ m, x }) => `<span>${teamCrest(D.T[m.h])}<em>${D.T[m.h].abbr}</em><b class="k-${x.state}">${x.state === 'pre' ? hour(x.ko) : x.state === 'wait' ? 'Jugar' : `${x.hs}-${x.as}`}</b><em>${D.T[m.a].abbr}</em>${teamCrest(D.T[m.a])}</span>`).join('')}</span></span></a>`;
  }
  function liga(tb) {
    if (!isShared(c)) return `<a class="tile red t-liga" href="#liga"><span class="t-txt"><strong>${state.leagues.length ? 'Tus ligas con amigos' : 'Juega con tus amigos'}</strong><span>${state.leagues.length ? 'Cambia de temporada cuando quieras.' : 'Cada uno con un club, en la misma liga.'}</span></span>${icon('cup', 'big-i')}</a>`;
    const l = tb.map((r, i) => ({ r, i, h: r.t.id === c.club ? { name: state.profile.name, me: 1 } : humanOf(r.t.id, c) })).filter((x) => x.h).slice(0, 5);
    return `<a class="tile red t-liga" href="#liga"><span class="t-txt"><strong>${esc(roster.name || 'Tu liga')}</strong><span class="mini">${l.map((x) => `<span class="${x.h.me ? 'yo' : ''}"><b>${x.i + 1}</b>${teamCrest(x.r.t)}<em>${esc(x.h.name)}</em><b>${x.r.pts}</b></span>`).join('')}</span></span></a>`;
  }
  const render = () => {
    const tb = table(c), me = tb.findIndex((x) => x.t.id === c.club), from = Math.min(Math.max(0, me - 2), 15), view = [...(from > 0 ? [0] : []), ...Array.from({ length: from > 0 ? 5 : 6 }, (_, i) => i + from)].filter((i, k, a) => a.indexOf(i) === k && i < 20);
    const d = dailyStatus(), gs = goalsView().filter((g) => !g.claimed).sort((a, b) => b.done - a.done || b.v / b.need - a.v / a.need), best = owned()[0], s = scorers(c).goals.slice(0, 5), nw = feed(3, c);
    return `<h1 class="sr">Inicio</h1><div class="hub">${hero(tb)}
      <a class="tile t-news" href="#noticias">${nw[0] ? art(nw[0]) : ''}<span class="t-txt"><strong>${esc(nw[0]?.t || 'Aún no hay noticias')}</strong><span>${nw[0] ? `${ago(nw[0].at)}. Lee La Gaceta o escribe tú una.` : 'Escribe tú la primera.'}</span></span></a>
      ${jornada()}${liga(tb)}
      <a class="tile ph draft" href="#draft"><span class="t-txt"><strong>${state.draft?.phase === 'cup' ? 'Sigue tu copa' : 'Draft'}</strong><span>Elige un once entre cracks y gana cuatro partidos seguidos.</span></span></a>
      <a class="tile ph cromos" href="#club"><span class="t-txt"><strong>Cromos</strong><span>${state.albumPct || 0} % del álbum</span></span>${best ? card(best, { size: 's' }) : ''}</a></div>
    <div class="three"><section class="panel"><div class="row between"><h2>Clasificación</h2><a href="#jornada/tabla">Ver entera</a></div><table><thead><tr><th></th><th>Equipo</th><th class="n">PJ</th><th>Racha</th><th class="n">Pts</th></tr></thead><tbody>${view.map((i) => { const r = tb[i]; return `<tr class="${i === me ? 'me-row' : ''}"><td class="num">${i + 1}</td><td><span class="row" style="gap:8px;flex-wrap:nowrap">${teamCrest(r.t)}${esc(r.t.short)}</span></td><td class="n">${r.pj}</td><td>${formChips(r.form)}</td><td class="n"><b>${r.pts}</b></td></tr>`; }).join('')}</tbody></table></section>
      <section class="panel"><div class="row between"><h2>Goleadores</h2><a href="#jornada/goles">Ver todos</a></div>${s.length ? `<div class="tops">${s.map(({ p, n }) => `<button data-act="open" data-id="${p.id}"><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="grow"><strong>${esc(p.n)}</strong><small>${esc(nowP(p.id).team.short)}</small></span><b class="num pts">${n}</b></button>`).join('')}</div>` : '<p class="empty">Todavía no se ha marcado ningún gol.</p>'}</section>
      <section class="panel"><h2>Premios</h2><ul class="prizes"><li><span class="grow"><strong>Premio del día</strong><small>${d.ready ? d.streak > 1 ? `${d.streak} días seguidos` : 'Entra cada día y sube' : `Racha de ${d.streak} ${d.streak === 1 ? 'día' : 'días'}. Vuelve mañana.`}</small></span><button class="btn sm gold" data-act="daily"${d.ready ? '' : ' disabled'}>${d.ready ? `Cobrar ${int(d.coins)}` : 'Cobrado'}</button></li>
      ${gs.slice(0, Math.max(3, gs.filter((g) => g.done).length)).map((g) => `<li><span class="grow"><strong>${g.text}</strong>${g.done ? '<small>Conseguido</small>' : `<span class="bar"><u style="width:${(g.v / g.need) * 100}%"></u></span><small>${g.v} de ${g.need}</small>`}</span>${g.done ? `<button class="btn sm gold" data-act="goal" data-id="${g.id}">Cobrar ${int(g.coins)}</button>` : coins(g.coins)}</li>`).join('')}</ul></section></div>`;
  };
  const M = mount(el, render, {
    play: async () => { await playNext(); M.draw(); },
    daily: () => { const n = claimDaily(); if (n) toast(`${int(n)} monedas del premio diario.`, 'coin'); M.draw(); },
    goal: (d) => { const n = claimGoal(d.id); if (n) toast(`${int(n)} monedas.`, 'coin'); M.draw(); },
    open: (d) => sheet(d.id),
  });
  const re = () => { if (!document.hidden && !document.querySelector('dialog[open]')) M.draw(); }, iv = setInterval(re, 15000);
  addEventListener('liga', re);
  return () => { clearInterval(iv); removeEventListener('liga', re); M.off(); };
}
