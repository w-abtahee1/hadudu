// The raid itself: rules, movement, holds and computer defenders.
// Nothing here knows about graphics, so the same file can later run on an online server.
// Metres and seconds. z = 0 is the mid line, z > 0 the defenders' half. x runs across the court.

export const COURT = { half: 6.5, side: 5, lobby: 4, baulk: 3.75, bonus: 4.75 };
export const LEVELS = {
  easy:   { react: [.42, .80], commit: [2.3, 3.8], evade: .26, aim: .76, punish: .34, ring: 2.70, chase: 4.1, counter: .22, shut: .35, gap: .36, shock: .26 },
  medium: { react: [.31, .62], commit: [1.8, 3.1], evade: .36, aim: .86, punish: .46, ring: 2.58, chase: 4.36, counter: .5, shut: .8, gap: .26, shock: .18 },
  hard:   { react: [.20, .44], commit: [1.3, 2.3], evade: .46, aim: .90, punish: .62, ring: 2.48, chase: 4.46, counter: .66, shut: 1, gap: .18, shock: .12 } };
// your computer teammates when you defend: strongest help on Easy
export const HELPERS = {
  easy:   { react: [.26, .52], commit: [2.4, 3.9], evade: .50, aim: .86, punish: .50, ring: 2.50, chase: 4.45, counter: .30, shut: .7, gap: .24, shock: .16 },
  medium: { react: [.30, .60], commit: [2.8, 4.4], evade: .46, aim: .82, punish: .42, ring: 2.52, chase: 4.36, counter: .22, shut: .6, gap: .27, shock: .19 },
  hard:   { react: [.36, .70], commit: [3.2, 5.0], evade: .40, aim: .78, punish: .34, ring: 2.56, chase: 4.26, counter: .15, shut: .5, gap: .32, shock: .22 } };
const PLAIN = { spd: 1, reach: 1, str: 1 };
export const MOVES = {
  reach:   { max: 1, T: .46, on: .10, off: .29, range: 1.20, aim: 1.65, step: 3.0 },
  kick:    { max: 2, T: .66, on: .17, off: .40, range: 1.55, aim: 2.05, step: 1.0 },
  dodge:   { T: .52, on: .03, off: .38 },
  stretch: { T: .75, on: .24, off: .60, range: 1.45 } };
const HOLD = [1, .45, .2, .07, .04];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ang = d => Math.atan2(Math.sin(d), Math.cos(d));

