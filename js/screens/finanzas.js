// Las cuentas del club: caja, ingresos, gastos, sueldos y movimientos.
import { esc, money, desc, sum } from '../core/util.js';
import { D } from '../core/data.js';
import { C, openRound } from '../core/career.js';
import { summaryOf, KIND, wage } from '../core/finanzas.js';
import { mount, photo } from '../core/ui.js';
import { sheet, now as nowP } from '../core/players.js';
import { ago } from './noticias.js';

const signed = (v) => (Math.abs(v) < 5e4 ? money(0) : `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`);
export default function (el) {
  const c = C(); let lim = 12;
  const rows = (l, total, cls) => `<ul class="acc">${l.map(([k, v]) => `<li><span>${KIND[k]}</span><b class="num">${money(Math.abs(v))}</b><i class="${cls}" style="width:${Math.max(1, (Math.abs(v) / total) * 100)}%"></i></li>`).join('')}</ul>`;
  /** Resultado de cada jornada: barras por encima o por debajo de cero. */
  function chart(F) {
    const o = openRound(c), by = new Map(); for (const x of F.mv) { const n = Math.max(1, x.n); by.set(n, (by.get(n) || 0) + x.v); }
    const from = Math.max(1, o - 15), ns = Array.from({ length: o - from + 1 }, (_, i) => from + i), vs = ns.map((n) => by.get(n) || 0), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), span = hi - lo || 1, zero = (hi / span) * 100;
    if (o < 2) return '';
    return `<section class="panel"><h2>Resultado por jornada</h2><p class="note">Ingresos menos gastos, traspasos incluidos. La raya es el cero.</p><div class="net" style="--z:${zero}%">${ns.map((n, i) => `<button class="nb" aria-label="Jornada ${n}: ${signed(vs[i])}" data-tip="Jornada ${n}: ${signed(vs[i])}"><i class="${vs[i] < 0 ? 'neg' : 'pos'}" style="height:${Math.max(0.8, (Math.abs(vs[i]) / span) * 100)}%;${vs[i] < 0 ? `top:${zero}%` : `bottom:${100 - zero}%`}"></i></button>`).join('')}</div><div class="net-x num" aria-hidden="true"><span>Jornada ${from}</span><span>Jornada ${o}</span></div></section>`;
  }
  const render = () => {
    const F = summaryOf(c), top = [...F.list].sort(desc(wage)).slice(0, 8), mv = [...F.mv].reverse(), net = F.tin - F.tout;
    return `<div class="head"><h1>Finanzas</h1><p>Las cuentas del ${esc(D.T[c.club].name)}.</p></div>
    <dl class="kpis money"><div class="big"><dt>En caja</dt><dd>${money(F.cash)}</dd><small>${F.free < F.cash ? `${money(F.cash - F.free)} reservados en ofertas` : F.cash < 0 ? 'En números rojos: no puedes fichar hasta vender' : 'Disponible para fichar'}</small></div><div><dt>Balance de la temporada</dt><dd>${signed(net)}</dd><small>Empezaste con ${money(F.start)}</small></div><div><dt>Valor de la plantilla</dt><dd>${money(F.value)}</dd><small>${F.list.length} jugadores</small></div><div><dt>Sueldos al año</dt><dd>${money(F.wages)}</dd><small>${money(F.wages / 38)} por jornada</small></div></dl>
    <div class="two"><section class="panel"><div class="row between"><h2>Ingresos</h2><b class="num">${money(F.tin)}</b></div>${F.inc.length ? rows(F.inc, F.tin, 'pos') : '<p class="empty">Los primeros ingresos llegan con la jornada 1.</p>'}</section><section class="panel"><div class="row between"><h2>Gastos</h2><b class="num">${money(Math.abs(F.tout))}</b></div>${F.exp.length ? rows(F.exp, F.tout, 'neg') : '<p class="empty">Los sueldos se pagan en cada jornada.</p>'}</section></div>
    ${chart(F)}
    <div class="two"><section class="panel"><h2>Movimientos</h2>${mv.length ? `<ul class="prizes">${mv.slice(0, lim).map((x) => `<li><span class="grow"><strong>${KIND[x.k]}</strong><small>${x.text ? `${esc(x.text)}. ` : ''}${x.n ? `Jornada ${x.n}` : 'Pretemporada'}, ${ago(x.at).toLowerCase()}</small></span><b class="num ${x.v < 0 ? '' : 'in'}">${signed(x.v)}</b></li>`).join('')}</ul>${mv.length > lim ? '<button class="btn sec" data-act="more" style="margin-top:12px">Ver más movimientos</button>' : ''}` : '<p class="empty">Aún no hay movimientos.</p>'}</section>
    <section class="panel"><h2>Sueldos más altos</h2><div class="tops">${top.map((p) => `<button data-act="open" data-id="${p.id}"><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="grow"><strong>${esc(p.n)}</strong><small>Vale ${money(nowP(p.id).price)}</small></span><b class="num">${money(wage(p))}</b></button>`).join('')}</div><p class="note">Los ocho suman ${money(sum(top, wage))} al año. Los sueldos son una estimación a partir del valor de mercado.</p></section></div>`;
  };
  const M = mount(el, render, { more: () => { lim += 15; M.draw(); }, open: (d) => sheet(d.id) });
  const re = () => { if (!document.hidden && !document.querySelector('dialog[open]')) M.draw(); }, iv = setInterval(re, 60000);
  addEventListener('liga', re);
  return () => { clearInterval(iv); removeEventListener('liga', re); M.off(); };
}
