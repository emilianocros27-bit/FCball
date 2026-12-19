import { $, esc, money, desc, low } from '../core/util.js';
import { save } from '../core/store.js';
import { P, POS, POS_PLURAL } from '../core/data.js';
import { C, squad, fit, out, autoXI, setForm, fixXI, bids, sell, cash, objective, trust, table, pending, isShared } from '../core/career.js';
import { FORMATIONS, slotPos, chemistry, rating } from '../core/lineup.js';
import { MENTALITY } from '../core/sim.js';
import { card, pitch, mount, modal, toast, teamCrest } from '../core/ui.js';
import { sheet } from '../core/players.js';
import { sfx } from '../core/audio.js';

export const enBar = (e) => `<span class="en ${e < 50 ? 'low' : e < 72 ? 'mid' : ''}" title="Energía ${e} %"><u style="width:${e}%"></u></span>`;
export default function (el) {
  const c = C(); let sel = null;
  fixXI(c);
  const tap = (id, size = 's') => { const p = fit(id, c); return `<button class="pk ${sel === id ? 'sel' : sel ? (ok(id) ? 'can' : 'no') : ''}" data-act="tap" data-id="${id}" aria-pressed="${sel === id}" aria-label="${esc(p.n)}, ${p.pos}, media ${p.ovr}, energía ${p.en} %">${card(p, { size, foot: enBar(p.en), cls: out(id, c) ? 'dim' : '' })}</button>`; };
  const ok = (id) => { if (!sel || sel === id) return false; const a = c.xi.includes(sel), b = c.xi.includes(id); if (!a && !b) return false; if (out(id, c) || out(sel, c)) return false; return (P(sel).pos === 'POR') === (P(id).pos === 'POR'); };
  const render = () => {
    const s = squad(c.club, c), ps = c.xi.map((id) => (id ? fit(id, c) : null)), ch = chemistry(ps), t = table(c), i = t.findIndex((r) => r.t.id === c.club), tr = trust(c, t), p = sel ? fit(sel, c) : null, o = objective(c.club), rest = s.filter((x) => !c.xi.includes(x.id));
    return `<div class="head"><h1>Plantilla</h1><p>${s.length} jugadores. El cansancio baja la media: rota antes de que se agoten.</p></div>
    <div class="team-g"><div><div class="chips forms" role="group" aria-label="Formación">${FORMATIONS.map((x) => `<button class="chip" data-act="form" data-id="${x}" aria-pressed="${c.f === x}">${x}</button>`).join('')}</div>
      ${pitch(c.f, (k, z) => (c.xi[k] ? tap(c.xi[k]) : `<span class="hole">${z.pos}</span>`))}</div>
    <aside class="side">${p ? `<section class="panel act"><h2>${esc(p.n)}</h2><p class="muted">${p.pos}, media ${p.ovr}${p.delta ? ` (${p.delta > 0 ? '+' : '−'}${Math.abs(p.delta)} por ${p.delta > 0 ? 'moral' : 'cansancio'})` : ''}. ${p.note || `Energía al ${p.en} %.`}</p><p class="note">Toca a otro con borde dorado para cambiarlos.</p><button class="btn" data-act="see">Ver ficha</button><button class="btn sec" data-act="sell">Escuchar ofertas</button><button class="btn ghost" data-act="drop">Soltar</button></section>` : ''}
      <section class="panel"><div class="row"><span class="big-crest">${teamCrest(t[i].t)}</span><div class="grow"><h2>${esc(t[i].t.name)}</h2><p class="muted">${t[i].pj ? `${i + 1}.º con ${t[i].pts} puntos` : 'La temporada acaba de empezar'}</p></div></div><dl class="kpis k3"><div><dt>Media</dt><dd>${rating(ps)}</dd></div><div><dt>Química</dt><dd>${ch.total}<small>/33</small></dd></div><div><dt>Caja</dt><dd>${money(cash(c))}</dd></div></dl><button class="btn sec" data-act="best">Poner el mejor once</button></section>
      <section class="panel"><h2>La directiva</h2><p>Objetivo: ${low(o.text)}.</p><span class="bar"><u style="width:${tr}%;background:${tr < 35 ? 'var(--rojo)' : tr < 60 ? 'var(--oro)' : '#5fd068'}"></u></span><p class="note">${tr < 35 ? 'Están muy nerviosos. Hace falta ganar ya.' : tr < 60 ? 'Confían, pero miran el reloj.' : 'Están encantados contigo.'}</p></section>
      <section class="panel"><h2>Táctica</h2><div class="boosts">${Object.entries(MENTALITY).map(([k, v]) => `<button data-act="ment" data-id="${k}" aria-pressed="${c.ment === k}"><strong>${v.name}</strong><span>${{ def: 'Cerrados atrás. Encajas menos y llegas menos.', eq: 'Sin riesgos y sin miedo.', atk: 'Todos arriba. Más ocasiones en las dos porterías.' }[k]}</span></button>`).join('')}</div></section></aside></div>
    <section class="panel" style="margin-top:20px"><h2>Suplentes</h2>${POS.map((k) => { const l = rest.filter((x) => x.pos === k); return l.length ? `<h3 class="sep">${POS_PLURAL[k]}</h3><div class="cards wrap res">${l.map((x) => tap(x.id)).join('')}</div>` : ''; }).join('')}</section>`;
  };
  const M = mount(el, render, {
    tap: (d) => { if (!sel) { sel = d.id; sfx('move'); } else if (sel === d.id) { sel = null; sfx('back'); } else if (ok(d.id)) { const a = sel, b = d.id; c.xi = c.xi.map((x) => (x === a ? b : x === b ? a : x)); sel = null; const pos = slotPos(c.f), bad = c.xi.filter((x, i) => x && P(x).pos !== pos[i]).length; if (bad) { const have = c.xi.map(P), n = (k) => have.filter((x) => x.pos === k).length, f = `${n('DEF')}-${n('MED')}-${n('DEL')}`; if (FORMATIONS.includes(f)) { c.f = f; const pool = [...c.xi]; c.xi = slotPos(f).map((k) => pool.splice(pool.findIndex((x) => P(x).pos === k), 1)[0]); } else { c.xi = c.xi.map((x) => (x === a ? b : x === b ? a : x)); toast('Ese cambio no encaja en ninguna formación.', 'no'); M.draw(); return; } } save('career'); sfx('ok'); } else { sel = d.id; sfx('move'); } M.draw(); if (sel && innerWidth < 1000) $('.act', el)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    drop: () => { sel = null; sfx('back'); M.draw(); }, form: (d) => { setForm(d.id, c); sel = null; sfx('ok'); M.draw(); },
    best: () => { autoXI(c); save('career'); sel = null; toast('Mejor once disponible colocado.'); M.draw(); }, ment: (d) => { c.ment = d.id; save('career'); sfx('ok'); M.draw(); },
    see: () => { const id = sel; sheet(id, [{ id: 's', label: 'Escuchar ofertas', cls: 'sec', run: () => offers(id) }]); }, sell: () => offers(sel),
  });
  function offers(id) {
    const p = P(id), l = bids(id, c);
    modal(`<h2>Ofertas por ${esc(p.n)}</h2><p class="muted">Vale ${money(p.price)}. Cada jornada llegan ofertas distintas.</p><ul class="prizes" style="margin-top:14px">${l.map((b, i) => `<li>${teamCrest(b.t)}<span class="grow"><strong>${esc(b.t.name)}</strong><small>${b.v >= p.price ? 'Por encima de su valor' : 'Por debajo de su valor'}</small></span><b class="num">${money(b.v)}</b><button class="btn sm gold" data-act="ok" data-id="${i}">Vender</button></li>`).join('') || '<li>Nadie ha llamado esta semana.</li>'}</ul>`, { cls: 'small', label: 'Ofertas', acts: { ok: (d, _, m) => { const e = sell(id, l[+d.id], c); if (e) return toast(e, 'no'); m.close(); sel = null; toast(`${p.n} se va al ${l[+d.id].t.short} por ${money(l[+d.id].v)}.`, 'coin'); M.draw(); } } });
  }
  return M.off;
}
