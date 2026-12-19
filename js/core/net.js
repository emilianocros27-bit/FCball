// Ligas de amigos sin servidor propio ni cuentas.
// Cada equipo se publica firmado y CIFRADO con el código de la liga en varios relés Nostr públicos.
// Sin el código nadie puede leer nombres ni alineaciones.
import { state, save } from './store.js';
import { D } from './data.js';
import { adopt, roster } from './career.js';
import { FORMATIONS } from './lineup.js';

const params = new URLSearchParams(location.search);
export const RELAYS = params.get('relay') ? [params.get('relay')] : ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band'];
const KIND = 30078, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
const b64 = (b) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));

let schnorr = null, pub = null;
async function identity() {
  if (pub) return pub;
  ({ schnorr } = await import('../vendor/secp256k1.js'));
  if (!state.sk) { state.sk = hex(crypto.getRandomValues(new Uint8Array(32))); save('sk'); }
  pub = hex(schnorr.getPublicKey(unhex(state.sk)));
  return pub;
}
export const myId = () => pub;

export const newCode = () => [...crypto.getRandomValues(new Uint8Array(10))].map((x) => ABC[x % 32]).join('');
export const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const validCode = (c) => c.length === 10 && [...c].every((x) => ABC.includes(x));
export const showCode = (c) => `${c.slice(0, 5)}-${c.slice(5)}`;
export const inviteLink = (c) => { const k = state.careers[c]; return `${location.origin}${location.pathname}#liga/${c}${k ? `/${Math.round(k.start / 1000)}/${k.step / 36e5}` : ''}`; };

const keys = new Map();
async function leagueKeys(code) {
  if (keys.has(code)) return keys.get(code);
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('la-grada/liga/1'), iterations: 120000 }, base, 512));
  const aes = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const k = { aes, tag: `lagrada-${hex(bits.slice(32, 48))}` };
  keys.set(code, k);
  return k;
}
async function seal(code, obj) {
  const { aes } = await leagueKeys(code), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(JSON.stringify(obj))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  return b64(all);
}
async function unseal(code, text) {
  const { aes } = await leagueKeys(code), raw = unb64(text);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, aes, raw.slice(12))));
}
const evId = (e) => sha(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]));
async function sign(e) {
  await identity();
  const ev = { pubkey: pub, created_at: Math.floor(Date.now() / 1000), kind: KIND, ...e };
  const id = await evId(ev);
  ev.id = hex(id); ev.sig = hex(await schnorr.signAsync(id, unhex(state.sk)));
  return ev;
}
async function verify(e) {
  try { const id = await evId(e); return hex(id) === e.id && await schnorr.verifyAsync(unhex(e.sig), id, unhex(e.pubkey)); } catch { return false; }
}

// --- Conexión -----------------------------------------------------------------
const conns = new Map(); // url → {ws, open, tries}
const wanted = new Map(); // subId → filtro
const acks = new Map(); // eventId → callback
const leagues = new Map(); // code → {members: Map, watchers: Set, seen: Map, eose}
export const netStatus = () => ({ open: [...conns.values()].filter((c) => c.open).length, total: RELAYS.length });
const statusSubs = new Set();
export const onStatus = (f) => { statusSubs.add(f); return () => statusSubs.delete(f); };
const pingStatus = () => statusSubs.forEach((f) => f(netStatus()));

function connect(url) {
  const c = conns.get(url) || { tries: 0 };
  if (c.ws && c.ws.readyState < 2) return;
  conns.set(url, c);
  let ws;
  try { ws = new WebSocket(url); } catch { return; }
  c.ws = ws; c.open = false;
  ws.onopen = () => { c.open = true; c.tries = 0; for (const [id, f] of wanted) ws.send(JSON.stringify(['REQ', id, f])); pingStatus(); };
  ws.onclose = () => { c.open = false; pingStatus(); if (wanted.size) setTimeout(() => connect(url), Math.min(60000, 2000 * 2 ** c.tries++)); };
  ws.onerror = () => ws.close();
  ws.onmessage = (m) => {
    if (typeof m.data !== 'string' || m.data.length > 200000) return;
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d[0] === 'EVENT' && d[2]) receive(d[1], d[2]);
    else if (d[0] === 'EOSE') { const l = [...leagues.values()].find((x) => x.sub === d[1]); if (l) { l.eose = true; tell(l); } }
    else if (d[0] === 'OK') acks.get(d[1])?.(d[2] === true);
  };
}
const tell = (l) => l.watchers.forEach((f) => f(view(l)));

