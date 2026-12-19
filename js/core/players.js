// Ficha de jugador y lista filtrable: las comparten mercado y equipo.
import { esc, money, fold, desc, by } from './util.js';
import { D, P, POS, POS_NAME, ATT, ATT_GK, ATT_NAME, STATUS } from './data.js';
import { C, teamOf, fit, scorers, energy } from './career.js';
import { wage } from './finanzas.js';
import { card, photo, teamCrest, statusTag, modal, icon } from './ui.js';
import { sfx } from './audio.js';

/** Jugador con el club en el que está en esta temporada. */
export const now = (id) => { const c = C(), t = c ? teamOf(id, c) : P(id).t; return c && t === c.club ? fit(id, c) : { ...P(id), team: D.T[t] || P(id).team, t }; };
/** Ventana con todo sobre un jugador. actions: [{id,label,cls,run}] */
export function sheet(id, actions = [], plain = false) {
  const p = plain ? P(id) : now(id), names = p.pos === 'POR' ? ATT_GK : ATT, mine = !plain && C() && p.t === C().club, st = C() ? scorers() : { g: {}, a: {} };
  return modal(`<div class="sheet"><div class="sheet-l">${card(p, { size: 'l', att: true })}</div><div class="sheet-r">
    <h2>${esc(p.n)}</h2><p class="muted">${POS_NAME[p.pos]} del ${esc(p.team.name || p.team.short)}${p.num ? `, dorsal ${p.num}` : ''}${p.age ? `, ${p.age} años` : ''}${p.natName ? `, ${esc(p.natName)}` : ''}</p>
    ${p.status !== 'ok' && STATUS[p.status] ? `<p class="warn">${statusTag(p)} ${esc(STATUS[p.status])}${p.note ? `. ${esc(p.note)}` : ''}</p>` : ''}
    <dl class="kpis"><div><dt>Valor</dt><dd>${money(p.price)}</dd></div><div><dt>Goles</dt><dd>${st.g[id] || 0}</dd></div><div><dt>Asistencias</dt><dd>${st.a[id] || 0}</dd></div><div><dt>${mine ? 'Energía' : 'Media'}</dt><dd>${mine ? `${energy(id)} %` : p.ovr}</dd></div></dl>
    <p class="note">${{ tm: 'Valor de mercado real según Transfermarkt, septiembre de 2026.', prensa: 'Valor de mercado publicado en prensa en 2026.', est: 'Valor estimado: no hay una cifra pública reciente.' }[p.pq] || ''} Cobra unos ${money(wage(p))} al año.</p><h3>Cualidades</h3><div class="att-l">${names.map((k, i) => `<div><span>${ATT_NAME[k]}</span><i><u style="width:${p.att[i]}%"></u></i><b>${p.att[i]}</b></div>`).join('')}</div>
    ${actions.length ? `<div class="row end">${actions.map((a) => `<button class="btn ${a.cls || ''}" data-act="run" data-id="${a.id}"${a.off ? ' disabled' : ''}>${esc(a.label)}</button>`).join('')}</div>` : ''}</div></div>`,
  { cls: 'wide', label: p.n, acts: { run: (d, _, m) => { m.close(); actions.find((a) => a.id === d.id)?.run(); } } });
}

