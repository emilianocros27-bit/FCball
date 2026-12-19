#!/usr/bin/env node
// Actualiza data/league.json y data/points.json.
//   node tools/update-data.mjs          solo descarga los partidos nuevos
//   node tools/update-data.mjs --full   recalcula toda la temporada
// Fuentes: ESPN (obligatoria) y FutbolFantasy (opcional: plantillas, lesiones y sanciones).
// Si algo obligatorio falla, sale con código ≠ 0 y deja los ficheros anteriores intactos.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT, ESPN, ESPN_STANDINGS, FF, get, pool, readJSON, writeAtomic, writeAll, parseFFTeam, parseFFReports, ffStatus } from './lib.mjs';
import { SEASON, MONTHS, TEAMS, NATS, ESPN_COUNTRY } from './meta.mjs';
import { matchTeam, selectSquad } from './squads.mjs';
import { rating, price, attributes } from './ratings.mjs';
import { currentRound, roundStart, standings } from './rounds.mjs';
import { validate } from './validate-data.mjs';
import { parseSummary, scoreLine } from '../js/core/scoring.js';

const FULL = process.argv.includes('--full');
const FILE = {
  league: path.join(DATA, 'league.json'), points: path.join(DATA, 'points.json'), calendar: path.join(DATA, 'calendar.json'),
  cache: path.join(DATA, 'cache', 'matches.json'), squads: path.join(DATA, 'squads.json'),
  injuries: path.join(DATA, 'injuries.json'), overrides: path.join(DATA, 'overrides.json'),
};
const VALUES = readJSON(path.join(DATA, 'valores.json'))?.v || {}; // valores de mercado reales; si falta uno, se estima
const DAY = 864e5;
const now = Date.now();
const log = (...a) => console.log(...a);

async function fetchEvents(calendar) {
  const months = await pool(MONTHS, 3, (m) => get(`${ESPN}/scoreboard?dates=${m}&limit=400`));
  const byId = new Map();
  for (const j of months) for (const e of j.events || []) {
    const c = e.competitions[0];
    const side = (k) => c.competitors.find((x) => x.homeAway === k);
    const h = side('home'), a = side('away');
    const n = calendar[`${h.team.id}-${a.team.id}`];
    if (!n) throw new Error(`Partido sin jornada: ${e.name}`);
    const type = e.status.type;
    // Aplazados o suspendidos: ESPN los marca «post» sin completar; siguen pendientes.
    const state = type.state === 'post' && !type.completed ? 'pre' : type.state;
    const score = (x) => (state === 'pre' ? null : Number(x.score));
    byId.set(e.id, { n, id: e.id, date: new Date(e.date).toISOString(), h: h.team.id, a: a.team.id, hs: score(h), as: score(a), state });
  }
  return [...byId.values()];
}

async function updateMatches(events) {
  const cache = FULL ? { matches: {}, who: {} } : readJSON(FILE.cache, { matches: {}, who: {} });
  const todo = events.filter((e) => {
    if (e.state !== 'post') return false;
    const c = cache.matches[e.id];
    // Se repasan los partidos recientes: las estadísticas oficiales se corrigen después.
    return !c || c.hs !== e.hs || c.as !== e.as || c.at - Date.parse(e.date) < 1.5 * DAY;
  });
  await pool(todo, 4, async (e) => {
    const j = await get(`${ESPN}/summary?event=${e.id}`);
    const lines = parseSummary(j);
    if (Object.keys(lines).length < 22) throw new Error(`Alineaciones incompletas en ${e.id}`);
    const l = {};
    for (const side of j.rosters) for (const p of side.roster || []) {
      const id = String(p.athlete.id);
      cache.who[id] = { n: p.athlete.displayName, full: p.athlete.fullName, t: String(side.team.id), num: Number(p.jersey) || null, d: e.date };
      if (!lines[id]) continue;
      const { p: _, ...line } = lines[id];
      const sub = p.position?.abbreviation;
      l[id] = { ...line, t: String(side.team.id), ...(p.starter ? { s: 1 } : {}), ...(sub && sub !== 'SUB' ? { q: sub } : {}) };
    }
    cache.matches[e.id] = { n: e.n, d: e.date, hs: e.hs, as: e.as, at: now, l };
  });
  const valid = new Set(events.filter((e) => e.state === 'post').map((e) => e.id));
  for (const id of Object.keys(cache.matches)) if (!valid.has(id)) delete cache.matches[id];
  if (todo.length) writeAtomic(FILE.cache, JSON.stringify(cache));
  log(`Partidos: ${valid.size} terminados, ${todo.length} descargados`);
  return cache;
}

