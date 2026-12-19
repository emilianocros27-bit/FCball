import { esc, money, desc, clamp } from '../core/util.js';
import { D, P } from '../core/data.js';
import { C, ledger, cash, asking, offer, humanOf, teamOf, squad } from '../core/career.js';
import { card, mount, modal, toast, teamCrest, confetti } from '../core/ui.js';
import { listing, sheet, now } from '../core/players.js';
import { sfx } from '../core/audio.js';

export default function (el) {
  const c = C(); let where = ledger(c).where;
  const all = () => D.players.filter((p) => p.status !== 'baja').map((p) => { const t = where[p.id] ?? p.t; return t === p.t ? p : { ...p, t, team: D.T[t] }; });
  const L = listing({ sort: 'ovr', pool: () => all().filter((p) => p.t !== c.club) });
  const btn = (p) => (humanOf(p.t, c) ? { act: 'deal', label: 'No se vende', cls: 'ghost', why: `Lo lleva ${humanOf(p.t, c).name}` } : { act: 'deal', label: 'Ofertar', cls: 'gold' });
  function deal(id) {
    const p = now(id), h = humanOf(p.t, c); if (h) return toast(`${p.n} es del equipo de ${h.name}.`, 'no');
    const ask = asking(id, c), step = ask > 2e7 ? 5e5 : 1e5, lo = Math.round((ask * 0.5) / step) * step, hi = Math.max(lo, Math.min(Math.ceil((ask * 1.3) / step) * step, Math.floor(cash(c) / step) * step)); let v = Math.min(hi, Math.round((ask * 0.9) / step) * step), msg = '';
    const html = () => `<div class="deal">${card(p, { size: 'm' })}<div class="grow"><h2>Oferta por ${esc(p.n)}</h2><p class="muted">El ${esc(p.team.short)} pide ${money(ask)}. Tienes ${money(cash(c))}${cash(c) < ask * 0.9 ? ', así que no te va a llegar' : ''}.</p><p class="big-v num" id="dv">${money(v)}</p><label class="f">Tu oferta<input type="range" id="dr" data-in="v" min="${lo}" max="${hi}" step="${step}" value="${v}"></label><div class="row between note"><span>${money(lo)}</span><span>${money(hi)}</span></div>${msg ? `<p class="warn" role="alert">${esc(msg)}</p>` : ''}<div class="row end"><button class="btn big" data-act="send">Enviar oferta</button></div></div></div>`;
    modal(html(), { label: 'Negociar', acts: {
      v: (_, b, m) => { v = +b.value; m.el.querySelector('#dv').textContent = money(v); },
      send: (_, __, m) => { const r = offer(id, v, c); if (!r.ok) { msg = r.text + (r.left > 0 ? ` Te ${r.left > 1 ? 'quedan 2 intentos' : 'queda 1 intento'}.` : ''); sfx('no'); return m.set(html()); } m.close(); where = ledger(c).where; confetti([p.team.c1, '#fff', D.T[c.club].c1]); sfx('crack'); signed(id, v); M.draw(); },
    } });
  }
  const signed = (id, v) => modal(`<div class="signed"><h2>Fichaje cerrado</h2>${card(now(id), { size: 'l', att: true })}<p>${esc(P(id).n)} llega por ${money(v)}. Ya puede jugar.</p><button class="btn big" data-act="close">A entrenar</button></div>`, { label: 'Fichaje cerrado' });
  const render = () => {
    const money_ = cash(c), need = squad(c.club, c), weak = ['POR', 'DEF', 'MED', 'DEL'].map((k) => { const l = need.filter((p) => p.pos === k).slice(0, { POR: 1, DEF: 4, MED: 3, DEL: 3 }[k]); return [k, l.reduce((t, p) => t + p.ovr, 0) / (l.length || 1)]; }).sort((a, b) => a[1] - b[1])[0][0];
    const pool = all().filter((p) => p.t !== c.club && !humanOf(p.t, c)), fits = pool.filter((p) => p.pos === weak && asking(p.id, c) <= money_).sort(desc((p) => p.ovr)).slice(0, 6), kids = pool.filter((p) => p.age && p.age <= 21 && asking(p.id, c) <= money_).sort(desc((p) => p.ovr)).slice(0, 6);
    const strip = (t, n, l) => `<section class="panel strip"><h2>${t}</h2><p class="note">${n}</p><div class="cards" data-scroll="${t}">${l.map((p) => `<button class="pk" data-act="deal" data-id="${p.id}" aria-label="Ofertar por ${esc(p.n)}">${card(p, { size: 's', foot: money(p.price) })}</button>`).join('') || '<p class="empty">Con tu presupuesto no llega para nadie así.</p>'}</div></section>`;
    return `<div class="head"><h1>Mercado</h1><p>Tienes ${money(money_)}. Ganar partidos trae más dinero; vender, también.</p></div>
    <div class="two">${strip('Te vendrían bien', `Tu línea más floja es ${{ POR: 'la portería', DEF: 'la defensa', MED: 'el centro del campo', DEL: 'el ataque' }[weak]}.`, fits)}${strip('Jóvenes', 'Con 21 años o menos y a tu alcance.', kids)}</div>
    <section class="panel">${L.filters()}${L.rows(btn)}</section>`;
  };
  const M = mount(el, render, { ...L.acts(() => M.draw()), deal: (d) => deal(d.id), open: (d) => sheet(d.id, humanOf(teamOf(d.id, c), c) ? [] : [{ id: 'b', label: 'Hacer una oferta', cls: 'gold', run: () => deal(d.id) }]) });
  return M.off;
}
