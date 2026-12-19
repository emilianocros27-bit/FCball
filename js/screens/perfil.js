import { esc, low, wait } from '../core/util.js';
import { state, save, exportSave, importSave, resetSave } from '../core/store.js';
import { D } from '../core/data.js';
import { C, startCareer, isShared, objective } from '../core/career.js';
import { mount, teamCrest, toast, confirmBox } from '../core/ui.js';
import { leaveLeague } from '../core/net.js';
import { chooseClub } from './elegir.js';
import { sfx } from '../core/audio.js';

export default function (el) {
  const render = () => { const c = C(), t = D.T[c.club], k = state.counters; return `<div class="head"><h1>Perfil y ajustes</h1></div><div class="two"><div class="stack"><section class="panel"><div class="row"><span class="big-crest">${teamCrest(t)}</span><div class="grow"><h2>${esc(state.profile.name)}</h2><p class="muted">Entrenas al ${esc(t.name)}. Te piden ${low(objective(c.club).text)}.</p></div></div>
    <form data-submit="name" class="row" style="align-items:end;margin:16px 0"><label class="f grow">Nombre de entrenador<input type="text" id="pn" name="n" maxlength="18" required value="${esc(state.profile.name)}" autocomplete="off"></label><button class="btn sec">Guardar</button></form>
    <dl class="kpis"><div><dt>Partidos de liga</dt><dd>${k.league}</dd></div><div><dt>Victorias</dt><dd>${k.leagueWins}</dd></div><div><dt>Fichajes</dt><dd>${k.signings}</dd></div><div><dt>Ligas ganadas</dt><dd>${k.titles}</dd></div></dl>
    ${isShared(c) ? '<p class="note">En una liga con amigos no se cambia de club a mitad de temporada.</p>' : '<button class="btn ghost" data-act="club">Cambiar de club y empezar de cero</button>'}</section>
  <section class="panel"><h2>Cómo funciona</h2><ul class="how"><li>Clubes, plantillas y calendario son los reales. Lo que pasa en la temporada se lo inventa el juego.</li><li>Cada pocas horas arranca una jornada, estés o no. Los demás partidos se juegan solos y puedes seguirlos en directo.</li><li>Los tuyos te esperan y se acumulan hasta que pulses jugar.</li><li>Los partidos se simulan. Si quieres, haces cambios, das órdenes o sueltas una charla al equipo.</li><li>Quien juega se cansa. Si lo alineas agotado, rinde peor y se lesiona más.</li><li>Ganar da dinero para fichar. Los demás clubes negocian, pero no regalan nada.</li></ul></section></div>
  <div class="stack"><section class="panel"><h2>Ajustes</h2>${[['sound', 'Sonido', 'Efectos y ambiente de estadio'], ['motion', 'Animaciones', 'Quítalas si te marean o tu móvil va lento']].map(([key, n, x]) => `<button class="sw-row" role="switch" aria-checked="${state.settings[key]}" data-act="set" data-id="${key}"><span class="grow"><strong>${n}</strong><small>${x}</small></span><i></i></button>`).join('')}</section>
  <section class="panel"><h2>Tu partida</h2><p class="muted">Se guarda en este navegador. Descarga una copia para llevártela a otro dispositivo.</p><div class="row" style="margin-top:12px"><button class="btn sec" data-act="exp">Descargar copia</button><label class="btn ghost" tabindex="0">Cargar copia<input type="file" id="imp" accept=".json,application/json" data-in="imp" class="sr" tabindex="-1"></label><button class="btn danger" data-act="wipe">Borrar todo</button></div></section>
  <section class="panel"><h2>Controles</h2><p class="muted">Ratón, pantalla táctil, teclado o mando. Flechas para moverte, Intro para elegir, Q y E para cambiar de sección, Escape para cerrar.</p></section>
  <section class="panel"><h2>Créditos</h2><p class="note">Proyecto de aficionados, sin ánimo de lucro y sin relación con LaLiga ni con los clubes. Escudos, fotos y nombres pertenecen a sus titulares. Las medias, los resultados, los fichajes y todas las noticias son inventados. Fondos de Pexels. Plantillas del ${new Date(D.updated).toLocaleDateString('es-ES', { dateStyle: 'long' })}.</p></section></div></div>`; };
  const M = mount(el, render, {
    name: (fd) => { const n = String(fd.get('n')).trim().slice(0, 18); if (!n) return toast('Escribe un nombre.', 'no'); state.profile.name = n; save('profile'); toast('Nombre guardado.'); M.draw(); },
    club: async () => { if (!(await confirmBox('Cambiar de club', 'Esta temporada en solitario se pierde. Conservas monedas, cromos y ligas con amigos.', 'Elegir club', true))) return; const r = await chooseClub({ pace: true, title: 'Elige tu nuevo club' }); if (r) { startCareer(r); location.hash = 'inicio'; } },
    set: (d) => { state.settings[d.id] = !state.settings[d.id]; document.documentElement.dataset.motion = state.settings.motion ? 'on' : 'off'; save('settings'); sfx('ok'); M.draw(); },
    exp: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })); a.download = 'la-grada-partida.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Copia descargada. No la compartas: da acceso a tu partida.'); },
    imp: async (_, b) => { const f = b.files?.[0]; if (!f) return; try { const t = await f.text(); if (!(await confirmBox('Cargar copia', 'Sustituye la partida de este navegador por la del archivo.', 'Cargar'))) return; importSave(t); location.reload(); } catch (e) { toast(e instanceof SyntaxError ? 'Ese archivo no es una partida de La Grada.' : e.message, 'no'); } },
    wipe: async () => { if (await confirmBox('Borrar la partida', 'Pierdes temporadas, monedas y cromos. No se puede deshacer.', 'Borrar todo', true)) { await Promise.race([Promise.all(state.leagues.map((l) => leaveLeague(l.code))), wait(4000)]).catch(() => {}); resetSave(); location.hash = 'inicio'; location.reload(); } },
  });
  return M.off;
}
