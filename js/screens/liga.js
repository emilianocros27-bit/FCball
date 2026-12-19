// Ligas con amigos: la misma temporada, cada persona con un club distinto.
import { esc, untilText } from '../core/util.js';
import { state, save } from '../core/store.js';
import { D } from '../core/data.js';
import { C, startCareer, seedOf, isShared, roster, table, humanOf, matchNow, openRound } from '../core/career.js';
import { mount, teamCrest, toast, confirmBox, modal, icon, formChips } from '../core/ui.js';
import { createLeague, joinLeague, leaveLeague, watch, publish, follow, normCode, validCode, showCode, inviteLink, netStatus, onStatus } from '../core/net.js';
import { chooseClub, firstTime } from './elegir.js';
import { squadModal } from './jornada.js';
import { sfx } from '../core/audio.js';

export async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); } catch { modal(`<h2>Copia este texto</h2><label class="f">Enlace<input type="text" readonly value="${esc(text)}"></label>`, { cls: 'small', label: 'Copiar' }).el.querySelector('input').select(); }
}
/** Cambia la temporada activa: 'solo' o el código de una liga. */
export function activate(key) { state.active = key; save('career'); follow(C()?.code || null, () => dispatchEvent(new Event('liga'))); dispatchEvent(new Event('liga')); }
const send = async (code) => { const ok = await publish(code).catch(() => 0), l = state.leagues.find((x) => x.code === code); if (l) l.dirty = !ok; save('leagues'); return ok; };
/** Mira quién hay en una liga sin entrar. Espera a la red unos segundos como mucho. */
const peek = (code, ms = 8000) => new Promise((res) => {
  let off = null, last = null, done = false;
  const end = () => { if (done) return; done = true; clearTimeout(t); setTimeout(() => off?.(), 0); res(last); }, t = setTimeout(end, ms);
  watch(code, (v) => { last = v; if (v.ready && v.start) setTimeout(end, 900); }).then((u) => { off = u; if (done) u(); }).catch(end);
});
const takenBy = (v) => Object.fromEntries((v?.list || []).filter((m) => m.club).map((m) => [m.club, m.name]));
async function claim(code, start, step, v) {
  const r = await chooseClub({ taken: takenBy(v), title: v?.name ? `Elige club en ${v.name}` : 'Elige tu club para la liga' });
  if (!r) return false;
  startCareer({ club: r.club, code, seed: seedOf(code), start, step });
  activate(code);
  return true;
}
export async function joinFlow(raw, start = 0, step = 0) {
  const code = normCode(raw);
  if (!validCode(code)) { toast('Ese código no es válido. Tiene 10 letras y números.', 'no'); return false; }
  if (state.careers[code]) { activate(code); return true; }
  const w = modal('<div class="empty"><p>Buscando la liga…</p></div>', { cls: 'small', label: 'Buscando la liga', lock: true });
  const v = await peek(code); w.close();
  start = v?.start || start; step = v?.step || step;
  if (![3, 6, 12, 24].includes(step / 36e5)) step = 0;
  if (!(start > 1.6e12 && start < Date.now() + 864e5)) start = 0;
  if (!start || !step) { toast(netStatus().open ? 'No hay ninguna liga con ese código.' : 'Sin conexión con las ligas. Inténtalo en un momento.', 'no'); return false; }
  if (v && v.list.length >= 17) { toast('Esa liga está llena: ya tiene los 17 clubes ocupados.', 'no'); return false; }
  if (!(await claim(code, start, step, v))) return false;
  const l = joinLeague(code); if (v?.name) l.name = v.name;
  const ok = await send(code);
  toast(ok ? 'Ya estás en la liga.' : 'Sin conexión. Entrarás en cuanto vuelva.', ok ? 'ok' : 'no');
  return true;
}
async function createFlow(name) {
  const r = await chooseClub({ pace: true, title: 'Elige tu club para la liga', cta: 'Crear la liga con el' });
  if (!r) return;
  const l = createLeague(name);
  startCareer({ club: r.club, code: l.code, seed: seedOf(l.code), start: Date.now(), step: r.step }); activate(l.code);
  const ok = await send(l.code);
  toast(ok ? 'Liga creada. Pasa el enlace a tus amigos.' : 'Liga creada. Se publicará cuando haya conexión.', ok ? 'ok' : 'no');
}
export default function (el, [arg, s, h]) {
  let dead = false;
  const form = () => `<div class="two"><section class="panel"><h2>Crear una liga</h2><p class="muted">Tú pones el nombre y cada cuánto hay jornada. Luego pasas el enlace.</p><form data-submit="create" class="stack" style="margin-top:14px"><label class="f">Nombre de la liga<input type="text" name="n" maxlength="24" required placeholder="Los del recreo" autocomplete="off"></label><button class="btn">Crear liga</button></form></section>
    <section class="panel"><h2>Entrar con código</h2><p class="muted">Te lo pasa quien la creó.</p><form data-submit="join" class="stack" style="margin-top:14px"><label class="f">Código<input type="text" name="c" maxlength="14" required placeholder="ABCDE-FGHJK" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn sec">Entrar</button></form></section></div>`;
  const seasons = () => `<section class="panel"><h2>Tus temporadas</h2><ul class="prizes" style="margin-top:12px">${Object.values(state.careers).map((c) => { const l = state.leagues.find((x) => x.code === c.code), on = state.active === c.key; return `<li>${teamCrest(D.T[c.club])}<span class="grow"><strong>${esc(c.code ? l?.name || showCode(c.code) : 'En solitario')}</strong><small>${esc(D.T[c.club].short)}, jornada ${Math.max(1, openRound(c))}</small></span>${on ? '<b>Estás aquí</b>' : `<button class="btn sm sec" data-act="go" data-id="${c.key}">Cambiar a esta</button>`}</li>`; }).join('')}</ul></section>`;
  const render = () => {
    const c = C(), many = Object.keys(state.careers).length > 1;
    if (!isShared(c)) return `<div class="head"><h1>Amigos</h1><p>Todos en la misma liga, cada uno con su club. Los partidos de los demás clubes salen igual para todos. Sin cuentas ni registros.</p></div>${form()}${many ? seasons() : ''}`;
    const tb = table(c), l = state.leagues.find((x) => x.code === c.code), net = netStatus(), o = openRound(c), list = tb.map((r, i) => ({ r, i, me: r.t.id === c.club, h: humanOf(r.t.id, c) })).filter((x) => x.me || x.h), mine = roster.list.find((x) => x.pk === roster.me), clash = roster.ready && mine && roster.list.find((x) => x.club === c.club && x.pk !== roster.me && x.cat < mine.cat);
    const duels = D.rounds.filter((r) => r.n >= o - 3).flatMap((r) => r.matches.filter((m) => list.some((x) => x.r.t.id === m.h) && list.some((x) => x.r.t.id === m.a)).map((m) => ({ n: r.n, m, x: matchNow(r.n, m, c) }))).slice(0, 6);
    const nm = (t) => (t === c.club ? state.profile.name : humanOf(t, c)?.name || '');
    return `<div class="head"><h1>${esc(l?.name || roster.name || 'Liga de amigos')}</h1><button class="btn sec" data-act="more">Otra liga</button></div>
    ${clash ? `<p class="warn">${esc(clash.name)} cogió antes el ${esc(D.T[c.club].short)}. Elige otro club para poder seguir. <button class="btn sm" data-act="reclub">Elegir otro club</button></p>` : ''}
    <div class="team-g lg"><div class="stack"><section class="panel"><h2>Quién va mejor</h2><ol class="rank">${list.map((x) => `<li class="${x.me ? 'yo' : ''}"><button data-act="squad" data-id="${x.r.t.id}"><b class="num pos">${x.i + 1}</b>${teamCrest(x.r.t)}<span class="grow"><strong>${esc(x.me ? state.profile.name : x.h.name)}</strong><small>${esc(x.r.t.short)}, ${x.r.pj} jugados</small></span><span class="hide-s">${formChips(x.r.form)}</span><b class="num huge">${x.r.pts}</b></button></li>`).join('')}</ol>${list.length < 2 ? `<p class="empty">${roster.ready ? 'De momento estás solo. Pasa el enlace y que cada uno elija club.' : 'Buscando a los participantes…'}</p>` : ''}</section>
      ${duels.length ? `<section class="panel"><h2>Duelos entre vosotros</h2><ul class="prizes" style="margin-top:12px">${duels.map(({ n, m, x }) => `<li>${teamCrest(D.T[m.h])}<span class="grow" style="text-align:center"><strong>${esc(nm(m.h))} contra ${esc(nm(m.a))}</strong><small>Jornada ${n}${x.state === 'pre' ? `, en ${untilText(x.ko - Date.now())}` : ''}</small></span><b class="num">${x.state === 'post' ? `${x.hs} - ${x.as}` : x.state === 'wait' ? 'Por jugar' : ''}</b>${teamCrest(D.T[m.a])}</li>`).join('')}</ul><p class="note">Vale el resultado de quien lo juega primero; si coincidís, el del club de casa.</p></section>` : ''}${many ? seasons() : ''}</div>
    <aside class="side"><section class="panel"><h2>Invitar</h2><p class="code num">${showCode(c.code)}</p><button class="btn" data-act="copy">${icon('link')}Copiar enlace</button>${navigator.share ? '<button class="btn sec" data-act="share">Compartir</button>' : ''}<p class="note">Solo quien tenga este código puede ver la liga. Hay jornada cada ${c.step / 36e5} horas.</p></section>
      <section class="panel"><h2>Conexión</h2><p><span class="led ${net.open ? 'on' : ''}"></span>${net.open ? 'En línea' : 'Sin conexión: ves la última copia guardada'}${l?.dirty && net.open ? '. Enviando tus partidos…' : ''}</p><div class="row"><button class="btn sm ghost" data-act="sync">Enviar mis partidos</button><button class="btn sm ghost" data-act="leave">Salir de la liga</button></div></section></aside></div>`;
  };
  const acts = {
    create: async (fd) => { const n = String(fd.get('n')).trim(); if (n) { await createFlow(n); if (!dead) M.draw(); } },
    join: async (fd) => { await joinFlow(fd.get('c')); if (!dead) M.draw(); },
    go: (d) => { sfx('ok'); activate(d.id); M.draw(); }, squad: (d) => squadModal(d.id),
    copy: () => copy(inviteLink(C().code), 'Enlace copiado. Pégalo en vuestro grupo.'),
    share: () => navigator.share({ title: 'La Grada', text: `Entra en mi liga. Código: ${showCode(C().code)}`, url: inviteLink(C().code) }).catch(() => {}),
    sync: async () => { const ok = await send(C().code); toast(ok ? 'Partidos enviados.' : 'No hay conexión con la liga. Inténtalo más tarde.', ok ? 'ok' : 'no'); if (!dead) M.draw(); },
    reclub: async () => { const c = C(); if (await claim(c.code, c.start, c.step, { list: roster.list.filter((x) => x.pk !== roster.me), name: roster.name })) { await send(c.code); if (!dead) M.draw(); } },
    leave: async () => { const c = C(); if (!(await confirmBox('Salir de la liga', `Pierdes tu temporada con el ${D.T[c.club].short} en esta liga y el club queda libre.`, 'Salir', true))) return; const p = leaveLeague(c.code); delete state.careers[c.code]; const next = Object.keys(state.careers)[0] || null; if (next) activate(next); else { state.active = null; follow(null); await firstTime(); } p.catch(() => {}); toast('Has salido de la liga.'); if (!dead) M.draw(); },
    more: () => { const w = modal(form(), { label: 'Otra liga', acts: { submit: (fd, f) => { w.close(); acts[f.dataset.submit](fd); } } }); },
  };
  const M = mount(el, render, acts);
  const re = () => { if (dead || document.querySelector('dialog[open]') || [...el.querySelectorAll('input')].some((i) => i.value || i === document.activeElement)) return; M.draw(); }, st = onStatus(re), iv = setInterval(re, 20000);
  addEventListener('liga', re);
  if (arg && validCode(normCode(arg)) && normCode(arg) !== C().code) { history.replaceState(null, '', '#liga'); joinFlow(arg, +s * 1000 || 0, (+h || 0) * 36e5).then(() => { if (!dead) M.draw(); }); }
  return () => { dead = true; st(); clearInterval(iv); removeEventListener('liga', re); M.off(); };
}
