import { esc, randomSeed, untilText } from '../core/util.js';
import { state, save } from '../core/store.js';
import { D, P } from '../core/data.js';
import { C, squad, isShared, myNext } from '../core/career.js';
import { feed, SECTION } from '../core/news.js';
import { mount, modal, photo, teamCrest, toast, confirmBox } from '../core/ui.js';
import { sheet } from '../core/players.js';
import { sfx } from '../core/audio.js';

export const ago = (t) => { const ms = Date.now() - t; return ms < 12e4 ? 'Ahora mismo' : `Hace ${untilText(ms)}`; };
export const art = (s, cls = '') => { const p = s.p && D.P[s.p] ? P(s.p) : null, t = D.T[s.team] || p?.team || D.T[C().club]; return `<span class="n-art ${cls}" style="--c1:${t.c1};--c2:${t.c2}">${teamCrest(t, 'wm')}${p ? photo(p) : teamCrest(t, 'solo')}</span>`; };
export default function (el) {
  const c = C(); let lim = 15, kind = '';
  const seen = c.read; c.read = Date.now(); save('read');
  const item = (s, cls) => `<article class="n-item ${cls}"><button data-act="read" data-id="${esc(s.id)}">${art(s)}<span class="n-tx"><span class="n-k">${esc(s.k === 'amigo' ? `Firma ${s.by}` : SECTION[s.k] || 'Club')}${s.at > seen && !s.mine ? '<i>Nueva</i>' : ''}</span><strong>${esc(s.t)}</strong><span class="n-x">${esc(s.x)}</span><small>${ago(s.at)}</small></span></button></article>`;
  const list = () => feed(90, c).filter((s) => !kind || (kind === 'rumor' ? ['rumor', 'fichaje'].includes(s.k) : kind === 'mio' ? ['portada', 'parte'].includes(s.k) || s.team === c.club : ['tuya', 'amigo'].includes(s.k)));
  const render = () => { const l = list(); return `<div class="head"><h1>La Gaceta de la Grada</h1><button class="btn" data-act="write">Escribir una noticia</button><p>Todo lo que lees aquí es inventado: lo cuenta el juego y lo escribís vosotros.</p></div><div class="chips sec-n" role="group" aria-label="Sección">${[['', 'Todo'], ['mio', 'Mi equipo'], ['rumor', 'Fichajes y rumores'], ['firmas', isShared(c) ? 'De la liga' : 'Escritas por ti']].map(([k, t]) => `<button class="chip" data-act="kind" data-id="${k}" aria-pressed="${kind === k}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="paper">${l.slice(0, lim).map((s, i) => item(s, i === 0 ? 'lead' : i < 3 ? 'mid' : '')).join('')}</div>${l.length > lim ? '<div class="row" style="justify-content:center;margin-top:18px"><button class="btn sec" data-act="more">Más noticias</button></div>' : ''}` : '<section class="panel empty"><p>Aquí aún no hay nada. Escribe tú la primera.</p><button class="btn" data-act="write">Escribir una noticia</button></section>'}`; };
  function write(old) {
    const s = old || { t: '', x: '', p: '', team: c.club, fx: '' }, mates = squad(c.club, c), others = [...D.players].filter((p) => p.status !== 'baja' && !mates.some((m) => m.id === p.id)).sort((a, b) => a.n.localeCompare(b.n, 'es'));
    modal(`<form class="onb"><h2>${old ? 'Editar noticia' : 'Escribe la noticia'}</h2><label class="f">Titular<input type="text" name="t" maxlength="90" required value="${esc(s.t)}" placeholder="El míster llega al entrenamiento en patinete" autocomplete="off"></label><label class="f">Qué ha pasado<textarea name="x" maxlength="400" rows="4" placeholder="Según testigos, aparcó en el punto de penalti.">${esc(s.x)}</textarea></label>
      <label class="f">Protagonista<select name="p"><option value="">Ninguno, el club</option><optgroup label="Tu plantilla">${mates.map((p) => `<option value="${p.id}"${s.p === p.id ? ' selected' : ''}>${esc(p.n)}</option>`).join('')}</optgroup><optgroup label="Resto de la liga">${others.map((p) => `<option value="${p.id}"${s.p === p.id ? ' selected' : ''}>${esc(p.n)}</option>`).join('')}</optgroup></select></label>
      ${!isShared(c) && !old ? '<label class="f">Efecto en tu jugador<select name="fx"><option value="">Ninguno, solo para reír</option><option value="3">En racha: +3 de media dos partidos</option><option value="-3">De capa caída: −3 dos partidos</option></select></label><p class="note">Solo funciona con jugadores de tu plantilla. Un efecto por jornada.</p>' : ''}<p class="note">Son historias de broma sobre fútbol. Nada de insultos ni de la vida privada de nadie.</p><div class="row end"><button class="btn big">${old ? 'Guardar' : 'Publicar'}</button></div></form>`, { label: 'Escribir noticia', acts: { submit: (fd, _, m) => {
      const t = String(fd.get('t')).trim(), x = String(fd.get('x')).trim(), p = fd.get('p') || null, fx = +fd.get('fx') || 0; if (!t) return toast('Falta el titular.', 'no');
      if (old) Object.assign(old, { t, x, p }); else { c.stories.push({ id: `s${randomSeed().toString(36)}`, at: Date.now(), t, x, p, team: p ? P(p).t : c.club }); state.counters.stories++; const n = myNext(c) || 38; if (fx && p && mates.some((q) => q.id === p)) { if (c.fxAt === n) toast('Ya has usado el efecto de esta jornada; la noticia sale igual.', 'no'); else { c.fxAt = n; c.mood[p] = { v: fx, to: n + 1 }; } } }
      save('career'); m.close(); sfx('crack'); toast(old ? 'Noticia guardada.' : 'Noticia publicada.'); M.draw(); } } });
  }
  const M = mount(el, render, { write: () => write(), kind: (d) => { kind = d.id; lim = 15; sfx('move'); M.draw(); }, more: () => { lim += 12; M.draw(); },
    read: (d) => { const s = feed(90, c).find((x) => String(x.id) === d.id); if (!s) return; sfx('move'); const mine = s.mine ? c.stories.find((x) => x.id === s.id) : null; modal(`<article class="n-full">${art(s, 'xl')}<span class="n-k">${esc(s.k === 'amigo' ? `Firma ${s.by}` : SECTION[s.k])}</span><h2>${esc(s.t)}</h2><p>${esc(s.x)}</p><small class="muted">${ago(s.at)}. Noticia inventada.</small><div class="row end">${mine ? '<button class="btn ghost" data-act="del">Borrar</button><button class="btn sec" data-act="ed">Editar</button>' : ''}${s.p ? '<button class="btn" data-act="who">Ver jugador</button>' : ''}</div></article>`, { label: s.t, acts: { who: (_, __, m) => { m.close(); sheet(s.p); }, ed: (_, __, m) => { m.close(); write(mine); }, del: async (_, __, m) => { if (await confirmBox('Borrar noticia', 'Desaparece también para tus amigos.', 'Borrar', true)) { c.stories = c.stories.filter((x) => x !== mine); save('career'); m.close(); M.draw(); } } } }); } });
  const iv = setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) M.draw(); }, 30000);
  return () => { clearInterval(iv); M.off(); };
}
