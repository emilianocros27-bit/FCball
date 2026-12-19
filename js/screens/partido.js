// Partido a pantalla completa: campo en 2D, narración, táctica y cambios. Todo lo que pasa lo decide el motor.
import { $, real, esc, wait, clamp, rng, desc, hash32 } from '../core/util.js';
import { P } from '../core/data.js';
import { bump } from '../core/store.js';
import { createMatch, lines, MENTALITY, STYLES, TALKS, winner } from '../core/sim.js';
import { teamCrest, card, confetti, ink, modal, toast } from '../core/ui.js';
import { chemistry, rating } from '../core/lineup.js';
import { sfx, crowd } from '../core/audio.js';

const badge = (t) => teamCrest(t.team);
const colors = (t) => [t.team.c1, t.team.c2];
const dist = (a, b) => { const f = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }; const [x, y] = [f(a), f(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

/** Juega un partido. Devuelve el partido terminado o null si se cancela en la previa. */
export function playMatch({ home, away, seed, tactics = true, knockout = false, mySide = 0, title = 'Partido', live = null }) {
  return new Promise((res) => {
    const d = document.createElement('dialog'); d.className = 'game'; d.setAttribute('aria-label', title);
    document.body.append(d); d.addEventListener('cancel', (e) => e.preventDefault()); d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.preventDefault(); }); d.addEventListener('close', () => { if (alive && d.isConnected) d.showModal(); }); d.showModal();
    const m = createMatch({ home, away, seed });
    let speed = 1, skip = false, paused = null, V = null, alive = true, replay = false, started = false, raf = 0;
    const close = (v) => { alive = false; cancelAnimationFrame(raf); crowd(false); d.close(); d.remove(); res(v); };
    // Cada decisión queda anotada con su minuto: si se recarga la página, el partido se rehace igual y sigue.
    const note = (...x) => { if (live && !replay) { live.log.push([m.min, ...x]); bump('matches', 0); } };
    const side = (t, i) => { const L = lines(t.xi), ch = chemistry(t.xi).total, star = [...t.xi].filter(Boolean).sort(desc((p) => p.ovr))[0]; return `<div class="pre-t"><span class="pre-c">${badge(t)}</span><h2>${esc(t.name)}</h2>${star ? card(star, { size: 'm' }) : ''}<dl class="kpis k3"><div><dt>Media</dt><dd>${rating(t.xi)}</dd></div><div><dt>Química</dt><dd>${ch}</dd></div><div><dt>Ataque</dt><dd>${Math.round(L.atk)}</dd></div></dl></div>`; };
    d.innerHTML = `<div class="pre"><h1>${esc(title)}</h1><div class="pre-g">${side(home, 0)}<b class="vs">contra</b>${side(away, 1)}</div>${tactics ? '<p>El partido se juega solo. Tú decides los cambios, las órdenes y la charla, si quieres.</p>' : '<p>El partido se juega solo. La misma fuerza, la misma suerte para los dos.</p>'}<div class="row"><button class="btn ghost" data-a="no">Volver</button><button class="btn big" data-a="go" data-first autofocus>${live?.log.length ? 'Seguir el partido' : 'Saltar al campo'}</button></div></div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'no') { sfx('back'); close(null); } else if (a === 'go' && !started) { started = true; run(); } else if (a === 'sp') { speed = +b.dataset.v; sfx('move'); marks(); } else if (a === 'subs') changes(); else if (a === 'orders') orders(); else if (a === 'talk') talk(); else if (a === 'skip') { skip = true; sfx('move'); } else if (a === 'end') { sfx('ok'); close(m); }
    });
    const marks = () => { d.querySelectorAll('[data-a=sp]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === speed)); const t = $('[data-a=talk]', d); if (t) t.disabled = !!m.sides[mySide].talks[m.min < 45 ? 1 : 2]; };
    const tell = () => { const e = m.log.at(-1), li = document.createElement('li'); li.className = `e-${e.type}`; li.innerHTML = `<b class="num">${e.min}’</b><span>${esc(real(e.text))}</span>`; $('#feed', d)?.prepend(li); };
    /** Abre una ventana con el partido parado. */
    const halt = (html, opt) => { let go; paused = new Promise((q) => { go = q; }); modal(html, { ...opt, onClose: () => { paused = null; go(); } }); };
    function orders() {
      if (paused || m.done) return; const S = m.sides[mySide];
      const html = () => `<h2>Órdenes del míster</h2><h3 class="sep">Táctica</h3><div class="chips" role="group" aria-label="Táctica">${Object.entries(MENTALITY).map(([k, v]) => `<button class="chip" data-act="ment" data-id="${k}" aria-pressed="${S.ment === k}">${v.name}</button>`).join('')}</div><h3 class="sep">Estilo</h3><div class="opts" role="group" aria-label="Estilo">${Object.entries(STYLES).map(([k, v]) => `<button data-act="style" data-id="${k}" aria-pressed="${S.style === k}"><strong>${v.name}</strong><span>${v.text}</span></button>`).join('')}</div><div class="row end"><button class="btn" data-act="close">Seguir el partido</button></div>`;
      halt(html(), { label: 'Órdenes del míster', acts: { ment: (q, _, w) => { m.setMentality(mySide, q.id); note('ment', q.id); sfx('ok'); w.set(html()); }, style: (q, _, w) => { m.setStyle(mySide, q.id); note('est', q.id); sfx('ok'); w.set(html()); } } });
    }
    function talk() {
      if (paused || m.done) return;
      halt(`<h2>Charla de motivación</h2><p class="muted">Una por parte. El efecto dura 25 minutos.</p><div class="opts">${Object.entries(TALKS).map(([k, v]) => `<button data-act="say" data-id="${k}"><strong>${v.name}</strong><span>${v.text}</span></button>`).join('')}</div>`, { label: 'Charla de motivación', acts: { say: (q, _, w) => { const t = m.talk(mySide, q.id); if (t) { note('talk', q.id); tell(); toast(t.text, t.ok ? 'ok' : 'no'); } marks(); w.close(); } } });
    }

    const me = mySide ? away : home;
    /** Banquillo: el partido se para mientras está abierto. */
    function changes() {
      if (paused || m.done) return;
      let go; paused = new Promise((r) => { go = r; }); let outId = null; const S = m.sides[mySide];
      const bench = () => me.bench.filter((p) => !S.xi.some((x) => x?.id === p.id) && !(S.gone || []).some((x) => x.id === p.id));
      const c = (p, act, sel) => `<button class="pk ${sel ? 'sel' : ''}" data-act="${act}" data-id="${p.id}" aria-label="${esc(p.n)}, ${p.pos}, ${p.ovr}">${card(p, { size: 's', foot: `<span class="en"><u style="width:${p.en ?? 100}%"></u></span>` })}</button>`;
      const html = () => `<h2>Cambios</h2><p class="muted">${5 - (S.subs || 0)} disponibles. ${outId ? 'Elige quién entra.' : 'Elige quién sale.'}</p><h3 class="sep">En el campo</h3><div class="cards wrap">${S.xi.filter((p) => p && !S.off.has(p.id)).map((p) => c(p, 'out', p.id === outId)).join('')}</div><h3 class="sep">Banquillo</h3><div class="cards wrap">${bench().map((p) => c(p, 'in')).join('')}</div>`;
      modal(html(), { cls: 'wide', label: 'Cambios', onClose: () => { paused = null; go(); }, acts: {
        out: (q, _, w) => { outId = q.id; sfx('move'); w.set(html()); },
        in: (q, _, w) => { if (!outId) return toast('Primero toca a quien sale.', 'no'); const p = bench().find((x) => x.id === q.id), o = S.xi.find((x) => x?.id === outId); if ((o.pos === 'POR') !== (p.pos === 'POR') && !(p.pos === 'POR' && !S.xi.some((y) => y?.pos === 'POR' && !S.off.has(y.id)))) return toast('Un portero solo se cambia por otro portero.', 'no'); if (!m.sub(mySide, outId, p)) return toast('No te quedan cambios.', 'no'); note('sub', outId, p.id); V?.sub(outId, p); const e = m.log.at(-1), li = document.createElement('li'); li.className = 'e-sub'; li.innerHTML = `<b class="num">${e.min}’</b><span>${esc(e.text)}</span>`; $('#feed', d)?.prepend(li); sfx('ok'); outId = null; w.set(html()); },
      } });
    }
    async function run() {
      sfx('whistle'); crowd(true);
      const [h1] = colors(home); let [a1, a2] = colors(away); if (dist(h1, a1) < 110) a1 = dist(h1, a2) < 110 ? (dist(h1, '#ffffff') < 110 ? '#062b38' : '#ffffff') : a2;
      d.innerHTML = `<div class="live"><header class="score"><span class="s-t">${esc(home.name)}${badge(home)}</span><span class="s-n num"><b id="sc">0 - 0</b><small id="mn">0’</small></span><span class="s-t r">${badge(away)}${esc(away.name)}</span></header>
        <div class="field"><canvas id="cv" aria-hidden="true"></canvas><div class="flash" id="fl" aria-live="assertive"></div></div>
        <section class="feed" aria-label="Narración"><dl class="cmp" id="cmp"></dl><ol id="feed"></ol></section>
        <footer class="ctl">${tactics ? `<div class="chips" role="group" aria-label="Míster">${me.bench?.length ? '<button class="chip" data-a="subs">Cambios</button>' : ''}<button class="chip" data-a="orders">Órdenes</button><button class="chip" data-a="talk">Charla</button></div>` : '<span></span>'}<div class="chips" role="group" aria-label="Velocidad">${[1, 2, 4].map((v) => `<button class="chip" data-a="sp" data-v="${v}">×${v}</button>`).join('')}<button class="chip" data-a="skip">Ir al final</button></div></footer></div>`;
      marks();
      V = viewer($('#cv', d), home, away, [h1, a1]);
      const loop = () => { if (!alive) return; V.draw(speed); raf = requestAnimationFrame(loop); }; loop();
      const ui = () => {
        $('#sc', d).textContent = `${m.score[0]} - ${m.score[1]}`; $('#mn', d).textContent = `${m.min}’`;
        const t = m.poss[0] + m.poss[1] + 12, ps = Math.round(((m.poss[0] + 6) / t) * 100);
        $('#cmp', d).innerHTML = [['Posesión', `${ps} %`, `${100 - ps} %`, ps], ['Tiros', m.shots[0], m.shots[1], m.shots[0] + m.shots[1] ? (m.shots[0] / (m.shots[0] + m.shots[1])) * 100 : 50], ['A puerta', m.target[0], m.target[1], m.target[0] + m.target[1] ? (m.target[0] / (m.target[0] + m.target[1])) * 100 : 50]].map(([k, a, b, p]) => `<div><dt><b>${a}</b>${k}<b>${b}</b></dt><dd><u style="width:${p}%;background:${h1}"></u><u style="flex:1;background:${a1}"></u></dd></div>`).join('');
      };
      const say = (e) => { const li = document.createElement('li'); li.className = `e-${e.type}`; li.innerHTML = `<b class="num">${e.min}’</b><span>${esc(e.text)}</span>`; $('#feed', d).prepend(li); };
      const flash = async (txt, cls, ms) => { const f = $('#fl', d); f.className = `flash on ${cls}`; f.textContent = txt; await wait(skip ? 0 : ms); f.className = 'flash'; };
      if (live?.log.length) {
        replay = true; const L = [...live.log], end = L.at(-1)[0];
        const apply = (x) => { if (x[1] === 'ment') m.setMentality(mySide, x[2]); else if (x[1] === 'est') m.setStyle(mySide, x[2]); else if (x[1] === 'talk') { if (m.talk(mySide, x[2])) tell(); } else if (x[1] === 'sub') { const p = me.bench?.find((y) => y.id === x[3]); if (p && m.sub(mySide, x[2], p)) { V.sub(x[2], p); say(m.log.at(-1)); } } };
        while (!m.done) {
          while (L.length && L[0][0] <= m.min) apply(L.shift());
          if (m.min >= end || m.done) break;
          for (const e of m.step()) { say(e); V.event(e, m); }
        }
        replay = false; marks();
      } else note('go');
      ui();
      while (!m.done && alive) {
        if (paused) await paused;
        for (const e of m.step()) {
          say(e); V.event(e, m); if (e.type === 'goal') note('gol');
          if (!skip) {
            if (e.type === 'goal') { sfx('goal'); ui(); await flash(`Gol de ${e.p.n}`, 'goal', 1700 / Math.min(speed, 2)); } else if (e.type === 'save' || e.type === 'miss') { sfx('ooh'); await wait(420 / speed); } else if (e.type === 'red') { sfx('whistle'); await flash('Tarjeta roja', 'redc', 1000 / speed); } else if (e.type === 'half') { marks(); sfx('whistle'); await flash('Descanso', '', 900 / speed); } else if (e.type === 'big') { sfx('flip'); await wait(850 / speed); } else if (e.type === 'build') await wait(380 / speed);
          }
        }
        ui();
        if (!skip) await wait(330 / speed);
      }
      if (!alive) return;
      if (knockout && m.score[0] === m.score[1]) { const p = m.shootout(); if (!skip) { await flash('Penaltis', '', 1100); for (const k of p.seq) { sfx('kick'); await flash(k.ok ? `${k.side ? away.name : home.name} marca` : `${k.side ? away.name : home.name} falla`, k.ok ? 'goal' : 'redc', 620); } } }
      crowd(false); if (!skip) sfx('whistle');
      const w = winner(m), mvp = P(m.mvp);
      bump('matches'); if (w === mySide) bump('wins');
      const el = document.createElement('div'); el.className = 'post';
      el.innerHTML = `<div class="post-b"><h1>${w === mySide ? 'Victoria' : w < 0 ? 'Empate' : 'Derrota'}</h1><p class="big-s num">${badge(home)}<b>${m.score[0]} - ${m.score[1]}</b>${badge(away)}</p>${m.pens ? `<p>${m.pens.score[0]} - ${m.pens.score[1]} en los penaltis</p>` : ''}<div class="post-g"><div>${card(mvp, { size: 'm', foot: `Nota ${(m.ratings.get(m.mvp) || 7).toFixed(1).replace('.', ',')}` })}<p class="note">Mejor jugador</p></div><ul>${m.goals.map((g) => `<li>${badge(g.side ? away : home)}<span><b class="num">${g.min}’</b> ${esc(g.p.n)}${g.a ? `<small>Pase de ${esc(g.a.n)}</small>` : ''}</span></li>`).join('') || '<li>Sin goles</li>'}</ul></div><button class="btn big" data-a="end">Continuar</button></div>`;
      d.append(el); el.querySelector('button').focus(); if (w === mySide) { confetti(); sfx('crack'); }
    }
  });
}

// --- Campo visto desde arriba -------------------------------------------------
function viewer(cv, home, away, cols) {
  const g = cv.getContext('2d'); let W = 0, H = 0, dpr = 1;
  const fit = () => { const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; if (cv.width !== Math.round(W * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } };
  const base = (xi, s) => { const by = { POR: [], DEF: [], MED: [], DEL: [] }; xi.forEach((p) => p && by[p.pos].push(p)); const X = { POR: 4, DEF: 22, MED: 42, DEL: 62 }; return Object.entries(by).flatMap(([k, l]) => l.map((p, i) => { const y = l.length === 1 ? 50 : 12 + (76 * i) / (l.length - 1); return { p, s, bx: s ? 100 - X[k] : X[k], by: y, x: s ? 100 - X[k] : X[k], y, k, ph: hash32(p.id) % 100 }; })); };
  const ps = [...base(home.xi, 0), ...base(away.xi, 1)], ball = { x: 50, y: 50, tx: 50, ty: 50 }; let t = 0, carrier = null, side = 0;
  const R = rng('campo' + home.name + away.name);
  let hop = 0;
  return {
    sub(id, p) { const o = ps.find((x) => x.p.id === id); if (o) o.p = p; },
    event(e, m) {
      side = e.side ?? side;
      if (e.type === 'whistle' || e.type === 'half') { ball.tx = 50; ball.ty = 50; carrier = null; } else if (e.p) { const o = ps.find((x) => x.p.id === e.p.id); carrier = null; if (e.type === 'goal' || e.type === 'save' || e.type === 'miss' || e.type === 'big') { ball.tx = e.side ? (e.type === 'big' ? 12 : 1) : (e.type === 'big' ? 88 : 99); ball.ty = e.type === 'miss' ? 34 + R() * 4 : 44 + R() * 12; hop = 40; } else carrier = o; }
      if (e.type === 'red') { const i = ps.findIndex((x) => x.p.id === e.p.id); if (i >= 0) ps.splice(i, 1); }
    },
    draw(sp) {
      fit(); if (!W) return; t += 0.016 * sp; hop = Math.max(0, hop - sp);
      if (!hop && Math.floor(t * 1.4) !== Math.floor((t - 0.016 * sp) * 1.4)) { const own = ps.filter((x) => x.s === side && x.k !== 'POR'); carrier = own[Math.floor(R() * own.length)] || null; if (R() < 0.3) side = 1 - side; }
      if (carrier && !hop) { ball.tx = carrier.x + (carrier.s ? -1.2 : 1.2); ball.ty = carrier.y; }
      const k = 1 - Math.pow(0.9, sp); ball.x += (ball.tx - ball.x) * k; ball.y += (ball.ty - ball.y) * k;
      for (const o of ps) { const push = (ball.x - 50) * (o.k === 'POR' ? 0.05 : 0.42), near = o.k === 'POR' ? 0.12 : 0.16; const tx = clamp(o.bx + push + Math.sin(t * 1.3 + o.ph) * 1.6, 2, 98), ty = clamp(o.by + (ball.y - o.by) * near + Math.cos(t + o.ph) * 2.2, 4, 96); o.x += (tx - o.x) * k * 0.35; o.y += (ty - o.y) * k * 0.35; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); const m = 14, w = W - 2 * m, h = H - 2 * m, X = (x) => m + (x / 100) * w, Y = (y) => m + (y / 100) * h;
      for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3c8d3d' : '#47a045'; g.fillRect((W * i) / 12, 0, W / 12 + 1, H); }
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.strokeRect(m, m, w, h); g.beginPath(); g.moveTo(W / 2, m); g.lineTo(W / 2, H - m); g.moveTo(W / 2 + h * 0.14, H / 2); g.arc(W / 2, H / 2, h * 0.14, 0, 7); g.stroke();
      for (const s of [0, 1]) { const bw = w * 0.155, sw = w * 0.055, x = (z) => (s ? W - m - z : m); g.strokeRect(x(s ? bw : 0), Y(20), bw, h * 0.6); g.strokeRect(x(s ? sw : 0), Y(36), sw, h * 0.28); g.fillStyle = '#fff'; g.fillRect(s ? W - m : m - 7, Y(44), 7, h * 0.12); }
      const r = clamp(H / 30, 7, 13);
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const a = ps[i], b = ps[j], dx = X(b.x) - X(a.x) || 0.1, dy = Y(b.y) - Y(a.y), q = Math.hypot(dx, dy), n = r * 2.3; if (q < n) { const f = ((n - q) / q) * 0.5; a.x -= (dx * f * 100) / w; b.x += (dx * f * 100) / w; a.y -= (dy * f * 100) / h; b.y += (dy * f * 100) / h; } }
      for (const o of [...ps].sort((a, b) => (a === carrier) - (b === carrier))) { const x = X(o.x), y = Y(o.y); if (o === carrier) { g.fillStyle = 'rgba(244,184,46,.55)'; g.beginPath(); g.arc(x, y, r * 1.6, 0, 7); g.fill(); } g.fillStyle = 'rgba(6,43,56,.35)'; g.beginPath(); g.ellipse(x + 2, y + r * 0.8, r, r * 0.45, 0, 0, 7); g.fill(); g.fillStyle = cols[o.s]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = o.k === 'POR' ? '#f4b82e' : '#fff'; g.stroke(); g.fillStyle = ink(cols[o.s]); g.font = `800 ${r * 1.05}px Anybody`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.p.num || '', x, y + 0.5); if (o === carrier) { g.font = `700 ${Math.max(11, r)}px Archivo`; g.lineWidth = 3; g.strokeStyle = 'rgba(6,43,56,.9)'; g.strokeText(o.p.n, x, y - r - 8); g.fillStyle = '#fff'; g.fillText(o.p.n, x, y - r - 8); } }
      g.fillStyle = '#fff'; g.strokeStyle = '#062b38'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(ball.x), Y(ball.y), r * 0.46, 0, 7); g.fill(); g.stroke();
    },
  };
}
