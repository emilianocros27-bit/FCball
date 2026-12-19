// Motor de partido. Determinista: misma semilla y mismos onces → mismo partido.
import { rng, clamp, desc } from './util.js';
import { chemistry } from './lineup.js';

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 55);
const at = (p, i) => p.att?.[i] ?? p.ovr;
export const MENTALITY = {
  def: { name: 'Defensiva', atk: 0.8, def: 1.2 },
  eq: { name: 'Equilibrada', atk: 1, def: 1 },
  atk: { name: 'Ofensiva', atk: 1.22, def: 0.82 },
};

/** Estilo de juego: cuánto suma o resta a cada línea. */
export const STYLES = {
  normal: { name: 'Normal', text: 'Sin instrucciones especiales.', mid: 0, atk: 0, def: 0 },
  presion: { name: 'Presión alta', text: 'Robas más arriba, pero dejas espacio a la espalda.', mid: 7, atk: 1, def: -5 },
  toque: { name: 'Toque', text: 'Más balón y menos prisa por llegar.', mid: 6, atk: -3, def: 1 },
  contra: { name: 'Contraataque', text: 'Cedes el balón y sales rápido.', mid: -7, atk: 5, def: 3 },
};
export const TALKS = {
  animar: { name: 'Animar', text: '«Creo en vosotros». Va mejor si vas perdiendo.' },
  exigir: { name: 'Exigir', text: '«Esto no es lo que entrenamos». Puede despertarlos o hundirlos.' },
  calmar: { name: 'Calmar', text: '«Cabeza fría». Va mejor si vas ganando.' },
};
/** Fuerza por líneas de un once. */
export function lines(xi) {
  const ps = xi.filter(Boolean), of = (k) => ps.filter((p) => p.pos === k);
  const ch = chemistry(xi).total / 33;
  const gk = of('POR')[0], D = of('DEF'), M = of('MED'), A = of('DEL');
  const n = (list, want) => 0.82 + 0.18 * Math.min(1.25, list.length / want);
  return {
    gk: gk ? gk.ovr + ch * 3 : 40,
    def: (avg(D.map((p) => p.ovr * 0.6 + at(p, 4) * 0.4)) + ch * 4) * n(D, 4),
    mid: (avg(M.map((p) => p.ovr * 0.6 + at(p, 2) * 0.4)) + ch * 4) * n(M, 3),
    atk: (avg((A.length ? A : M).map((p) => p.ovr * 0.6 + at(p, 1) * 0.4)) + ch * 4) * n(A, 3),
  };
}

const PASS = ['{a} la pone rasa al área', '{a} filtra entre centrales', '{a} cuelga un centro medido', 'Pared con {a} en la frontal', '{a} encuentra el hueco a la espalda'];
const GOAL = ['{p} la clava pegada al palo. ¡Gol!', '¡Gol de {p}! La grada se viene abajo', '{p} define con calma y no perdona', 'Zapatazo de {p} a la escuadra', '{p} empuja el rechace y marca'];
const SAVE = ['{k} vuela y la manda a córner', 'Mano salvadora de {k} ante {p}', '{k} aguanta de pie y tapa el tiro de {p}', 'Paradón de {k}'];
const MISS = ['{p} la manda arriba', 'El tiro de {p} lame el poste', '{p} cruza demasiado y se va fuera', '¡Al larguero! {p} se lleva las manos a la cabeza'];
const CALM = ['Posesión larga de {t}, sin prisa', '{t} aprieta arriba y recupera', 'Mucho centro del campo y poco espacio', 'Saque de esquina para {t}, despeja la defensa', '{p} rompe por banda y fuerza el saque', 'Corte providencial de {p}'];
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k] ?? '');

/**
 * Crea un partido paso a paso. `step()` avanza un minuto y devuelve sus sucesos.
 */