function cleanText(s, n) { return String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n); }
const num = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
/** Valida todo lo que llega de otros: nada se usa sin pasar por aquí. */
function cleanMember(d, pk) {
  if (!d || typeof d !== 'object') return null;
  const results = {}, pid = (x) => (Object.hasOwn(D.P, String(x)) ? String(x) : null);
  for (const [n, r] of Object.entries(d.results || {}).slice(0, 38)) {
    if (!/^([1-9]|[12]\d|3[0-8])$/.test(n) || !Array.isArray(r?.s) || !Array.isArray(r.g)) continue;
    const g = r.g.slice(0, 40).filter((x) => Array.isArray(x) && pid(x[2])).map((x) => [num(x[0], 1, 90, 1) | 0, x[1] ? 1 : 0, pid(x[2]), pid(x[3]) || 0]).sort((a, b) => a[0] - b[0]);
    results[n] = { s: [num(r.s[0], 0, 30) | 0, num(r.s[1], 0, 30) | 0], g };
  }
  const club = Object.hasOwn(D.T, String(d.club)) ? String(d.club) : null;
  return {
    pk, name: cleanText(d.name, 18) || 'Sin nombre', club, cat: num(d.cat, 0, 9e15, 9e15), results,
    f: FORMATIONS.includes(d.f) ? d.f : '4-4-2', xi: Array.isArray(d.xi) ? [...new Set(d.xi.map(pid).filter(Boolean))].slice(0, 11) : [],
    moves: (Array.isArray(d.moves) ? d.moves : []).slice(0, 80).filter((m) => m && pid(m.p) && Object.hasOwn(D.T, String(m.f)) && Object.hasOwn(D.T, String(m.t)) && (String(m.f) === club || String(m.t) === club)).map((m) => ({ p: pid(m.p), f: String(m.f), t: String(m.t), v: num(m.v, 0, 5e8), at: num(m.at, 0, Date.now() + 9e5), n: num(m.n, 1, 38, 1) | 0 })),
    stories: (Array.isArray(d.stories) ? d.stories : []).slice(-12).filter((s) => s && s.t).map((s) => ({ id: cleanText(s.id, 20), at: num(s.at, 0, Date.now() + 9e5), t: cleanText(s.t, 90), x: cleanText(s.x, 400), p: pid(s.p), team: Object.hasOwn(D.T, String(s.team)) ? String(s.team) : null })),
    album: num(d.album, 0, 100) | 0, div: num(d.div, 1, 10, 10) | 0, lname: cleanText(d.lname, 24), owner: !!d.owner, born: num(d.born, 0, 9e15, 9e15),
    start: num(d.start, 0, 9e15), step: [3, 6, 12, 24].includes(d.step / 36e5) ? d.step : 0, gone: !!d.gone,
  };
}
async function receive(sub, e) {
  const entry = [...leagues.entries()].find(([, l]) => l.sub === sub);
  if (!entry || e.kind !== KIND || typeof e.content !== 'string' || typeof e.pubkey !== 'string') return;
  const [code, l] = entry;
  const now = Date.now() / 1000;
  if (e.created_at > now + 900 || (l.seen.get(e.pubkey) || 0) >= e.created_at) return;
  if (!e.tags?.some((t) => t[0] === 'd' && t[1] === l.tag)) return;
  if (!(await verify(e))) return;
  let body; try { body = await unseal(code, e.content); } catch { return; }
  if ((l.seen.get(e.pubkey) || 0) >= e.created_at) return;
  l.seen.set(e.pubkey, e.created_at);
  const m = cleanMember(body, e.pubkey);
  if (!m) return;
  if (e.pubkey === pub && !m.gone) mergeMine(code, m);
  m.at = e.created_at * 1000; if (m.gone) l.members.delete(e.pubkey); else l.members.set(e.pubkey, m);
  cache(code, l); tell(l);
}
/** Misma partida en dos dispositivos: suma lo que publicó el otro en vez de pisarlo. */
function mergeMine(code, m) {
  const c = state.careers[code]; if (!c || c.club !== m.club || c.cat !== m.cat) return;
  let k = 0;
  for (const [n, r] of Object.entries(m.results)) if (!c.results[n] || c.results[n].from) { const x = D.R[n].matches.find((y) => y.h === c.club || y.a === c.club); c.results[n] = { s: r.s, g: r.g, home: x.h === c.club, note: [], mvp: null, pen: 0, at: Date.now() }; k++; }
  for (const x of m.moves) if (!c.moves.some((y) => y.p === x.p && y.at === x.at)) { c.moves.push(x); k++; }
  for (const x of m.stories) if (!c.stories.some((y) => y.id === x.id)) { c.stories.push(x); k++; }
  if (k) save('career');
}
// Copia local para ver la liga sin conexión.
function cache(code, l) {
  try { localStorage.setItem(`lagrada:liga:${code}`, JSON.stringify([...l.members.values()].slice(0, 60))); } catch { /* sin espacio */ }
}
function fromCache(code) {
  try { return (JSON.parse(localStorage.getItem(`lagrada:liga:${code}`)) || []).map((m) => { const c = cleanMember(m, m.pk); if (c) c.at = m.at; return c; }).filter(Boolean); } catch { return []; }
}
function view(l) {
  const list = [...l.members.values()];
  const founder = list.filter((m) => m.owner && m.lname).sort((a, b) => a.born - b.born)[0];
  list.sort((a, b) => a.cat - b.cat);
  const ref = founder || list.find((m) => m.start && m.step); // si quien la creó se fue, vale la copia de cualquier participante
  return { list, name: founder?.lname || list.find((m) => m.lname)?.lname || '', start: ref?.start || 0, step: ref?.step || 0, ready: l.eose, online: netStatus().open > 0 };
}

