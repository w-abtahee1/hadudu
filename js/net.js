// Playing with friends: talks to the match server and keeps a smooth copy of the raid for the screen.
import { MOVES, COURT } from './rules.js';

const PH = ['ready', 'raid', 'over'], clamp = (v, a, b) => v < a ? a : v > b ? b : v, turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function connect({ server, code, name, token, on }) {
  const N = { id: 0, code, ping: .08, ok: false, closed: false }; let ws, tries = 0, beat = 0;
  const base = (server || location.origin).replace(/^http/, 'ws').replace(/\/$/, '');
  function open() {
    ws = new WebSocket(`${base}/ws/${N.code || 'new'}?k=${encodeURIComponent(token)}&n=${encodeURIComponent(name)}`); let mine = ws;
    ws.onmessage = e => { if (mine !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'hi') { N.id = m.id; N.code = m.code; N.ok = true; tries = 0; } else if (m.t === 'pong') { N.ping += ((performance.now() - m.c) / 1000 - N.ping) * .3; return; } else if (m.t === 'no') N.closed = true; on(m); };
    ws.onclose = () => { if (mine !== ws) return; N.ok = false; if (N.closed) return; if (++tries > 12 || (!N.id && tries > 2)) { N.closed = true; on({ t: 'no', why: 'lost' }); } else { on({ t: 'drop' }); setTimeout(() => { if (!N.closed) open(); }, Math.min(3000, 400 * tries)); } };
  }
  N.send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  N.leave = () => { N.closed = true; clearInterval(beat); N.send({ t: 'bye' }); try { ws.close(); } catch {} };
  beat = setInterval(() => { if (N.closed) return clearInterval(beat); N.send({ t: 'ping', c: performance.now() }); }, 2000);
  open(); return N;
}

