// Arranque, rutas y cabecera.
import { $, $$, esc } from './core/util.js';
import { state, onSave, freeze } from './core/store.js';
import { loadData, D } from './core/data.js';
import { teamCrest, icon, coins, initKeys, toast, keepFocus, modal } from './core/ui.js';
import { sfx } from './core/audio.js';
import { updateAlbum } from './core/packs.js';
import { pendingCount } from './core/rewards.js';
import { publishSoon, follow } from './core/net.js';
import { C, pending } from './core/career.js';
import { unread } from './core/news.js';

const TABS = [
  ['inicio', 'Inicio', 'home'], ['plantilla', 'Plantilla', 'shirt'], ['jornada', 'Jornada', 'cal'], ['mercado', 'Mercado', 'swap'],
  ['noticias', 'Noticias', 'news'], ['liga', 'Amigos', 'cup'], ['draft', 'Draft', 'bolt'], ['club', 'Cromos', 'pack'],
];
const BG = {
  inicio: ['porteria-cielo', '78% 50%'], plantilla: ['banquillo-azul', '50% 30%'], mercado: ['botas-viejas', '42% 55%'], jornada: ['estadio-azul', '40% 60%'], noticias: ['estadio-noche', '50% 50%'],
  liga: ['red-rota', '50% 45%'], draft: ['pista-azul-aerea', '50% 48%'], club: ['gradas-blancas', '50% 50%'], perfil: ['foco-cielo', '38% 50%'],
};
let cur = null, cleanup = null, token = 0;
const parse = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch { h = ''; } const [r, ...a] = h.split('/'); return [BG[r] ? r : 'inicio', a]; };

function setBg(name) {
  const [f, pos] = BG[name], box = $('#bg');
  const sm = innerWidth * Math.min(2, devicePixelRatio) < 1000 ? '-sm' : '', src = `assets/bg/${f}${sm}.webp`;
  if (box.dataset.src === src) return;
  box.dataset.src = src;
  const im = new Image();
  im.onload = () => {
    if (box.dataset.src !== src) return;
    const i = document.createElement('i'); i.style.backgroundImage = `url(${src})`; i.style.backgroundPosition = pos;
    box.append(i); requestAnimationFrame(() => requestAnimationFrame(() => i.classList.add('on')));
    setTimeout(() => $$('i', box).slice(0, -1).forEach((x) => x.remove()), 600);
  };
  im.src = src;
}
function chrome() {
  const c = C(), marks = { inicio: pendingCount(), jornada: c ? pending(c).length : 0, noticias: c && cur !== 'noticias' ? unread(c) : 0 };
  const dot = (id) => (marks[id] ? id === 'jornada' ? `<span class="cnt">${marks[id]}<span class="sr"> partidos por jugar</span></span>` : `<span class="dot"><span class="sr">${id === 'inicio' ? 'Tienes premios por cobrar' : 'Hay noticias nuevas'}</span></span>` : '');
  keepFocus($('#top'), () => { $('#top').innerHTML = `<a class="logo" href="#inicio" aria-label="La Grada, inicio"><img src="assets/ui/icono.svg" alt=""><span>La Grada</span></a><span class="keycap" aria-hidden="true">Q</span><nav class="tabs" aria-label="Secciones">${TABS.map(([id, t]) => `<a id="t-${id}" href="#${id}"${cur === id ? ' aria-current="page"' : ''}>${t}${dot(id)}</a>`).join('')}</nav><span class="keycap" aria-hidden="true">E</span>${coins(state.coins)}<a class="me" href="#perfil" aria-label="Perfil y ajustes">${c ? teamCrest(D.T[c.club]) : ''}<span>${esc(state.profile?.name || 'Perfil')}</span></a>`; });
  const more = !TABS.slice(0, 5).some((t) => t[0] === cur);
  keepFocus($('#dock'), () => { $('#dock').innerHTML = `${TABS.slice(0, 5).map(([id, t, ic]) => `<a id="k-${id}" href="#${id}"${cur === id ? ' aria-current="page"' : ''}>${icon(ic)}${t}${marks[id] ? '<span class="dock-dot"></span>' : ''}</a>`).join('')}<button id="k-mas" aria-haspopup="dialog"${more ? ' aria-current="page"' : ''}>${icon('more')}Más</button>`; });
}
async function go() {
  const [r, args] = parse(), my = ++token;
  let mod;
  try { mod = await import(`./screens/${r}.js`); } catch (e) { console.error(e); if (my === token) toast('No se pudo abrir la sección. Revisa tu conexión.', 'no'); return; }
  if (my !== token) return;
  const change = cur !== r;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  const old = $('#view'), el = old.cloneNode(false);
  old.replaceWith(el);
  el.dataset.s = r; cur = r;
  document.title = `${TABS.find((t) => t[0] === r)?.[1] || 'Perfil'} | La Grada`;
  setBg(r); chrome();
  cleanup = mod.default(el, args) || null;
  if (change) { scrollTo(0, 0); if (!document.documentElement.dataset.keys) el.focus({ preventScroll: true }); }
}
const tabStep = (d) => { const i = Math.max(0, TABS.findIndex((t) => t[0] === cur)); sfx('move'); location.hash = TABS[(i + d + TABS.length) % TABS.length][0]; };

