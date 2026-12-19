// Piezas de interfaz comunes: cartas, escudos, ventanas, avisos y navegación con teclado o mando.
import { real, $, $$, esc, int, money, dec, reducedMotion } from './util.js';
import { state } from './store.js';
import { sfx } from './audio.js';
import { tier } from './packs.js';
import { ATT, ATT_GK, STATUS } from './data.js';
import { slots } from './lineup.js';

// --- Iconos (trazo propio) -------------------------------------------------
const I = {
  home: '<path d="M3 11 12 4l9 7M6 10v10h12V10"/>',
  shirt: '<path d="m8 4-5 3 2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 0 1-8 0Z"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
  cup: '<path d="M7 4h10v6a5 5 0 0 1-10 0V4ZM7 6H3c0 4 2 6 4 6M17 6h4c0 4-2 6-4 6M12 15v5M8 20h8"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z"/>',
  pack: '<path d="M6 5h12v15H6zM6 9h12M9 5l1.5-2h3L15 5M12 12v4M10 14h4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2A3.6 3.6 0 1 0 14.8 14.8"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 5 5"/>',
  cross: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  q: '<path d="M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 2.2M12 18v.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4ZM16.5 9a4 4 0 0 1 0 6"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4ZM17 10l4 4M21 10l-4 4"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>',
  ball: '<circle cx="12" cy="12" r="8.5"/><path d="m12 8 3.6 2.6-1.4 4.2H9.800l-1.400-4.200zM12 3.500V8M20 10l-4.400.6M17 19l-2.800-4.200M7 19l2.800-4.200M4 10l4.400.6"/>',
  news: '<path d="M4 5h13v15H6a2 2 0 0 1-2-2V5ZM17 9h3v9a2 2 0 0 1-2 2M7.5 9h6M7.5 13h6M7.5 16.500h4"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4" stroke-linecap="round"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>',
  play: '<path d="M7 4.500v15l12-7.500z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  gift: '<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 7 7.500 5.500 8.500 4s3 0 3.500 3c.5-3 2.500-4.500 3.500-3S15 7 12 7Z"/>',
};
export const icon = (k, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[k] || ''}</svg>`;

// --- Jugadores -----------------------------------------------------------------
export const SIL = 'assets/ui/silueta.svg';
export const photo = (p, cls = '') => `<img class="${cls}${p.photo ? '' : ' no-photo'}" src="${p.photo || SIL}" alt="" loading="lazy" decoding="async" width="150" height="150">`;
export const teamCrest = (t, cls = '') => (t?.crest ? `<img class="tc ${cls}" src="${t.crest}" alt="${esc(t.short)}" title="${esc(t.short)}" loading="lazy" width="40" height="40">` : '<span class="tc"></span>');
export const statusTag = (p) => (p.status && p.status !== 'ok' ? `<span class="st st-${p.status}" title="${esc(STATUS[p.status] || 'Baja')}${p.note ? ': ' + esc(p.note) : ''}">${p.status === 'lesion' ? icon('cross') : p.status === 'cansado' ? icon('bolt') : p.status === 'sancion' ? '<i class="red"></i>' : icon('x')}</span>` : '');
const shortName = (n) => { if (n.length <= 12) return n; const w = n.split(' '); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : n; };
const lum = (h) => { const n = parseInt(String(h).slice(1), 16) || 0; return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
export const ink = (h) => (lum(h) > 0.6 ? '#062b38' : '#ffffff');

/** Carta con forma de respaldo de asiento. Todo escala con font-size. */
export function card(p, { size = 'm', att = false, cls = '', badge = '', foot = '' } = {}) {
  const names = p.pos === 'POR' ? ATT_GK : ATT, t = tier(p).id, c1 = p.team.c1, c2 = p.team.c2;
  return `<div class="card sz-${size} t-${t} ${cls}" style="--c1:${c1};--c2:${c2};--ink:${ink(c1)}">
    <div class="c-back"></div>
    <div class="c-top"><b>${p.ovr}</b><span>${p.pos}</span>${teamCrest(p.team)}${p.nat && size !== 's' ? `<img class="flag" src="assets/flags/${p.nat}.webp" alt="${esc(p.natName || p.nat)}" loading="lazy">` : ''}</div>
    ${photo(p, 'c-face')}
    <div class="c-plate"><strong>${esc(size === 's' ? shortName(p.n) : p.n)}</strong>${att ? `<div class="c-att">${names.map((k, i) => `<span><b>${p.att[i]}</b>${k}</span>`).join('')}</div>` : ''}${foot ? `<span class="c-foot">${foot}</span>` : ''}</div>
    ${badge}${statusTag(p)}</div>`;
}
/** Campo con jugadores colocados. cell(id|jugador, i, slot) devuelve el HTML de cada hueco. */
export function pitch(f, cell, cls = '') {
  return `<div class="pitch ${cls}"><svg class="pitch-l" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="1.600" vector-effect="non-scaling-stroke"><path vector-effect="non-scaling-stroke" d="M10 3H90L98 117H2ZM5.500 60H94.500M30 3 28.600 19H71.400L70 3M41 3 40.600 9H59.400L59 3M24 117 25.600 98H74.400L76 117M38 117 38.600 110H61.400L62 117"/><ellipse vector-effect="non-scaling-stroke" cx="50" cy="60" rx="13" ry="11"/></g></svg>${slots(f).map((s, i) => `<div class="slot" style="left:${8 + s.x * 0.84}%;top:${s.y}%">${cell(i, s)}</div>`).join('')}</div>`;
}
export const formChips = (f) => `<span class="form">${f.slice(-5).map((k) => `<i class="f-${k}">${k}</i>`).join('')}</span>`;
export const coins = (n) => `<span class="coins">${icon('coin')}${int(n)}</span>`;
export const trend = (n) => dec(n);
export { money };

// --- Avisos -----------------------------------------------------------------
export function toast(text, kind = 'ok') {
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.textContent = real(text); box.append(el);
  sfx(kind === 'no' ? 'no' : kind === 'coin' ? 'coin' : 'ok');
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3200);
}
// --- Ventanas -----------------------------------------------------------------
export function modal(html, { cls = '', label = '', acts = {}, onClose = null, lock = false } = {}) {
  const d = document.createElement('dialog');
  d.className = `modal ${cls}`; if (label) d.setAttribute('aria-label', label);
  const x = lock ? '' : `<button class="x" data-act="close" aria-label="Cerrar">${icon('x')}</button>`;
  const set = (h) => keepFocus(d, () => { d.innerHTML = `<div class="m-body">${real(h)}</div>${x}`; });
  set(html);
  document.body.append(d);
  let ok = !lock, down = null;
  const m = { el: d, set, close: () => { ok = true; if (d.open) d.close(); } };
  // Chrome cierra un diálogo tras varios Escape aunque se cancele: si está bloqueado, se vuelve a abrir.
  d.addEventListener('close', () => { if (!ok && d.isConnected) return d.showModal(); d.remove(); onClose?.(); });
  d.addEventListener('cancel', (e) => { if (lock) e.preventDefault(); });
  d.addEventListener('pointerdown', (e) => { down = e.target; });
  d.addEventListener('click', (e) => {
    if (e.target === d && !lock && down === d) { sfx('back'); m.close(); return; }
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    if (b.dataset.act === 'close') { sfx('back'); m.close(); return; }
    acts[b.dataset.act]?.(b.dataset, b, m, e);
  });
  d.addEventListener('input', (e) => { const b = e.target.closest('[data-in]'); if (b) acts[b.dataset.in]?.(b.dataset, b, m, e); });
  d.addEventListener('submit', (e) => { e.preventDefault(); acts.submit?.(new FormData(e.target), e.target, m, e); });
  d.showModal();
  return m;
}
export const confirmBox = (title, text, yes = 'Aceptar', danger = false) => new Promise((res) => {
  let v = false;
  modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn ${danger ? 'danger' : ''}" data-act="yes">${esc(yes)}</button></div>`, { cls: 'small', label: title, acts: { yes: (_, __, m) => { v = true; sfx('ok'); m.close(); } }, onClose: () => res(v) });
});
/** Repinta sin perder el foco ni el desplazamiento de las zonas marcadas con data-scroll. */
export function keepFocus(root, paint) {
  const a = root.contains(document.activeElement) ? document.activeElement : null;
  const key = a && a !== root ? { id: a.id, act: a.dataset.act, d: a.dataset.id, inn: a.dataset.in, sel: a.selectionStart } : null;
  const sc = Object.fromEntries($$('[data-scroll]', root).map((e) => [e.dataset.scroll, [e.scrollTop, e.scrollLeft]]));
  paint();
  for (const e of $$('[data-scroll]', root)) if (sc[e.dataset.scroll]) [e.scrollTop, e.scrollLeft] = sc[e.dataset.scroll];
  if (!key) return;
  const n = key.id ? root.querySelector(`#${CSS.escape(key.id)}`) : $$('[data-act],[data-in]', root).find((e) => e.dataset.act === key.act && e.dataset.id === key.d && e.dataset.in === key.inn);
  if (n) { n.focus({ preventScroll: true }); if (key.sel != null && n.setSelectionRange) try { n.setSelectionRange(key.sel, key.sel); } catch { /* tipo sin selección */ } }
}
/** Conecta una pantalla: pinta y reparte los clics con data-act y los campos con data-in. */
export function mount(el, render, acts) {
  const draw = () => keepFocus(el, () => { el.innerHTML = real(render()); });
  const click = (e) => { const b = e.target.closest('[data-act]'); if (b && el.contains(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true') acts[b.dataset.act]?.(b.dataset, b, e); };
  const input = (e) => { const b = e.target.closest('[data-in]'); if (b) acts[b.dataset.in]?.(b.dataset, b, e); };
  const submit = (e) => { e.preventDefault(); acts[e.target.dataset.submit || 'submit']?.(new FormData(e.target), e.target, e); };
  el.addEventListener('click', click); el.addEventListener('input', input); el.addEventListener('submit', submit);
  draw();
  return { draw, off: () => { el.removeEventListener('click', click); el.removeEventListener('input', input); el.removeEventListener('submit', submit); } };
}

// --- Teclado y mando ------------------------------------------------------------
const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]';
const scope = () => $$('dialog[open]').at(-1) || document.body;
const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
export function moveFocus(dx, dy) {
  const root = scope(), all = $$(SEL, root).filter(visible), cur = all.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { (root.querySelector('[data-first]') || all.find((e) => e.closest('main,dialog')) || all[0])?.focus(); document.documentElement.dataset.keys = '1'; return; }
  const a = cur.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
  let best = null, bs = Infinity;
  for (const e of all) {
    if (e === cur || cur.contains(e) || e.contains(cur)) continue;
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2 - ax, y = r.y + r.height / 2 - ay;
    const main = dx ? x * dx : y * dy, gap = dx ? (x * dx > 0 ? Math.max(0, dx > 0 ? r.left - a.right : a.left - r.right) : -1) : (y * dy > 0 ? Math.max(0, dy > 0 ? r.top - a.bottom : a.top - r.bottom) : -1);
    if (main <= 4 || gap < 0) continue;
    const off = dx ? Math.max(0, r.top - a.bottom + 4, a.top - r.bottom + 4) + Math.abs(y) * 0.25 : Math.max(0, r.left - a.right + 4, a.left - r.right + 4) + Math.abs(x) * 0.25;
    const s = gap + main * 0.2 + off * 2.2;
    if (s < bs) { bs = s; best = e; }
  }
  if (best) { document.documentElement.dataset.keys = '1'; best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); sfx('move'); }
}
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e?.tagName || '') && !['checkbox', 'radio', 'button'].includes(e.type);
export function initKeys(tabStep, back) {
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const t = e.target;
    const A = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (A) {
      if (typing(t) && (A[0] || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.type === 'range')) return;
      if (document.body.dataset.game) return;
      e.preventDefault(); moveFocus(...A); return;
    }
    if (typing(t) || document.body.dataset.game) return;
    if (!$('dialog[open]')) { if (e.key === 'q' || e.key === 'Q') tabStep(-1); if (e.key === 'e' || e.key === 'E') tabStep(1); if (e.key === 'Backspace') { e.preventDefault(); back(); } }
  });
  addEventListener('pointerdown', () => { delete document.documentElement.dataset.keys; });
  let prev = {}, raf = 0;
  const loop = () => {
    const g = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (!g) { raf = 0; return; }
    const b = (i) => !!g.buttons[i]?.pressed, x = g.axes[0] || 0, y = g.axes[1] || 0;
    const now = { l: b(14) || x < -0.6, r: b(15) || x > 0.6, u: b(12) || y < -0.6, d: b(13) || y > 0.6, a: b(0), b: b(1), lb: b(4), rb: b(5) };
    const hit = (k) => now[k] && !prev[k];
    if (document.body.dataset.game) { if (hit('a')) dispatchEvent(new CustomEvent('pad', { detail: 'a' })); for (const k of 'lrud') if (hit(k)) dispatchEvent(new CustomEvent('pad', { detail: k })); } else {
      if (hit('l')) moveFocus(-1, 0); if (hit('r')) moveFocus(1, 0); if (hit('u')) moveFocus(0, -1); if (hit('d')) moveFocus(0, 1);
      if (hit('a')) document.activeElement?.click?.();
      if (hit('b')) { const d = $$('dialog[open]').at(-1); if (d) d.querySelector('[data-act=close]')?.click(); else back(); }
      if (!$('dialog[open]')) { if (hit('lb')) tabStep(-1); if (hit('rb')) tabStep(1); }
    }
    prev = now; raf = requestAnimationFrame(loop);
  };
  addEventListener('gamepadconnected', () => { document.documentElement.dataset.pad = '1'; if (!raf) raf = requestAnimationFrame(loop); });
}
export function confetti(colors = ['#f4b82e', '#fff', '#e5352c', '#35b3e8']) {
  if (reducedMotion()) return;
  const c = document.createElement('canvas'); c.className = 'confetti'; ($$('dialog[open]').at(-1) || document.body).append(c);
  const w = c.width = innerWidth, h = c.height = innerHeight, g = c.getContext('2d');
  const ps = Array.from({ length: 130 }, () => ({ x: w / 2 + (Math.random() - 0.5) * w * 0.7, y: -20 - Math.random() * h * 0.4, vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 4, r: Math.random() * 6, s: 5 + Math.random() * 7, c: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now();
  (function f(t) { g.clearRect(0, 0, w, h); for (const p of ps) { p.x += p.vx + Math.sin(t / 300 + p.r); p.y += p.vy; p.r += 0.1; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * Math.abs(Math.cos(p.r * 2)) + 1); g.restore(); } if (t - t0 < 3200 && c.isConnected) requestAnimationFrame(f); else c.remove(); })(t0);
}
