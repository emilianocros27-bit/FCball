import { esc, untilText, hour } from '../core/util.js';
import { state } from '../core/store.js';
import { D, P } from '../core/data.js';
import { C, openRound, kickoff, pending, myMatch, myNext, matchNow, table, scorers, realXI, finished, roster, humanOf, ledger, received, deadline } from '../core/career.js';
import { feed } from '../core/news.js';
import { mount, photo, teamCrest, icon, money, formChips } from '../core/ui.js';
import { summaryOf } from '../core/finanzas.js';
import { enter, leave } from './entrar.js';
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
    if (pend.length) return `<button class="tile hero" data-act="play" data-first ${st}>${face}<span class="t-txt">${teamCrest(rv, 'h-c')}<strong>${pend.length > 1 ? `${pend.length} partidos te esperan` : `Contra el ${esc(rv.short)}`}</strong><span>${pend.length > 1 ? `El primero, contra el ${esc(rv.short)} ${where}. ` : `Jornada ${n}, ${where}. `}Tienes ${untilText(deadline(n, c) - now)} para jugarlo.</span><span class="btn big">${icon('play')}Jugar ahora</span></span></button>`;
    if (finished(c)) return `<a class="tile hero" href="#jornada" data-first ${st}>${face}<span class="t-txt"><strong>Temporada terminada: ${i + 1}.º</strong><span>Mira el resumen de la liga.</span><span class="btn big">Ver el resumen</span></span></a>`;
    const nx = o < 38 ? kickoff(o + 1, c) : 0;
    return `<a class="tile hero" href="#jornada" data-first ${st}>${face}<span class="t-txt">${rv ? teamCrest(rv, 'h-c') : ''}<strong>${rv ? `${esc(rv.short)}, en ${untilText(nx - now)}` : 'Has jugado todo'}</strong><span>${pos}${rv ? `Jornada ${n}, ${where}. ${o ? 'Prepara el once mientras.' : 'El mercado ya está abierto.'}` : 'Faltan los partidos de los demás.'}</span><span class="btn big">Ver la jornada</span></span></a>`;
  }
  function jornada() {
    const now = Date.now(), n = Math.max(1, openRound(c, now)), k = { in: 0, wait: 1, post: 2, pre: 3 }, my = (o) => +(o.m.h === c.club || o.m.a === c.club), ms = D.R[n].matches.map((m) => ({ m, x: matchNow(n, m, c, now) })).sort((a, b) => my(b) - my(a) || k[a.x.state] - k[b.x.state]), live = ms.filter((o) => o.x.state === 'in').length;
    return `<a class="tile t-jor" href="#jornada"><span class="t-txt"><strong>${live ? `${live} en directo` : `Jornada ${n}`}</strong><span class="mini ms">${ms.slice(0, 4).map(({ m, x }) => `<span>${teamCrest(D.T[m.h])}<em>${D.T[m.h].abbr}</em><b class="k-${x.state}">${x.state === 'pre' ? hour(x.ko) : x.state === 'wait' ? (m.h === c.club || m.a === c.club ? 'Jugar' : 'Espera') : `${x.hs}-${x.as}`}</b><em>${D.T[m.a].abbr}</em>${teamCrest(D.T[m.a])}</span>`).join('')}</span></span></a>`;
  }
  function liga(tb) {
    const all = tb.map((r, i) => ({ r, i, h: r.t.id === c.club ? { name: state.profile.name, me: 1 } : humanOf(r.t.id, c) })).filter((x) => x.h), l = all.slice(0, 5);
    return `<a class="tile red t-liga" href="#jornada/tabla"><span class="t-txt"><strong>${all.length === 1 ? 'Un entrenador' : `${all.length} entrenadores`}</strong><span class="mini">${l.map((x) => `<span class="${x.h.me ? 'yo' : ''}"><b>${x.i + 1}</b>${teamCrest(x.r.t)}<em>${esc(x.h.name)}</em><b>${x.r.pts}</b></span>`).join('')}</span></span></a>`;
  }
  const render = () => {
    const tb = table(c), me = tb.findIndex((x) => x.t.id === c.club), from = Math.min(Math.max(0, me - 2), 15), view = [...(from > 0 ? [0] : []), ...Array.from({ length: from > 0 ? 5 : 6 }, (_, i) => i + from)].filter((i, k, a) => a.indexOf(i) === k && i < 20);
    const F = summaryOf(c), deals = [...ledger(c).ok].reverse().slice(0, 5), k = received(c).length, mine = roster.ready && roster.list.find((x) => x.pk === roster.me), clash = mine && roster.list.find((x) => x.club === c.club && x.pk !== roster.me && x.cat < mine.cat), s = scorers(c).goals.slice(0, 5), nw = feed(3, c);
    return `<h1 class="sr">Inicio</h1>${clash ? `<p class="warn">${esc(clash.name)} cogió antes el ${esc(D.T[c.club].short)}. Elige otro club para seguir. <button class="btn sm" data-act="reclub">Elegir otro club</button></p>` : ''}<div class="hub">${hero(tb)}
      <a class="tile t-news" href="#noticias">${nw[0] ? art(nw[0]) : ''}<span class="t-txt"><strong>${esc(nw[0]?.t || 'Aún no hay noticias')}</strong><span>${nw[0] ? `${ago(nw[0].at)}. Lee La Gaceta.` : ''}</span></span></a>
      ${jornada()}${liga(tb)}
      <a class="tile ph draft" href="#mercado${k ? '/ofertas' : ''}"><span class="t-txt"><strong>${k ? (k === 1 ? 'Tienes una oferta' : `Tienes ${k} ofertas`) : 'Mercado'}</strong><span>${k ? 'Otro entrenador quiere a un jugador tuyo.' : 'Ficha, vende y negocia con los demás.'}</span></span></a>
      <a class="tile ph cromos" href="#finanzas"><span class="t-txt"><strong>${money(F.cash)}</strong><span>En caja. Tu plantilla vale ${money(F.value)}.</span></span></a></div>
    <div class="three"><section class="panel"><div class="row between"><h2>Clasificación</h2><a href="#jornada/tabla">Ver entera</a></div><table><thead><tr><th></th><th>Equipo</th><th class="n">PJ</th><th>Racha</th><th class="n">Pts</th></tr></thead><tbody>${view.map((i) => { const r = tb[i]; return `<tr class="${i === me ? 'me-row' : ''}"><td class="num">${i + 1}</td><td><span class="row" style="gap:8px;flex-wrap:nowrap">${teamCrest(r.t)}${esc(r.t.short)}</span></td><td class="n">${r.pj}</td><td>${formChips(r.form)}</td><td class="n"><b>${r.pts}</b></td></tr>`; }).join('')}</tbody></table></section>
      <section class="panel"><div class="row between"><h2>Goleadores</h2><a href="#jornada/goles">Ver todos</a></div>${s.length ? `<div class="tops">${s.map(({ p, n }) => `<button data-act="open" data-id="${p.id}"><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="grow"><strong>${esc(p.n)}</strong><small>${esc(nowP(p.id).team.short)}</small></span><b class="num pts">${n}</b></button>`).join('')}</div>` : '<p class="empty">Todavía no se ha marcado ningún gol.</p>'}</section>
      <section class="panel"><div class="row between"><h2>Últimos traspasos</h2><a href="#mercado/transacciones">Ver todos</a></div>${deals.length ? `<div class="tops">${deals.map((m) => { const p = P(m.p); return `<button data-act="open" data-id="${m.p}"><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="grow"><strong>${esc(p.n)}</strong><small>${esc(D.T[m.f].short)} a ${esc(D.T[m.t].short)}</small></span><b class="num">${money(m.v)}</b></button>`; }).join('')}</div>` : '<p class="empty">Nadie ha fichado todavía. Puedes ser el primero.</p>'}</section></div>`;
  };
  const M = mount(el, render, {
    play: async () => { await playNext(); M.draw(); },
    reclub: async () => { await leave(); await enter('Elige otro club'); location.reload(); },
    open: (d) => sheet(d.id),
  });
  const re = () => { if (!document.hidden && !document.querySelector('dialog[open]')) M.draw(); }, iv = setInterval(re, 15000);
  addEventListener('liga', re);
  return () => { clearInterval(iv); removeEventListener('liga', re); M.off(); };
}