function moreMenu() {
  sfx('move');
  const m = modal(`<h2>Más</h2><nav class="more-m" aria-label="Más secciones">${[...TABS.slice(5), ['perfil', 'Perfil y ajustes', 'user']].map(([id, t, ic]) => `<a href="#${id}">${icon(ic)}${t}</a>`).join('')}</nav>`, { cls: 'small', label: 'Más secciones' });
  m.el.addEventListener('click', (e) => { if (e.target.closest('a')) m.close(); });
}
/** Una sola pestaña con la partida abierta: así dos ventanas no se pisan los datos. */
async function onlyTab() {
  if (!navigator.locks) return;
  const blocked = () => { document.querySelectorAll('dialog').forEach((d) => d.remove()); document.body.innerHTML = '<main class="boot"><div><p>La Grada está abierta en otra pestaña.</p><br><button class="btn">Jugar en esta</button></div></main>'; document.querySelector('.btn').addEventListener('click', () => { navigator.locks.request('lagrada', { steal: true }, () => new Promise(() => {})).catch(() => {}); setTimeout(() => location.reload(), 500); }); };
  return new Promise((ok) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1800); let mine = false;
    navigator.locks.request('lagrada', { signal: ctl.signal }, () => { mine = true; clearTimeout(t); ok(); return new Promise(() => {}); }).catch(() => { if (mine) freeze(); blocked(); });
  });
}
async function boot() {
  await onlyTab();
  addEventListener('nosave', () => toast('El navegador no deja guardar la partida. Descarga una copia en Perfil.', 'no'));
  $('#dock').addEventListener('click', (e) => { if (e.target.closest('#k-mas')) moreMenu(); });
  try { await loadData(); } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<div class="boot"><div><p>No se han podido cargar los datos de la liga.</p><p class="note">${location.protocol === 'file:' ? 'Abre el juego desde un servidor web, no con doble clic en el archivo.' : 'Comprueba tu conexión y vuelve a intentarlo.'}</p><br><button class="btn">Reintentar</button></div></div>`;
    $('#view .btn').addEventListener('click', () => location.reload()); return;
  }
  document.documentElement.dataset.motion = state.settings.motion ? 'on' : 'off';
  updateAlbum();
  let q = 0;
  onSave((t) => { if (!q) q = requestAnimationFrame(() => { q = 0; chrome(); }); if (['career', 'profile'].includes(t) && C()) publishSoon(); });
  addEventListener('hashchange', go);
  initKeys(tabStep, () => { if (cur !== 'inicio') { sfx('back'); location.hash = 'inicio'; } });
  document.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) sfx('ok'); });
  setInterval(() => { if (!document.hidden) chrome(); }, 30000);
  addEventListener('liga', chrome);
  if (!C()) {
    // Primera vez: o viene invitado a una liga, o elige club para jugar por su cuenta.
    const [r, [code, at, h]] = parse();
    setBg('inicio'); $('#view').innerHTML = '';
    if (r === 'liga' && code) { const { joinFlow } = await import('./screens/liga.js'); if (await joinFlow(code, +at * 1000 || 0, (+h || 0) * 36e5)) history.replaceState(null, '', '#liga'); }
    if (!C()) { const { firstTime } = await import('./screens/elegir.js'); await firstTime(); history.replaceState(null, '', '#inicio'); }
  }
  await Promise.race([follow(C().code, () => dispatchEvent(new Event('liga'))), new Promise((r) => setTimeout(r, 400))]);
  go();
  if (state.leagues.some((l) => l.dirty)) publishSoon();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
