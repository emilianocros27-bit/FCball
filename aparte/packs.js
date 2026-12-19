// Sobres y álbum. Solo monedas del juego: no hay compras con dinero real.
import { state, save } from '../js/core/store.js';
import { D, P } from '../js/core/data.js';
import { rng, randomSeed, desc } from '../js/core/util.js';

export const TIERS = [
  { id: 'crack', name: 'Crack', min: 85, sell: 500 },
  { id: 'oro', name: 'Oro', min: 78, sell: 120 },
  { id: 'plata', name: 'Plata', min: 71, sell: 35 },
  { id: 'bronce', name: 'Bronce', min: 0, sell: 12 },
];
export const tier = (p) => TIERS.find((t) => p.ovr >= t.min);
export const PACKS = [
  { id: 'barrio', name: 'Sobre de barrio', price: 400, n: 4, odds: { crack: 1, oro: 16, plata: 43, bronce: 40 }, sure: null, text: '4 cromos para ir llenando el álbum.' },
  { id: 'tribuna', name: 'Sobre de tribuna', price: 900, n: 5, odds: { crack: 4, oro: 36, plata: 45, bronce: 15 }, sure: 'oro', text: '5 cromos, al menos uno de oro.' },
  { id: 'palco', name: 'Sobre de palco', price: 2400, n: 6, odds: { crack: 12, oro: 63, plata: 25, bronce: 0 }, sure: 'crack', text: '6 cromos, un crack asegurado.' },
];
export const pool = () => D.players.filter((p) => p.status !== 'baja');

export function draw(packId, seed = randomSeed()) {
  const pack = PACKS.find((p) => p.id === packId), R = rng(seed), groups = {};
  for (const p of pool()) (groups[tier(p).id] ||= []).push(p);
  const order = TIERS.map((t) => t.id), got = [];
  for (let i = 0; i < pack.n; i++) {
    let k = i === 0 && pack.sure ? pack.sure : R.weighted(order, (o) => pack.odds[o]);
    if (i === 0 && pack.sure === 'oro' && R() < 0.06) k = 'crack';
    while (!groups[k]?.length) k = order[order.indexOf(k) + 1] || order.find((o) => groups[o]?.length);
    const list = groups[k].filter((p) => !got.includes(p));
    // Las valoraciones más altas de cada categoría salen menos.
    got.push(R.weighted(list.length ? list : groups[k], (p) => 1 / (1 + Math.max(0, p.ovr - (TIERS.find((t) => t.id === k).min + 2)) * 0.35)));
  }
  return got;
}
/** Compra y abre. Los cromos quedan guardados antes de la animación: cerrar la página no los pierde. */
export function openPack(packId, free = false) {
  const pack = PACKS.find((p) => p.id === packId);
  if (!free && state.coins < pack.price) return null;
  if (!free) state.coins -= pack.price;
  const cards = draw(packId).map((p) => { const had = state.club.cards[p.id] || 0; state.club.cards[p.id] = had + 1; return { p, isNew: !had }; });
  state.counters.packs++;
  updateAlbum(); save('packs');
  return cards.sort((a, b) => a.p.ovr - b.p.ovr);
}
export function updateAlbum() {
  const all = pool();
  const n = all.filter((p) => state.club.cards[p.id]).length;
  state.albumPct = all.length ? Math.floor((n / all.length) * 100) : 0;
  return { n, total: all.length, pct: state.albumPct };
}
export const owned = () => Object.keys(state.club.cards).filter((id) => state.club.cards[id] > 0 && D.P[id]).map(P).sort(desc((p) => p.ovr));
export const duplicates = () => owned().filter((p) => state.club.cards[p.id] > 1);
export function sellDuplicates() {
  let total = 0, n = 0;
  for (const p of duplicates()) { const k = state.club.cards[p.id] - 1; total += k * tier(p).sell; n += k; state.club.cards[p.id] = 1; }
  state.coins += total; save('packs');
  return { total, n };
}
/** Cromos iniciales: once completo y modesto para poder jugar desde el minuto uno. */
export function starter() {
  const R = rng(state.seed), need = { POR: 1, DEF: 4, MED: 4, DEL: 3 };
  for (const pos in need) {
    const c = R.shuffle(pool().filter((p) => p.pos === pos && p.ovr <= 75 && p.ovr >= 67 && p.photo)).slice(0, need[pos]);
    for (const p of c) state.club.cards[p.id] = (state.club.cards[p.id] || 0) + 1;
  }
  updateAlbum(); save('packs');
}
