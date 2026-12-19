// Utilidades compartidas, sin dependencias.
/** «la Real Sociedad», no «el». */
export const real = (s) => s.replace(/\b([Dd])el Real Sociedad/g, '$1e la Real Sociedad').replace(/\b([Aa])l Real Sociedad/g, '$1 la Real Sociedad').replace(/\bel Real Sociedad/g, 'la Real Sociedad').replace(/\bEl Real Sociedad/g, 'La Real Sociedad');
export const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sum = (a, f = (x) => x) => a.reduce((t, x) => t + f(x), 0);
export const by = (f) => (a, b) => f(a) - f(b);
export const desc = (f) => (a, b) => f(b) - f(a);
export const uniq = (a) => [...new Set(a)];
export const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const nfInt = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
export const int = (n) => nfInt.format(Math.round(n));
export const money = (n) => {
  const m = n / 1e6;
  const digits = Math.abs(m) >= 100 || Number.isInteger(m) ? 0 : 1;
  return `${m.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: digits })} M€`;
};
export const dec = (n, d = 1) => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

const dfDay = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const dfHour = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
export const day = (d) => dfDay.format(new Date(d)).replace(/[.,]/g, '');
export const hour = (d) => dfHour.format(new Date(d));
export function untilText(ms) {
  if (ms <= 0) return 'cerrada';
  const m = Math.floor(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d > 0) return `${d} d ${h % 24} h`;
  if (h > 0) return `${h} h ${m % 60} min`;
  return `${Math.max(1, m)} min`;
}

// Azar con semilla: el mismo texto da siempre el mismo partido en todos los equipos.
export function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
export function rng(seed) {
  let a = typeof seed === 'string' ? hash32(seed) : seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.weighted = (arr, w) => {
    const ws = arr.map(w); let t = next() * ws.reduce((x, y) => x + y, 0);
    for (let i = 0; i < arr.length; i++) { t -= ws[i]; if (t <= 0) return arr[i]; }
    return arr[arr.length - 1];
  };
  next.shuffle = (arr) => {
    const r = [...arr];
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  };
  return next;
}
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
