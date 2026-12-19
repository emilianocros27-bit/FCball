import { esc, money, desc, untilText } from '../core/util.js';
import { D, P } from '../core/data.js';
import { C, ledger, asking, offer, humanOf, teamOf, squad, sent, received, accept, reject, withdraw, floorOf } from '../core/career.js';
import { free } from '../core/finanzas.js';
import { ago } from './noticias.js';
import { card, photo, mount, modal, toast, teamCrest, confetti } from '../core/ui.js';
import { listing, sheet, now } from '../core/players.js';
import { sfx } from '../core/audio.js';

export default function (el, [arg]) {
  const c = C(); let where = ledger(c).where, tab = ['ofertas', 'transacciones'].includes(arg) ? arg : 'fichar';
  const all = () => D.players.filter((p) => p.status !== 'baja').map((p) => { const t = where[p.id] ?? p.t; return t === p.t ? p : { ...p, t, team: D.T[t] }; });
  const L = listing({ sort: 'ovr', pool: () => all().filter((p) => p.t !== c.club) });
  const btn = (p) => ({ act: 'deal', label: 'Ofertar', cls: humanOf(p.t, c) ? 'sec' : 'gold' });
  function deal(id) {
    const p = now(id), h = humanOf(p.t, c), ask = h ? p.price : asking(id, c), step = ask > 2e7 ? 5e5 : 1e5, lo = h ? floorOf(id) : Math.round((ask * 0.5) / step) * step, hi = Math.max(lo, Math.min(Math.ceil((ask * (h ? 2 : 1.3)) / step) * step, Math.floor(free(c) / step) * step)); let v = Math.max(lo, Math.min(hi, Math.round((ask * (h ? 1 : 0.9)) / step) * step)), msg = '';
    const html = () => `<div class="deal">${card(p, { size: 'm' })}<div class="grow"><h2>Oferta por ${esc(p.n)}</h2><p class="muted">${h ? `Es del ${esc(p.team.short)}, que entrena ${esc(h.name)}. Vale ${money(p.price)}. Decide esa persona y tiene dos días para contestar.` : `El ${esc(p.team.short)} pide ${money(ask)}.`} Tienes ${money(free(c))} libres${free(c) < (h ? lo : ask * 0.9) ? ', así que no te va a llegar' : ''}.</p><p class="big-v num" id="dv">${money(v)}</p><label class="f">Tu oferta<input type="range" id="dr" data-in="v" min="${lo}" max="${hi}" step="${step}" value="${v}"></label><div class="row between note"><span>${money(lo)}</span><span>${money(hi)}</span></div>${msg ? `<p class="warn" role="alert">${esc(msg)}</p>` : ''}<div class="row end"><button class="btn big" data-act="send">Enviar oferta</button></div></div></div>`;
    modal(html(), { label: 'Negociar', acts: {
      v: (_, b, m) => { v = +b.value; m.el.querySelector('#dv').textContent = money(v); },
      send: (_, __, m) => { const r = offer(id, v, c); if (!r.ok) { msg = r.text + (r.left > 0 ? ` Te ${r.left > 1 ? 'quedan 2 intentos' : 'queda 1 intento'}.` : ''); sfx('no'); return m.set(html()); } m.close(); where = ledger(c).where; if (r.wait) { toast(`Oferta enviada a ${r.wait}. El dinero queda reservado.`); return M.draw(); } confetti([p.team.c1, '#fff', D.T[c.club].c1]); sfx('crack'); signed(id, v); M.draw(); },
    } });
  }
  const signed = (id, v) => modal(`<div class="signed"><h2>Fichaje cerrado</h2>${card(now(id), { size: 'l', att: true })}<p>${esc(P(id).n)} llega por ${money(v)}. Ya puede jugar.</p><button class="btn big" data-act="close">A entrenar</button></div>`, { label: 'Fichaje cerrado' });
  const av = (p) => `<span class="av" style="--c1:${p.team.c1};--c2:${p.team.c2}">${photo(p)}</span>`;
  const head = () => { const k = received(c).length; return `<div class="head"><h1>Mercado</h1><p>Tienes ${money(free(c))} libres para fichar.</p><div class="chips" role="group" aria-label="Vista">${[['fichar', 'Fichar'], ['ofertas', `Ofertas${k ? ` (${k})` : ''}`], ['transacciones', 'Transacciones']].map(([i, t]) => `<button class="chip" data-act="tab" data-id="${i}" aria-pressed="${tab === i}">${t}</button>`).join('')}</div></div>`; };
  const offers = () => { const R = received(c), S = sent(c); return `<div class="two"><section class="panel"><h2>Te ofrecen</h2>${R.length ? `<ul class="prizes">${R.map((o) => `<li>${av(now(o.p))}<span class="grow"><strong>${esc(o.by.name)} (${esc(D.T[o.by.club].short)}) ofrece ${money(o.v)} por ${esc(P(o.p).n)}</strong><small>Vale ${money(P(o.p).price)}. Caduca en ${untilText(o.at + 1728e5 - Date.now())}.</small></span><button class="btn sm ghost" data-act="no" data-id="${esc(o.id)}">Rechazar</button><button class="btn sm gold" data-act="yes" data-id="${esc(o.id)}">Vender</button></li>`).join('')}</ul>` : '<p class="empty">No hay ofertas de otros entrenadores. Para vender a un club sin entrenador, abre la ficha del jugador en Plantilla.</p>'}</section>
    <section class="panel"><h2>Tus ofertas</h2>${S.length ? `<ul class="prizes">${S.slice(0, 20).map((o) => `<li>${av(P(o.p))}<span class="grow"><strong>${money(o.v)} por ${esc(P(o.p).n)}</strong><small>${{ viva: `Esperando respuesta del ${D.T[o.f].short}`, ok: 'Aceptada: ya es tuyo', no: 'Rechazada', cad: 'Caducada' }[o.st]}</small></span>${o.st === 'viva' ? `<button class="btn sm ghost" data-act="back" data-id="${esc(o.id)}">Retirar</button>` : ''}</li>`).join('')}</ul>` : '<p class="empty">Busca en Fichar a un jugador de otro entrenador y hazle una oferta.</p>'}</section></div>`; };
  const deals = () => { const l = [...ledger(c).ok].reverse(); return `<section class="panel"><h2>Todos los traspasos de la temporada</h2>${l.length ? `<div style="overflow-x:auto"><table class="big-t tr-t"><thead><tr><th>Jugador</th><th>De</th><th>A</th><th class="n">Precio</th><th class="n hide-s">Valor</th><th class="n hide-s">Cuándo</th></tr></thead><tbody>${l.map((m) => `<tr class="${m.t === c.club || m.f === c.club ? 'me-row' : ''}"><td><button class="lnk" data-act="open" data-id="${m.p}">${av(P(m.p))}<span>${esc(P(m.p).n)}</span></button></td><td>${teamCrest(D.T[m.f])}</td><td>${teamCrest(D.T[m.t])}</td><td class="n"><b>${money(m.v)}</b></td><td class="n hide-s">${money(P(m.p).price)}</td><td class="n hide-s">${ago(m.at)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Todavía no se ha cerrado ningún traspaso.</p>'}</section>`; };
  const render = () => {
    if (tab !== 'fichar') return head() + (tab === 'ofertas' ? offers() : deals());
    const money_ = free(c), need = squad(c.club, c), weak = ['POR', 'DEF', 'MED', 'DEL'].map((k) => { const l = need.filter((p) => p.pos === k).slice(0, { POR: 1, DEF: 4, MED: 3, DEL: 3 }[k]); return [k, l.reduce((t, p) => t + p.ovr, 0) / (l.length || 1)]; }).sort((a, b) => a[1] - b[1])[0][0];
    const pool = all().filter((p) => p.t !== c.club && !humanOf(p.t, c)), fits = pool.filter((p) => p.pos === weak && asking(p.id, c) <= money_).sort(desc((p) => p.ovr)).slice(0, 6), kids = pool.filter((p) => p.age && p.age <= 21 && asking(p.id, c) <= money_).sort(desc((p) => p.ovr)).slice(0, 6);
    const strip = (t, n, l) => `<section class="panel strip"><h2>${t}</h2><p class="note">${n}</p><div class="cards" data-scroll="${t}">${l.map((p) => `<button class="pk" data-act="deal" data-id="${p.id}" aria-label="Ofertar por ${esc(p.n)}">${card(p, { size: 's', foot: money(p.price) })}</button>`).join('') || '<p class="empty">Con tu presupuesto no llega para nadie así.</p>'}</div></section>`;
    return `${head()}
    <div class="two">${strip('Te vendrían bien', `Tu línea más floja es ${{ POR: 'la portería', DEF: 'la defensa', MED: 'el centro del campo', DEL: 'el ataque' }[weak]}.`, fits)}${strip('Jóvenes', 'Con 21 años o menos y a tu alcance.', kids)}</div>
    <section class="panel">${L.filters()}${L.rows(btn)}</section>`;
  };
  const M = mount(el, render, { ...L.acts(() => M.draw()), deal: (d) => deal(d.id), tab: (d) => { tab = d.id; sfx('move'); M.draw(); },
    yes: (d) => { const o = received(c).find((x) => x.id === d.id); if (!o) return M.draw(); const e = accept(o, c); if (e) return toast(e, 'no'); toast(`${P(o.p).n} se va al ${D.T[o.by.club].short} por ${money(o.v)}.`, 'coin'); M.draw(); }, no: (d) => { reject(d.id, c); M.draw(); }, back: (d) => { withdraw(d.id, c); toast('Oferta retirada. Vuelves a tener ese dinero libre.'); M.draw(); },
    open: (d) => sheet(d.id, teamOf(d.id, c) === c.club ? [] : [{ id: 'b', label: 'Hacer una oferta', cls: 'gold', run: () => deal(d.id) }]) });
  const re = () => { if (!document.querySelector('dialog[open]') && document.activeElement?.tagName !== 'INPUT') { where = ledger(c).where; M.draw(); } };
  addEventListener('liga', re);
  return () => { removeEventListener('liga', re); M.off(); };
}
