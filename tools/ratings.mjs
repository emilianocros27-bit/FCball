// Valoración, atributos y precio. Todo determinista: mismos datos → mismo resultado.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerpTable = (x, t) => {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) {
    const [x0, y0] = t[i - 1], [x1, y1] = t[i];
    return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return t.at(-1)[1];
};
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const noise = (id, k, amp) => ((hash(`${id}:${k}`) % 1000) / 999 - 0.5) * 2 * amp;

const EXPECTED = { POR: 3.6, DEF: 3.1, MED: 3.1, DEL: 3.4 };   // media típica de un titular por puesto

/** 60-92. rep: reputación editorial (data/overrides.json) o null. strength: 0-1 según clasificación. */
export function rating({ pos, rep, val, rk, tot, pj, min, strength }) {
  const avg = (tot + 2.4 * 5) / (pj + 5);                       // media suavizada
  const load = clamp(min / 1100, 0, 1);
  const perf = clamp(70 + (avg - EXPECTED[pos]) * 4.6 + load * 6 - 3, 60, 92);
  const v = val ? clamp((Math.log10(val) - 5.85) / 2.43, 0, 1) : 0.05;
  const value = 62 + 28 * v;
  const base = 64.5 + strength * 5 + clamp((rk ?? 20) - 25, -10, 30) * 0.12;
  const x = rep ? rep * 0.66 + perf * 0.17 + value * 0.17 : base * 0.3 + perf * 0.35 + value * 0.35 + load * 2.5;
  return Math.round(clamp(x, 60, 92));
}

const CURVE = [[60, 1.0], [63, 1.6], [66, 3.0], [69, 5.5], [72, 9.5], [75, 15], [78, 23], [81, 34], [84, 48], [87, 66], [90, 86], [92, 96]];
export function price({ ovr, form, avg, pj, pos }) {
  const seasonAvg = pj >= 3 ? avg : Math.min(avg, 3);
  const delta = 0.6 * (form - EXPECTED[pos]) + 0.4 * (seasonAvg - EXPECTED[pos]);
  const f = clamp(1 + delta * 0.06, 0.8, 1.25);
  return Math.round(clamp(lerpTable(ovr, CURVE) * f, 1, 100) * 10) * 1e5;
}

/**
 * Atributos 1-99. Jugador de campo: [RIT, TIR, PAS, REG, DEF, FIS]; portero: [EST, PAR, SAQ, REF, VEL, POS].
 * sub: demarcación habitual en ESPN (LB, CD, CM, LW…).
 */
export function attributes({ id, pos, ovr, st, age, height, sub = '' }) {
  const n = (k, amp = 3) => noise(id, k, amp);
  const p90 = (x) => (st.min >= 180 ? (x * 90) / st.min : 0);
  const old = Math.max(0, (age || 26) - 29);
  const tall = ((height || 182) - 182) / 2;
  // ESPN usa LM/RM también para interiores: en MED solo cuentan como banda las posiciones adelantadas.
  const wide = (pos === 'MED' ? /^(AM-[LR]|[LR]F)$/ : /^([LR][BMF]|AM-[LR])$/).test(sub);
  const g = p90(st.g), a = p90(st.a);
  let v;
  if (pos === 'POR') {
    v = [ovr + n(1), ovr + 1 + n(2, 2), ovr - 6 + n(3, 7), ovr + 2 + n(4, 2), 48 + (ovr - 70) * 0.4 - old + n(5, 6), ovr + Math.min(3, old * 0.5) + n(6, 2)];
  } else if (pos === 'DEF') {
    v = wide
      ? [ovr + 7 - old * 1.6 + n(1, 5), ovr - 18 + g * 60 + n(2, 6), ovr - 2 + a * 22 + n(3), ovr + n(4, 4), ovr - 1 + n(5, 2), ovr - 3 + tall + n(6, 4)]
      : [ovr - 7 - old * 1.5 - tall * 0.5 + n(1, 6), ovr - 32 + g * 70 + n(2, 6), ovr - 10 + a * 15 + n(3, 6), ovr - 12 + n(4, 5), ovr + 3 + n(5, 2), ovr + 3 + tall + n(6, 3)];
  } else if (pos === 'MED') {
    const dm = /^(DM|CDM)/.test(sub), am = /^(AM|CF|RCF|F)/.test(sub);
    v = [ovr - 3 - old * 1.5 + (wide ? 9 : am ? 3 : 0) + n(1, 5), ovr - 7 + g * 28 + (am || wide ? 4 : dm ? -5 : 0) + n(2, 4), ovr + 3 + a * 10 + n(3, 2),
      ovr + 1 + (am || wide ? 4 : dm ? -3 : 0) + n(4, 3), ovr - 10 + (dm ? 11 : am || wide ? -16 : 0) + n(5, 5), ovr - 7 + (dm ? 7 : 0) + tall * 0.8 + n(6, 4)];
  } else {
    v = [ovr + (wide ? 8 : 2) - old * 1.8 - tall * 0.6 + n(1, 4), ovr + (wide ? -2 : 3) + g * 6 + n(2, 2), ovr - 7 + (wide ? 5 : 0) + a * 14 + n(3, 3),
      ovr + (wide ? 4 : 0) - tall * 0.4 + n(4, 2), 36 + n(5, 9), ovr - 8 + tall * 1.4 + n(6, 4)];
  }
  return v.map((x) => Math.round(clamp(x, 20, 96)));
}