// A stand-in for the rules object. It has the same shape, but the server fills it in.
export function mirror(m, { team, stats, level }) {
  const you = m.turn !== team, off = stats(m.raider), side = i => m.def.length > 1 ? i / (m.def.length - 1) * 2 - 1 : 0, wide = Math.min(3.35, .55 + m.def.length * .40);
  const S = { youDefend: you, level, me: -1, helpCool: 0, t: 0, clock: 30, breath: 30, phase: 'ready', contact: false, baulk: false, bonus: false, touched: [], pin: 0, result: null, events: [],
    raider: { id: m.raider, spd: off.spd, long: off.reach, str: off.str, x: 0, z: -1.6, vx: 0, vz: 0, face: 0, act: null, at: 0, target: -1, held: [], pull: 0 },
    defs: m.def.map((id, i) => ({ i, id, spd: stats(id).spd, x: side(i) * wide, z: 5.6 - .6 * side(i) ** 2, vx: 0, vz: 0, face: Math.PI, st: 'guard', t: 0, kind: '', side: 0 })) };
  const bodies = [S.raider, ...S.defs]; for (const b of bodies) b.net = { x: b.x, z: b.z, vx: 0, vz: 0, face: b.face };
  let got = 0, queue = [], q = 0, sent = 0, lastI = '', hist = [], times = new Map(), P = null, own = null, tap = null, now = 0;

  S.feed = (a, m, control) => {                            // a snapshot arrived
    got = now; const R = S.raider, r = a[8]; if (a[0] < 2) S.phase = PH[a[0]]; S.t = a[1]; S.clock = a[2]; S.breath = a[3]; S.contact = !!(a[4] & 1); S.baulk = !!(a[4] & 2); S.bonus = !!(a[4] & 4); S.helpCool = a[5]; S.pin = a[6];
    Object.assign(R.net, { x: r[0], z: r[1], vx: r[2], vz: r[3], face: r[4] }); R.sAct = r[5] || null; R.sAt = r[6]; R.pull = r[7]; R.held = r[8]; R.target = r[9]; if (tap && (R.sAct || now - tap.t > .45)) tap = null; if (!tap) { R.act = R.sAct; R.at = R.sAt; }
    a[9].forEach((d, i) => { const D = S.defs[i]; Object.assign(D.net, { x: d[0], z: d[1], vx: d[2], vz: d[3], face: d[4] }); D.st = d[5]; D.t = d[6]; D.kind = d[7]; D.side = d[8]; });
    S.touched = a[10]; queue.push(...a[11].map(e => { const o = { ...e }; for (const k in o) if (o[k] === undefined || o[k] === null) delete o[k]; return o; }));
    const seat = m.who.find(w => w[0] === control.id); S.me = seat ? seat[1] : -1; S.who = m.who;
    const body = control.raider ? R : S.me >= 0 ? S.defs[S.me] : null; if (body !== own) { own = body; P = null; hist = []; }
    if (P && own) {                                        // compare with where we thought we would be at that moment
      const at = (times.get(m.q) ?? now) + m.a / 1000; let h = null; for (const e of hist) { if (e.t > at) break; h = e; }
      if (h) { const ex = own.net.x - h.x, ez = own.net.z - h.z; if (Math.hypot(ex, ez) > 1.4) { P = null; hist = []; } else { const k = .28; P.x += ex * k; P.z += ez * k; for (const e of hist) { e.x += ex * k; e.z += ez * k; } } } hist = hist.filter(e => e.t > at - .5);
    }
  };
  S.input = (I, send) => {                                  // I is already in the raid's own directions
    const b = (I.a ? 1 : 0) | (I.b ? 2 : 0) | (I.c ? 4 : 0), x = Math.round(I.mx * 50) / 50, z = Math.round(I.mz * 50) / 50, key = x + ',' + z + ',' + I.run, gap = now - sent;
    if (b || (key !== lastI && gap > .045) || gap > .25) { q++; times.set(q, now); if (times.size > 200) times.delete(q - 200); send({ t: 'i', q, x, z, r: I.run ? 1 : 0, b }); sent = now; lastI = key; }
    if (own === S.raider && b && S.phase === 'raid' && !S.raider.held.length && !S.raider.act) { tap = { t: now }; S.raider.act = I.a ? 'reach' : I.b ? 'kick' : 'dodge'; S.raider.at = 0; S.raider.target = near(); }
  };
  const near = () => { let n = -1, b = 9; for (const d of S.defs) { const e = Math.hypot(d.x - S.raider.x, d.z - S.raider.z); if (e < b && d.st !== 'down') { b = e; n = d.i; } } return n; };
  function predict(dt, I) {                                 // the same footwork as in rules.js, so your own man answers at once
    const R = own === S.raider, m = Math.hypot(I.mx, I.mz), mm = Math.min(1, m); let ax = m ? I.mx / m : 0, az = m ? I.mz / m : 0, top, k = 11;
    if (R) { const run = m > .1 && I.run && mm > .75, act = S.raider.act; top = (run ? 5 : 2.6) * mm * own.spd; if (act === 'reach') top *= .75; if (act === 'kick') top *= .18; if (act === 'dodge' && S.raider.at < .34) { top = 6.4; k = 22; if (!m) az = -1; } else if (Math.hypot(P.vx, P.vz) > 2.9 && m && P.vx * ax + P.vz * az < 0) k = 6; }
    else { if (m < .15) return false; top = 4.75 * own.spd * mm; }
    k = 1 - Math.exp(-dt * k); P.vx += (ax * top - P.vx) * k; P.vz += (az * top - P.vz) * k; P.x += P.vx * dt; P.z += P.vz * dt;
    if (R) { const w = (S.phase === 'ready' ? 4.65 : S.contact ? COURT.side : COURT.lobby) - .05; P.x = clamp(P.x, -w, w); P.z = clamp(P.z, S.phase === 'ready' ? -4.5 : -.3, COURT.half - .1); } else { const w = S.contact ? 4.9 : 3.95; P.x = clamp(P.x, -w, w); P.z = clamp(P.z, .25, 6.35); }
    return true;
  }
  S.advance = (dt, I, ping) => {                            // once per picture
    now += dt; const ahead = Math.min(now - got + ping / 2, .16); S.events = queue; queue = []; if (S.phase === 'raid') { S.clock = Math.max(0, S.clock - dt * .0); }
    for (const b of bodies) {
      const n = b.net, tx = n.x + n.vx * ahead, tz = n.z + n.vz * ahead, far = Math.hypot(tx - b.x, tz - b.z) > 1.7, k = far ? 1 : 1 - Math.exp(-dt * 17);
      const free = b === own && I && S.phase !== 'over' && (b === S.raider ? !b.held.length && b.act !== 'stretch' : b.st === 'guard' || b.st === 'chase');
      if (free) { P ??= { x: b.x, z: b.z, vx: b.vx, vz: b.vz }; if (predict(dt, I)) { hist.push({ t: now, x: P.x, z: P.z }); const e = 1 - Math.exp(-dt * 26); b.x += (P.x - b.x) * e; b.z += (P.z - b.z) * e; b.vx = P.vx; b.vz = P.vz; b.face = turn(b.face, n.face, 1 - Math.exp(-dt * 12)); continue; } }
      if (b === own) { P = null; hist = []; }
      b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.vx += (n.vx - b.vx) * Math.min(1, dt * 20); b.vz += (n.vz - b.vz) * Math.min(1, dt * 20); b.face = turn(b.face, n.face, 1 - Math.exp(-dt * 14)); }
    const R = S.raider; if (R.act) { R.at += dt; if (R.at > MOVES[R.act].T + .1) { R.act = null; tap = null; } } for (const d of S.defs) d.t -= dt;
    return S.events;
  };
  return S;
}
