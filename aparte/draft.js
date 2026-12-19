import { esc, int, rng, randomSeed, desc } from '../js/core/util.js';
import { state, save, earn, bump } from '../js/core/store.js';
import { D, P, POS_NAME } from '../js/core/data.js';
import { FORMATIONS, slots, slotPos, chemistry, rating } from '../js/core/lineup.js';
import { mount, pitch, card, modal, toast, teamCrest, coins, confirmBox, confetti } from '../js/core/ui.js';
import { pool } from './packs.js';
import { playMatch } from '../js/screens/partido.js';
import { C, realXI } from '../js/core/career.js';
import { winner } from '../js/core/sim.js';
import { sfx } from '../js/core/audio.js';

const ROUNDS = ['Octavos', 'Cuartos', 'Semifinal', 'Final'], PRIZE = [150, 400, 800, 1500, 3000];
export default function (el) {
  const d = () => state.draft;
  const start = (f) => { state.draft = { f, xi: Array(11).fill(null), seed: randomSeed(), phase: 'pick', offers: {}, cap: null, wins: 0, rivals: [], results: [] }; save('draft'); };
  /** Cinco opciones para un hueco, fijas aunque se recargue la página. */
  function offer(i) {
    const x = d(); if (x.offers[i]) return x.offers[i].map(P);
    const R = rng(`${x.seed}:${i}`), pos = slotPos(x.f)[i], taken = new Set([...x.xi, ...Object.entries(x.offers).filter(([k]) => x.xi[k] == null).flatMap(([, o]) => o)].filter(Boolean)), mates = x.xi.filter(Boolean).map(P);
    const all = pool().filter((p) => p.pos === pos && !taken.has(p.id)).sort(desc((p) => p.ovr)), out = [];
    const take = (l) => { const c = l.filter((p) => !out.includes(p)); if (c.length) out.push(R.pick(c)); };
    take(all.slice(0, R() < 0.3 ? 6 : 18)); take(all.slice(6, 40)); take(all.slice(0, 60).filter((p) => mates.some((m) => m.t === p.t))); take(all.slice(0, 60).filter((p) => mates.some((m) => m.nat === p.nat))); while (out.length < 5) take(all.slice(0, 60));
    x.offers[i] = R.shuffle(out).map((p) => p.id); save('draft'); return x.offers[i].map(P);
  }
  const prizes = `<ol class="cup-p">${PRIZE.map((c, i) => `<li><span>${i === 4 ? 'Campeón' : i === 0 ? 'Caer en octavos' : `${i} ${i > 1 ? 'victorias' : 'victoria'}`}</span>${coins(c)}</li>`).join('')}</ol>`;
  const pay = (w) => Math.round(PRIZE[w] * (state.daily.dr === new Date().toDateString() ? 0.4 : 1));
  const render = () => {
    const x = d();
    if (!x) { const stars = [...pool()].filter((p) => p.photo).sort(desc((p) => p.ovr)); return `<div class="head"><h1>Draft</h1><p>Cinco cartas por hueco y solo te quedas una. Arma el once y gana la copa: cuatro rivales de la liga, a partido único.</p></div><div class="team-g"><section class="panel"><h2>Elige tu formación</h2><div class="forms-g">${FORMATIONS.map((f) => `<button data-act="start" data-id="${f}"><span class="mini-p">${slots(f).map((s) => `<i style="left:${s.x}%;top:${s.y}%"></i>`).join('')}</span><b>${f}</b></button>`).join('')}</div></section><aside class="side"><section class="panel"><h2>Premios</h2>${prizes}<p class="note">Jugar es gratis. El primer draft del día paga completo; los demás, el 40 %. ${state.counters.draftWins ? `Has ganado ${state.counters.draftWins}.` : ''}</p></section><div class="fan">${[stars[4], stars[1], stars[7]].filter(Boolean).map((p) => card(p)).join('')}</div></aside></div>`; }
    const ps = x.xi.map((id) => (id ? P(id) : null)), ch = chemistry(ps), left = ps.filter((p) => !p).length;
    const field = pitch(x.f, (i, s) => (ps[i] ? `<button class="pk ${x.sw === i ? 'sel' : x.sw != null ? (ps[x.sw]?.pos === s.pos ? 'can' : 'no') : ''}" data-act="${x.phase === 'pick' ? 'pick' : 'none'}" data-id="${i}" aria-label="${esc(ps[i].n)}, ${ps[i].ovr}, química ${ch.each[i]} de 3">${card(ps[i], { size: 's', foot: chem(ch.each[i]) })}</button>` : `<button class="hole" data-act="pick" data-id="${i}" aria-label="Elegir ${s.pos}">+<br>${s.pos}</button>`));
    const side = `<section class="panel"><dl class="kpis k2"><div><dt>Media</dt><dd>${rating(ps)}</dd></div><div><dt>Química</dt><dd>${ch.total}<small>/33</small></dd></div></dl><p class="note">Sube la química juntando compañeros de equipo y de país.</p></section>`;
    if (x.phase === 'pick') return `<div class="head"><h1>Draft</h1><p>${left ? `Toca un hueco y elige entre cinco. Te ${left > 1 ? `faltan ${left}` : 'falta uno'}.` : 'Once completo. A por la copa.'}</p></div><div class="team-g"><div>${field}</div><aside class="side">${side}<section class="panel stack"><button class="btn big" data-act="cup"${left ? ' disabled' : ''}>Empezar la copa</button><button class="btn ghost" data-act="quit">Abandonar draft</button></section><section class="panel"><h2>Premios</h2>${prizes}</section></aside></div>`;
    const over = x.phase === 'over', champ = x.wins === 4;
    return `<div class="head"><h1>${over ? (champ ? 'Campeón' : 'Eliminado') : ROUNDS[x.wins]}</h1><p>${over ? (champ ? 'Cuatro de cuatro. La copa es tuya.' : `Te quedaste en ${ROUNDS[x.wins].toLowerCase()}.`) : `Te espera el ${esc(D.T[x.rivals[x.wins]].short)}.`}</p></div><div class="team-g"><div>${field}</div><aside class="side"><section class="panel"><h2>La copa</h2><ol class="cup">${x.rivals.map((t, i) => { const r = x.results[i]; return `<li class="${r ? (r.w ? 'won' : 'lost') : i === x.wins && !over ? 'now' : ''}"><span>${ROUNDS[i]}</span>${teamCrest(D.T[t])}<strong class="grow">${i <= x.wins || r ? esc(D.T[t].short) : 'Por decidir'}</strong><b class="num">${r ? r.s : ''}</b></li>`; }).join('')}</ol>${over ? `<button class="btn big gold" data-act="claim">Cobrar ${int(pay(x.wins))} monedas</button>` : `<button class="btn big" data-act="play">Jugar ${ROUNDS[x.wins].toLowerCase()}</button>`}</section>${side}</aside></div>`;
  };
  const chem = (n) => `<span class="chem" aria-hidden="true">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  function choose(i) {
    const x = d(), pos = slotPos(x.f)[i], o = offer(i);
    if (x.xi[i]) return;
    const gain = (p) => { const t = x.xi.map((id) => (id ? P(id) : null)); const b = chemistry(t).total; t[i] = p; return chemistry(t).total - b; };
    sfx('flip');
    modal(`<h2>Elige ${POS_NAME[pos].toLowerCase()}</h2><div class="choose">${o.map((p, k) => `<button class="pk flip" style="--d:${k * 70}ms" data-act="take" data-id="${p.id}"${k === 0 ? ' data-first' : ''} aria-label="${esc(p.n)}, ${p.ovr}, ${esc(p.team.short)}">${card(p, { size: 'm', att: true, foot: gain(p) ? `+${gain(p)} química` : '' })}</button>`).join('')}</div>`, { cls: 'wide draft-m', label: `Elegir ${pos}`, acts: { take: (q, _, m) => { x.xi[i] = q.id; save('draft'); sfx(P(q.id).ovr >= 85 ? 'crack' : 'ok'); m.close(); M.draw(); } } });
  }
  const M = mount(el, render, {
    start: (q) => { start(q.id); sfx('crack'); M.draw(); }, pick: (q) => { const i = +q.id; if (d().xi[i]) toast('En el draft no hay vuelta atrás.', 'no'); else choose(i); }, none: () => {},
    quit: async () => { if (await confirmBox('Abandonar el draft', 'Pierdes este once y empiezas de cero.', 'Abandonar', true)) { state.draft = null; save('draft'); M.draw(); } },
    cup: () => { const x = d(), R = rng(`${x.seed}:copa`), by = [...D.teams].sort((a, b) => a.pts - b.pts); x.rivals = [R.pick(by.slice(0, 6)), R.pick(by.slice(6, 12)), R.pick(by.slice(12, 17)), R.pick(by.slice(17))].map((t) => t.id); x.phase = 'cup'; bump('drafts'); save('draft'); sfx('whistle'); M.draw(); },
    play: async () => { const x = d(), i = x.wins, t = D.T[x.rivals[i]]; if (x.live?.i !== i) x.live = { i, log: [] }; const r = await playMatch({ live: x.live, home: { name: state.profile.name, team: D.T[C().club], xi: x.xi.map(P) }, away: { name: t.short, team: t, xi: realXI(t.id, [0, -1, -3, -5][i]) }, seed: `${x.seed}:${i}`, knockout: true, title: `${ROUNDS[i]} de la copa` }); if (!r) return; const w = winner(r) === 0; x.results[i] = { w, s: `${r.score[0]}-${r.score[1]}${r.pens ? ' (p)' : ''}` }; if (w) x.wins++; if (!w || x.wins === 4) x.phase = 'over'; if (x.wins === 4) bump('draftWins'); save('draft'); M.draw(); },
    claim: () => { const n = pay(d().wins); state.daily.dr = new Date().toDateString(); if (d().wins === 4) confetti(); state.draft = null; earn(n, 'draft'); toast(`${int(n)} monedas del draft.`, 'coin'); M.draw(); },
  });
  return M.off;
}
