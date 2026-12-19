import { esc, untilText } from '../core/util.js';
import { save } from '../core/store.js';
import { D, P } from '../core/data.js';
import { C } from '../core/career.js';
import { feed, SECTION } from '../core/news.js';
import { mount, modal, photo, teamCrest } from '../core/ui.js';
import { sheet } from '../core/players.js';
import { sfx } from '../core/audio.js';

export const ago = (t) => { const ms = Date.now() - t; return ms < 12e4 ? 'Ahora mismo' : `Hace ${untilText(ms)}`; };
export const art = (s, cls = '') => { const p = s.p && D.P[s.p] ? P(s.p) : null, t = D.T[s.team] || p?.team || D.T[C().club]; return `<span class="n-art ${cls}" style="--c1:${t.c1};--c2:${t.c2}">${teamCrest(t, 'wm')}${p ? photo(p) : teamCrest(t, 'solo')}</span>`; };
const KINDS = { mio: 'Mi equipo', liga: 'La liga', mercado: 'Mercado' };
export default function (el) {
  const c = C(); let lim = 15, kind = '';
  const seen = c.read; c.read = Date.now(); save('read');
  const item = (s, cls) => `<article class="n-item ${cls}"><button data-act="read" data-id="${esc(s.id)}">${art(s)}<span class="n-tx"><span class="n-k">${esc(SECTION[s.k] || 'LaLiga')}${s.at > seen ? '<i>Nueva</i>' : ''}</span><strong>${esc(s.t)}</strong><span class="n-x">${esc(s.x)}</span><small>${ago(s.at)}</small></span></button></article>`;
  const in_ = { mio: (s) => s.team === c.club || s.k === 'portada', liga: (s) => ['cronica', 'tabla', 'previa', 'liga'].includes(s.k), mercado: (s) => ['fichaje', 'rumor', 'economia'].includes(s.k) };
  const list = () => feed(90, c).filter((s) => !kind || in_[kind](s));
  const render = () => { const l = list(); return `<div class="head"><h1>La Gaceta de la Grada</h1><p>La actualidad de la temporada del juego. No son noticias reales.</p></div><div class="chips sec-n" role="group" aria-label="Sección">${[['', 'Todo'], ...Object.entries(KINDS)].map(([k, t]) => `<button class="chip" data-act="kind" data-id="${k}" aria-pressed="${kind === k}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="paper">${l.slice(0, lim).map((s, i) => item(s, i === 0 ? 'lead' : i < 3 ? 'mid' : '')).join('')}</div>${l.length > lim ? '<div class="row" style="justify-content:center;margin-top:18px"><button class="btn sec" data-act="more">Más noticias</button></div>' : ''}` : '<section class="panel empty"><p>Todavía no hay noticias de esta sección.</p></section>'}`; };
  const M = mount(el, render, { kind: (d) => { kind = d.id; lim = 15; sfx('move'); M.draw(); }, more: () => { lim += 12; M.draw(); },
    read: (d) => { const s = feed(90, c).find((x) => String(x.id) === d.id); if (!s) return; sfx('move'); modal(`<article class="n-full">${art(s, 'xl')}<span class="n-k">${esc(SECTION[s.k] || 'LaLiga')}</span><h2>${esc(s.t)}</h2><p>${esc(s.x)}</p><small class="muted">${ago(s.at)}. Noticia del juego, no es real.</small><div class="row end">${s.p ? '<button class="btn" data-act="who">Ver jugador</button>' : ''}</div></article>`, { label: s.t, acts: { who: (_, __, m) => { m.close(); sheet(s.p); } } }); } });
  const iv = setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) M.draw(); }, 30000);
  return () => { clearInterval(iv); M.off(); };
}
