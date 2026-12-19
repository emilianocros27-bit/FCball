// Reglas de puntuación de La Grada. Módulo ES puro: lo usan Node (tools/) y el navegador (directo).
//
// Línea de partido (misma forma que data/points.json):
//   p puntos · m minutos · g goles · a asistencias · y amarillas · r roja · sv paradas
//   gc goles encajados por su equipo MIENTRAS estaba en el campo · cs portería a cero (60+ min) · og goles en propia
// Campos opcionales, solo presentes si son > 0:
//   st tiros a puerta · ps penaltis parados · pf penaltis fallados

export const POINTS = Object.freeze({
  minutesShort: 1,                                        // 1-59 minutos
  minutesFull: 2,                                         // 60 o más
  fullMinutes: 60,
  goal: Object.freeze({ POR: 8, DEF: 6, MED: 5, DEL: 4 }),
  assist: 3,
  cleanSheet: Object.freeze({ POR: 4, DEF: 4, MED: 1, DEL: 0 }),
  concededEvery: 2, conceded: -1,                         // cada 2 goles encajados (POR/DEF)
  savesEvery: 3, saves: 1,                                // cada 3 paradas (POR)
  shotsEvery: 2, shots: 1,                                // cada 2 tiros a puerta
  yellow: -1,
  red: -3,
  ownGoal: -2,
  penaltySaved: 5,
  penaltyMissed: -2,
});

export function scoreLine(pos, line) {
  const l = line || {};
  const m = l.m || 0;
  if (m <= 0) return 0;
  const back = pos === 'POR' || pos === 'DEF';
  let p = m >= POINTS.fullMinutes ? POINTS.minutesFull : POINTS.minutesShort;
  p += (l.g || 0) * (POINTS.goal[pos] ?? POINTS.goal.MED);
  p += (l.a || 0) * POINTS.assist;
  if (l.cs) p += POINTS.cleanSheet[pos] || 0;
  if (back) p += Math.floor((l.gc || 0) / POINTS.concededEvery) * POINTS.conceded;
  if (pos === 'POR') p += Math.floor((l.sv || 0) / POINTS.savesEvery) * POINTS.saves;
  p += Math.floor((l.st || 0) / POINTS.shotsEvery) * POINTS.shots;
  p += (l.y || 0) * POINTS.yellow;
  p += (l.r || 0) * POINTS.red;
  p += (l.og || 0) * POINTS.ownGoal;
  p += (l.ps || 0) * POINTS.penaltySaved;
  p += (l.pf || 0) * POINTS.penaltyMissed;
  return p;
}

const stat = (entry, name) => {
  const s = (entry.stats || []).find((x) => x.name === name);
  const v = s ? Number(s.value ?? s.displayValue) : 0;
  return Number.isFinite(v) ? v : 0;
};

/** Minuto reglamentario (1-90) de un suceso: "45'+3'" → 45, "67'" → 67. */
function eventMinute(ev) {
  const m = /^(\d+)/.exec(ev?.clock?.displayValue || '');
  if (m) return Math.min(90, Number(m[1]));
  return Math.min(90, Math.round((ev?.clock?.value || 0) / 60));
}
/** Clave de orden: parte, minuto, descuento. */
function eventOrder(ev) {
  const [, base = 0, extra = 0] = /^(\d+)'?(?:\+(\d+))?/.exec(ev?.clock?.displayValue || '') || [];
  return (ev?.period?.number || 1) * 1e6 + Number(base) * 1e3 + Number(extra);
}

const ESPN_POS = (abbr = '') => {
  if (/^G/.test(abbr)) return 'POR';
  if (/^(CD|LB|RB|D|SW|LWB|RWB)/.test(abbr)) return 'DEF';
  if (/^(F|CF|LF|RF|ST|S$|LW$|RW$)/.test(abbr)) return 'DEL';
  return 'MED';
};

/**
 * Convierte la respuesta /summary?event=… de ESPN en líneas de puntos por jugador.
 * Sirve para partidos terminados y en juego (minutos provisionales).
 * @param {object} json  respuesta de ESPN
 * @param {Record<string,string>|Map<string,string>} posById  id → POR|DEF|MED|DEL
 * @returns {Record<string, object>} solo jugadores que han pisado el campo
 */
