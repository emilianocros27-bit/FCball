// Partido a pantalla completa: campo en 2D, narración y minijuegos de tiro y parada.
import { $, esc, wait, clamp, rng, desc, hash32 } from '../core/util.js';
import { P } from '../core/data.js';
import { bump } from '../core/store.js';
import { createMatch, lines, MENTALITY, winner } from '../core/sim.js';
import { teamCrest, card, confetti, photo, SIL, ink, modal, toast } from '../core/ui.js';
import { chemistry, rating } from '../core/lineup.js';
import { sfx, crowd } from '../core/audio.js';

const badge = (t) => teamCrest(t.team);
const colors = (t) => [t.team.c1, t.team.c2];
const dist = (a, b) => { const f = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }; const [x, y] = [f(a), f(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

/** Juega un partido. Devuelve el partido terminado o null si se cancela en la previa. */
export function playMatch({ home, away, seed, interactive = null, knockout = false, mySide = interactive ?? 0, title = 'Partido', live = null }) {
  return new Promise((res) => {
    const d = document.createElement('dialog'); d.className = 'game'; d.setAttribute('aria-label', title);
    document.body.append(d); d.addEventListener('cancel', (e) => e.preventDefault()); d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.preventDefault(); }); d.addEventListener('close', () => { if (alive && d.isConnected) d.showModal(); }); d.showModal();
    const m = createMatch({ home, away, seed, interactive });
    let speed = 1, skip = false, paused = null, V = null, alive = true, replay = false, started = false, raf = 0;
    const close = (v) => { alive = false; cancelAnimationFrame(raf); crowd(false); delete document.body.dataset.game; d.close(); d.remove(); res(v); };
    // Cada decisión queda anotada con su minuto: si se recarga la página, el partido se rehace igual y sigue.
    const note = (...x) => { if (live && !replay) { live.log.push([m.min, ...x]); bump('matches', 0); } };
    const side = (t, i) => { const L = lines(t.xi), ch = chemistry(t.xi).total, star = [...t.xi].filter(Boolean).sort(desc((p) => p.ovr))[0]; return `<div class="pre-t"><span class="pre-c">${badge(t)}</span><h2>${esc(t.name)}</h2>${star ? card(star, { size: 'm' }) : ''}<dl class="kpis k3"><div><dt>Media</dt><dd>${rating(t.xi)}</dd></div><div><dt>Química</dt><dd>${ch}</dd></div><div><dt>Ataque</dt><dd>${Math.round(L.atk)}</dd></div></dl></div>`; };
    d.innerHTML = `<div class="pre"><h1>${esc(title)}</h1><div class="pre-g">${side(home, 0)}<b class="vs">contra</b>${side(away, 1)}</div>${interactive != null ? '<p>En las ocasiones claras decides tú: tiras a puerta y paras.</p>' : '<p>El partido se juega solo. La misma fuerza, la misma suerte para los dos.</p>'}<div class="row"><button class="btn ghost" data-a="no">Volver</button><button class="btn big" data-a="go" data-first autofocus>${live?.log.length ? 'Seguir el partido' : 'Saltar al campo'}</button></div></div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'no') { sfx('back'); close(null); } else if (a === 'go' && !started) { started = true; run(); } else if (a === 'sp') { speed = +b.dataset.v; sfx('move'); marks(); } else if (a === 'ment') { m.setMentality(mySide, b.dataset.v); note('ment', b.dataset.v); sfx('move'); marks(); } else if (a === 'subs') changes(); else if (a === 'skip') { skip = true; sfx('move'); } else if (a === 'end') { sfx('ok'); close(m); }
    });
    const marks = () => d.querySelectorAll('[data-a=sp],[data-a=ment]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.a === 'sp' ? +b.dataset.v === speed : b.dataset.v === m.sides[mySide].ment));

    const me = mySide ? away : home;
    /** Banquillo: el partido se para mientras está abierto. */
    function changes() {
      if (paused || m.done || m.pending) return;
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
        <footer class="ctl">${interactive != null ? `<div class="chips" role="group" aria-label="Táctica">${Object.entries(MENTALITY).map(([k, v]) => `<button class="chip" data-a="ment" data-v="${k}">${v.name}</button>`).join('')}${me.bench?.length ? `<button class="chip" data-a="subs">Cambios</button>` : ''}</div>` : '<span></span>'}<div class="chips" role="group" aria-label="Velocidad">${[1, 2, 4].map((v) => `<button class="chip" data-a="sp" data-v="${v}">×${v}</button>`).join('')}<button class="chip" data-a="skip">Ir al final</button></div></footer></div>`;
      marks();
      V = viewer($('#cv', d), home, away, [h1, a1]);
      const loop = () => { if (!alive) return; V.draw(speed); raf = requestAnimationFrame(loop); }; loop();
      const ui = () => {
        $('#sc', d).textContent = `${m.score[0]} - ${m.score[1]}`; $('#mn', d).textContent = `${m.min}’`;
        const t = m.poss[0] + m.poss[1] + 12, ps = Math.round(((m.poss[0] + 6) / t) * 100);
        $('#cmp', d).innerHTML = [['Posesión', `${ps} %`, `${100 - ps} %`, ps], ['Tiros', m.shots[0], m.shots[1], (m.shots[0] / (m.shots[0] + m.shots[1] || 1)) * 100], ['A puerta', m.target[0], m.target[1], (m.target[0] / (m.target[0] + m.target[1] || 1)) * 100]].map(([k, a, b, p]) => `<div><dt><b>${a}</b>${k}<b>${b}</b></dt><dd><u style="width:${p}%;background:${h1}"></u><u style="flex:1;background:${a1}"></u></dd></div>`).join('');
      };
      const say = (e) => { const li = document.createElement('li'); li.className = `e-${e.type}`; li.innerHTML = `<b class="num">${e.min}’</b><span>${esc(e.text)}</span>`; $('#feed', d).prepend(li); };
      const flash = async (txt, cls, ms) => { const f = $('#fl', d); f.className = `flash on ${cls}`; f.textContent = txt; await wait(skip ? 0 : ms); f.className = 'flash'; };
      if (live?.log.length) {
        replay = true; const L = [...live.log], end = L.at(-1)[0];
        const apply = (x) => { if (x[1] === 'ment') m.setMentality(mySide, x[2]); else if (x[1] === 'sub') { const p = me.bench?.find((y) => y.id === x[3]); if (p && m.sub(mySide, x[2], p)) { V.sub(x[2], p); say(m.log.at(-1)); } } else if (x[1] === 'r' && m.pending) { const e = m.resolve(x[2]); say(e); V.event(e, m); } };
        while (!m.done) {
          while (L.length && L[0][0] <= m.min) apply(L.shift());
          if (m.pending) { const e = m.resolve(null); say(e); V.event(e, m); }
          if (m.min >= end || m.done) break;
          for (const e of m.step()) { say(e); V.event(e, m); }
        }
        replay = false; marks();
      } else note('go');
      ui();
      while (!m.done && alive) {
        if (paused) await paused;
        for (const e of m.step()) {
          say(e); V.event(e, m);
          if (!skip) {
            if (e.type === 'goal') { sfx('goal'); ui(); await flash(`Gol de ${e.p.n}`, 'goal', 1700 / Math.min(speed, 2)); } else if (e.type === 'save' || e.type === 'miss') { sfx('ooh'); await wait(420 / speed); } else if (e.type === 'red') { sfx('whistle'); await flash('Tarjeta roja', 'redc', 1000 / speed); } else if (e.type === 'half') { sfx('whistle'); await flash('Descanso', '', 900 / speed); } else if (e.type === 'build') await wait(380 / speed);
          }
        }
        if (m.pending && alive) {
          const ev = m.pending, mine = ev.side === interactive; let how;
          if (skip) how = null; else { note('big'); document.body.dataset.game = '1'; how = mine ? await shoot(d, ev, m, away, home) : await keep(d, ev, m, home, away); delete document.body.dataset.game; if (how === 'goal' && mine) bump('goals'); if (how === 'save' && !mine) bump('saves'); }
          if (!alive) return;
          note('r', how); const e = m.resolve(how); say(e); V.event(e, m); ui();
          if (!skip && e.type === 'goal') { sfx('goal'); await flash(`Gol de ${e.p.n}`, 'goal', 1300); }
          if (m.done) say(m.log.at(-1));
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

// --- Minijuegos ----------------------------------------------------------------
const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function stage(d, title, hint, who) {
  const el = document.createElement('div'); el.className = 'mini-g';
  el.innerHTML = `<div class="mini-h"><span class="av" style="--c1:${who.team.c1};--c2:${who.team.c2}">${photo(who)}</span><div><h2>${title}</h2><p>${hint}</p></div></div><canvas tabindex="0" aria-label="${title}. ${hint}"></canvas>`;
  d.append(el); const cv = $('canvas', el); cv.focus(); const g = cv.getContext('2d');
  const S = { el, cv, g, W: 0, H: 0, fit() { const r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); S.W = r.width; S.H = r.height; if (cv.width !== Math.round(r.width * k)) { cv.width = r.width * k; cv.height = r.height * k; } g.setTransform(k, 0, 0, k, 0, 0); const tall = S.H > S.W * 1.15, gw = tall ? S.W * 0.9 : Math.min(S.W * 0.78, S.H * 1.5); S.goal = { w: gw, h: gw * (tall ? 0.56 : 0.36), x: (S.W - gw) / 2, y: S.H * (tall ? 0.24 : 0.17) }; S.by = S.H * (tall ? 0.74 : 0.88); } };
  return S;
}
function scene(S, sky) {
  const { g, W, H, goal: q } = S, base = q.y + q.h;
  g.clearRect(0, 0, W, H); if (sky) { const k = Math.max(W / sky.width, (base + 10) / sky.height); g.drawImage(sky, (W - sky.width * k) / 2, (base + 10 - sky.height * k) / 2, sky.width * k, sky.height * k); } else { g.fillStyle = '#2f7fd0'; g.fillRect(0, 0, W, base); }
  const gr = g.createLinearGradient(0, base, 0, H); gr.addColorStop(0, '#3c8d3d'); gr.addColorStop(1, '#56b04d'); g.fillStyle = gr; g.fillRect(0, base - 4, W, H);
  g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 5; i += 2) { const a = base + ((H - base) * i) / 5; g.fillRect(0, a, W, (H - base) / 5); }
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, base); g.lineTo(W, base); g.moveTo(q.x - q.w * 0.14, base); g.lineTo(q.x - q.w * 0.24, base + (H - base) * 0.4); g.lineTo(q.x + q.w * 1.24, base + (H - base) * 0.4); g.lineTo(q.x + q.w * 1.14, base); g.stroke();
  // red
  const ins = q.w * 0.06; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.beginPath(); const n = 18, r = 8;
  for (let i = 0; i <= n; i++) { const f = i / n; g.moveTo(q.x + q.w * f, q.y); g.lineTo(q.x + ins + (q.w - 2 * ins) * f, q.y + q.h * 0.16); g.lineTo(q.x + ins + (q.w - 2 * ins) * f, base - 8); }
  for (let i = 0; i <= r; i++) { const y = q.y + q.h * 0.16 + ((base - 8 - q.y - q.h * 0.16) * i) / r; g.moveTo(q.x, q.y + (q.h * i) / r); g.lineTo(q.x + ins, y); g.lineTo(q.x + q.w - ins, y); g.lineTo(q.x + q.w, q.y + (q.h * i) / r); } g.stroke();
}
function posts(S) { const { g, goal: q } = S, t = Math.max(8, q.w * 0.018), base = q.y + q.h; const tube = (x, y, w, h, v) => { const l = v ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, '#dfe8ea'); l.addColorStop(0.4, '#fff'); l.addColorStop(1, '#9fb0b6'); g.fillStyle = l; g.beginPath(); g.roundRect(x, y, w, h, t / 2); g.fill(); }; tube(q.x - t, q.y - t, t, q.h + t + 4, 1); tube(q.x + q.w, q.y - t, t, q.h + t + 4, 1); tube(q.x - t, q.y - t, q.w + 2 * t, t, 0); }
function ballAt(S, x, y, r, rot = 0) { const { g } = S; g.save(); g.translate(x, y); g.fillStyle = 'rgba(6,43,56,.28)'; g.beginPath(); g.ellipse(0, r * 0.95, r, r * 0.3, 0, 0, 7); g.fill(); g.rotate(rot); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.lineWidth = Math.max(1, r * 0.07); g.strokeStyle = '#062b38'; g.stroke(); g.save(); g.clip(); g.fillStyle = '#0c2a35'; const pent = (cx, cy, s) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; g.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); } g.closePath(); g.fill(); }; pent(0, 0, r * 0.36); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; pent(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, r * 0.34); g.beginPath(); g.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36); g.lineTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7); g.stroke(); } g.restore(); g.restore(); }
/** Color de la camiseta en la foto: media del pecho. */
const tones = new WeakMap();
function shirt(face, def) {
  if (!face) return def; if (tones.has(face)) return tones.get(face);
  let out = def;
  try { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(face, 0, 0, 24, 24); const px = x.getImageData(6, 17, 12, 6).data, l = []; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) l.push([px[i], px[i + 1], px[i + 2]]); if (l.length > 6) { l.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]); const v = l[Math.floor(l.length * 0.4)]; out = `rgb(${v})`; } } catch { /* sin lectura de píxeles */ }
  tones.set(face, out); return out;
}
/** Portero dibujado con la cara del cromo. dive de 0 a 1, hacia (tx, ty). */
function keeperAt(S, face, kit0, dive, tx, ty) {
  const { g, goal: q } = S, kit = shirt(face, kit0), h = q.h * 0.92, cx = q.x + q.w / 2, base = q.y + q.h, x = cx + (tx - cx) * dive * 0.66, lift = Math.max(0, (base - h * 0.5 - ty) * dive * 0.6), dir = clamp((tx - cx) / (q.w / 2), -1, 1), ang = dir * dive * 1.2, I = '#062b38';
  g.save(); g.fillStyle = 'rgba(6,43,56,.3)'; g.beginPath(); g.ellipse(x, base + 3, h * (0.24 + dive * Math.abs(dir) * 0.25), h * 0.05, 0, 0, 7); g.fill();
  g.translate(x, base - h * 0.42 - lift); g.rotate(ang); g.lineCap = 'round'; g.lineJoin = 'round';
  const limb = (pts, w, col) => { for (const [c, ww] of [[I, w + h * 0.022], [col, w]]) { g.strokeStyle = c; g.lineWidth = ww; g.beginPath(); g.moveTo(pts[0] * h, pts[1] * h); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] * h, pts[i + 1] * h); g.stroke(); } };
  const bend = 0.04 + (1 - dive) * 0.03;
  for (const s of [-1, 1]) {
    const kx = s * (0.1 + bend), fx = s * (0.12 + dive * 0.04), tuck = s === Math.sign(dir) ? 0 : dive * 0.1;
    limb([s * 0.065, 0.12, kx, 0.25 - tuck * 0.4], h * 0.095, '#c99b78');
    limb([kx, 0.25 - tuck * 0.4, fx, 0.385 - tuck], h * 0.085, kit);
    g.save(); g.translate(fx * h, (0.41 - tuck) * h); g.fillStyle = '#fff'; g.strokeStyle = I; g.lineWidth = h * 0.012; g.beginPath(); g.ellipse(s * h * 0.025, 0, h * 0.072, h * 0.036, 0, 0, 7); g.fill(); g.stroke(); g.restore();
    limb([s * 0.06, 0.08, s * 0.085, 0.165], h * 0.125, I);
  }
  const up = dive * 0.5;
  for (const s of [-1, 1]) {
    const el = [s * (0.265 - dive * 0.09), -0.02 - up * 0.72], ha = [s * (0.3 - dive * 0.17), -0.2 - up * 0.92];
    limb([s * 0.135, -0.1, ...el, ...ha], h * 0.088, kit);
    g.save(); g.translate(ha[0] * h, ha[1] * h); g.rotate(s * (0.3 - dive * 0.2)); g.fillStyle = '#fff'; g.strokeStyle = I; g.lineWidth = h * 0.014; g.beginPath(); g.roundRect(-h * 0.062, -h * 0.13, h * 0.124, h * 0.135, h * 0.045); g.fill(); g.stroke();
    g.beginPath(); for (const f of [-0.5, 0, 0.5]) { g.moveTo(h * 0.062 * f, -h * 0.125); g.lineTo(h * 0.062 * f, -h * 0.07); } g.stroke(); g.fillStyle = '#e5352c'; g.fillRect(-h * 0.05, -h * 0.03, h * 0.1, h * 0.03); g.restore();
  }
  const body = () => { g.beginPath(); g.moveTo(-h * 0.175, -h * 0.15); g.quadraticCurveTo(0, -h * 0.2, h * 0.175, -h * 0.15); g.lineTo(h * 0.125, h * 0.12); g.quadraticCurveTo(0, h * 0.145, -h * 0.125, h * 0.12); g.closePath(); };
  body(); g.fillStyle = kit; g.strokeStyle = I; g.lineWidth = h * 0.024; g.stroke(); g.fill(); const sh = g.createLinearGradient(-h * 0.17, 0, h * 0.17, 0); sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = sh; body(); g.fill();
  if (face) { const s = h * 0.44; g.save(); g.beginPath(); g.rect(-s, -s * 2, s * 2, s * 2 - h * 0.03); g.clip(); g.drawImage(face, -s / 2, -h * 0.03 - s, s, s); g.restore(); const f = g.createLinearGradient(0, -h * 0.12, 0, -h * 0.035); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, kit); g.save(); body(); g.clip(); g.fillStyle = f; g.fillRect(-h * 0.2, -h * 0.12, h * 0.4, h * 0.092); g.restore(); } else { g.fillStyle = '#c99b78'; g.beginPath(); g.arc(0, -h * 0.27, h * 0.09, 0, 7); g.fill(); }
  g.restore();
}
const SKY = 'assets/bg/porteria-roja-sm.webp', kitOf = (t, p) => t.team?.c2 || p.team.c2 || '#f4b82e';
async function shoot(d, ev, m, rival) {
  const [face, sky] = await Promise.all([img(ev.keeper.photo || SIL), img('assets/bg/estadio-azul-sm.webp')]);
  const S = stage(d, `Tira ${esc(ev.shooter.n)}`, 'Pulsa una vez para el lado y otra para la altura.', ev.shooter), T = ev.shooter.att[1] || 60, G = (ev.keeper.att[3] || ev.keeper.ovr), R = rng(hash32(`${ev.shooter.id}${m.min}${ev.roll}`)), sp = clamp(1.75 - (T - 55) * 0.017, 0.85, 1.9);
  return new Promise((res) => {
    let st = 0, t0 = performance.now(), ph = t0, px = 0, py = 0, aim = null, out = null, kt = null, done = false;
    const press = () => { const t = performance.now(); if (t - ph < 160) return; if (st === 0) { px = pos(t); st = 1; ph = t; sfx('move'); } else if (st === 1) { py = posY(t); st = 2; ph = t; sfx('kick'); settle(); } };
    const pos = (t) => Math.sin(((t - ph) / 1000) * 2.5 * sp) * 1.16, posY = (t) => 0.5 - Math.cos(((t - ph) / 1000) * 2.9 * sp) * 0.62; // 0 suelo, >1 por encima
    function settle() {
      const w = (1 - T / 100) * 0.1; px += (R() - 0.5) * w; py += (R() - 0.5) * w; const inn = Math.abs(px) < 0.975 && py < 0.97;
      const read = R() < 0.36 + (G - 70) * 0.008, gx = read ? px * (0.8 + R() * 0.3) : (R() - 0.5) * 2; kt = { x: clamp(gx, -0.95, 0.95), y: clamp(read ? py : R(), 0.05, 0.95) };
      const reach = 0.27 + (G - 70) * 0.004 + (Math.abs(px) < 0.3 ? 0.1 : 0), hit = Math.hypot(px - kt.x * 0.86, (py - kt.y) * 0.5) < reach;
      out = !inn ? 'miss' : hit ? 'save' : 'goal';
    }
    const key = (e) => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) press(); } }, pad = (e) => e.detail === 'a' && press();
    S.cv.addEventListener('pointerdown', press); addEventListener('keydown', key); addEventListener('pad', pad);
    (function f(t) {
      if (!d.isConnected || done) return; S.fit(); const { g, goal: q, W, H } = S, gx = (v) => q.x + q.w / 2 + (v * q.w) / 2, gy = (v) => q.y + q.h - v * q.h;
      if (st < 2 && t - ph > 5200) press();
      const e = st === 2 ? clamp((t - ph) / 430, 0, 1) : 0, sway = Math.sin(t / 260) * q.w * 0.02;
      scene(S, sky); posts(S); const tx = kt ? gx(kt.x) : S.W / 2 + sway * 10; keeperAt(S, face, kitOf(rival, ev.keeper), st === 2 ? Math.min(1, e * 1.15) : 0.04, tx, kt ? gy(kt.y) : q.y + q.h * 0.5);
      const bx = W / 2, by = S.by, br = clamp(H * 0.055, 18, 40);
      if (st < 2) { const x = st ? gx(px) : gx(pos(t)), y = st ? gy(posY(t)) : gy(0.35); g.setLineDash([7, 9]); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx, by - br); g.quadraticCurveTo((bx + x) / 2, y + (by - y) * 0.3, x, y); g.stroke(); g.setLineDash([]); g.lineWidth = 5; g.strokeStyle = '#062b38'; g.beginPath(); g.arc(x, y, 19, 0, 7); g.stroke(); g.strokeStyle = '#f4b82e'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 19, 0, 7); g.moveTo(x - 28, y); g.lineTo(x - 10, y); g.moveTo(x + 10, y); g.lineTo(x + 28, y); g.moveTo(x, y - 28); g.lineTo(x, y - 10); g.moveTo(x, y + 10); g.lineTo(x, y + 28); g.stroke(); ballAt(S, bx, by, br); } else {
        const k = 1 - (1 - e) ** 2, x = bx + (gx(px) - bx) * k, y = by + (gy(py) - by) * k - Math.sin(k * Math.PI) * 26; ballAt(S, x, y, br * (1 - 0.62 * k), e * 9);
        if (e >= 1 && !S.msg) { S.msg = 1; if (out !== 'goal') sfx('ooh'); label(S, out === 'goal' ? 'Gol' : out === 'save' ? 'La paró' : 'Fuera', out === 'goal' ? 'goal' : 'redc'); setTimeout(() => { done = true; off(); S.el.remove(); res(out); }, 950); }
      }
      requestAnimationFrame(f);
    })(performance.now());
    function off() { removeEventListener('keydown', key); removeEventListener('pad', pad); }
  });
}
function label(S, txt, cls) { const l = document.createElement('div'); l.className = `flash on ${cls}`; l.setAttribute('role', 'status'); l.textContent = txt; S.el.append(l); }
async function keep(d, ev, m, mine) {
  const [face, sky] = await Promise.all([img(ev.keeper.photo || SIL), img('assets/bg/estadio-azul-sm.webp')]);
  const S = stage(d, `Para ${esc(ev.keeper.n)}`, matchMedia('(pointer:coarse)').matches ? 'Cuando salga el tiro, toca a la izquierda, al centro o a la derecha.' : 'Cuando salga el tiro, haz clic en el lado o usa las flechas: izquierda, abajo, derecha.', ev.keeper), T = ev.shooter.att[1] || 60, G = ev.keeper.att[3] || ev.keeper.ovr, R = rng(hash32(`${ev.shooter.id}${m.min}${ev.roll}p`));
  const col = R.int(3), goalX = [-0.72, 0, 0.72][col] + (R() - 0.5) * 0.2, goalY = col === 1 ? 0.25 + R() * 0.4 : 0.15 + R() * 0.65, delay = 900 + R() * 1300, win = clamp(560 + (G - T) * 6, 440, 700);
  return new Promise((res) => {
    const t0 = performance.now(); let pick = null, pt = 0, done = false, shot = false;
    const go = (c) => { if (pick != null) return; const t = performance.now() - t0; if (t < delay - 60) return; pick = c; pt = performance.now(); sfx('flip'); };
    const tap = (e) => { const r = S.cv.getBoundingClientRect(), x = (e.clientX - r.left - S.goal.x) / S.goal.w; go(x < 0.36 ? 0 : x > 0.64 ? 2 : 1); }, key = (e) => { const c = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ' ': 1, ArrowRight: 2 }[e.key]; if (c != null) { e.preventDefault(); if (!e.repeat) go(c); } }, pad = (e) => { const c = { l: 0, d: 1, u: 1, a: 1, r: 2 }[e.detail]; if (c != null) go(c); };
    S.cv.addEventListener('pointerdown', tap); addEventListener('keydown', key); addEventListener('pad', pad);
    (function f(t) {
      if (!d.isConnected || done) return; S.fit(); const { g, goal: q, W, H } = S, gx = (v) => q.x + q.w / 2 + (v * q.w) / 2, gy = (v) => q.y + q.h - v * q.h, el = t - t0 - delay, k = clamp(el / win, 0, 1);
      if (el > 0 && !shot) { shot = true; sfx('kick'); }
      scene(S, sky); posts(S); const dv = pick == null ? 0.04 : clamp((t - pt) / 230, 0, 1), kx = pick == null ? W / 2 + Math.sin(t / 220) * 30 : gx([-0.78, 0, 0.78][pick]);
      keeperAt(S, face, kitOf(mine, ev.keeper), pick === 1 ? 0.5 * dv : dv, pick === 1 ? W / 2 : kx, pick === col ? gy(goalY) : q.y + q.h * 0.45);
      const x = gx(goalX), y = gy(goalY), bx = W / 2 + Math.sin(ev.roll * 9) * W * 0.12, by = S.by, br = clamp(H * 0.055, 18, 40);
      if (k > 0.42 && k < 1) { g.strokeStyle = '#e5352c'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 18 + (1 - k) * 62, 0, 7); g.stroke(); g.fillStyle = 'rgba(229,53,44,.35)'; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); }
      const kk = el > 0 ? k ** 1.25 : 0; ballAt(S, bx + (x - bx) * kk, by + (y - by) * kk, br * (1 - 0.6 * kk), kk * 9);
      if (k >= 1 && !S.msg) { S.msg = 1; const ok = pick === col; sfx(ok ? 'ok' : 'ooh'); label(S, ok ? 'Paradón' : 'Gol en contra', ok ? 'goal' : 'redc'); setTimeout(() => { done = true; off(); S.el.remove(); res(ok ? 'save' : 'goal'); }, 950); }
      requestAnimationFrame(f);
    })(performance.now());
    function off() { removeEventListener('keydown', key); removeEventListener('pad', pad); }
  });
}
