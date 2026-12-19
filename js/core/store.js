// Estado local de la partida. Todo vive en este navegador; se puede exportar e importar.
import { randomSeed } from './util.js';
const KEY = 'lagrada:v1';

const fresh = () => ({
  v: 1,
  profile: null, // {name}
  settings: { sound: true, motion: true },
  coins: 1500,
  careers: {}, // temporadas: 'solo' o código de liga → ver career.js
  active: null,
  club: { cards: {}, f: '4-3-3', xi: Array(11).fill(null), div: 10, pts: 0, played: 0, rec: [0, 0, 0] },
  draft: null,
  daily: { last: null, streak: 0 },
  goals: {}, // objetivos cobrados
  counters: { packs: 0, drafts: 0, draftWins: 0, matches: 0, wins: 0, goals: 0, saves: 0, league: 0, leagueWins: 0, signings: 0, stories: 0, titles: 0 },
  pulls: [],
  leagues: [],
  sk: null,
  seed: randomSeed(),
});

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.v === 1) {
      const base = fresh();
      for (const k of ['settings', 'club', 'daily', 'counters']) raw[k] = { ...base[k], ...raw[k] };
      return { ...base, ...raw };
    }
  } catch { /* partida dañada o almacenamiento bloqueado: se empieza de cero */ }
  return fresh();
}

export const state = load();
const subs = new Set();
let timer = 0;
let storageOk = true, stale = false;

export function writeNow() {
  clearTimeout(timer); timer = 0;
  if (stale) return true;
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch { if (storageOk) dispatchEvent(new Event('nosave')); storageOk = false; }
  return storageOk;
}
export function save(topic = '') {
  if (!timer) timer = setTimeout(writeNow, 120);
  subs.forEach((f) => f(topic));
}
export const onSave = (f) => { subs.add(f); return () => subs.delete(f); };
addEventListener('pagehide', () => { if (timer) writeNow(); });
/** Guarda por última vez y deja de escribir: la partida sigue en otra pestaña. */
export function freeze() { writeNow(); stale = true; }

export const exportSave = () => JSON.stringify(state);
export function importSave(text) {
  const s = JSON.parse(text);
  if (!s || s.v !== 1 || typeof s.coins !== 'number' || !s.club) throw new Error('Ese archivo no es una partida de La Grada.');
  clearTimeout(timer); timer = 0;
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh(), s);
  writeNow();
}
export function resetSave() {
  clearTimeout(timer); timer = 0;
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh());
  writeNow();
}

export function earn(n, topic = 'coins') { state.coins = Math.max(0, Math.round(state.coins + n)); save(topic); }
export function bump(key, n = 1) { state.counters[key] = (state.counters[key] || 0) + n; save('counters'); }