async function fetchRosters() {
  const out = {};
  await pool(Object.keys(TEAMS), 4, async (t) => {
    const j = await get(`${ESPN}/teams/${t}/roster`);
    out[t] = (j.athletes || []).map((a) => ({
      id: String(a.id), n: a.displayName, full: a.fullName, num: Number(a.jersey) || null, age: a.age || null,
      pos: { G: 'POR', D: 'DEF', M: 'MED', F: 'DEL' }[a.position?.abbreviation] || 'MED', iso: ESPN_COUNTRY[a.citizenship] || null,
      height: a.height ? Math.round(a.height * 2.54) : null,
    }));
  });
  return out;
}

/** Descarga opcional de FutbolFantasy. Devuelve null si no está completa. */
async function fetchFF() {
  const dir = process.env.FF_CACHE;                             // carpeta con HTML ya descargado (desarrollo)
  try {
    const out = {};
    await pool(Object.values(TEAMS), 2, async (t) => {
      const html = dir ? fs.readFileSync(path.join(dir, `${t.slug}.html`), 'utf8') : await get(`${FF}/${t.slug}`, { as: 'text', tries: 2 });
      const players = parseFFTeam(html);
      if (players.length < 18) throw new Error(`${t.slug}: solo ${players.length} jugadores`);
      const rep = parseFFReports(html);
      out[t.id] = players.map((p) => ({ ...p, status: ffStatus(p, rep[p.slug]) }));
    }, dir ? 0 : 400);
    return out;
  } catch (e) {
    log(`Aviso: FutbolFantasy no disponible (${e.message}); se usan plantillas y lesiones guardadas`);
    return null;
  }
}

function updateSquads(ff, rosters, cache, overrides, injuries) {
  const squads = readJSON(FILE.squads, { updated: null, players: [] });
  const byFF = new Map(squads.players.filter((p) => p.ff).map((p) => [p.ff, p]));
  const today = new Date(now).toISOString();
  if (ff) {
    const seen = new Set();
    for (const t of Object.keys(TEAMS)) {
      const cand = new Map(rosters[t].map((e) => [e.id, e]));
      for (const [id, w] of Object.entries(cache.who)) if (w.t === t && !cand.has(id)) cand.set(id, { id, ...w });
      const fresh = ff[t].filter((p) => !byFF.has(p.ff));
      const taken = new Set(squads.players.map((p) => p.id));
      const found = matchTeam(fresh, [...cand.values()].filter((e) => !taken.has(e.id)), overrides.alias);
      for (const p of ff[t]) {
        seen.add(p.ff);
        let s = byFF.get(p.ff);
        if (!s) {
          const id = found.get(p.ff);
          if (!id) { log(`  sin pareja en ESPN: ${p.name} (${TEAMS[t].abbr})`); continue; }
          s = { id, ff: p.ff };
          squads.players.push(s);
          byFF.set(p.ff, s);
        }
        Object.assign(s, { t, slug: p.slug, name: p.name, pos: p.pos || s.pos, age: p.age ?? s.age, iso: p.iso || s.iso,
          val: p.value ?? s.val ?? null, rk: p.rank ?? s.rk, h: p.height || s.h, prob: p.prob, ph: p.photo });
        delete s.miss;
        injuries.players[p.ff] = p.status[0] === 'ok' ? undefined : p.status;
      }
    }
    for (const s of squads.players) if (s.ff && !seen.has(s.ff)) s.miss ??= today;
    squads.updated = injuries.updated = today;
  } else if (now - Date.parse(squads.updated || 0) > 10 * DAY) {
    // Sin FutbolFantasy durante mucho tiempo: los fichajes se detectan en las alineaciones.
    const known = new Map(squads.players.map((p) => [p.id, p]));
    for (const [id, w] of Object.entries(cache.who)) {
      const played = Object.values(cache.matches).some((m) => m.l[id] && now - Date.parse(m.d) < 30 * DAY);
      if (!played) continue;
      const r = Object.values(rosters).flat().find((e) => e.id === id);
      if (known.has(id)) { const s = known.get(id); if (s.t !== w.t && Date.parse(w.d) > Date.parse(squads.updated)) { s.t = w.t; delete s.miss; } }
      else if (r) squads.players.push({ id, t: w.t, name: w.n, pos: r.pos, age: r.age, iso: r.iso, val: null, rk: 20, h: r.height, prob: 0, ph: null });
    }
  }
  // Se considera que ha dejado el club si falta en la fuente durante más de 2 días.
  const active = squads.players.filter((s) => !s.miss || now - Date.parse(s.miss) < 2 * DAY);
  return { squads, active };
}

const round1 = (x) => Math.round(x * 10) / 10;