export function createRaid({ level = 'medium', seed = 1, off = PLAIN, def = null, youDefend = false, helpers = youDefend, human = !youDefend, baulkBonus = false, wary = 0 } = {}) {
  let s = seed >>> 0 || 1;
  const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 >>> 0, (s ^ s >>> 13) >>> 0) / 4294967296;
  const between = ([a, b]) => a + (b - a) * rnd();
  const L = { ...(helpers ? HELPERS : LEVELS)[level] }, _w = (() => { L.counter += (.97 - L.counter) * wary * .9; L.shock *= 1 - .7 * wary; L.gap *= 1 - .45 * wary; L.aim += (.95 - L.aim) * wary * .7; L.chase += .25 * wary; L.shut += (1 - L.shut) * wary; })(), squad = def || Array.from({ length: 7 }, (_, id) => ({ id, ...PLAIN })), N = squad.length;
  const slot = i => N > 1 ? i / (N - 1) * 2 - 1 : 0, wide = Math.min(3.35, .55 + N * .40);
  const S = {
    level, youDefend, me: -1, help: 0, helpCool: 0, t: 0, clock: 30, breath: 30, phase: 'ready', contact: false, baulk: false, bonus: false,
    touched: [], nextCommit: between(L.commit) + 1.5, nextGrab: 0, rush: 0, pin: 0, result: null, events: [],
    raider: { x: 0, z: -1.6, vx: 0, vz: 0, face: 0, act: null, at: 0, cool: 0, target: -1, hits: [], held: [], pull: 0, run: false },
    defs: squad.map((p, i) => ({ i, id: p.id, spd: p.spd, str: p.str, u: slot(i), x: slot(i) * wide, z: 5.6 - .6 * slot(i) ** 2, hx: slot(i) * wide, hz: 5.6 - .6 * slot(i) ** 2, vx: 0, vz: 0, face: Math.PI, st: 'guard', t: 0, react: 0, kind: '', ph: rnd() * 6, tx: 0, tz: 0, side: 0 })) };
  const R = S.raider, D = S.defs; Object.assign(R, { id: off.id, spd: off.spd, str: off.str, long: off.reach });
  const grip = () => { let q = 0; for (const i of R.held) q += D[i].str; return R.held.length ? q / R.held.length : 1; };
  const say = (type, d = {}) => S.events.push({ ...d, type });
  const dist = d => Math.hypot(d.x - R.x, d.z - R.z);

  function touch(d, how) {
    if (!S.contact) { S.contact = true; S.nextGrab = how === 'grab' ? L.gap : L.shock; say('contact', { i: d.i, how });
      if (how !== 'grab') { const p = L.counter * (.35 + .65 * S.rush) * (how === 'kick' ? .7 : 1); [...D].sort((a, b) => dist(a) - dist(b)).slice(0, 3).forEach(o => { if (o.st !== 'down' && !o.seat && rnd() < p) { o.counter = true; o.react = L.shock * .4 + rnd() * .14; } }); } }
    if (!S.touched.includes(d.i)) { S.touched.push(d.i); say('touch', { i: d.i, how }); }
  }
  function finish(type, reason) {
    if (S.phase === 'over') return;
    S.phase = 'over';
    const home = type === 'home', n = S.touched.length, b = S.bonus ? 1 : 0;
    S.result = { type: home ? (n + b ? 'score' : 'empty') : 'out', reason, touches: home ? n : 0, bonus: home ? b : 0,
      raid: home ? n + b : 0, defence: home ? 0 : R.held.length && N <= 3 ? 2 : 1, superTackle: !home && R.held.length > 0 && N <= 3, super: home && n + b >= 3, time: 30 - S.clock };
    say('over', S.result);
  }
  function start(name) {
    const M = MOVES[name]; R.act = name; R.at = 0; R.hits = []; R.target = -1;
    if (M.aim) {
      let best = 9;
      for (const d of D) {
        if (d.st === 'down') continue;
        const q = dist(d), a = Math.abs(ang(Math.atan2(d.x - R.x, d.z - R.z) - R.face));
        const c = q + a * .35; if (q < M.aim * R.long && c < best) { best = c; R.target = d.i; }
      }
      const g = D[R.target];
      if (g) { R.face = Math.atan2(g.x - R.x, g.z - R.z);
        if (g.st === 'guard' && rnd() < L.evade * (name === 'kick' ? .8 : 1)) { const q = dist(g) || 1; g.vx += (g.x - R.x) / q * 4.2; g.vz += (g.z - R.z) / q * 4.2; g.hop = .3; } }
    }
    say(name, { i: R.target });
  }

  function raider(dt, I) {
    const free = !R.held.length, h = R.held.length;
    if (R.act) { R.at += dt; if (R.at >= MOVES[R.act].T) { R.act = null; R.cool = .07; } }
    R.cool = Math.max(0, R.cool - dt);
    const tap = I.reach || I.kick || I.dodge;
    if (h && tap) {                                   // struggle
      if (R.z < MOVES.stretch.range + .5 && I.reach && R.act !== 'stretch') start('stretch');
      else { R.pull += ([0, .17, .115, .06, .045][h] || .045) * R.str / grip(); R.z -= [0, .085, .07, .04, .03][h] || .03; S.breath -= .28; say('pull'); }
      if (R.pull >= 1) { const i = R.held.shift(), d = D[i]; d.st = 'down'; d.t = 1.1; d.kind = 'shaken'; R.pull = .3; S.pin *= .4; say('shake', { i }); }
    } else if (tap && !R.act && !R.cool && S.phase === 'raid') start(I.reach ? 'reach' : I.kick ? 'kick' : 'dodge');
    R.pull = Math.max(0, R.pull - dt * .16);

    // movement
    const m = Math.hypot(I.mx, I.mz), mm = Math.min(1, m);
    R.run = m > .1 && I.run !== false && mm > .75;
    let top = (R.run ? 5 : 2.6) * mm * R.spd, ax = m ? I.mx / m : 0, az = m ? I.mz / m : 0;
    if (R.act === 'reach') top *= .75; if (R.act === 'kick') top *= .18;
    if (R.act === 'dodge' && R.at < .34) { top = 6.4; if (!m) { ax = 0; az = -1; } }
    if (R.act === 'stretch') { ax = 0; az = -1; top = 3; }
    if (h) { top = Math.min(top, 5) * (HOLD[h] ?? .04) * R.str / grip(); }
    const spd0 = Math.hypot(R.vx, R.vz), back = spd0 > 2.9 && m && (R.vx * ax + R.vz * az) < 0;   // turning at full speed takes a planted foot
    const k = 1 - Math.exp(-dt * (R.act === 'dodge' ? 22 : back ? 6 : 11));
    R.vx += (ax * top - R.vx) * k; R.vz += (az * top - R.vz) * k;
    const M = MOVES[R.act];
    if (M?.step && R.at < .2 && R.target >= 0 && free) { const g = D[R.target], q = dist(g); if (q > .75) { R.x += (g.x - R.x) / q * M.step * dt; R.z += (g.z - R.z) / q * M.step * dt; } }
    R.x += R.vx * dt; R.z += R.vz * dt;

    // facing: watch the defenders unless running home
    if (!R.act || R.act === 'dodge') {
      let want;
      const sp = Math.hypot(R.vx, R.vz);
      if ((S.contact || sp > 3.4) && R.vz < -.4 || (R.z < 0 && sp > .6) || h) want = h ? Math.PI : Math.atan2(R.vx, R.vz);
      else { let n = null, b = 1e9; for (const d of D) { const q = dist(d); if (q < b) { b = q; n = d; } } want = Math.atan2(n.x - R.x, n.z - R.z) * .8 + Math.atan2(R.vx, 3) * .3; }
      R.face += ang(want - R.face) * (1 - Math.exp(-dt * 9));
    }

    // lines
    if (S.phase === 'ready') { R.z = clamp(R.z, -4.5, 9); R.x = clamp(R.x, -4.6, 4.6); if (R.z > 0) { S.phase = 'raid'; say('enter'); } return; }
    const strict = level === 'hard' && human, sx = S.contact ? COURT.side : COURT.lobby;
    if (Math.abs(R.x) > sx - .05) { if (strict && Math.abs(R.x) > sx + .12) return finish('out', S.contact ? 'side' : 'lobby'); if (!strict) R.x = clamp(R.x, -sx + .05, sx - .05); }
    if (R.z > COURT.half - .1) { if (strict && R.z > COURT.half + .12) return finish('out', 'end'); if (!strict) R.z = COURT.half - .1; }
    if (!S.baulk && R.z > COURT.baulk - .12) { S.baulk = true; say('baulk'); }
    if (!S.bonus && !S.contact && (N >= 6 || baulkBonus) && R.z > (baulkBonus ? COURT.baulk : COURT.bonus) - (R.act === 'kick' ? .75 : .15)) { S.bonus = true; say('bonus'); }

    // touches
    if (M?.range && M.aim && R.at > M.on && R.at < M.off) for (const d of [...D].sort((a, b) => dist(a) - dist(b))) {
      if (R.hits.length >= M.max || R.hits.includes(d.i) || d.st === 'hold') continue;
      const q = dist(d), a = Math.abs(ang(Math.atan2(d.x - R.x, d.z - R.z) - R.face));
      if (q < M.range * R.long && a < (R.act === 'kick' ? .55 : .8)) { R.hits.push(d.i); touch(d, R.act); }
    }
    // home
    const reachHome = R.act === 'stretch' && R.at > MOVES.stretch.on ? MOVES.stretch.range : .1;
    if (R.z < reachHome) {
      if (S.contact || S.baulk || S.bonus) return finish('home', reachHome > 1 ? 'stretch' : 'run');
      if (level === 'easy' && human) { if (R.z < 0) { S.phase = 'ready'; say('early'); } } else if (R.z < 0) return finish('out', 'nobaulk');
    }
  }

  // the defender you control
  function mine(d, dt, H, q, toR, lunge) {
    const m = Math.hypot(H.mx, H.mz); d.wait = Math.max(0, (d.wait || 0) - dt);
    if (H.grab && !d.wait && S.phase === 'raid') { d.wait = .35; lunge(); return true; }
    if (m < .15) return false;                         // hands off the stick: he keeps his place in the line
    const top = 4.75 * d.spd * Math.min(1, m), k = 1 - Math.exp(-dt * 11); d.vx += (H.mx / m * top - d.vx) * k; d.vz += (H.mz / m * top - d.vz) * k;
    d.x = clamp(d.x + d.vx * dt, S.contact ? -4.9 : -3.95, S.contact ? 4.9 : 3.95); d.z = clamp(d.z + d.vz * dt, .25, 6.35); d.face += ang(toR - d.face) * (1 - Math.exp(-dt * 10)); if (S.contact) d.st = 'chase';
    return true;
  }
  const seats = new Map();                             // who plays which defender: seat id -> { me }
  function choose(H, seat) {                           // which defender this person controls; never one that a friend has
    const mine = D[seat.me], ok = d => (d.st === 'guard' || d.st === 'chase') && (!d.seat || d === mine), cur = mine, by = D.filter(ok).sort((a, b) => dist(a) - dist(b)); if (!by.length) return;
    let to = seat.me;
    if (!cur) to = by[Math.min(1, by.length - 1)].i; else if (H.swap) { const o = by.filter(d => d !== cur); if (o.length) to = o[0].i; } else if (cur.st === 'down' && cur.t < .8) to = by[0].i;
    if (to !== seat.me) { if (cur) cur.seat = null; seat.me = to; D[to].seat = H; }
  }

  function defender(d, dt) {
    d.t -= dt; d.ph += dt; d.hop = Math.max(0, (d.hop || 0) - dt);
    const q = dist(d), toR = Math.atan2(R.x - d.x, R.z - d.z);
    if (d.st === 'hold') {                           // carried along with the raider
      const o = R.face + d.side, r = d.kind === 'ankle' ? .98 : .47;
      d.x += (R.x + Math.sin(o) * r - d.x) * (1 - Math.exp(-dt * 14)); d.z += (R.z + Math.cos(o) * r - d.z) * (1 - Math.exp(-dt * 14));
      d.vx = R.vx; d.vz = R.vz; d.face = Math.atan2(R.x - d.x, R.z - d.z); return;
    }
    if (d.st === 'down') { d.vx *= Math.exp(-dt * 5); d.vz *= Math.exp(-dt * 5); d.x += d.vx * dt; d.z += d.vz * dt; if (d.t <= 0) { d.st = S.contact ? 'chase' : 'guard'; d.react = between(L.react) + .2; } return; }
    if (d.st === 'lunge') {
      const T = d.kind === 'ankle' ? .52 : .36, p = T - d.t;
      if (p > .10) {
        d.x += Math.sin(d.face) * d.sp * dt; d.z += Math.cos(d.face) * d.sp * dt;
        const grab = d.kind === 'ankle' ? 1.08 : .78, slip = R.act === 'dodge' && R.at > MOVES.dodge.on && R.at < MOVES.dodge.off;
        if (q < grab && !d.miss) {
          if (slip) { if (!d.miss) { d.miss = true; say('slip', { i: d.i }); } }
          else if (R.held.length < 4) {
            d.st = 'hold'; d.side = ang(Math.atan2(d.x - R.x, d.z - R.z) - R.face); R.held.push(d.i); S.pin = Math.max(0, S.pin - .1);
            say('grab', { i: d.i, kind: d.kind, n: R.held.length }); touch(d, 'grab'); return;
          }
        }
      }
      if (d.t <= 0) { d.st = 'down'; d.t = d.kind === 'ankle' ? 1.05 : .45; d.vx = Math.sin(d.face) * d.sp * .5; d.vz = Math.cos(d.face) * d.sp * .5; say('miss', { i: d.i, kind: d.kind }); }
      return;
    }
    const lunge = () => {
      d.kind = q > (d.seat ? 1.12 : .98) ? 'ankle' : 'waist'; d.st = 'lunge'; d.t = d.kind === 'ankle' ? .52 : .36; d.miss = false;
      const aim = d.seat ? .97 : L.aim, lead = (d.seat ? .16 : S.contact ? .08 + Math.max(0, q - .5) / 7.5 : .16) * aim, ex = (rnd() - .5) * (1 - aim) * 1.5, ez = (rnd() - .5) * (1 - aim) * 1.5;
      const flee = S.contact && !R.held.length && !d.seat ? L.aim * .5 * clamp((R.vz + 4) / 4, 0, 1) : 0;    // he will turn for home: go where he is about to be
      d.face = Math.atan2(R.x + R.vx * lead + ex - d.x, R.z + R.vz * lead + ez - flee - d.z); d.sp = d.kind === 'ankle' ? 4.4 : 3.4; say('lunge', { i: d.i, kind: d.kind });
    };
    if (d.seat && mine(d, dt, d.seat, q, toR, lunge)) return;
    const auto = !d.seat, called = S.help > 0 && auto;
    let gx, gz, sp;
    if (S.contact || d.st === 'chase') {              // cut off the way home
      d.st = 'chase';
      const lead = clamp(q / 5, .1, .7), ga = d.i * .9 - 2.7, near = R.held.length ? 1.05 : 0, tx = R.x + R.vx * lead + (near ? Math.sin(ga) * near : (d.hx > R.x ? .35 : -.35)), tz = Math.max(.35, R.z + Math.min(0, R.vz) * lead + (near ? Math.cos(ga) * near : -.35));
      gx = tx; gz = tz; sp = L.chase;
      if (auto && d.counter) { d.react -= dt; if (d.react <= 0) { d.counter = false; if (q < 1.9) { S.nextGrab = L.gap; d.react = between(L.react) + .25; lunge(); return; } } }
      else if (auto && q < 1.75 && R.held.length < 4) { d.react -= dt; if (d.react <= 0 && S.nextGrab <= 0) { d.react = between(L.react) * 1.3 + .25; S.nextGrab = L.gap; lunge(); return; } } else d.react = Math.min(d.react, between(L.react) * .6);
    } else {                                          // hold the arc, wrap round a deep raider
      const deep = clamp((R.z - .5) / 4.2, 0, 1), a = d.u * (1.05 + .55 * deep) + clamp(-R.x * .06, -.2, .2), r = L.ring + .12 * Math.sin(d.ph * 1.3 + d.i);
      const wx = R.x + Math.sin(a) * r * 1.12, wz = R.z + Math.cos(a) * r;
      const w = clamp((R.z - 1.2) / 2.2, 0, 1);
      gx = d.hx * (1 - w) + wx * w; gz = d.hz * (1 - w) + wz * w;
      const corner = Math.abs(d.u) > .6 ? S.rush * L.shut * clamp((R.z - 2.9) / .8, 0, 1) : 0;   // he is charging in: the line drops deep, then the corner men shut the door behind him
      if (R.z < 4.2) gz += (Math.max(gz, 5.5 - .5 * Math.abs(d.u)) - gz) * Math.min(1, S.rush * 1.4) * L.shut;
      if (corner > .05) { const cx = R.x + Math.sign(d.u) * 1.95, cz = clamp(R.z - .5, 1.6, 3.6); gx += (cx - gx) * corner; gz += (cz - gz) * corner; }
      if (called && !d.go && q < 3.2) { d.go = true; d.react = .12 + rnd() * .35; }
      if (q < 1.75 && !d.brave && !d.go) { gx = d.x + (d.x - R.x) / q * 1.2; gz = d.z + (d.z - R.z) / q * 1.2; }
      gx = clamp(gx + .18 * Math.sin(d.ph * 1.9), -3.75, 3.75); gz = clamp(gz, .9, 6.15); sp = q < 1.9 ? 3.6 : 2.6 + S.rush * 1.6;
      // choose when to go in
      const open = R.act && R.at > (MOVES[R.act].off || .3) && R.act !== 'dodge' || (R.vz < -1.5 && d.z < R.z + .4);
      if (auto && S.phase === 'raid' && q < (called ? 3.4 : d.go || d.brave ? 2.3 : 1.95)) {
        if (open && !d.saw) { d.saw = true; if (rnd() < L.punish) d.react = Math.min(L.react[0] * .7, .3), d.go = true; }
        if (!open) d.saw = false;
        if (!d.go && S.nextCommit <= 0 && R.z > 1.2) { d.go = true; d.react = between(L.react) * .5; S.nextCommit = between(L.commit); }
        if (d.go) { d.react -= dt; if (d.react <= 0 && q < 1.7) { d.go = false; d.brave = false; lunge(); return; } }
      } else { d.go = false; if (S.nextCommit < -1.2 && R.z > 2 && !D.some(o => o.brave)) { let n = null, b = 9; for (const o of D) { const e = dist(o); if (o.st === 'guard' && e < b) { b = e; n = o; } } if (n === d) d.brave = true; } }
      if (d.brave || d.go) { gx = R.x; gz = R.z; sp = 3.4; if (d.brave && S.nextCommit > 0 && !d.go) d.brave = false; }
    }
    sp *= d.spd;
    const dx = gx - d.x, dz = gz - d.z, e = Math.hypot(dx, dz), v = Math.min(sp, e * 4), k = 1 - Math.exp(-dt * (d.hop ? 3 : 9));
    d.vx += ((e ? dx / e * v : 0) - d.vx) * k; d.vz += ((e ? dz / e * v : 0) - d.vz) * k;
    d.x += d.vx * dt; d.z += d.vz * dt;
    d.x = clamp(d.x, -4.9, 4.9); d.z = clamp(d.z, .25, 6.35);
    d.face += ang(toR - d.face) * (1 - Math.exp(-dt * 8));
  }

  S.step = (dt, I, H) => {
    S.events.length = 0;
    if (S.phase === 'over') return S.events;
    S.t += dt;
    raider(dt, I);
    if (S.phase === 'over') return S.events;
    if (S.phase === 'raid') {
      S.clock -= dt; S.rush = clamp(S.rush + (R.vz > 2.2 && R.z > .3 ? 2.2 : -.45) * dt, 0, 1); S.nextCommit -= dt * (1 + 1.5 * S.rush * L.shut); S.nextGrab -= dt;
      S.breath -= dt * (R.held.length ? 1.7 : R.run ? 1.55 : 1);
      if (S.breath <= 0) finish('out', 'breath'); else if (S.clock <= 0) finish('out', 'clock');
    }
    S.help = Math.max(0, S.help - dt); S.helpCool = Math.max(0, S.helpCool - dt);
    const team = !H ? [] : Array.isArray(H) ? H : [H];                             // one person offline, up to seven online
    for (const d of D) d.seat = null;
    for (const [id] of seats) if (!team.some(h => (h.id ?? 0) === id)) seats.delete(id);
    for (const h of team) { const id = h.id ?? 0; if (!seats.has(id)) seats.set(id, { me: -1 }); const k = seats.get(id).me; if (k >= 0) D[k].seat = h; }
    for (let h of team) {
      const seat = seats.get(h.id ?? 0); choose(h, seat); const d = D[seat.me];
      if (h.help && !S.helpCool && S.phase === 'raid') { S.help = 1.3; S.helpCool = 5; say('call'); }
      if (h.grab && d?.st === 'hold') { S.pin += .16 * d.str; R.pull = Math.max(0, R.pull - .08); say('squeeze'); d.seat = { ...h, grab: false }; }
    }
    S.me = seats.size ? [...seats.values()][0].me : -1;
    for (const d of D) defender(d, dt);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {     // keep bodies apart
      const a = D[i], b = D[j]; if (a.st === 'hold' && b.st === 'hold') { const w = ang(a.side - b.side); if (Math.abs(w) < .95) { const p = (w >= 0 ? 1 : -1) * dt * 2.5; a.side += p; b.side -= p; } continue; }
      const x = b.x - a.x, z = b.z - a.z, q = Math.hypot(x, z) || .01, m = .74; if (q < m) { const p = (m - q) / 2 / q; if (a.st !== 'hold') { a.x -= x * p; a.z -= z * p; } if (b.st !== 'hold') { b.x += x * p; b.z += z * p; } } }
    const h = R.held.length;
    if (h >= 2) { S.pin += dt * (h === 2 ? .30 : h === 3 ? .75 : 1.1) * grip() / R.str; if (S.pin > 1.6) finish('out', 'pinned'); } else { if (S.pin > 1.6) finish('out', 'pinned'); S.pin = Math.max(0, S.pin - dt * (h ? .22 : .5)); }
    return S.events;
  };
  S.seatOf = id => seats.get(id)?.me ?? -1;
  return S;
}
