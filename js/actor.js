// Turns the rules' simple positions into body movement: planted feet, running, dives, holds.
import * as THREE from 'three';
import { applyPose, newPose } from './human.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils;
export const smooth = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, a, b, c, d) => smooth(x, a, b) * (1 - smooth(x, c, d));
const KEYS = Object.keys(newPose()), SPRING = { hip: [1.35, .80], hipR: [1.2, .70], spine: [1.0, .56], chest: [.95, .52], handL: [1.25, .66], handR: [1.25, .66], elbowL: [1, .8], elbowR: [1, .8] };
const w1 = V(), w2 = V(), w3 = V();

// ---------- recorded movement of real people (Carnegie Mellon motion capture), stored as poses
let CLIP = null; const VEC = ['hip', 'hipR', 'spine', 'chest', 'handL', 'handR', 'elbowL', 'elbowR', 'footL', 'footR', 'kneeL', 'kneeR', 'look'], SIZE = new Set(['hip', 'handL', 'handR', 'footL', 'footR', 'look']), NUM = ['toeL', 'toeR', 'yawL', 'yawR'];
export async function loadMoves(url) {
  const d = await (await fetch(url)).json(); CLIP = {};
  for (const n in d) if (n !== 'ch') { const u = Uint8Array.from(atob(d[n].d), c => c.charCodeAt(0)), a = new Int16Array(u.buffer), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 2000; const c = CLIP[n] = { n: d[n].n, t: d[n].t, d: f, mean: new Float32Array(43) }; for (let i = 0; i < f.length; i++) c.mean[i % 43] += f[i] / c.n; }
  const R = CLIP.run, z = i => R.d[i * 43 + 26]; R.slope = (z(1) - z(6)) / 5 * R.n;      // how fast the planted foot travels back, per stride
}
// u: 0..1 through the clip; wrap: loop, bounce: there and back
function sample(name, u, k, out, wrap = 'clamp') {
  const c = CLIP[name], N = c.n; if (wrap === 'loop') u = (u % 1 + 1) % 1 * N; else { if (wrap === 'bounce') { u = Math.abs(u) % 2; if (u > 1) u = 2 - u; } u = clamp(u, 0, 1) * (N - 1); }
  const i = Math.floor(u), f = u - i, A = Math.min(i, N - 1) * 43, B = (wrap === 'loop' ? (i + 1) % N : Math.min(i + 1, N - 1)) * 43, d = c.d; let j = 0;
  for (const n of VEC) { const q = SIZE.has(n) ? k : 1, o = out[n]; o.x = (d[A + j] + (d[B + j] - d[A + j]) * f) * q; o.y = (d[A + j + 1] + (d[B + j + 1] - d[A + j + 1]) * f) * q; o.z = (d[A + j + 2] + (d[B + j + 2] - d[A + j + 2]) * f) * q; j += 3; }
  for (const n of NUM) { out[n] = d[A + j] + (d[B + j] - d[A + j]) * f; j++; } return out;
}
const C = newPose(), BODY = ['hip', 'hipR', 'spine', 'chest'], ARMS = ['handL', 'handR', 'elbowL', 'elbowR'], LEGS = ['footL', 'footR', 'kneeL', 'kneeR'];
const take = (T, w, ...sets) => { for (const S of sets) { for (const n of S) T[n].lerp(C[n], w); if (S === LEGS) for (const n of NUM) T[n] = lerp(T[n], C[n], w); } };
const sway = (T, name, w, k, sets) => { const m = CLIP[name].mean; let j = 0; for (const n of VEC) { if (sets.some(S => S.includes(n))) { const q = SIZE.has(n) ? k : 1; T[n].x += (C[n].x - m[j] * q) * w; T[n].y += (C[n].y - m[j + 1] * q) * w; T[n].z += (C[n].z - m[j + 2] * q) * w; } j += 3; } };   // only how he moves about his own stance