async function main() {
  const calendar = readJSON(FILE.calendar);
  const overrides = { alias: {}, names: {}, rep: {}, pos: {}, ...readJSON(FILE.overrides, {}) };
  const prev = readJSON(FILE.league, null);
  const injuries = { updated: null, players: {}, ...readJSON(FILE.injuries, {}) };

  const [events, espnTable, rosters, ff] = await Promise.all([fetchEvents(calendar), get(ESPN_STANDINGS), fetchRosters(), fetchFF()]);
  const cache = await updateMatches(events);

  // ---- Jornadas y clasificación
  const rounds = Array.from({ length: 38 }, (_, i) => {
    const matches = events.filter((e) => e.n === i + 1).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
    return { n: i + 1, start: roundStart(matches), matches: matches.map(({ n, ...m }) => m) };
  });
  const cur = currentRound(rounds);
  const rankESPN = Object.fromEntries((espnTable.children?.[0]?.standings?.entries || []).map((e) => {
    const s = (n) => e.stats.find((x) => x.name === n)?.value;
    return [e.team.id, { rank: s('rank'), pts: s('points'), pj: s('gamesPlayed') }];
  }));
  const table = standings(rounds, Object.keys(TEAMS), rankESPN);
  const teams = table.map((r) => {
    const { slug, ...t } = TEAMS[r.id];
    return { id: t.id, abbr: t.abbr, name: t.name, short: t.short, c1: t.c1, c2: t.c2, crest: `assets/crests/${t.id}.webp`, venue: t.venue, ...r };
  });

  // ---- Plantillas
  const { squads, active } = updateSquads(ff, rosters, cache, overrides, injuries);
  const info = new Map(Object.values(rosters).flat().map((e) => [e.id, e]));
  const minutes = {};
  for (const m of Object.values(cache.matches)) for (const [id, l] of Object.entries(m.l)) minutes[id] = (minutes[id] || 0) + l.m;
  const prevById = new Map((prev?.players || []).map((p) => [p.id, p]));
  const kept = new Set([...prevById.values()].filter((p) => p.status !== 'baja').map((p) => p.id));
  const chosen = Object.keys(TEAMS).flatMap((t) =>
    selectSquad(active.filter((p) => p.t === t).map((p) => ({ ...p, rep: overrides.rep[p.id], num: info.get(p.id)?.num })), kept, (id) => minutes[id] || 0).map((p) => ({ ...p, pos: overrides.pos[p.id] || p.pos })));
  const chosenIds = new Set(chosen.map((p) => p.id));
  const activeIds = new Set(active.map((p) => p.id));
  const gone = [...prevById.values()].filter((p) => !chosenIds.has(p.id));

  // ---- Puntos
  const posById = Object.fromEntries([...gone, ...chosen].map((p) => [p.id, p.pos]));
  const points = {};
  const starts = {}, subs = {};
  for (const m of Object.values(cache.matches)) {
    const R = (points[m.n] ??= {});
    for (const [id, { t, s, q, ...line }] of Object.entries(m.l)) {
      if (s) starts[id] = (starts[id] || 0) + 1;
      if (q) ((subs[id] ??= {})[q] = (subs[id][q] || 0) + 1);
      if (!posById[id]) continue;
      const full = { p: scoreLine(posById[id], line), ...line };
      const old = R[id];                                        // dos partidos en una jornada (traspaso + aplazado)
      if (old) for (const k of Object.keys(full)) old[k] = (old[k] || 0) + full[k];
      else R[id] = full;
    }
  }
  const ordered = {};
  for (const n of Object.keys(points).sort((a, b) => a - b)) {
    ordered[n] = Object.fromEntries(Object.keys(points[n]).sort((a, b) => a - b).map((id) => [id, points[n][id]]));
  }
  const totals = (id) => {
    const st = { pj: 0, tit: starts[id] || 0, min: 0, g: 0, a: 0, y: 0, r: 0, sv: 0, gc: 0, cs: 0 };
    let tot = 0;
    for (const R of Object.values(ordered)) {
      const l = R[id];
      if (!l) continue;
      st.pj += 1; st.min += l.m; tot += l.p;
      for (const k of ['g', 'a', 'y', 'r', 'sv', 'gc', 'cs']) st[k] += l[k];
    }
    return { st, tot, avg: st.pj ? round1(tot / st.pj) : 0 };
  };
  // Últimas 5 jornadas ya jugadas por cada equipo (por fecha).
  const last5 = {};
  for (const t of Object.keys(TEAMS)) {
    last5[t] = events.filter((e) => e.state === 'post' && (e.h === t || e.a === t)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5).map((e) => e.n);
  }
  const formOf = (id, t) => (last5[t].length ? round1(last5[t].reduce((s, n) => s + (ordered[n]?.[id]?.p || 0), 0) / last5[t].length) : 0);

  // ---- Jugadores
  const injuryAge = now - Date.parse(injuries.updated || 0);
  const players = chosen.map((p) => {
    const e = info.get(p.id);
    const team = teams.find((t) => t.id === p.t);
    const { st, tot, avg } = totals(p.id);
    const form = formOf(p.id, p.t);
    const age = e?.age || p.age || null;
    const strength = (20 - team.rank) / 19;
    const ovr = rating({ pos: p.pos, rep: overrides.rep[p.id], val: p.val, rk: p.rk, tot, pj: st.pj, min: st.min, strength });
    const sub = overrides.sub?.[p.id] || Object.entries(subs[p.id] || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || '';
    const recent = last5[p.t].reduce((s, n) => s + (ordered[n]?.[p.id]?.m || 0), 0) / (90 * Math.max(1, last5[p.t].length));
    const season = st.min / (90 * Math.max(1, team.pj));
    let [status, note] = injuries.players[p.ff] || ['ok', ''];
    const maxAge = { lesion: 21, duda: 4, sancion: 6 }[status];
    if (maxAge && injuryAge > maxAge * DAY) [status, note] = ['ok', ''];
    const share = status === 'lesion' ? season : 0.45 * season + 0.55 * recent;
    const [nat, natName] = NATS[p.iso] || ['ESP', 'España'];
    if (!NATS[p.iso]) log(`  nacionalidad desconocida: ${p.name} ${p.iso}`);
    const photo = `assets/players/${p.id}.webp`;
    return {
      id: p.id, n: overrides.names[p.id] || e?.n || cache.who[p.id]?.n || p.name, t: p.t, pos: p.pos,
      num: overrides.num?.[p.id] ?? e?.num ?? cache.who[p.id]?.num ?? null, age, nat, natName,
      photo: fs.existsSync(path.join(ROOT, photo)) ? photo : null,
      st, tot, avg, form, price: VALUES[p.id]?.v ?? price({ ovr, form, avg, pj: st.pj, pos: p.pos }), pq: VALUES[p.id]?.q ?? 'est', ovr,
      att: attributes({ id: p.id, pos: p.pos, ovr, st, age, height: p.h || e?.height, sub }),
      status, note, role: share >= 0.56 ? 'tit' : share >= 0.2 ? 'rot' : 'sup',
    };
  });
  // Los ids viven para siempre en las alineaciones guardadas por los amigos: nunca se borran.
  for (const old of gone) {
    const { st, tot, avg } = totals(old.id);
    players.push({ ...old, st, tot, avg, form: 0, status: 'baja', role: 'sup',
      note: activeIds.has(old.id) ? 'Fuera de la plantilla principal' : 'Ya no está en el club' });
  }
  const teamRank = Object.fromEntries(teams.map((t) => [t.id, t.rank]));
  const posRank = { POR: 0, DEF: 1, MED: 2, DEL: 3 };
  players.sort((a, b) => teamRank[a.t] - teamRank[b.t] || posRank[a.pos] - posRank[b.pos] || b.ovr - a.ovr || a.id - b.id);

  const league = { season: SEASON, updated: new Date(now).toISOString(), currentRound: cur, teams, players, rounds };
  const same = prev && JSON.stringify({ ...prev, updated: 0 }) === JSON.stringify({ ...league, updated: 0 });
  if (same) league.updated = prev.updated;                      // sin cambios → fichero idéntico, sin commit

  // ---- Validar y reemplazar
  const errors = validate(league, ordered, { files: !process.env.SKIP_FILES, calendar });
  if (errors.length) throw new Error(`Datos no válidos, no se escribe nada:\n - ${errors.slice(0, 30).join('\n - ')}`);
  for (const k of Object.keys(injuries.players)) if (!injuries.players[k]) delete injuries.players[k];
  // La fecha de estos dos solo cambia si cambia su contenido, para no generar commits vacíos.
  const keepDate = (file, obj) => {
    const old = readJSON(file, null);
    if (old && JSON.stringify({ ...old, updated: 0 }) === JSON.stringify({ ...obj, updated: 0 })) obj.updated = old.updated;
    return obj;
  };
  keepDate(FILE.squads, squads);
  keepDate(FILE.injuries, injuries);
  writeAll([
    [FILE.squads, `{"updated":${JSON.stringify(squads.updated)},"players":[\n${squads.players.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`],
    [FILE.injuries, `${JSON.stringify(injuries, null, 1)}\n`],
    [FILE.points, JSON.stringify(ordered)],
    [FILE.league, JSON.stringify(league)],
  ]);
  log(`OK · jornada ${cur} · ${players.length} jugadores (${players.filter((p) => p.photo).length} con foto, ${gone.length} bajas)${same ? ' · sin cambios' : ''}`);
}

main().catch((e) => { console.error(`ERROR: ${e.stack || e}`); process.exit(1); });
