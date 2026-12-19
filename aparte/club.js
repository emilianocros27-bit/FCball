import { esc, int, rng, desc, wait, reducedMotion } from '../js/core/util.js';
import { state, save, earn } from '../js/core/store.js';
import { D, P, POS, teamPlayers } from '../js/core/data.js';
import { FORMATIONS, slotPos, chemistry, rating, arrange } from '../js/core/lineup.js';
import { PACKS, TIERS, openPack, owned, duplicates, sellDuplicates, updateAlbum, tier } from './packs.js';
import { mount, pitch, card, modal, toast, teamCrest, coins, icon, confetti, confirmBox } from '../js/core/ui.js';
import { sheet } from '../js/core/players.js';
import { playMatch } from '../js/screens/partido.js';
import { C as career, realXI } from '../js/core/career.js';
import { winner } from '../js/core/sim.js';
import { sfx } from '../js/core/audio.js';

const NEED = (div) => (div > 7 ? 6 : div > 4 ? 8 : 10), WIN = (div) => 200 + (10 - div) * 45;
export default function (el, [arg]) {
  let tab = ['sobres', 'album', 'once'].includes(arg) ? arg : 'sobres', team = null;
  const C = state.club;
  if (!C.xi.some(Boolean)) auto();
  C.xi = C.xi.map((id, i) => (id && C.cards[id] && P(id).pos === slotPos(C.f)[i] ? id : null));
  function auto() { const { xi } = arrange(C.f, owned()); C.xi = xi.map((p) => p?.id || null); save('club'); }
  const tabs = () => `<div class="chips" role="group" aria-label="Vista">${[['sobres', 'Sobres'], ['once', 'Once y divisiones'], ['album', 'Álbum']].map(([k, t]) => `<button class="chip" data-act="tab" data-id="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div>`;
  const packArt = (k) => `<span class="pack p-${k.id}"><span class="pk-t">${esc(k.name.replace('Sobre de ', ''))}</span><span class="pk-n">${k.n}</span></span>`;
  const V = {
    sobres: () => { const dup = duplicates().reduce((t, p) => t + state.club.cards[p.id] - 1, 0), free = state.daily.freePack !== new Date().toDateString(); return `<div class="packs">${PACKS.map((k) => `<section class="panel pack-c">${packArt(k)}<div><h2>${k.name}</h2><p class="muted">${k.text}</p><p class="note">${TIERS.filter((t) => k.odds[t.id]).map((t) => `${t.name} ${k.odds[t.id]} %`).join(', ')}</p>${k.id === 'barrio' && free ? '<button class="btn gold" data-act="free">Abrir gratis (uno al día)</button>' : `<button class="btn" data-act="buy" data-id="${k.id}"${state.coins < k.price ? ' disabled' : ''}>Abrir por ${int(k.price)}</button>${state.coins < k.price ? `<p class="note">Te faltan ${int(k.price - state.coins)} monedas.</p>` : ''}`}</div></section>`).join('')}</div><section class="panel row between"><p>${dup ? `Tienes ${dup} ${dup > 1 ? 'cromos repetidos' : 'cromo repetido'}.` : 'No tienes cromos repetidos.'} Las monedas se ganan jugando; aquí no se paga con dinero de verdad.</p><button class="btn sec" data-act="sell"${dup ? '' : ' disabled'}>Vender repetidos</button></section>`; },
    album: () => {
      const a = updateAlbum();
      if (team) { const t = D.T[team], l = teamPlayers(team).filter((p) => p.status !== 'baja'), n = l.filter((p) => C.cards[p.id]).length; return `<section class="panel"><div class="row"><button class="btn ghost sm" data-act="team" data-id="">Todos los equipos</button><span class="big-crest">${teamCrest(t)}</span><div class="grow"><h2>${esc(t.name)}</h2><p class="muted">${n} de ${l.length} cromos</p></div></div><div class="cards wrap album">${l.map((p) => (C.cards[p.id] ? `<button class="pk" data-act="see" data-id="${p.id}" aria-label="${esc(p.n)}">${card(p, { size: 's', badge: C.cards[p.id] > 1 ? `<span class="c-badge">×${C.cards[p.id]}</span>` : '' })}</button>` : `<span class="hole miss" title="${esc(p.n)}"><span>${esc(p.n)}</span><small>${p.pos}</small></span>`)).join('')}</div></section>`; }
      return `<section class="panel"><div class="row between"><h2>${a.n} de ${a.total} cromos</h2><b class="num huge">${a.pct} %</b></div><span class="bar"><u style="width:${a.pct}%"></u></span><div class="teams">${D.teams.map((t) => { const l = teamPlayers(t.id).filter((p) => p.status !== 'baja'), n = l.filter((p) => C.cards[p.id]).length; return `<button data-act="team" data-id="${t.id}" class="${n === l.length ? 'full' : ''}">${teamCrest(t)}<strong>${esc(t.short)}</strong><small>${n} de ${l.length}</small><span class="bar"><u style="width:${(n / l.length) * 100}%"></u></span></button>`; }).join('')}</div></section>`;
    },
    once: () => {
      const ps = C.xi.map((id) => (id ? P(id) : null)), ch = chemistry(ps), full = ps.every(Boolean), need = NEED(C.div);
      return `<div class="team-g"><div><div class="chips forms" role="group" aria-label="Formación">${FORMATIONS.map((f) => `<button class="chip" data-act="form" data-id="${f}" aria-pressed="${C.f === f}">${f}</button>`).join('')}</div>${pitch(C.f, (i, s) => (ps[i] ? `<button class="pk" data-act="slot" data-id="${i}" aria-label="${esc(ps[i].n)}, química ${ch.each[i]} de 3">${card(ps[i], { size: 's', foot: `<span class="chem">${[0, 1, 2].map((k) => `<i class="${k < ch.each[i] ? 'on' : ''}"></i>`).join('')}</span>` })}</button>` : `<button class="hole" data-act="slot" data-id="${i}" aria-label="Poner ${s.pos}">+<br>${s.pos}</button>`))}</div>
      <aside class="side"><section class="panel"><h2>División ${C.div}</h2><span class="pips" aria-label="${C.pts} de ${need} puntos para ascender">${Array.from({ length: need }, (_, i) => `<i class="${i < C.pts ? 'on' : ''}"></i>`).join('')}</span><p class="note">${C.div > 1 ? `${need} puntos en 5 partidos para ascender. Llevas ${C.pts} en ${C.played}.` : 'Estás en lo más alto. Cada victoria da el premio máximo.'}</p><button class="btn big" data-act="play"${full ? '' : ' disabled'}>${full ? 'Jugar partido' : 'Completa el once'}</button><p class="note">Ganar da ${int(WIN(C.div))} monedas; empatar, ${int(WIN(C.div) / 2)}.</p><p class="note">Balance: ${C.rec[0]} ganados, ${C.rec[1]} empatados, ${C.rec[2]} perdidos.</p></section><section class="panel"><dl class="kpis k2"><div><dt>Media</dt><dd>${rating(ps)}</dd></div><div><dt>Química</dt><dd>${ch.total}<small>/33</small></dd></div></dl><p class="note">Compañeros de equipo y de país suman química.</p><button class="btn sec" data-act="auto">Poner el mejor once</button></section></aside></div>`;
    },
  };
  const render = () => `<div class="head"><h1>Cromos</h1>${tabs()}</div>${V[tab]()}`;
  function slot(i) {
    const pos = slotPos(C.f)[i], l = owned().filter((p) => p.pos === pos && p.id !== C.xi[i]);
    modal(`<h2>${C.xi[i] ? `Cambiar a ${esc(P(C.xi[i]).n)}` : `Elige ${pos}`}</h2>${l.length ? `<div class="cards wrap">${l.map((p) => { const t = C.xi.map((id) => (id === p.id ? null : id ? P(id) : null)); t[i] = p; return `<button class="pk" data-act="put" data-id="${p.id}" aria-label="${esc(p.n)}, ${p.ovr}">${card(p, { size: 's', foot: C.xi.includes(p.id) ? 'En el once' : `Química ${chemistry(t).total}` })}</button>`; }).join('')}</div>` : '<div class="empty"><p>No tienes más cromos de esa posición. Abre sobres para conseguirlos.</p></div>'}`, { cls: 'wide', label: 'Elegir cromo', acts: { put: (d, _, m) => { const j = C.xi.indexOf(d.id); if (j >= 0) C.xi[j] = C.xi[i]; C.xi[i] = d.id; save('club'); sfx('ok'); m.close(); M.draw(); } } });
  }
  async function reveal(pack, cards) {
    sfx('flip'); const best = cards.at(-1), big = tier(best.p).id === 'crack';
    const list = () => `<h2>${big ? `${esc(best.p.n)} es tuyo` : 'Esto es lo que hay'}</h2><div class="choose">${cards.map((c, i) => `<button class="pk flip" style="--d:${i * 130}ms" data-act="see" data-id="${c.p.id}" aria-label="${esc(c.p.n)}${c.isNew ? ', nuevo' : ', repetido'}">${card(c.p, { size: 'm', badge: c.isNew ? '<span class="c-badge hot">Nuevo</span>' : '', foot: c.isNew ? '' : 'Repetido' })}</button>`).join('')}</div><div class="row end"><button class="btn" data-act="close">Guardar en el álbum</button></div>`;
    const m = modal(`<div class="opening ${big ? 'is-crack' : ''}"><button class="rip" data-act="rip" data-first aria-label="Romper el sobre">${packArt(pack)}</button><p>Toca el sobre para abrirlo</p></div>`, { cls: 'wide opens', label: pack.name, acts: {
      rip: async (_, b) => { b.disabled = true; b.classList.add('torn'); sfx('flip'); if (!reducedMotion()) await wait(520); if (!m.el.open) return; if (big) { m.set(`<div class="walk" style="--c1:${best.p.team.c1};--c2:${best.p.team.c2}"><span class="w1">${best.p.nat ? `<img src="assets/flags/${best.p.nat}.webp" alt="">` : ''}</span><span class="w2">${best.p.pos}</span><span class="w3">${teamCrest(best.p.team)}</span><span class="w4">${card(best.p, { size: 'l', att: true })}</span></div>`); sfx('crack'); await wait(reducedMotion() ? 900 : 3600); if (!m.el.open) return; confetti(); } m.set(list()); sfx('ok'); m.el.querySelector('[data-act=close]')?.focus(); },
      see: (d) => sheet(d.id),
    }, onClose: () => M.draw() });
  }
  const M = mount(el, render, {
    tab: (d) => { tab = d.id; team = null; sfx('move'); M.draw(); }, team: (d) => { team = d.id || null; sfx('move'); M.draw(); }, see: (d) => sheet(d.id),
    buy: (d) => { const k = PACKS.find((x) => x.id === d.id), c = openPack(d.id); if (!c) return toast('No tienes monedas suficientes.', 'no'); reveal(k, c); },
    free: () => { const t = new Date().toDateString(); if (state.daily.freePack === t) return; state.daily.freePack = t; reveal(PACKS[0], openPack('barrio', true)); },
    sell: async () => { const n = duplicates().reduce((t, p) => t + (C.cards[p.id] - 1) * tier(p).sell, 0); if (!(await confirmBox('Vender repetidos', `Ganas ${int(n)} monedas y te quedas un cromo de cada jugador.`, 'Vender'))) return; const r = sellDuplicates(); toast(`${int(r.total)} monedas por ${r.n} cromos.`, 'coin'); M.draw(); },
    form: (d) => { const have = C.xi.filter(Boolean).map(P); C.f = d.id; const { xi } = arrange(d.id, have); const used = new Set(xi.filter(Boolean).map((p) => p.id)); const rest = owned().filter((p) => !used.has(p.id)); C.xi = xi.map((p, i) => { if (p) return p.id; const k = rest.findIndex((x) => x.pos === slotPos(d.id)[i]); return k < 0 ? null : rest.splice(k, 1)[0].id; }); save('club'); sfx('ok'); M.draw(); },
    auto: () => { auto(); toast('Mejor once colocado.'); M.draw(); }, slot: (d) => slot(+d.id),
    play: async () => {
      const R = rng(`${state.seed}:${C.rec.join('-')}:${C.div}`), order = [...D.teams].sort((a, b) => rating(realXI(a.id)) - rating(realXI(b.id))), t = order[Math.min(19, Math.max(0, Math.round((10 - C.div) * 1.9 + R() * 4 - 1)))], cut = Math.max(0, Math.round((C.div - 3) * 0.9));
      const r = await playMatch({ home: { name: state.profile.name, team: D.T[career().club], xi: C.xi.map(P) }, away: { name: t.short, team: t, xi: realXI(t.id, cut) }, seed: `${state.seed}:${C.rec.join('-')}:${Date.now()}`, title: `División ${C.div}` });
      if (!r) return; const day = new Date().toDateString(), t5 = (state.daily.cl = state.daily.cl?.d === day ? state.daily.cl : { d: day, n: 0 }), k = t5.n++ < 5 ? 1 : 0.25; const w = winner(r), prize = k * (w === 0 ? WIN(C.div) : w < 0 ? WIN(C.div) / 2 : 50); C.rec[w === 0 ? 0 : w < 0 ? 1 : 2]++; C.played++; C.pts += w === 0 ? 3 : w < 0 ? 1 : 0;
      let msg = `${int(prize)} monedas.`; if (C.pts >= NEED(C.div) && C.div > 1) { C.div--; C.pts = 0; C.played = 0; msg = `Asciendes a la División ${C.div}. ${msg}`; confetti(); } else if (C.played >= 5) { msg = `Fin de la tanda de 5 partidos: sigues en la División ${C.div}. ${msg}`; C.pts = 0; C.played = 0; }
      earn(prize, 'club'); toast(msg, 'coin'); M.draw();
    },
  });
  return M.off;
}