export class Actor {
  constructor(body, { seed = 0, relaxed = false } = {}) {
    this.B = body; this.k = body.scale; this.P = newPose(); this.T = newPose(); this.seed = seed; this.t = seed * 3.7;
    this.pos = V(); this.face = 0; this.vel = V(); this.phase = seed; this.runW = 0; this.crouch = relaxed ? 0 : 1;
    this.feet = [0, 1].map(i => ({ p: V(), from: V(), to: V(), t: 1, T: .2, y: 0 }));   // world, 0 = left
    this.fresh = true; this.sv = {}; this.onStep = null; this.actW = 0; this.mode = 'guard'; this.modeT = 0; this.flinch = 0; this.jaw = 0;
  }
  toLocal(v, out) { const c = Math.cos(-this.face), s = Math.sin(-this.face), x = v.x - this.pos.x, z = v.z - this.pos.z; return out.set(x * c + z * s, v.y, -x * s + z * c); }
  toWorld(v, out) { const c = Math.cos(this.face), s = Math.sin(this.face); return out.set(this.pos.x + v.x * c + v.z * s, v.y, this.pos.z - v.x * s + v.z * c); }
  bone(n, out) { return out.setFromMatrixPosition(this.B.bones[this.B.i[n]].matrixWorld); }

  // s: x z vx vz face mode mt(0..1 progress) act(0..1) target(world V3) look(world V3) crouch jaw
  update(dt, s) {
    const { T, P, k } = this, hH = this.B.hipH;
    this.t += dt; const t = this.t;
    if (s.mode !== this.mode) { this.mode = s.mode; this.modeT = 0; } else this.modeT += dt;
    this.pos.set(s.x, 0, s.z); this.face = s.face; this.vel.set(s.vx, 0, s.vz);
    const sp = Math.hypot(s.vx, s.vz), c = Math.cos(-s.face), sn = Math.sin(-s.face);
    const lx = s.vx * c + s.vz * sn, lz = -s.vx * sn + s.vz * c;                       // velocity in body space
    const ground = s.mode === 'dive' || s.mode === 'ankle' || s.mode === 'down' || s.mode === 'caught' || s.mode === 'stretch';
    const wantRun = ground ? 0 : smooth(sp, 2.7, 3.7); this.runW += (wantRun - this.runW) * (1 - Math.exp(-dt * 12));
    const run = this.runW; this.crouch += ((s.crouch ?? 1) - this.crouch) * (1 - Math.exp(-dt * 7)); const cr = this.crouch;
    const breathe = Math.sin(t * 2.1) * .008;

    // ---------- standing, creeping and running
    const freq = CLIP ? .92 + .135 * sp : 1.25 + .16 * sp; this.phase += dt * freq; const ph = this.phase * Math.PI * 2;
    const low = lerp(.965, .755, cr), hipRun = .90 + .035 * Math.sin(ph * 2 + .6);
    T.hip.set(Math.sin(ph) * .015 * run, hH * lerp(low, hipRun, run) + breathe, -.06 * cr * (1 - run));
    const lean = lerp(.10 + .24 * cr, .30, run);
    T.hipR.set(lean * .55 + clamp(lz * .02, -.1, .1), Math.sin(ph) * .16 * run, clamp(-lx * .035, -.16, .16));
    T.spine.set(lean * .6, -Math.sin(ph) * .16 * run, 0); T.chest.set(lean * .25 - .06, -Math.sin(ph) * .2 * run, 0);
    const wob = i => Math.sin(t * (2.3 + i * .37) + this.seed * 2 + i) * .035;
    // hands: ready and open while guarding, pumping while running, loose while relaxed
    for (let i = 0; i < 2; i++) {
      const g = i ? -1 : 1, S = i ? 'R' : 'L', sw = Math.sin(ph + (i ? Math.PI : 0));
      w1.set(g * lerp(.27, .47, cr), lerp(.84, .99, cr) * k + wob(i), lerp(.12, .47, cr) + wob(i + 2));
      w2.set(g * (.25 - .06 * Math.max(0, sw)), (1.05 + .17 * sw) * k, .10 + .34 * sw);
      T['hand' + S].lerpVectors(w1, w2, run); T['elbow' + S].set(g * lerp(1, .35, run), -.25, -.9);
      T['knee' + S].set(g * .38 * (1 - run), 0, 1); T['grip' + S] = lerp(.28, .75, run);
    }
    T.jaw = 0; const u0 = this.phase % 1;
    if (CLIP) {
      if (run < .98) {                                      // on guard: small shifts of weight, never the same for two players
        sample('guard', t * .62 + this.seed * .37, k, C, 'bounce'); sway(T, 'guard', (1 - run) * (.45 + .75 * cr), k, [BODY, ARMS]);
        const side = clamp((Math.abs(lx) - .4) / 1.2, 0, 1) * (1 - run) * cr; if (side > .01) { this.shuf = (this.shuf ?? 0) + dt * (1.1 + Math.abs(lx) * .42) * Math.sign(lx); sample('slide', this.shuf, k, C, 'loop'); sway(T, 'slide', side * .85, k, [BODY]); T.handL.lerp(C.handL, side * .55); T.handR.lerp(C.handR, side * .55); }
        const walk = clamp((sp - .25) / .5, 0, 1) * (1 - cr) * (1 - run); if (walk > .01) { sample('walk', u0, k, C, 'loop'); take(T, walk * .9, BODY, ARMS); }
      }
      if (run > .02) { sample('run', u0, k, C, 'loop'); this.runC ??= newPose(); const Q = this.runC; for (const n of KEYS) if (C[n].isVector3) Q[n].copy(C[n]); else Q[n] = C[n]; C.hip.y *= .985; C.hip.x *= .7; take(T, run, BODY, ARMS); T.kneeL.lerp(C.kneeL, run); T.kneeR.lerp(C.kneeR, run); T.hipR.z += clamp(-lx * .03, -.14, .14) * run; T.spine.x -= .06 * run; }
    }

    // ---------- feet
    const wide = lerp(.115, .29, cr) * k, stag = [.10 * cr, -.12 * cr], F = this.feet;
    const ax = sp > .01 ? lx / sp : 0, az = sp > .01 ? lz / sp : 1, duty = .36, amp = sp / freq * duty / 2;
    for (let i = 0; i < 2; i++) {
      const g = i ? -1 : 1, S = i ? 'R' : 'L', f = F[i], o = F[1 - i];
      this.toWorld(w1.set(g * wide + lx * .13, 0, stag[i] + lz * .13), w2); w2.y = 0;                  // where this foot wants to be
      if (this.fresh) { f.p.copy(w2); f.t = 1; }
      if (f.t >= 1) {
        const off = Math.hypot(w2.x - f.p.x, w2.z - f.p.z);
        if (off > (sp > .4 ? .17 : .12) + .05 * (o.t < 1) && (o.t >= 1 || o.t > .8 || off > .55) && run < .6) { f.from.copy(f.p); f.t = 0; f.T = clamp(.27 - sp * .035, .13, .26); }
      }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / f.T); const e = smooth(f.t); f.p.x = lerp(f.from.x, w2.x + lx * 0, e); f.p.z = lerp(f.from.z, w2.z, e); f.y = Math.sin(f.t * Math.PI) * (.05 + .03 * sp); if (f.t >= 1) { f.y = 0; this.onStep?.(f.p, sp, i); } }
      this.toLocal(f.p, w1); w1.y = f.y;
      // running cycle
      const u = (this.phase + (i ? .5 : 0)) % 1; let along, y, toe;
      if (u < duty) { const q = u / duty; along = lerp(amp, -amp, q); y = 0; toe = -.16 * (1 - smooth(q, 0, .25)) + .75 * smooth(q, .55, 1); if (this['pu' + i] > duty && run > .5) this.onStep?.(this.toWorld(w3.set(g * .08 + ax * amp * .6, 0, az * amp * .6), V()), sp, i); }
      else { const q = (u - duty) / (1 - duty); along = lerp(-amp, amp, smooth(q, .06, .96)) + .10 * Math.sin(q * Math.PI); y = .47 * Math.sin(Math.PI * Math.pow(q, .8)) * (1 - .35 * q) * clamp(sp / 5, .4, 1); toe = lerp(.95, -.2, smooth(q, .2, .9)); }
      this['pu' + i] = u;
      if (CLIP && this.runC && run > .02) { const q = this.runC['foot' + S], sc = clamp(sp / freq / (CLIP.run.slope * k), .3, 1.5); along = q.z * sc; y = q.y * clamp(.45 + sp * .12, .5, 1.05); toe = this.runC['toe' + S]; }
      w2.set(g * .085 + ax * along, y, az * along);
      const foot = T['foot' + S]; foot.lerpVectors(w1, w2, run);
      if (run > .5 && f.t >= 1) { this.toWorld(w3.copy(w2).setY(0), f.p); }
      T['toe' + S] = lerp(f.t < 1 ? .35 * Math.sin(f.t * Math.PI) : (i ? .10 * cr : 0), toe, run);
      T['yaw' + S] = g * lerp(.18, .42, cr) * (1 - run);
    }
    this.fresh = false;
    if (s.look) this.toLocal(s.look, T.look); else T.look.set(0, 1.5 * k, 4);
    let rate = 17;

    // ---------- moves
    const m = s.mt ?? 0, tg = s.target ? this.toLocal(s.target, w3).clone() : V(0, 1, 1.2), side = tg.x >= 0 ? 'L' : 'R', far = side === 'L' ? 'R' : 'L', g = side === 'L' ? 1 : -1;
    const chest = () => { const a = T.hipR.x + T.spine.x * .8; return w2.set(0, T.hip.y + Math.cos(a) * .47 * k, T.hip.z + Math.sin(a) * .47 * k); };
    const coil = bump(m, 0, .07, .10, .20);
    if (s.mode === 'reach') {
      const e = bump(m, .05, .32, .55, 1); rate = 30; T.chest.y += g * .5 * coil; T.hip.y -= .05 * coil; T['hand' + side].lerp(w1.set(g * .34, 1.05, -.22), coil);
      T.hip.z += .24 * e; T.hip.y -= .07 * e; T.hipR.x += .22 * e; T.spine.x += .22 * e; T.chest.y += -g * .45 * e;
      T['hand' + side].lerp(w1.copy(tg).setY(clamp(tg.y, .8, 1.35)), e); T['elbow' + side].set(g * .5, -.6, -.5); T['grip' + side] = lerp(.3, .05, e);
      T['hand' + far].lerp(w1.set(-g * .42, .92, -.28), e);
      T['foot' + side].lerp(w1.set(g * .16, .03 * Math.sin(m * Math.PI), .62), e * .95); T['foot' + far].lerp(w1.set(-g * .22, 0, -.42), e * .8); T['toe' + far] = .6 * e;
    } else if (s.mode === 'kick') {
      const e = bump(m, .06, .29, .55, 1); rate = 32; T.hip.y -= .07 * coil; T.hipR.y -= g * .35 * coil;
      T.hip.set(-g * .10 * e, hH * lerp(low, .60, e), .06 * e); T.hipR.set(.18 + .30 * e, g * .30 * e, -g * .34 * e); T.spine.set(.30 + .15 * e, 0, -g * .2 * e);
      T['foot' + side].lerp(w1.set(tg.x * 1.02, clamp(tg.y * .28, .10, .42), Math.max(.95, tg.z * 1.0)), e); T['toe' + side] = lerp(0, .55, e); T['yaw' + side] = 0; T['knee' + side].set(g * .3, 1, .3);
      T['foot' + far].lerp(w1.set(-g * .16, 0, -.10), e); T['knee' + far].set(-g * .9, 0, .9);
      T['hand' + far].lerp(w1.set(-g * .46, .34, .28), e); T['hand' + side].lerp(w1.set(g * .62, .92, -.12), e); T['elbow' + far].set(-g, .2, -.4);
    } else if (s.mode === 'dodge') {
      const e = bump(m, 0, .22, .62, 1); rate = 30;
      T.hip.y = lerp(T.hip.y, hH * .52, e); T.hipR.x += .42 * e; T.spine.x += .50 * e; T.chest.x += .25 * e;
      for (const S of 'LR') { const q = S === 'L' ? 1 : -1; T['hand' + S].lerp(w1.set(q * .34, .42, .50), e); T['elbow' + S].set(q, .1, -.5); T['knee' + S].set(q * .7, 0, 1); }
    } else if (s.mode === 'held') {
      const w = Math.sin(t * 9), y = s.act ?? 0; rate = 20;
      T.hip.y = hH * (.76 - .04 * y) + .012 * w; T.hip.z = .10; T.hipR.x = .50 + .16 * y; T.hipR.y = .10 * w; T.spine.x = .34; T.chest.x = .05; T.chest.y = -.18 * w;
      const q = chest(); T.handL.set(.24, q.y - .02 + .10 * w, q.z + .42 + .08 * w); T.handR.set(-.24, q.y - .02 - .10 * w, q.z + .42 - .08 * w); T.gripL = T.gripR = .1; T.jaw = Math.max(T.jaw, .55 + .3 * w);
      if (CLIP) { sample('held', this.modeT * (.36 + .16 * y) + this.seed * .21, k, C, 'bounce'); take(T, .72, BODY); take(T, .55, ARMS); take(T, .8, LEGS); T.hip.y = Math.min(T.hip.y, hH * .82); T.hipR.x += .12 + .14 * y; }
    } else if (s.mode === 'stretch') {
      const e = smooth(m, 0, .34); rate = 26;
      T.hip.set(0, lerp(hH * .72, .30, e), .15 * e); T.hipR.set(lerp(.4, 1.36, e), 0, .1 * e); T.spine.set(.12 * (1 - e), 0, 0); T.chest.set(-.15 * e, 0, 0);
      T.handL.set(.20, lerp(.9, .07, e), lerp(.5, 1.25, e)); T.handR.set(-.10, lerp(.9, .10, e), lerp(.5, 1.32, e)); T.gripL = T.gripR = .02; T.elbowL.set(1, .4, -.2); T.elbowR.set(-1, .4, -.2);
      T.footL.set(.16, .06 + .10 * (1 - e), lerp(-.2, -.66, e)); T.footR.set(-.18, .05, lerp(-.3, -.78, e)); T.toeL = T.toeR = 1.25 * e; T.kneeL.set(1, .22, .1); T.kneeR.set(-1, .22, .1); T.look.set(0, .5, 3); T.jaw = .8;
    } else if (s.mode === 'dive') {
      const e = smooth(m, .10, .55), y = 4 * (m - .1) * (1 - m); rate = 30; T.hip.y -= .10 * coil;
      T.hip.set(0, lerp(hH * .62, .17, smooth(m, .1, .95)) + .20 * Math.max(0, y), -.22 * e); T.hipR.set(lerp(.55, 1.42, e), 0, 0); T.spine.set(lerp(.3, -.02, e), 0, 0); T.chest.set(-.12 * e, 0, 0);
      T.handL.lerpVectors(T.handL, w1.set(.17, .16, 1.0), e); T.handR.lerpVectors(T.handR, w1.set(-.17, .16, 1.0), e); T.gripL = T.gripR = .15; T.elbowL.set(1, .3, -.3); T.elbowR.set(-1, .3, -.3);
      T.footL.lerp(w1.set(.18, lerp(.3, .08, m), -1.02), e); T.footR.lerp(w1.set(-.18, lerp(.2, .06, m), -1.08), e); T.toeL = T.toeR = 1.2 * e; T.kneeL.set(1, .22, .1); T.kneeR.set(-1, .22, .1); T.look.set(0, .4, 2.5); T.jaw = .5;
    } else if (s.mode === 'grab') {
      const e = smooth(m, 0, .7); T.hip.y -= .06 * e; T.hip.z += .14 * e; T.hipR.x += .2 * e; T.spine.x += .18 * e; rate = 28;
      T.handL.lerp(w1.set(.20, .98, .74), e); T.handR.lerp(w1.set(-.20, .98, .74), e);
    } else if (s.mode === 'ankle') {
      const w = Math.sin(t * 7 + this.seed); rate = 24;
      T.hip.set(.02 * w, .165, -.06); T.hipR.set(1.44, .05 * w, .05 * w); T.spine.set(-.08, 0, 0); T.chest.set(-.14, .06 * w, 0);
      T.handL.copy(tg).add(w1.set(.05, .03, .02)); T.handR.copy(tg).add(w1.set(-.05, .09, -.01)); T.gripL = T.gripR = .95; T.elbowL.set(1, .1, -.2); T.elbowR.set(-1, .1, -.2);
      T.footL.set(.20 + .05 * w, .055, -.93 * k); T.footR.set(-.20, .055 + .05 * Math.max(0, w), -.90 * k); T.toeL = T.toeR = 1.3; T.kneeL.set(1, .22, .1); T.kneeR.set(-1, .22, .1); T.look.copy(tg).setY(.7).setZ(tg.z + .6); T.jaw = .35;
    } else if (s.mode === 'waist') {
      const w = Math.sin(t * 8 + this.seed * 2); rate = 24;
      T.hip.set(0, hH * .70 + .01 * w, -.20); T.hipR.set(.62, .05 * w, 0); T.spine.set(.26, .05 * w, 0); T.chest.set(0, 0, 0);
      T.handL.copy(tg).add(w1.set(.19, 0, .10)); T.handR.copy(tg).add(w1.set(-.17, .07, .13)); T.gripL = T.gripR = .9; T.elbowL.set(1, -.1, -.3); T.elbowR.set(-1, -.1, -.3);
      T.footL.lerp(w1.set(.26, 0, -.18), .6); T.footR.lerp(w1.set(-.26, 0, -.52), .6); T.toeR = .5; if (CLIP) { sample('resist', this.modeT * .55 + this.seed * .3, k, C, 'bounce'); take(T, .45, BODY); take(T, .75, LEGS); T.hip.z -= .10; T.hipR.x = Math.max(T.hipR.x, .12); } T.look.set(.9 * (this.seed % 2 ? 1 : -1), 1.0, .8); T.jaw = .3;
    } else if (s.mode === 'down' || s.mode === 'caught') {
      const up = s.mode === 'down' ? smooth(m, .55, 1) : 0, hold = 1 - up, w = Math.sin(t * 6 + this.seed) * (s.mode === 'caught' ? .5 : .2); rate = 15;
      const Q = { hy: .16, px: 1.40 };
      T.hip.set(0, lerp(T.hip.y, Q.hy, hold), lerp(0, -.1, hold)); T.hipR.set(lerp(T.hipR.x, Q.px, hold), 0, .10 * hold); T.spine.set(lerp(T.spine.x, -.10, hold), 0, 0); T.chest.set(lerp(T.chest.x, -.20, hold), .1 * w, 0);
      T.handL.lerp(w1.set(.30, .08, .92 + .06 * w), hold); T.handR.lerp(w1.set(-.16, .06, s.mode === 'caught' ? 1.18 : .8), hold); T.elbowL.lerp(w1.set(1, .4, -.1), hold); T.elbowR.lerp(w1.set(-1, .4, -.1), hold); T.gripR = lerp(T.gripR, .1 + .4 * Math.abs(w), hold);
      T.footL.lerp(w1.set(.18, .06, -.92), hold); T.footR.lerp(w1.set(-.22, .06 + .10 * Math.max(0, w), -.80), hold); T.toeL = lerp(T.toeL, 1.3, hold); T.toeR = lerp(T.toeR, 1.3, hold);
      T.kneeL.lerp(w1.set(1, .22, .1), hold); T.kneeR.lerp(w1.set(-1, .22, .1), hold); if (hold > .5) T.look.set(0, .55, 2.4);
      if (CLIP && s.mode === 'down' && m > .3) {            // getting up the way a person does: hands, knees, one foot, then up
        const v = clamp((m - .3) / .7, 0, 1), g2 = smooth(v, 0, .14) * (1 - smooth(v, .86, 1)); sample('getup', Math.pow(v, .85), k, C); if (m > .55) for (const n of KEYS) if (g2 < 1 && T[n].isVector3 && n !== 'look') T[n].copy(T[n]); take(T, g2, BODY, ARMS, LEGS); T.look.lerp(C.look, g2 * .7); rate = 22; T.gripL = T.gripR = .2;
      } else if (up > .05 && up < .98) T.hip.y = Math.max(T.hip.y, .45 * up + .16);
    } else if (s.mode === 'win') {                          // thigh slap, then arms up
      const q = this.modeT, sl = q < 1.35, w = Math.abs(Math.sin(q * 8.5)); rate = 20;
      if (sl) { T.hip.y = hH * .86; T.hipR.x = .10; T.spine.x = .12; T.footR.set(-.32, 0, .20); T.footL.set(.24, 0, -.10); T.kneeR.set(-.5, 0, 1); T.handR.set(-.34, .62 + .42 * w, .28); T.elbowR.set(-1, .2, -.5); T.handL.set(.42, 1.05, .10); T.gripR = .05; }
      else { const u = Math.sin(q * 7); T.hip.y = hH * .95 + .03 * Math.abs(u); T.hipR.x = -.05; T.spine.x = -.10; T.chest.x = -.12; T.handR.set(-.24, 2.02 + .06 * u, .06); T.handL.set(.36, 1.95 - .06 * u, .02); T.gripR = 1; T.gripL = 1; T.elbowL.set(1, 0, .2); T.elbowR.set(-1, 0, .2); }
      T.jaw = .75;
    } else if (s.mode === 'cheer') {
      const q = Math.max(0, this.modeT - this.seed * .12), u = Math.sin(q * 6.5 + this.seed), e = smooth(q, 0, .35); rate = 16;
      T.hip.y = lerp(T.hip.y, hH * .95 + .05 * Math.max(0, u), e); T.hipR.x *= 1 - e; T.spine.x = lerp(T.spine.x, -.1, e);
      T.handL.lerp(w1.set(.32, 1.92 + .10 * u, .10), e); T.handR.lerp(w1.set(-.32, 1.92 - .10 * u, .10), e); T.gripL = T.gripR = .9; T.elbowL.set(1, 0, .1); T.elbowR.set(-1, 0, .1); T.jaw = .7;
      if (CLIP && this.seed % 3) { const jump = this.seed % 3 === 1; if (jump) { sample('jump', q / 1.5 + this.seed * .1, k, C, 'loop'); for (const n of ['footL', 'footR']) C[n].y *= .42; C.hip.y -= Math.max(0, C.hip.y - .95 * k) * .58; take(T, e * .95, BODY, LEGS); T.handL.y = Math.max(T.handL.y, C.hip.y + .55); T.handR.y = Math.max(T.handR.y, C.hip.y + .55); } else { sample('joy', q / 4.4 + this.seed * .13, k, C, 'bounce'); take(T, e, BODY, ARMS, LEGS); } }
    } else if (s.mode === 'dejected') {
      const e = smooth(this.modeT, .1 + this.seed * .08, .9 + this.seed * .08), hd = this.seed % 2; rate = 9;
      T.hip.y = lerp(T.hip.y, hH * .955, e); T.spine.x = lerp(T.spine.x, .22, e); T.chest.x = lerp(T.chest.x, .18, e);
      if (hd) { T.handL.lerp(w1.set(.13, 1.68 * k, .10), e); T.handR.lerp(w1.set(-.13, 1.68 * k, .10), e); T.elbowL.set(1, .1, .3); T.elbowR.set(-1, .1, .3); }
      else { T.handL.lerp(w1.set(.21, .98 * k, .08), e); T.handR.lerp(w1.set(-.21, .98 * k, .08), e); T.elbowL.set(1, 0, -.6); T.elbowR.set(-1, 0, -.6); }
      T.look.set(0, .2, 1.6); if (CLIP && this.seed % 2) { sample('sad', this.modeT / 5 + this.seed * .09, k, C, 'bounce'); take(T, e * .9, BODY, ARMS, LEGS); }
    } else if (s.mode === 'sit') {                          // out: squatting at the side, watching
      rate = 8; const e = .5 + .5 * Math.sin(t * .7 + this.seed); T.hip.set(0, .30 * k, -.13); T.hipR.set(.34, 0, 0); T.spine.set(.34 + .04 * e, 0, 0); T.chest.set(.05, 0, 0);
      T.footL.set(.16, 0, .10); T.footR.set(-.16, 0, .07); T.kneeL.set(.38, 1, .7); T.kneeR.set(-.38, 1, .7); T.toeL = T.toeR = 0; T.yawL = .4; T.yawR = -.4; T.handL.set(.11, .43 * k, .56); T.handR.set(-.09, .45 * k, .55); T.elbowL.set(1, .2, 0); T.elbowR.set(-1, .2, 0); T.gripL = T.gripR = .5;
    } else if (s.mode === 'proud') {                        // line-up before the match: chest out, hands on hips
      rate = 7; T.hip.set(.02, hH * .98, 0); T.hipR.set(-.02, 0, 0); T.spine.set(-.03, .08 * Math.sin(t * .8 + this.seed), 0); T.chest.set(-.08 + .02 * Math.sin(t * 1.9), 0, 0); T.handL.set(.24, .99 * k, .05); T.handR.set(-.24, .99 * k, .05); T.elbowL.set(1, 0, -.45); T.elbowR.set(-1, 0, -.45); T.gripL = T.gripR = .6; T.footL.set(.17, 0, .02); T.footR.set(-.17, 0, -.02);
    } else if (s.mode === 'link') {                          // corners and ins hold hands, as real defences do
      const e = .9; if (s.linkL) { this.toLocal(s.linkL, w1); T.handL.lerp(w1, e); T.elbowL.set(.6, -1, -.2); T.gripL = .7; }
      if (s.linkR) { this.toLocal(s.linkR, w1); T.handR.lerp(w1, e); T.elbowR.set(-.6, -1, -.2); T.gripR = .7; }
    }
    if (this.flinch > 0) { this.flinch = Math.max(0, this.flinch - dt * 2.6); const e = this.flinch; T.spine.x -= .35 * e; T.chest.y += .3 * e; T.hip.z -= .10 * e; }
    if (s.jaw !== undefined) T.jaw = Math.max(T.jaw * .6, s.jaw);

    // ---------- ease towards the target pose. Feet that stand on the ground are never eased.
    const q = 1 - Math.exp(-dt * rate), locked = !(ground || s.mode === 'kick' || s.mode === 'reach' || s.mode === 'win' || s.mode === 'waist' || s.mode === 'held' || s.mode === 'cheer' || s.mode === 'dejected' || s.mode === 'sit' || s.mode === 'proud');
    this.footW = (this.footW ?? 0) + ((locked ? 1 : 0) - (this.footW ?? 0)) * (1 - Math.exp(-dt * (locked ? 7 : 30)));
    const sub = Math.max(1, Math.ceil(dt / .009)), h = dt / sub;
    for (const n of KEYS) {
      const a = P[n], b = T[n], z = SPRING[n];
      if (z && this.first) {                              // a soft spring: moves wind up late and settle with a little follow-through
        const v = this.sv[n] ??= V(), w = rate * z[0], d = 2 * z[1] * w; for (let i = 0; i < sub; i++) { v.x += ((b.x - a.x) * w * w - v.x * d) * h; v.y += ((b.y - a.y) * w * w - v.y * d) * h; v.z += ((b.z - a.z) * w * w - v.z * d) * h; a.x += v.x * h; a.y += v.y * h; a.z += v.z * h; } if (n === 'hip') a.y = Math.max(.13, a.y); continue;
      }
      if (a.isVector3) { if (n === 'footL' || n === 'footR') a.lerp(b, Math.max(q, this.footW > .93 ? 1 : this.footW * .6)); else a.lerp(b, this.first ? q : 1); }
      else P[n] += (b - P[n]) * (this.first ? q : 1);
    }
    this.first = true;
    this.B.group.position.copy(this.pos); this.B.group.rotation.y = this.face;
    applyPose(this.B, P);
  }
}