export function createMatch({ home, away, seed, advantage = 3 }) {
  const R = rng(seed);
  const sides = [home, away].map((t) => ({ name: t.name, xi: t.xi, L: lines(t.xi), ment: t.ment || 'eq', style: 'normal', talk: null, talks: {}, cards: {}, off: new Set() }));
  const m = { min: 0, score: [0, 0], shots: [0, 0], target: [0, 0], poss: [0, 0], log: [], goals: [], done: false, sides, zone: 50, side: 0, ratings: new Map(), pens: null };
  const rate = (p, d) => p && m.ratings.set(p.id, clamp((m.ratings.get(p.id) ?? 6) + d, 3, 10));
  sides.forEach((s) => s.xi.forEach((p) => rate(p, 0)));
  const on = (i) => sides[i].xi.filter((p) => p && !sides[i].off.has(p.id));
  const push = (e) => { m.log.push({ min: m.min, score: [...m.score], ...e }); return m.log.at(-1); };
  const eff = (i, k) => {
    const s = sides[i], t = MENTALITY[s.ment];
    let v = s.L[k] + (i === 0 ? advantage : 0) - s.off.size * 5;
    if (k === 'atk') v += (t.atk - 1) * 22;
    if (k === 'def') v += (t.def - 1) * 22;
    v += STYLES[s.style][k] || 0;
    if (s.talk && m.min <= s.talk.to) v += s.talk[k] || 0;
    return v;
  };
  const relines = (i) => { sides[i].L = lines(sides[i].xi); if (!on(i).some((p) => p.pos === 'POR')) sides[i].L.gk = 40; };
  const sig = (x) => 1 / (1 + Math.exp(-x));

  function finish(ev, ok) {
    const { side, shooter, assist, keeper } = ev;
    if (ok) {
      m.score[side]++; m.target[side]++;
      m.goals.push({ min: m.min, side, p: shooter, a: assist });
      rate(shooter, 1.2); rate(assist, 0.7); rate(keeper, -0.5);
      on(1 - side).filter((p) => p.pos === 'DEF').forEach((p) => rate(p, -0.25));
      return push({ type: 'goal', side, p: shooter, a: assist, text: fill(R.pick(GOAL), { p: shooter.n }) });
    }
    const saved = R() < 0.55;
    if (saved && keeper) { m.target[side]++; rate(keeper, 0.35); rate(shooter, 0.05); return push({ type: 'save', side, p: shooter, k: keeper, text: fill(R.pick(SAVE), { p: shooter.n, k: keeper.n }) }); }
    rate(shooter, -0.1);
    return push({ type: 'miss', side, p: shooter, text: fill(R.pick(MISS), { p: shooter.n }) });
  }

  m.step = () => {
    if (m.done) return [];
    const from = m.log.length;
    m.min++;
    if (m.min === 1) push({ type: 'whistle', text: 'Rueda el balón' });
    if (m.min === 46) push({ type: 'whistle', text: 'Arranca la segunda parte' });
    const ctrl = sig((eff(0, 'mid') - eff(1, 'mid')) / 17);
    const side = R() < ctrl ? 0 : 1;
    m.side = side; m.poss[side]++;
    const dif = eff(side, 'atk') - eff(1 - side, 'def');
    const late = m.min > 75 && m.score[side] < m.score[1 - side] ? 0.05 : 0;
    const open = { def: 0.82, eq: 1, atk: 1.2 };
    const chance = clamp((0.215 + dif * 0.0042 + late) * open[sides[0].ment] * open[sides[1].ment], 0.05, 0.5);
    m.zone = side === 0 ? R.range(45, 80) : R.range(20, 55);
    if (R() < chance) {
      const list = on(side);
      const shooter = R.weighted(list, (p) => ({ POR: 0, DEF: 0.5, MED: 2, DEL: 5 }[p.pos] * (at(p, 1) / 70) ** 3));
      const mates = list.filter((p) => p !== shooter && p.pos !== 'POR');
      const assist = R() < 0.72 && mates.length ? R.weighted(mates, (p) => ({ DEF: 1, MED: 3, DEL: 2 }[p.pos] * (at(p, 2) / 70) ** 3)) : null;
      const keeper = on(1 - side).find((p) => p.pos === 'POR') || on(1 - side)[0];
      const big = R() < 0.34;
      m.shots[side]++;
      m.zone = side === 0 ? R.range(86, 95) : R.range(5, 14);
      const xg = clamp((big ? 0.3 : 0.055) + (at(shooter, 1) - eff(1 - side, 'gk')) * 0.0036, 0.02, 0.62);
      const ev = { type: 'chance', side, shooter, assist, keeper, xg, big, roll: R() };
      if (assist) push({ type: 'build', side, p: assist, text: fill(R.pick(PASS), { a: assist.n }) });
      if (big) push({ type: 'big', side, p: shooter, text: `Ocasión clara para ${shooter.n}` });
      finish(ev, ev.roll < xg);
    } else if (R() < 0.035) {
      const p = R.weighted(on(1 - side), (x) => ({ POR: 0.1, DEF: 3, MED: 2, DEL: 0.8 }[x.pos]));
      const s = sides[1 - side];
      s.cards[p.id] = (s.cards[p.id] || 0) + (R() < 0.04 ? 2 : 1);
      rate(p, -0.4);
      if (s.cards[p.id] >= 2) { s.off.add(p.id); relines(1 - side); rate(p, -1.2); push({ type: 'red', side: 1 - side, p, text: `Roja para ${p.n}. ${s.name} se queda con ${on(1 - side).length}` }); } else push({ type: 'yellow', side: 1 - side, p, text: `Amarilla para ${p.n}` });
    } else if (R() < 0.12) {
      const p = R.pick(on(side).filter((x) => x.pos !== 'POR'));
      push({ type: 'calm', side, p, text: fill(R.pick(CALM), { t: sides[side].name, p: p.n }) });
    }
    if (m.min === 45) push({ type: 'half', text: 'Descanso' });
    if (m.min === 90) end();
    return m.log.slice(from);
  };
  function end() {
    m.done = true;
    push({ type: 'end', text: 'Final del partido' });
    const w = m.score[0] - m.score[1];
    if (w) sides[w > 0 ? 0 : 1].xi.forEach((p) => rate(p, 0.3));
    m.mvp = [...m.ratings].sort(desc((x) => x[1]))[0]?.[0];
  }
  /** Cambio en pleno partido. Devuelve false si ya no quedan o no es posible. */
  m.sub = (i, outId, p) => {
    const s = sides[i], k = s.xi.findIndex((x) => x?.id === outId);
    if (k < 0 || s.off.has(outId) || (s.subs || 0) >= 5 || s.xi.some((x) => x?.id === p.id) || (s.gone || []).some((x) => x.id === p.id)) return false;
    (s.gone ||= []).push(s.xi[k]); s.xi = s.xi.map((x, j) => (j === k ? p : x)); s.subs = (s.subs || 0) + 1; (s.outAt ||= {})[outId] = m.min; (s.inAt ||= {})[p.id] = m.min; relines(i); rate(p, 0);
    push({ type: 'sub', side: i, p, text: `Cambio: entra ${p.n} por ${s.gone.at(-1).n}` });
    return true;
  };
  m.setStyle = (i, k) => { if (STYLES[k]) sides[i].style = k; };
  /** Charla del míster: una por parte, dura 25 minutos. Devuelve {ok, text} o null si ya se ha gastado. */
  m.talk = (i, k) => {
    const s = sides[i], half = m.min < 45 ? 1 : 2; if (!TALKS[k] || s.talks[half] || m.done) return null;
    const d = m.score[i] - m.score[1 - i], luck = rng(`${seed}:charla:${i}:${half}:${k}`)();
    const ok = luck < (k === 'animar' ? (d < 0 ? 0.85 : 0.6) : k === 'calmar' ? (d > 0 ? 0.85 : 0.5) : 0.6), v = ok ? (k === 'exigir' ? 6 : 4) : k === 'exigir' ? -4 : 0;
    s.talks[half] = k; s.talk = { to: m.min + 25, atk: k === 'calmar' ? 0 : v, mid: v, def: k === 'calmar' ? v : k === 'exigir' && !ok ? v : 0 };
    push({ type: 'talk', side: i, text: ok ? `El míster acierta con la charla: el ${s.name} se crece` : v < 0 ? `La bronca del míster sienta mal en el ${s.name}` : `Charla del míster del ${s.name}, sin efecto` });
    return { ok, text: m.log.at(-1).text };
  };
  m.setMentality = (i, k) => { if (MENTALITY[k]) sides[i].ment = k; };
  /** Tanda de penaltis rápida para eliminatorias. */
  m.shootout = () => {
    const s = [0, 0], seq = []; let i = 0;
    const kick = (x) => { const ok = R() < clamp(0.76 + (eff(x, 'atk') - eff(1 - x, 'gk')) * 0.004, 0.55, 0.92); if (ok) s[x]++; seq.push({ side: x, ok }); };
    for (; i < 5; i++) {
      kick(0); if (s[0] > s[1] + 5 - i || s[1] > s[0] + 4 - i) break;
      kick(1); if (s[0] > s[1] + 4 - i || s[1] > s[0] + 4 - i) break;
    }
    while (s[0] === s[1]) { kick(0); kick(1); }
    m.pens = { score: s, seq };
    return m.pens;
  };
  return m;
}
/** Resultado instantáneo, sin intervención. */
export function quick(home, away, seed, knockout = false) {
  const m = createMatch({ home, away, seed });
  while (!m.done) m.step();
  if (knockout && m.score[0] === m.score[1]) m.shootout();
  return m;
}
export const winner = (m) => (m.score[0] !== m.score[1] ? (m.score[0] > m.score[1] ? 0 : 1) : m.pens ? (m.pens.score[0] > m.pens.score[1] ? 0 : 1) : -1);
