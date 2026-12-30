// One match: who is here, which team they play for, and the game itself.
// This file knows nothing about Cloudflare. It gets messages in and sends messages out, so it can also run in a test.
import { createMatch, LENGTH } from './match.js';
import { createBrain } from './brain.js';
import { BLUE, RED, stats } from './squad.js';

export const MAX = 14, SIDE = 7;
const STEP = 1 / 60, SNAP = 1 / 20, IDLE = 2.5;            // IDLE: after this long without a word from a phone, the computer plays for it
const PH = { ready: 0, raid: 1, over: 2 }, n2 = v => Math.round(v * 100) / 100, n3 = v => Math.round(v * 1000) / 1000;
const num = v => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';

export function createRoom({ code, send, rnd = Math.random }) {
  const P = new Map();                                      // id -> person
  let nextId = 1, host = 0, level = 'medium', len = 'short', max = MAX, phase = 'lobby', left = 0, M = null, S = null, w = null, raiderBy = 0, brain = null, acc = 0, snap = 0, events = [], started = 0, clock = 0;
  const here = () => [...P.values()].filter(p => p.on), team = t => here().filter(p => p.team === t);
  const all = o => { const s = JSON.stringify(o); for (const p of here()) send(p.id, s); };
  const lobby = () => all({ t: 'lobby', code, host, level, len, max, phase, people: [...P.values()].map(p => ({ id: p.id, name: p.name, team: p.team, on: p.on })) });
  const small = () => team(0).length <= team(1).length ? 0 : 1;
  const active = p => p.on && clock - p.seen < IDLE;

  // ---------- the match
  const view = () => ({ turn: M.turn, raider: M.raider, must: M.must, shoot: M.shoot, golden: M.golden, clock: n2(M.clock), half: M.half, tie: M.tie, first: M.first, winner: M.winner, toss: M.toss, teams: M.teams.map(t => ({ on: t.on, out: t.out, score: t.score })) });
  function begin() {
    if (!here().length) return; for (const p of P.values()) { p.raids = 0; p.q = 0; }
    M = createMatch({ level, seed: Math.floor(rnd() * 2 ** 31), squads: [RED.map(stats), BLUE.map(stats)], people: [0, 1].map(t => team(t).length > 0), ...LENGTH[len] }); started++; next('intro', 8);
  }
  function setup() {                                        // S is ready: tell everyone who raids and who stands where
    brain = createBrain(S, { level, must: M.must }); events = []; acc = snap = 0;
    all(raidMsg());
  }
  const raidMsg = () => ({ t: 'raid', phase, left: n2(left), match: started, by: raiderBy, def: S.defs.map(d => d.id), ...view() });
  function next(ph, secs) {
    M.people = [0, 1].map(t => team(t).length > 0); S = M.next(); w = null;
    const pool = team(M.turn).sort((a, b) => a.raids - b.raids || a.id - b.id); raiderBy = pool[0]?.id ?? 0; if (pool[0]) pool[0].raids++;
    phase = ph; left = secs ?? (raiderBy && !M.shoot && M.teams[M.turn].on.length > 1 ? 4.5 : 2.5); setup();
  }
  function over() {
    const r = S.result; w = M.finish(); phase = 'over'; left = r.type === 'empty' ? 1.6 : 2.8; shot();
    all({ t: 'over', result: r, touched: S.touched, w, stats: M.stats, ...view() });
  }
  function shot() {                                         // where everybody is, twenty times a second
    const R = S.raider, a = [PH[S.phase], n2(S.t), n2(S.clock), n2(S.breath), (S.contact ? 1 : 0) | (S.baulk ? 2 : 0) | (S.bonus ? 4 : 0), n2(S.helpCool), n2(S.pin), n2(M.clock),
      [n2(R.x), n2(R.z), n2(R.vx), n2(R.vz), n2(R.face), R.act || '', n2(R.at), n3(R.pull), R.held, R.target],
      S.defs.map(d => [n2(d.x), n2(d.z), n2(d.vx), n2(d.vz), n2(d.face), d.st, n2(d.t), d.kind, n2(d.side)]), S.touched, events.map(({ type, i, how, kind, n }) => ({ type, i, how, kind, n }))];
    const seats = [...P.values()].filter(p => p.on && p.team === 1 - (S.youDefend ? 1 : 0)).map(p => [p.id, S.seatOf(p.id)]).filter(x => x[1] >= 0);
    const body = JSON.stringify(a), who = JSON.stringify(seats);
    for (const p of here()) send(p.id, `{"t":"s","q":${p.q},"a":${Math.round((clock - p.got) * 1000)},"who":${who},"s":${body}}`); events = [];
  }
  function step() {
    const defT = S.youDefend ? 1 : 0, dt = STEP;            // S.youDefend is true when Blue raids, so Red defends
    const r = P.get(raiderBy), I = r && active(r) ? { mx: r.mx, mz: r.mz, run: r.run, reach: r.a, kick: r.b, dodge: r.c } : brain(dt);
    if (r) r.a = r.b = r.c = false;
    const H = []; for (const p of here()) if (p.team === 1 - defT && p.id !== raiderBy && active(p)) { H.push({ id: p.id, mx: p.mx, mz: p.mz, grab: p.a, help: p.b, swap: p.c }); p.a = p.b = p.c = false; }
    S.step(dt, I, H); M.tick(dt); events.push(...S.events.filter(e => e.type !== 'over'));
  }
  function tick(dt) {
    dt = Math.min(dt, .25); clock += dt; let gone = false;
    for (const p of P.values()) if (!p.on && clock - p.left > (phase === 'lobby' || phase === 'final' ? 15 : 120)) { P.delete(p.id); gone = true; }
    if (gone) lobby(); if (!M || phase === 'lobby' || phase === 'final') return;
    if (phase === 'play') {
      acc += dt; snap += dt; while (acc >= STEP && phase === 'play') { acc -= STEP; step(); if (S.phase === 'over') return over(); }
      if (snap >= SNAP) { snap %= SNAP; shot(); } return;
    }
    left -= dt; if (left > 0) return;
    if (phase === 'intro') { phase = 'ready'; left = raiderBy ? 4.5 : 2.5; all(raidMsg()); }
    else if (phase === 'ready') { phase = 'play'; for (const p of P.values()) { p.a = p.b = p.c = false; p.mx = p.mz = 0; p.seen = clock; } all({ t: 'play' }); }
    else if (phase === 'over') { if (w.then === 'end') { phase = 'final'; all({ t: 'final', stats: M.stats, ...view() }); lobby(); } else next('ready'); }
  }

  // ---------- people
  function join(token, name) {
    let p = [...P.values()].find(q => q.token === token);
    if (!p) { if (P.size >= max) { for (const q of P.values()) if (!q.on) { P.delete(q.id); break; } if (P.size >= max) return null; }
      p = { id: nextId++, token, name: cleanName(name), team: 0, raids: 0 }; p.team = small(); if (M && phase !== 'lobby') p.raids = Math.max(0, ...team(p.team).map(q => q.raids)); P.set(p.id, p); }
    else if (name) p.name = cleanName(name);
    Object.assign(p, { on: true, seen: clock, got: clock, q: 0, mx: 0, mz: 0, run: true, a: false, b: false, c: false }); if (!P.get(host)?.on) host = p.id; return p;
  }
  function welcome(p) {
    send(p.id, JSON.stringify({ t: 'hi', id: p.id, code })); lobby();
    if (M && phase !== 'lobby') { if (phase === 'final') send(p.id, JSON.stringify({ t: 'final', stats: M.stats, ...view() })); else if (phase !== 'over') { send(p.id, JSON.stringify(raidMsg())); if (phase === 'play') send(p.id, '{"t":"play"}'); } }
  }
  function leave(id, forGood) {
    const p = P.get(id); if (!p) return; p.on = false; p.left = clock; if (forGood) P.delete(id); if (host === id) host = here()[0]?.id ?? 0; lobby();
  }
  function message(id, m) {
    const p = P.get(id); if (!p?.on || !m || typeof m !== 'object') return; const boss = id === host, idle = phase === 'lobby' || phase === 'final';
    switch (m.t) {
      case 'i': p.mx = num(m.x); p.mz = num(m.z); { const k = Math.hypot(p.mx, p.mz); if (k > 1) { p.mx /= k; p.mz /= k; } } p.run = m.r !== 0; if (Number.isInteger(m.q)) { p.q = m.q; p.got = clock; } p.seen = clock; if (phase === 'play') { p.a ||= !!(m.b & 1); p.b ||= !!(m.b & 2); p.c ||= !!(m.b & 4); } break;
      case 'ping': send(id, JSON.stringify({ t: 'pong', c: Number(m.c) || 0 })); break;
      case 'team': if (idle && (m.v === 0 || m.v === 1) && (p.team === m.v || team(m.v).length < SIDE)) { p.team = m.v; lobby(); } break;
      case 'shuffle': if (boss && idle) { const a = here(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const f = rnd() < .5 ? 0 : 1; a.forEach((q, i) => { q.team = (i + f) % 2; }); lobby(); } break;
      case 'level': if (boss && idle && ['easy', 'medium', 'hard'].includes(m.v)) { level = m.v; lobby(); } break;
      case 'len': if (boss && idle && (m.v === 'short' || m.v === 'full')) { len = m.v; lobby(); } break;
      case 'max': if (boss && idle && [2, 4, 6, 8, 10, 14].includes(m.v) && m.v >= here().length) { max = m.v; lobby(); } break;
      case 'start': if (boss && idle) { begin(); lobby(); } break;
      case 'lobby': if (boss && phase !== 'lobby') { phase = 'lobby'; M = S = null; lobby(); } break;
      case 'pick': if (phase === 'ready' && id === raiderBy && !M.shoot && M.teams[M.turn].on.includes(m.v)) { S = M.choose(m.v); left = Math.max(left, 2.5); setup(); } break;
      case 'go': if ((phase === 'intro' && boss) || (phase === 'ready' && id === raiderBy)) left = 0; break;
    }
  }
  return { join, welcome, leave, message, tick, count: () => here().length, get size() { return P.size; }, get phase() { return phase; }, get match() { return M; }, get raid() { return S; }, get raiderBy() { return raiderBy; } };
}