// A short length of cloth hanging from the waist; swings with the body.
export class Tail {
  constructor(actor, material, { len = .44, w = .12, at = V(-.13, .02, .10) } = {}) {
    this.a = actor; this.at = at; this.n = 7; this.w = w; this.seg = len / (this.n - 1);
    this.p = Array.from({ length: this.n }, () => V()); this.o = this.p.map(() => V()); this.ready = false;
    const g = this.g = new THREE.BufferGeometry(), N = this.n; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    const uv = [], ix = []; for (let i = 0; i < N; i++) { uv.push(0, i * .075, .11, i * .075); if (i) { const b = i * 2; ix.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  update(dt) {
    const B = this.a.B, hip = B.bones[B.i.hips], top = w1.copy(this.at).applyMatrix4(hip.matrixWorld), bx = w2.set(1, 0, 0).transformDirection(hip.matrixWorld), fz = w3.set(0, 0, 1).transformDirection(hip.matrixWorld);
    if (!this.ready) { this.p.forEach((p, i) => { p.copy(top); p.y -= i * this.seg; this.o[i].copy(p); }); this.ready = true; }
    const h = Math.min(dt, .033);
    for (let i = 1; i < this.n; i++) { const p = this.p[i], o = this.o[i], x = p.x, y = p.y, z = p.z; p.x += (p.x - o.x) * .94; p.y += (p.y - o.y) * .94 - 9.8 * h * h; p.z += (p.z - o.z) * .94; o.set(x, y, z); }
    this.p[0].copy(top);
    const cx = hip.matrixWorld.elements[12], cz = hip.matrixWorld.elements[14];
    for (let k = 0; k < 4; k++) for (let i = 1; i < this.n; i++) {
      const p = this.p[i], b = this.p[i - 1]; let dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z; const d = Math.hypot(dx, dy, dz) || 1, e = (d - this.seg) / d; p.x -= dx * e; p.y -= dy * e; p.z -= dz * e;
      const ox = p.x - cx, oz = p.z - cz, r = Math.hypot(ox, oz) || 1; if (r < .19 && p.y > .3) { p.x = cx + ox / r * .19; p.z = cz + oz / r * .19; } if (p.y < .02) p.y = .02;
    }
    const P = this.g.attributes.position, N = this.g.attributes.normal;
    for (let i = 0; i < this.n; i++) { const p = this.p[i], q = this.w / 2 * (1 - .18 * (i === 0)); P.setXYZ(i * 2, p.x - bx.x * q, p.y - bx.y * q, p.z - bx.z * q); P.setXYZ(i * 2 + 1, p.x + bx.x * q, p.y + bx.y * q, p.z + bx.z * q); N.setXYZ(i * 2, fz.x, fz.y, fz.z); N.setXYZ(i * 2 + 1, fz.x, fz.y, fz.z); }
    P.needsUpdate = N.needsUpdate = true;
  }
}
