// Datos reales de la liga: equipos, plantillas y calendario. Los resultados los inventa el juego.
import { fold } from './util.js';

export const D = { teams: [], players: [], rounds: [], T: {}, P: {}, R: {}, news: [], cfg: {}, season: '', updated: '' };
export const POS = ['POR', 'DEF', 'MED', 'DEL'];
export const POS_NAME = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };
export const POS_PLURAL = { POR: 'Porteros', DEF: 'Defensas', MED: 'Centrocampistas', DEL: 'Delanteros' };
export const ATT = ['RIT', 'TIR', 'PAS', 'REG', 'DEF', 'FIS'];
export const ATT_GK = ['EST', 'PAR', 'SAQ', 'REF', 'VEL', 'POS'];
export const ATT_NAME = { RIT: 'Ritmo', TIR: 'Tiro', PAS: 'Pase', REG: 'Regate', DEF: 'Defensa', FIS: 'Físico', EST: 'Estirada', PAR: 'Paradas', SAQ: 'Saque', REF: 'Reflejos', VEL: 'Velocidad', POS: 'Colocación' };
export const STATUS = { ok: 'Disponible', lesion: 'Lesionado', sancion: 'Sancionado', cansado: 'Agotado' };

export async function loadData() {
  const grab = async (f) => {
    const r = await fetch(f, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`No se pudo leer ${f} (${r.status})`);
    return r.json();
  };
  const [lg, news, cfg] = await Promise.all([grab('data/league.json'), grab('data/gaceta.json').catch(() => []), grab('data/temporada.json')]);
  Object.assign(D, { season: lg.season, updated: lg.updated, teams: lg.teams, players: lg.players, rounds: lg.rounds, news, cfg: { ...cfg, start: Date.parse(cfg.inicio), step: cfg.horasEntreJornadas * 36e5 } });
  D.T = Object.fromEntries(D.teams.map((t) => [t.id, t]));
  D.P = Object.fromEntries(D.players.map((p) => [p.id, p]));
  D.R = {};
  for (const p of D.players) { p.team = D.T[p.t]; p.status = p.status === 'baja' ? 'baja' : 'ok'; p.note = ''; p.key = fold(`${p.n} ${p.team.name} ${p.team.short}`); }
  for (const r of D.rounds) {
    D.R[r.n] = r;
  }
  return D;
}

export const player = (id) => D.P[id];
export const ghost = (id) => ({ id, n: 'Ya no juega en la liga', t: null, pos: 'MED', ovr: 60, price: 0, att: [50, 50, 50, 50, 50, 50], st: {}, gone: true, team: { abbr: '—', short: 'Fuera', c1: '#7d8b91', c2: '#5b676c', crest: '' }, tot: 0, avg: 0, form: 0, status: 'ok' });
export const P = (id) => D.P[id] || ghost(id);

export const teamPlayers = (tid) => D.players.filter((p) => p.t === tid && p.status !== 'baja').sort((a, b) => POS.indexOf(a.pos) - POS.indexOf(b.pos) || b.ovr - a.ovr);
