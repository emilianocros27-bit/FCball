// Formaciones y colocación. Lo usan la temporada, los cromos y el draft.
export const FORMATIONS = ['4-3-3', '4-4-2', '3-4-3', '3-5-2', '4-5-1', '5-3-2', '5-4-1', '4-2-4'];
export const FANTASY_FORMATIONS = ['4-3-3', '4-4-2', '3-4-3', '3-5-2', '4-5-1', '5-3-2', '5-4-1', '5-2-3'];
export const counts = (f) => f.split('-').map(Number);
export const slotPos = (f) => { const [d, m, a] = counts(f); return ['POR', ...Array(d).fill('DEF'), ...Array(m).fill('MED'), ...Array(a).fill('DEL')]; };

const spread = (n, w) => (n === 1 ? [50] : Array.from({ length: n }, (_, i) => 50 - w / 2 + (w * i) / (n - 1)));
const WIDTH = { 1: 0, 2: 36, 3: 60, 4: 78, 5: 86 };
/** Coordenadas en % del campo (x de izquierda a derecha, y de portería propia 100 a rival 0). */
export function slots(f) {
  const [d, m, a] = counts(f);
  const out = [{ pos: 'POR', x: 50, y: 89 }];
  spread(d, WIDTH[d]).forEach((x) => out.push({ pos: 'DEF', x, y: 67 - (d >= 4 && Math.abs(x - 50) > 30 ? 4 : 0) }));
  spread(m, WIDTH[m]).forEach((x, i) => out.push({ pos: 'MED', x, y: 41 + (m % 2 && i === (m - 1) / 2 ? 4 : 0) - (m >= 4 && Math.abs(x - 50) > 30 ? 4 : 0) }));
  spread(a, WIDTH[a]).forEach((x) => out.push({ pos: 'DEL', x, y: 15 + (a >= 3 && Math.abs(x - 50) > 20 ? 4 : 0) }));
  return out;
}
/** Reparte jugadores en los huecos de una formación respetando su posición. */
export function arrange(f, players, score = (p) => p.ovr) {
  const pool = [...players].sort((a, b) => score(b) - score(a));
  const xi = slotPos(f).map((pos) => { const i = pool.findIndex((p) => p.pos === pos); return i < 0 ? null : pool.splice(i, 1)[0]; });
  return { xi, rest: pool };
}
export function bestFormation(players, score, list = FANTASY_FORMATIONS) {
  let best = null;
  for (const f of list) {
    const { xi } = arrange(f, players, score);
    if (xi.some((p) => !p)) continue;
    const v = xi.reduce((t, p) => t + score(p), 0);
    if (!best || v > best.v + 1e-9) best = { f, v };
  }
  return best?.f || null;
}

// --- Química (club y draft): compañeros de equipo y de país en el once -----
export function chemistry(players) {
  const list = players.filter(Boolean), nT = {}, nN = {};
  for (const p of list) { nT[p.t] = (nT[p.t] || 0) + 1; nN[p.nat] = (nN[p.nat] || 0) + 1; }
  const step = (n, a, b, c) => (n >= c ? 3 : n >= b ? 2 : n >= a ? 1 : 0);
  const each = players.map((p) => (p ? Math.min(3, step(nT[p.t], 2, 3, 5) + step(nN[p.nat], 2, 5, 8)) : 0));
  return { each, total: each.reduce((a, b) => a + b, 0) };
}
export function rating(players) {
  const l = players.filter(Boolean);
  return l.length ? Math.round(l.reduce((t, p) => t + p.ovr, 0) / 11) : 0;
}
export const strength = (players) => {
  const l = players.filter(Boolean);
  return l.reduce((t, p) => t + p.ovr, 0) / 11 + (chemistry(players).total / 33) * 5;
};
