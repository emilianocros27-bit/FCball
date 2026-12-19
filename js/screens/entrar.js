// Entrada a la temporada común: mira quién está ya dentro, deja elegir un club libre y lo publica.
import { $ } from '../core/util.js';
import { state, save } from '../core/store.js';
import { D } from '../core/data.js';
import { startCareer, seedOf } from '../core/career.js';
import { watch, publish, leaveLeague, myId, netStatus } from '../core/net.js';
import { toast } from '../core/ui.js';
import { chooseClub } from './elegir.js';

/** Espera a saber quién ha cogido cada club; como mucho unos segundos. */
const peek = (code, ms = 7000) => new Promise((res) => {
  let off = null, last = null, done = false;
  const end = () => { if (done) return; done = true; clearTimeout(t); off?.(); res(last); }, t = setTimeout(end, ms);
  watch(code, (v) => { last = v; if (v.ready) setTimeout(end, 900); }).then((u) => { off = u; if (done) u(); }).catch(end);
});
export async function enter(lost = '') {
  const cfg = D.cfg, code = cfg.codigo;
  if (!state.active) $('#view').innerHTML = '<div class="boot"><p>Mirando qué clubes quedan libres…</p></div>';
  const v = await peek(code), taken = Object.fromEntries((v?.list || []).filter((m) => m.club && m.pk !== myId()).map((m) => [m.club, m.name]));
  if (!netStatus().open) toast('Sin conexión con la temporada: puede que alguien tenga ya el club que elijas.', 'no');
  const r = await chooseClub({ lock: true, taken, title: lost || '¿A quién vas a entrenar?' });
  startCareer({ club: r.club, code, seed: seedOf(code), start: cfg.start, step: cfg.step });
  if (!state.leagues.some((l) => l.code === code)) state.leagues.push({ code, born: Date.now() });
  save('leagues'); publish(code).catch(() => 0);
}
/** Deja libre mi club y elige otro. */
export async function leave() { const code = D.cfg.codigo; await Promise.race([leaveLeague(code), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}); delete state.careers[code]; state.active = null; save('career'); }