/** Observa una liga. Devuelve una función para dejar de mirar. */
export async function watch(code, fn) {
  await identity();
  let l = leagues.get(code);
  if (!l) {
    const { tag } = await leagueKeys(code);
    l = leagues.get(code);
    if (!l) {
      l = { tag, sub: tag.slice(-16), members: new Map(), seen: new Map(), watchers: new Set(), eose: false };
      for (const m of fromCache(code)) l.members.set(m.pk, m);
      leagues.set(code, l);
      const filter = { kinds: [KIND], '#d': [tag], limit: 200 };
      wanted.set(l.sub, filter);
      for (const c of conns.values()) if (c.open) c.ws.send(JSON.stringify(['REQ', l.sub, filter]));
      RELAYS.forEach(connect);
    }
  }
  l.watchers.add(fn); fn(view(l));
  return () => l.watchers.delete(fn);
}

function broadcast(ev, ms = 7000) {
  RELAYS.forEach(connect);
  return new Promise((res) => {
    let ok = 0; const sent = new Set();
    const push = () => { for (const [u, c] of conns) if (c.open && !sent.has(u)) { sent.add(u); c.ws.send(JSON.stringify(['EVENT', ev])); } };
    const iv = setInterval(push, 250);
    const end = () => { clearInterval(iv); clearTimeout(t); if (ok) setTimeout(() => acks.delete(ev.id), 5000); else acks.delete(ev.id); res(ok); };
    const t = setTimeout(end, ms);
    acks.set(ev.id, (good) => { if (good && ++ok === 1) setTimeout(end, 600); });
    push();
  });
}
const lastStamp = new Map();
function stamp(code) { const t = Math.max(Math.floor(Date.now() / 1000), (lastStamp.get(code) || 0) + 1); lastStamp.set(code, t); return t; }

