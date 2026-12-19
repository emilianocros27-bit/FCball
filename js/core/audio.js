// Sonidos sintetizados: cero ficheros y nada que licenciar.
import { state } from './store.js';
let ctx = null, master = null, crowdNode = null;
function ac() {
  if (!state.settings.sound) return null;
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
let noiseBuf = null;
function noise(c) {
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = c.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n;
}
function tone(f, t0, dur, { type = 'triangle', vol = 0.12, to = null } = {}) {
  const c = ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function burst(t0, dur, freq, q, vol, attack = 0.005) {
  const c = ctx, n = noise(c), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + t0;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(master); n.start(t, Math.random()); n.stop(t + dur + 0.05);
}
const S = {
  move: () => tone(1250, 0, 0.035, { type: 'square', vol: 0.018 }),
  ok: () => { tone(660, 0, 0.07, { vol: 0.09 }); tone(990, 0.05, 0.11, { vol: 0.09 }); },
  back: () => tone(520, 0, 0.1, { vol: 0.08, to: 330 }),
  no: () => { tone(190, 0, 0.12, { type: 'square', vol: 0.05 }); tone(160, 0.1, 0.16, { type: 'square', vol: 0.05 }); },
  coin: () => [988, 1319, 1760].forEach((f, i) => tone(f, i * 0.06, 0.18, { vol: 0.08 })),
  flip: () => burst(0, 0.16, 2600, 0.9, 0.14),
  crack: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.5, { type: 'sawtooth', vol: 0.045 })); burst(0, 1.4, 900, 0.5, 0.2, 0.2); },
  kick: () => { tone(150, 0, 0.12, { type: 'sine', vol: 0.4, to: 45 }); burst(0, 0.05, 1800, 0.8, 0.18); },
  whistle: () => { for (const [t, d] of [[0, 0.16], [0.22, 0.4]]) { tone(2350, t, d, { type: 'square', vol: 0.022 }); tone(2420, t, d, { type: 'square', vol: 0.022 }); } },
  goal: () => { burst(0, 2.8, 750, 0.4, 0.5, 0.15); burst(0, 2.4, 1500, 0.6, 0.22, 0.25); [392, 523, 659].forEach((f, i) => tone(f, 0.1 + i * 0.11, 0.5, { type: 'sawtooth', vol: 0.035 })); },
  ooh: () => burst(0, 1.1, 480, 0.8, 0.32, 0.12),
};
export function sfx(k) { if (ac()) try { S[k]?.(); } catch { /* audio no disponible */ } }
/** Murmullo de estadio mientras dura un partido. */
export function crowd(on) {
  if (!on || !ac()) { if (crowdNode) { crowdNode.g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.6); const n = crowdNode.n; setTimeout(() => n.stop(), 700); crowdNode = null; } return; }
  if (crowdNode) return;
  const n = noise(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.5; g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 1.5);
  n.connect(f).connect(g).connect(master); n.start(); crowdNode = { n, g };
}
