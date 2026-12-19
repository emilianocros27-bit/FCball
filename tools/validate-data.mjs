#!/usr/bin/env node
// Comprueba que data/league.json y data/points.json cumplen docs/CONTRATO.md.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, DATA, readJSON } from './lib.mjs';
import { TEAMS } from './meta.mjs';
import { LIMIT, MINIMUM } from './squads.mjs';
import { currentRound, roundStart, standings } from './rounds.mjs';
import { scoreLine } from '../js/core/scoring.js';

export function validate(league, points, { files = true, calendar = null } = {}) {
  const err = [];
  const ok = (c, msg) => { if (!c) err.push(msg); };
  const int = Number.isInteger;
  const iso = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s)) && /Z$/.test(s);
  const exists = (f) => { try { return fs.statSync(path.join(ROOT, f)).size > 40; } catch { return false; } };

  ok(league.season === '2026-27', 'temporada');
  ok(iso(league.updated), 'updated');

  // Jornadas
  ok(league.rounds.length === 38, 'no hay 38 jornadas');
  const matchIds = new Set();
  const pairs = new Set();
  const teamIds = new Set(league.teams.map((t) => t.id));
  league.rounds.forEach((r, i) => {
    ok(r.n === i + 1, `jornada ${i + 1} desordenada`);
    ok(r.matches.length === 10, `jornada ${r.n}: ${r.matches.length} partidos`);
    ok(new Set(r.matches.flatMap((m) => [m.h, m.a])).size === 20, `jornada ${r.n}: equipo repetido`);
    ok(iso(r.start) && r.start === roundStart(r.matches), `jornada ${r.n}: start`);
    for (const m of r.matches) {
      ok(!matchIds.has(m.id), `partido repetido ${m.id}`); matchIds.add(m.id); pairs.add(`${m.h}-${m.a}`);
      ok(teamIds.has(m.h) && teamIds.has(m.a) && iso(m.date), `partido ${m.id}`);
      ok(['pre', 'in', 'post'].includes(m.state), `estado ${m.id}`);
      ok(m.state === 'pre' ? m.hs === null && m.as === null : int(m.hs) && int(m.as), `marcador ${m.id}`);
      if (calendar) ok(calendar[`${m.h}-${m.a}`] === r.n, `jornada equivocada ${m.id}`);
    }
  });
  ok(pairs.size === 380, 'faltan emparejamientos');
  ok(league.currentRound === currentRound(league.rounds), 'currentRound');

  // Equipos
  ok(league.teams.length === 20 && teamIds.size === 20, 'no hay 20 equipos');
  const calc = Object.fromEntries(standings(league.rounds, [...teamIds]).map((t) => [t.id, t]));
  league.teams.forEach((t) => {
    ok(TEAMS[t.id], `equipo desconocido ${t.id}`);
    for (const k of ['pts', 'pj', 'g', 'e', 'p', 'gf', 'gc', 'form']) ok(t[k] === calc[t.id][k], `${t.abbr}: ${k} ${t[k]} ≠ ${calc[t.id][k]}`);
    ok(/^#[0-9a-f]{6}$/.test(t.c1) && /^#[0-9a-f]{6}$/.test(t.c2) && t.c1 !== t.c2, `${t.abbr}: colores`);
    for (const k of ['abbr', 'name', 'short', 'venue']) ok(t[k], `${t.abbr}: falta ${k}`);
    if (files) ok(exists(t.crest), `${t.abbr}: escudo`);
  });
  const ranked = [...league.teams].sort((a, b) => a.rank - b.rank);
  ok(ranked.every((t, i) => t.rank === i + 1 && (i === 0 || t.pts <= ranked[i - 1].pts)), 'posiciones');

  // Jugadores
  const byId = new Map(league.players.map((p) => [p.id, p]));
  ok(byId.size === league.players.length, 'ids de jugador repetidos');
  const sums = {};
  for (const [n, R] of Object.entries(points)) {
    ok(int(+n) && n >= 1 && n <= 38, `jornada de puntos ${n}`);
    for (const [id, l] of Object.entries(R)) {
      const p = byId.get(id);
      if (!p) { err.push(`puntos de jugador desconocido ${id}`); continue; }
      for (const k of ['p', 'm', 'g', 'a', 'y', 'r', 'sv', 'gc', 'cs', 'og']) ok(int(l[k]), `${p.n} J${n}: ${k}`);
      ok(l.m > 0, `${p.n} J${n}: minutos`);
      if (l.m <= 90) ok(l.p === scoreLine(p.pos, l), `${p.n} J${n}: puntos ${l.p} ≠ ${scoreLine(p.pos, l)}`);
      const s = (sums[id] ??= { pj: 0, tot: 0, min: 0, g: 0, a: 0, y: 0, r: 0, sv: 0, gc: 0, cs: 0 });
      s.pj++; s.tot += l.p; s.min += l.m;
      for (const k of ['g', 'a', 'y', 'r', 'sv', 'gc', 'cs']) s[k] += l[k];
    }
  }
  for (const p of league.players) {
    const w = `${p.n} (${p.id})`;
    ok(/^\d+$/.test(p.id) && p.n && p.n === p.n.trim(), `${w}: id/nombre`);
    ok(teamIds.has(p.t), `${w}: equipo`);
    ok(MINIMUM[p.pos], `${w}: posición`);
    ok(p.num === null || (int(p.num) && p.num > 0 && p.num < 100), `${w}: dorsal ${p.num}`);
    ok(int(p.age) && p.age >= 15 && p.age <= 45, `${w}: edad ${p.age}`);
    ok(/^[A-Z]{3}$/.test(p.nat) && p.natName, `${w}: nacionalidad`);
    ok(int(p.ovr) && p.ovr >= 60 && p.ovr <= 92, `${w}: ovr ${p.ovr}`);
    ok(p.price >= 1e5 && p.price <= 3e8 && p.price % 1e3 === 0, `${w}: precio ${p.price}`);
    ok(p.att.length === 6 && p.att.every((x) => int(x) && x >= 1 && x <= 99), `${w}: atributos`);
    ok(['ok', 'lesion', 'duda', 'sancion', 'baja'].includes(p.status), `${w}: estado`);
    ok(typeof p.note === 'string' && (p.status === 'ok' || p.note), `${w}: nota`);
    ok(['tit', 'rot', 'sup'].includes(p.role), `${w}: rol`);
    ok(p.photo === null || p.photo === `assets/players/${p.id}.webp`, `${w}: ruta de foto`);
    if (files) {
      if (p.photo) ok(exists(p.photo), `${w}: falta la foto`);
      ok(exists(`assets/flags/${p.nat}.webp`), `${w}: falta la bandera ${p.nat}`);
    }
    const s = sums[p.id] || { pj: 0, tot: 0, min: 0, g: 0, a: 0, y: 0, r: 0, sv: 0, gc: 0, cs: 0 };
    ok(p.tot === s.tot, `${w}: total ${p.tot} ≠ ${s.tot}`);
    for (const k of ['pj', 'min', 'g', 'a', 'y', 'r', 'sv', 'gc', 'cs']) ok(p.st[k] === s[k], `${w}: st.${k}`);
    ok(int(p.st.tit) && p.st.tit <= p.st.pj + 1, `${w}: titularidades`);
    ok(p.avg === (s.pj ? Math.round((s.tot / s.pj) * 10) / 10 : 0), `${w}: media`);
    ok(Number.isFinite(p.form), `${w}: forma`);
  }
  for (const t of league.teams) {
    const sq = league.players.filter((p) => p.t === t.id && p.status !== 'baja');
    ok(sq.length <= LIMIT, `${t.abbr}: ${sq.length} jugadores`);
    for (const [pos, min] of Object.entries(MINIMUM)) {
      const n = sq.filter((p) => p.pos === pos).length;
      ok(n >= min, `${t.abbr}: solo ${n} ${pos}`);
    }
  }
  return err;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const league = readJSON(path.join(DATA, 'league.json'));
  const points = readJSON(path.join(DATA, 'points.json'));
  const errors = validate(league, points, { calendar: readJSON(path.join(DATA, 'calendar.json')) });
  if (errors.length) {
    console.error(`${errors.length} errores:\n - ${errors.slice(0, 60).join('\n - ')}`);
    process.exit(1);
  }
  const n = league.players.length, f = league.players.filter((p) => p.photo).length;
  console.log(`Datos válidos: ${league.teams.length} equipos, ${n} jugadores, ${f} fotos (${((f / n) * 100).toFixed(1)} %), ${Object.keys(points).length} jornadas con puntos`);
}