const SORTS = { ovr: ['Mejor media', desc((p) => p.ovr)], caro: ['Más caros', desc((p) => p.price)], barato: ['Más baratos', by((p) => p.price)], joven: ['Más jóvenes', by((p) => p.age || 99)] };
/** Estado y pintado de una lista con filtros. */
export function listing({ pos = '', lockPos = false, sort = 'ovr', max = 0, pool = () => D.players.filter((p) => p.status !== 'baja') } = {}) {
  const f = { q: '', pos, team: '', sort, max, n: 30, okOnly: false };
  const get = () => { const q = fold(f.q.trim()); return pool().filter((p) => (!f.pos || p.pos === f.pos) && (!f.team || p.t === f.team) && (!f.max || p.price <= f.max) && (!f.okOnly || p.status === 'ok') && (!q || q.split(/\s+/).every((w) => p.key.includes(w)))).sort((a, b) => SORTS[f.sort][1](a, b) || b.ovr - a.ovr); };
  const filters = () => `<div class="filters"><label class="q"><span class="sr">Buscar jugador o equipo</span>${icon('search')}<input id="lq" type="search" data-in="lq" placeholder="Jugador o equipo" value="${esc(f.q)}" autocomplete="off"></label>
    ${lockPos ? '' : `<div class="chips" role="group" aria-label="Posición">${['', ...POS].map((k) => `<button class="chip" data-act="lpos" data-id="${k}" aria-pressed="${f.pos === k}">${k || 'Todos'}</button>`).join('')}</div>`}
    <label><span class="sr">Equipo</span><select id="lt" data-in="lteam"><option value="">Todos los equipos</option>${[...D.teams].sort((a, b) => a.short.localeCompare(b.short, 'es')).map((t) => `<option value="${t.id}"${f.team === t.id ? ' selected' : ''}>${esc(t.short)}</option>`).join('')}</select></label>
    <label><span class="sr">Ordenar por</span><select id="ls" data-in="lsort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${f.sort === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label><span class="sr">Precio máximo</span><select id="lm" data-in="lmax"><option value="0">Cualquier precio</option>${[1, 3, 5, 10, 20, 40, 80].map((m) => `<option value="${m}e6"${f.max === m * 1e6 ? ' selected' : ''}>Hasta ${m} M€</option>`).join('')}${f.max && ![1, 3, 5, 10, 20, 40, 80].includes(f.max / 1e6) ? `<option value="${f.max}" selected>Hasta ${money(f.max)}</option>` : ''}</select></label></div>`;
  const rows = (btn) => {
    const l = get();
    return `<div class="plist">${l.slice(0, f.n).map((p) => { const b = btn(p); return `<div class="prow"><button class="pinfo" data-act="open" data-id="${p.id}" aria-label="Ver ficha de ${esc(p.n)}"><span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span><span class="who"><strong>${esc(p.n)} ${statusTag(p)}</strong><span>${teamCrest(p.team)}${p.pos}${p.age ? `<span>${p.age} años</span>` : ''}</span></span></button>
      <span class="ov t-${p.ovr >= 85 ? 'crack' : p.ovr >= 78 ? 'oro' : p.ovr >= 71 ? 'plata' : 'bronce'}">${p.ovr}</span><span class="c num"><b>${money(p.price)}</b><small>${p.pq === 'est' ? 'estimado' : 'valor'}</small></span>
      <button class="btn sm ${b.cls || ''}" data-act="${b.act}" data-id="${p.id}" aria-label="${esc(b.label)}: ${esc(p.n)}"${b.why ? ` aria-disabled="true" title="${esc(b.why)}"` : ''}>${b.label}</button></div>`; }).join('')}</div>
      ${l.length ? '' : '<div class="empty"><p>Ningún jugador cumple esos filtros.</p><button class="btn sec" data-act="lreset">Quitar filtros</button></div>'}
      ${l.length > f.n ? `<div class="row" style="justify-content:center;margin-top:14px"><button class="btn ghost" data-act="lmore">Ver más (quedan ${l.length - f.n})</button></div>` : ''}`;
  };
  const acts = (draw) => ({
    lq: (_, b) => { f.q = b.value; f.n = 30; draw(); }, lpos: (d) => { sfx('move'); f.pos = d.id; f.n = 30; draw(); }, lteam: (_, b) => { f.team = b.value; f.n = 30; draw(); },
    lsort: (_, b) => { f.sort = b.value; f.n = 30; draw(); }, lmax: (_, b) => { f.max = +b.value; f.n = 30; draw(); }, lmore: () => { f.n += 30; draw(); },
    lreset: () => { Object.assign(f, { q: '', team: '', max: 0, n: 30 }); if (!lockPos) f.pos = ''; draw(); },
  });
  return { f, filters, rows, acts };
}
