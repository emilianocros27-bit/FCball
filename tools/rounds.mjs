// Jornadas y clasificación a partir de los resultados.
const DAY = 864e5;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** Partidos del bloque principal: excluye los adelantados o aplazados a más de 6 días. */
export function mainMatches(matches) {
  const mid = median(matches.map((m) => Date.parse(m.date)));
  return matches.filter((m) => Math.abs(Date.parse(m.date) - mid) <= 6 * DAY);
}
/** Primer partido del bloque principal (un adelantado dos meses antes no abre la jornada). */
export const roundStart = (matches) => mainMatches(matches).map((m) => m.date).sort()[0];

/** Primera jornada cuyo bloque principal no ha terminado, o la última. */
export const currentRound = (rounds) =>
  rounds.find((r) => mainMatches(r.matches).some((m) => m.state !== 'post'))?.n ?? rounds.length;

export function standings(rounds, ids, espn = {}) {
  const T = Object.fromEntries(ids.map((id) => [id, { id, rank: 0, pts: 0, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, form: '' }]));
  const done = rounds.flatMap((r) => r.matches).filter((m) => m.state === 'post').sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const m of done) for (const [id, f, c] of [[m.h, m.hs, m.as], [m.a, m.as, m.hs]]) {
    const t = T[id];
    t.pj++; t.gf += f; t.gc += c;
    const k = f > c ? 'G' : f === c ? 'E' : 'P';
    t[k.toLowerCase()]++;
    t.pts += k === 'G' ? 3 : k === 'E' ? 1 : 0;
    t.form = (t.form + k).slice(-5);
  }
  // ESPN aplica los desempates oficiales; solo se usa si va al día con los resultados.
  const ok = ids.every((id) => espn[id]?.pts === T[id].pts && espn[id]?.pj === T[id].pj) && new Set(ids.map((id) => espn[id].rank)).size === ids.length;
  const list = Object.values(T).sort(ok ? (a, b) => espn[a.id].rank - espn[b.id].rank
    : (a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || a.id - b.id);
  list.forEach((t, i) => { t.rank = i + 1; });
  return list;
}
