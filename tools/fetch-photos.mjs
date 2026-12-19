#!/usr/bin/env node
// Descarga fotos (recortes con transparencia), escudos y banderas y los convierte a WebP.
//   node tools/fetch-photos.mjs            solo lo que falte o haya cambiado
//   node tools/fetch-photos.mjs --force    todo de nuevo
// Necesita `cwebp` en el PATH. El emparejamiento ESPN ↔ FutbolFantasy está en data/squads.json
// (lo mantiene tools/update-data.mjs; los casos especiales, en data/overrides.json → alias).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, DATA, get, pool, readJSON, writeAtomic } from './lib.mjs';
import { TEAMS, NATS } from './meta.mjs';

const FORCE = process.argv.includes('--force');
const SIZE = 320;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grada-'));
const CACHE = process.env.PHOTO_CACHE || tmp;
const out = (...p) => path.join(ROOT, 'assets', ...p);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

const has = (bin, arg) => { try { execFileSync(bin, [arg], { stdio: 'ignore' }); return true; } catch { return false; } };
const MAGICK = has('magick', '-version');                      // opcional: limpia el velo casi invisible del fondo

/**
 * Retoques por jugador (data/overrides.json → photo): crop [x, y, lado] sobre el original de 400 px.
 * patch [x0, y0, x1, y1] (en %) rellena de blanco agujeros del recorte en camisetas blancas.
 */
function retouch(src, dst, { crop, patch }) {
  const args = [src, '-background', 'none', '-alpha', 'set'];
  if (crop) args.push('-crop', `${crop[2]}x${crop[2]}+${crop[0]}+${crop[1]}`, '+repage', '-extent', `${crop[2]}x${crop[2]}`);
  if (patch) {
    const [x0, y0, x1, y1] = patch.map((v) => v * 4);
    args.push('(', '-size', '400x400', 'xc:none', '-fill', '#f1ece4', '-draw', `polygon ${x0 + 8},${y0} ${x1 - 8},${y0} ${x1},${y1} ${x0},${y1}`, ')',
      '-compose', 'DstOver', '-composite');
  }
  args.push('-channel', 'A', '-level', '5%,97%', '+channel', dst);
  execFileSync('magick', args);
}

/** Descarga un PNG, comprueba la firma y lo convierte. */
async function convert(url, file, { w, h, q, name, fix }) {
  const src = path.join(CACHE, `${name}.png`);
  if (!fs.existsSync(src)) {
    const buf = await get(url, { as: 'buffer', tries: 3 });
    if (!buf.subarray(0, 4).equals(PNG)) throw new Error('no es un PNG');
    fs.writeFileSync(src, buf);
  }
  const dst = path.join(tmp, `${name}.webp`);
  let input = src;
  if (fix && MAGICK) { input = path.join(tmp, `${name}-fix.png`); retouch(src, input, fix); }
  execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', '-m', '6', '-resize', String(w), String(h), input, '-o', dst]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(dst, file);
  for (const f of [dst, input, ...(CACHE === tmp ? [src] : [])]) if (f.startsWith(tmp)) fs.rmSync(f, { force: true });
}

async function main() {
  const league = readJSON(path.join(DATA, 'league.json'));
  const squads = new Map(readJSON(path.join(DATA, 'squads.json')).players.map((p) => [p.id, p]));
  const doneFile = path.join(DATA, 'cache', 'photos.json');     // id → versión descargada
  const done = readJSON(doneFile, {});
  const fixes = readJSON(path.join(DATA, 'overrides.json'), {}).photo || {};
  const missing = [];
  let fresh = 0;

  await pool(league.players.filter((p) => p.status !== 'baja'), 3, async (p) => {
    const ph = squads.get(p.id)?.ph;
    const file = out('players', `${p.id}.webp`);
    if (!ph) { if (!fs.existsSync(file)) missing.push(p.n); return; }
    if (!FORCE && done[p.id] === ph && fs.existsSync(file)) return;
    const [ver, ff] = ph.split('/');
    try {
      await convert(`https://media.futbolfantasy.com/thumb/400x400/${ver}/uploads/images/jugadores/ficha/${ff}.png`, file,
        { w: SIZE, h: SIZE, q: 82, name: `ff-${ff}-${ver}`, fix: fixes[p.id] || {} });
      done[p.id] = ph;
      fresh++;
    } catch (e) {
      if (!fs.existsSync(file)) missing.push(`${p.n} (${e.message})`);
    }
  }, 150);
  writeAtomic(doneFile, JSON.stringify(done));

  for (const t of Object.keys(TEAMS)) {
    const file = out('crests', `${t}.webp`);
    if (FORCE || !fs.existsSync(file)) await convert(`https://a.espncdn.com/i/teamlogos/soccer/500/${t}.png`, file, { w: 256, h: 256, q: 90, name: `crest-${t}` });
  }
  // Todas las banderas de la tabla: así un fichaje nuevo nunca se queda sin la suya.
  await pool(Object.values(NATS), 3, async ([code, , iso]) => {
    const file = out('flags', `${code}.webp`);
    if (FORCE || !fs.existsSync(file)) await convert(`https://flagcdn.com/w80/${iso}.png`, file, { w: 80, h: 0, q: 88, name: `flag-${iso}` });
  }, 50);

  console.log(`Fotos nuevas: ${fresh}. Sin foto (${missing.length}): ${missing.join(', ') || '—'}`);
}

main().catch((e) => { console.error(`ERROR: ${e.stack || e}`); process.exitCode = 1; })
  .finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
