// Elegir nombre y club real. Se usa al entrar en la temporada y al cambiar de equipo.
import { esc, money, desc, sum, low } from '../core/util.js';
import { state, save } from '../core/store.js';
import { D, teamPlayers } from '../core/data.js';
import { baseBudget, objective, powerRank, realXI } from '../core/career.js';
import { modal, teamCrest, card, toast, confetti } from '../core/ui.js';
import { value, payroll } from '../core/finanzas.js';
import { sfx } from '../core/audio.js';

/** Clubes que nadie puede entrenar: serían demasiado fáciles. Siguen en la liga como rivales. */
const VETO = ['RMA', 'BAR', 'ATM'];
const stars = (id) => 5 - Math.floor((powerRank(id) - 1) / 4);
/** Resuelve con {club} o null. taken: {clubId: nombre}. */
export function chooseClub({ lock = false, taken = {}, title = 'Elige tu club', cta = 'Fichar por el' } = {}) {
  taken = { ...taken, ...Object.fromEntries(D.teams.filter((t) => VETO.includes(t.abbr)).map((t) => [t.id, 'Vetado'])) };
  const veto = (t) => VETO.includes(t.abbr);
  return new Promise((res) => {
    let sel = null, out = null, name = state.profile?.name || '';
    const ask = !state.profile, list = [...D.teams].sort((a, b) => veto(a) - veto(b) || powerRank(a.id) - powerRank(b.id));
    const det = () => { if (!sel) return '<div class="empty"><p>Toca un escudo para ver su plantilla, su dinero y lo que te piden.</p></div>'; const t = D.T[sel], xi = realXI(sel), top = [...xi].sort(desc((p) => p.ovr)).slice(0, 3); return `<div class="row"><span class="big-crest">${teamCrest(t)}</span><div class="grow"><h3>${esc(t.name)}</h3><p class="muted">${esc(t.venue || '')}</p></div></div><div class="trio">${[top[1], top[0], top[2]].map((p) => card(p, { size: 's' })).join('')}</div><dl class="kpis k2"><div><dt>Media del once</dt><dd>${Math.round(sum(xi, (p) => p.ovr) / 11)}</dd></div><div><dt>Para fichar</dt><dd>${money(baseBudget(sel))}</dd></div><div><dt>Valor de la plantilla</dt><dd>${money(value(teamPlayers(sel)))}</dd></div><div><dt>Sueldos al año</dt><dd>${money(payroll(teamPlayers(sel)))}</dd></div></dl><p><b>Te piden:</b> ${low(objective(sel).text)}.</p>`; };
    const html = () => `<form class="onb pickc"><h2>${esc(title)}</h2>${ask ? `<label class="f">Tu nombre de entrenador. Lo verá cualquiera: mejor un mote<input id="on" type="text" name="n" maxlength="18" required data-in="name" value="${esc(name)}" placeholder="Míster" autocomplete="off"></label>` : ''}<div class="pick-g"><div class="clubs">${list.map((t) => `<button type="button" data-act="c" data-id="${t.id}" aria-pressed="${sel === t.id}"${taken[t.id] ? ' disabled' : ''} aria-label="${esc(t.name)}, ${stars(t.id)} de 5 estrellas${veto(t) ? ', vetado' : taken[t.id] ? `, lo lleva ${esc(taken[t.id])}` : ''}">${teamCrest(t)}<strong>${esc(t.short)}</strong><small>${taken[t.id] ? esc(taken[t.id]) : `<span class="strs" aria-hidden="true">${'★'.repeat(stars(t.id))}<i>${'★'.repeat(5 - stars(t.id))}</i></span>`}</small></button>`).join('')}</div><div class="pick-d">${det()}</div></div>
      <div class="row end stick"><button class="btn big"${sel ? '' : ' disabled'}>${sel ? `${cta} ${esc(D.T[sel].short)}` : 'Elige un club'}</button></div></form>`;
    const m = modal(html(), { cls: 'wide', label: title, lock, onClose: () => res(out), acts: {
      name: (_, b) => { name = b.value; }, c: (d) => { sel = d.id; sfx('ok'); m.set(html()); if (innerWidth < 900) m.el.querySelector('.pick-d')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
      submit: () => { name = name.trim(); if (ask && !name) { toast('Escribe tu nombre de entrenador.', 'no'); m.el.querySelector('#on')?.focus(); return; } if (!sel || taken[sel]) return toast('Elige un club.', 'no'); if (ask) { state.profile = { name: name.slice(0, 18) }; save('profile'); } out = { club: sel }; sfx('crack'); m.close(); confetti([D.T[sel].c1, D.T[sel].c2, '#fff']); },
    } });
  });
}