export function parseSummary(json, posById = {}) {
  const getPos = (id, abbr) => (posById instanceof Map ? posById.get(id) : posById?.[id]) || ESPN_POS(abbr);
  const status = json?.header?.competitions?.[0]?.status || {};
  const state = status.type?.state || 'post';
  if (state === 'pre') return {};
  const live = state === 'in';
  const nowMin = live
    ? Math.max(1, eventMinute({ clock: { displayValue: status.displayClock, value: status.clock } }))
    : 90;

  const rec = new Map();            // id → registro
  const onField = new Map();        // teamId → Set(ids)
  for (const side of json?.rosters || []) {
    const team = String(side.team?.id ?? '');
    const set = new Set();
    onField.set(team, set);
    for (const e of side.roster || []) {
      const id = String(e.athlete?.id ?? '');
      if (!id) continue;
      rec.set(id, { e, team, in: e.starter ? 0 : null, mins: 0, played: !!e.starter, gc: 0, ps: 0, pf: 0 });
      if (e.starter) set.add(id);
    }
  }
  // Se admite volver a entrar: en un partido suspendido y reanudado ocurre de verdad.
  const leave = (id, min) => {
    const r = rec.get(id);
    if (!r || r.in === null) return;
    r.mins += Math.max(0, min - r.in);
    r.in = null;
    onField.get(r.team)?.delete(id);
  };
  const enter = (id, min) => {
    const r = rec.get(id);
    if (!r || r.in !== null) return;
    r.in = min;
    r.played = true;
    onField.get(r.team)?.add(id);
  };

  const events = (json?.keyEvents || [])
    .map((ev, i) => ({ ev, i, k: eventOrder(ev) }))
    .sort((a, b) => a.k - b.k || a.i - b.i);
  for (const { ev } of events) {
    if (ev.shootout) continue;
    const type = ev.type?.type || '';
    const ids = (ev.participants || []).map((p) => String(p.athlete?.id ?? ''));
    const min = eventMinute(ev);
    if (type === 'substitution') {
      enter(ids[0], min);
      leave(ids[1], min);
    } else if (type === 'red-card') {
      leave(ids[0], min);
    } else if (ev.scoringPlay) {
      // En los goles en propia ESPN también pone como equipo al que suma el gol.
      const scorer = String(ev.team?.id ?? '');
      for (const [team, set] of onField) {
        if (team !== scorer) for (const id of set) rec.get(id).gc += 1;
      }
    } else if (type === 'penalty---missed' || type === 'penalty---saved') {
      const shooter = rec.get(ids[0]);
      if (shooter) shooter.pf += 1;
      if (type === 'penalty---saved') {
        const rivalTeam = [...onField.keys()].find((t) => t !== (shooter?.team ?? String(ev.team?.id ?? '')));
        const gk = [...(onField.get(rivalTeam) || [])].find((id) => {
          const x = rec.get(id).e;
          return getPos(id, x.position?.abbreviation) === 'POR';
        });
        if (gk) rec.get(gk).ps += 1;
      }
    }
  }

  const out = {};
  for (const [id, r] of rec) {
    const { e } = r;
    if (!r.played && !e.subbedIn) continue;                 // no llegó a jugar
    const total = r.mins + (r.in === null ? 0 : Math.max(0, nowMin - r.in));
    const m = Math.max(1, Math.min(90, total));
    const line = {
      p: 0, m,
      g: stat(e, 'totalGoals'), a: stat(e, 'goalAssists'),
      y: Math.min(1, stat(e, 'yellowCards')), r: Math.min(1, stat(e, 'redCards')),
      sv: stat(e, 'saves'), gc: r.gc, cs: r.gc === 0 && m >= POINTS.fullMinutes ? 1 : 0,
      og: stat(e, 'ownGoals'),
    };
    const st = stat(e, 'shotsOnTarget');
    if (st) line.st = st;
    if (r.ps) line.ps = r.ps;
    if (r.pf) line.pf = r.pf;
    line.p = scoreLine(getPos(id, e.position?.abbreviation), line);
    out[id] = line;
  }
  return out;
}
