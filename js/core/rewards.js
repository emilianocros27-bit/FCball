// Monedas: premio diario y objetivos.
import { state, save } from './store.js';

const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const DAILY = [200, 250, 300, 400, 500, 650, 1000];
export function dailyStatus() {
  const { last, streak } = state.daily, y = new Date(); y.setDate(y.getDate() - 1);
  const ready = last !== today();
  const s = last === today() ? streak : last === today(y) ? streak + 1 : 1;
  return { ready, streak: s, coins: DAILY[(s - 1) % 7], idx: (s - 1) % 7 };
}
export function claimDaily() {
  const d = dailyStatus();
  if (!d.ready) return 0;
  state.daily = { ...state.daily, last: today(), streak: d.streak };
  state.coins += d.coins; save('coins');
  return d.coins;
}
const C = (k) => () => state.counters[k] || 0;
export const GOALS = [
  { id: 'l1', text: 'Juega tu primer partido de liga', need: 1, coins: 400, get: C('league') },
  { id: 'news', text: 'Publica una noticia', need: 1, coins: 200, get: C('stories') },
  { id: 'league', text: 'Entra en una liga con amigos', need: 1, coins: 500, get: () => state.leagues.length },
  { id: 'sign', text: 'Ficha a un jugador', need: 1, coins: 400, get: C('signings') },
  { id: 'l10', text: 'Gana 10 partidos de liga', need: 10, coins: 1200, get: C('leagueWins') },
  { id: 'pack1', text: 'Abre 3 sobres', need: 3, coins: 400, get: C('packs') },
  { id: 'win1', text: 'Gana 3 partidos', need: 3, coins: 400, get: C('wins') },
  { id: 'draft1', text: 'Juega un draft', need: 1, coins: 400, get: C('drafts') },
  { id: 'goals10', text: 'Marca 10 goles en ocasiones claras', need: 10, coins: 600, get: C('goals') },
  { id: 'saves5', text: 'Haz 5 paradas', need: 5, coins: 600, get: C('saves') },
  { id: 'draftw', text: 'Gana un draft', need: 1, coins: 1500, get: C('draftWins') },
  { id: 'album25', text: 'Completa el 25 % del álbum', need: 25, coins: 1500, get: () => state.albumPct || 0 },
  { id: 'div5', text: 'Sube a la División 5', need: 5, coins: 2000, get: () => Math.max(0, 10 - state.club.div) },
  { id: 'album60', text: 'Completa el 60 % del álbum', need: 60, coins: 5000, get: () => state.albumPct || 0 },
  { id: 'div1', text: 'Llega a la División 1', need: 9, coins: 8000, get: () => Math.max(0, 10 - state.club.div) },
];
export const goalsView = () => GOALS.map((g) => { const v = Math.min(g.need, g.get()); return { ...g, v, done: v >= g.need, claimed: !!state.goals[g.id] }; });
export function claimGoal(id) {
  const g = goalsView().find((x) => x.id === id);
  if (!g || !g.done || g.claimed) return 0;
  state.goals[id] = 1; state.coins += g.coins; save('coins');
  return g.coins;
}
export const pendingCount = () => goalsView().filter((g) => g.done && !g.claimed).length + (dailyStatus().ready ? 1 : 0);