/** Publica mi equipo en una liga. Devuelve en cuántos relés se ha guardado. */
export async function publish(code, extra = {}) {
  const lg = state.leagues.find((x) => x.code === code) || {};
  const { tag } = await leagueKeys(code), c = state.careers[code];
  const body = {
    v: 1, name: state.profile?.name, club: c?.club || null, cat: c?.cat || Date.now(), start: c?.start || 0, step: c?.step || 0, f: c?.f, xi: c?.xi,
    results: c ? Object.fromEntries(Object.entries(c.results).filter(([, r]) => !r.from).map(([n, r]) => [n, { s: r.s, g: r.g }])) : {}, moves: c?.moves || [], stories: (c?.stories || []).slice(-12),
    album: state.albumPct || 0, div: state.club.div, owner: !!lg.owner, lname: lg.name || '', born: lg.born || Date.now(), ...extra,
  };
  const ev = await sign({ created_at: stamp(code), tags: [['d', tag]], content: await seal(code, body) });
  const l = leagues.get(code);
  if (l) {
    l.seen.set(pub, ev.created_at);
    if (body.gone) l.members.delete(pub); else l.members.set(pub, { ...cleanMember(body, pub), at: ev.created_at * 1000 });
    cache(code, l); tell(l);
  }
  return broadcast(ev);
}
export async function publishAll() {
  if (!state.profile) return;
  for (const l of [...state.leagues]) { if (!state.leagues.includes(l) || !state.careers[l.code]) continue; const ok = await publish(l.code); l.dirty = !ok; }
  save('leagues');
}
let pt = 0;
/** Publica dentro de un momento; agrupa varios cambios seguidos en uno. */
export function publishSoon() {
  if (!state.leagues.length) return;
  state.leagues.forEach((l) => { l.dirty = true; });
  clearTimeout(pt); pt = setTimeout(publishAll, 2500);
}
addEventListener('online', () => { RELAYS.forEach((u) => conns.has(u) && connect(u)); publishSoon(); });

export function createLeague(name) {
  const l = { code: newCode(), name: cleanText(name, 24), owner: true, born: Date.now() };
  state.leagues.push(l); save('leagues');
  return l;
}
export function joinLeague(code) {
  const c = normCode(code);
  if (!validCode(c)) return null;
  let l = state.leagues.find((x) => x.code === c);
  if (!l) { l = { code: c, name: '', owner: false, born: Date.now() }; state.leagues.push(l); save('leagues'); }
  return l;
}
export async function leaveLeague(code) {
  const p = publish(code, { gone: true });
  state.leagues = state.leagues.filter((x) => x.code !== code);
  save('leagues');
  const l = leagues.get(code);
  await p.catch(() => {});
  if (state.leagues.some((x) => x.code === code)) return;
  if (l) { wanted.delete(l.sub); for (const c of conns.values()) if (c.open) c.ws.send(JSON.stringify(['CLOSE', l.sub])); leagues.delete(code); }
  try { localStorage.removeItem(`lagrada:liga:${code}`); } catch { /* nada */ }
}

/** Mantiene al día la lista de participantes que usa la temporada activa. */
let offActive = null, activeCode = null;
export async function follow(code, changed) {
  if (code === activeCode) return;
  offActive?.(); offActive = null; activeCode = code; roster.list = []; roster.me = null; roster.ready = false;
  if (!code) return;
  let sig = '';
  const un = await watch(code, (v) => {
    if (activeCode !== code) return;
    roster.list = v.list; roster.me = pub; roster.ready = v.ready; roster.name = v.name; adopt();
    const s = JSON.stringify([v.ready, v.list.map((m) => [m.pk, m.at])]);
    if (s !== sig) { sig = s; changed(v); }
  });
  if (activeCode !== code) un(); else offActive = un;
}
