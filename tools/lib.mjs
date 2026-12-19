// Utilidades compartidas por los scripts de tools/ (Node 22, sin dependencias).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.join(ROOT, 'data');
export const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1';
export const ESPN_STANDINGS = 'https://site.api.espn.com/apis/v2/sports/soccer/esp.1/standings';
export const FF = 'https://www.futbolfantasy.com/laliga/equipos';
const UA = 'Mozilla/5.0 (compatible; la-grada-data/1.0)';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET con reintentos y tiempo límite. `as`: json | text | buffer */
export async function get(url, { as = 'json', tries = 4, timeout = 30000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(timeout) });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} en ${url}`);
        err.status = res.status;
        throw err;
      }
      if (as === 'text') return await res.text();
      if (as === 'buffer') return Buffer.from(await res.arrayBuffer());
      return await res.json();
    } catch (e) {
      last = e;
      if (e.status && e.status >= 400 && e.status < 500 && e.status !== 429) break;
      if (i < tries - 1) await sleep(700 * 2 ** i);
    }
  }
  throw last;
}

/** Ejecuta `fn` sobre la lista con concurrencia limitada, conservando el orden. */
export async function pool(items, size, fn, gap = 0) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      if (gap) await sleep(gap);
    }
  }));
  return out;
}

export const readJSON = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { if (fallback !== undefined && e.code === 'ENOENT') return fallback; throw e; }
};

/** Reemplazo atómico de varios ficheros: primero todos los temporales, luego los rename. */
export function writeAll(entries) {
  const tmps = entries.map(([file]) => `${file}.tmp-${process.pid}`);
  try {
    entries.forEach(([file, text], i) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tmps[i], text);
    });
    entries.forEach(([file], i) => fs.renameSync(tmps[i], file));
  } finally {
    for (const t of tmps) fs.rmSync(t, { force: true });
  }
}
export const writeAtomic = (file, text) => writeAll([[file, text]]);

/** Minúsculas, sin acentos ni signos. */
export const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ı/g, 'i').replace(/ø/gi, 'o').replace(/đ/gi, 'd').replace(/ł/gi, 'l').replace(/ß/g, 'ss').replace(/æ/gi, 'ae')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const decode = (s = '') => s.replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const text = (h) => decode(h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const attrs = (tag, into = {}) => {
  for (const m of tag.matchAll(/([\w-]+)="([^"]*)"/g)) into[m[1]] = decode(m[2]);
  return into;
};
const POS = { Portero: 'POR', Defensa: 'DEF', Mediocampista: 'MED', Delantero: 'DEL' };

/** Plantilla actual de una página de equipo de FutbolFantasy. */
export function parseFFTeam(html) {
  const players = new Map();
  const open = [...html.matchAll(/<div\s+class="jugador_(\d+) (?:[^>"]|"[^"]*")*>/g)];
  open.forEach((w, i) => {
    const ff = w[1];
    if (players.has(ff)) return;
    const seg = html.slice(w.index, open[i + 1]?.index ?? w.index + 90000);
    const a = attrs(w[0]);
    const link = seg.match(/<a\s+class="camiseta(?:[^>"]|"[^"]*")*>/);
    if (link) attrs(link[0], a);
    const photo = seg.match(/thumb\/\d+x\d+\/(v\d+)\/uploads\/images\/jugadores\/ficha\/(\w+)\.png/);
    const num = (k) => { const v = Number(a[k]); return Number.isFinite(v) ? v : null; };
    players.set(ff, {
      ff,
      slug: seg.match(/href="https:\/\/www\.futbolfantasy\.com\/jugadores\/([^/"]+)/)?.[1] || '',
      short: decode(seg.match(/<span class="truncate-name[^"]*">([^<]*)</)?.[1] || '').trim(),
      name: decode(seg.match(/<img alt="([^"]*)"/)?.[1] || '').replace(/\s+/g, ' ').trim(),
      pos: POS[a['data-posicionLaLigaFantasy']] || POS[a['data-posicion']] || null,
      age: num('data-edad'),
      iso: a['data-nacionalidad'] || '',
      value: num('data-valor-laliga-fantasy'),
      value2: num('data-valor-biwenger'),
      rank: num('data-jerarquia'),
      height: num('data-altura'),
      prob: Number.parseInt(a['data-probabilidad'], 10) || 0,
      lesion: num('data-lesion'),
      sancion: num('data-sancionado'),
      photo: photo && photo[2] === ff ? `${photo[1]}/${photo[2]}` : null,
    });
  });
  return [...players.values()];
}

/** Lesiones y sanciones de la página de un equipo: slug → { lesion, hasta, sancion } */
export function parseFFReports(html) {
  const out = {};
  const marks = [...html.matchAll(/class="elemento (lesionado|sancionado)\b/g)];
  marks.forEach((m, i) => {
    const seg = html.slice(m.index, Math.min(marks[i + 1]?.index ?? Infinity, m.index + 9000));
    const slug = seg.match(/futbolfantasy\.com\/jugadores\/([a-z0-9-]+)/)?.[1];
    if (!slug) return;
    const pick = (re) => { const x = seg.match(re); return x ? text(x[1]).slice(0, 70) : ''; };
    const o = (out[slug] ??= {});
    if (m[1] === 'lesionado') {
      o.lesion = pick(/<span class="lesion">([\s\S]*?)<\/span>/);
      o.hasta = pick(/<span class="rounded-card__status[^"]*">([\s\S]*?)<\/span>/);
    } else o.sancion = pick(/<span class="sancion">([\s\S]*?)<\/span>/);
  });
  return out;
}

/** Estado para el contrato a partir de la ficha y el parte. */
export function ffStatus(p, rep = {}) {
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  if (p.sancion > 0) return ['sancion', cap(rep.sancion) || 'Sancionado'];
  if (p.lesion === 0 || p.lesion === 1) {
    const low = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
    const note = [cap(rep.lesion), low(rep.hasta)].filter(Boolean).join(' · ');
    return p.lesion === 0 ? ['lesion', note || 'Lesionado'] : ['duda', note || 'Duda'];
  }
  return ['ok', ''];
}
