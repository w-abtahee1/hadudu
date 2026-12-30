// Weight and contact. Every player has a loose skeleton of thirteen points that chases his animated pose
// with some muscle strength, falls with gravity, and bumps into the ground, the others and himself.
// It only moves what you see: the rules decide touches and tackles, so online matches stay in step.
import * as THREE from 'three';
import { applyPose } from './human.js';

const PT = ['hips', 'chest', 'neck', 'head', 'foreL', 'handL', 'foreR', 'handR', 'shinL', 'footL', 'shinR', 'footR'], N = PT.length;
const [HIP, CHEST, NECK, HEAD, EL, HL, ER, HR, KL, FL, KR, FR] = PT.map((_, i) => i);
const RAD = [.135, .15, .09, .115, .05, .05, .05, .05, .068, .055, .068, .055], INV = [.55, .5, .9, 1.2, 1.7, 2.3, 1.7, 2.3, 1.2, 1.6, 1.2, 1.6];   // size and lightness
const LINK = [[HIP, CHEST], [CHEST, NECK], [NECK, HEAD], [HIP, NECK], [CHEST, HEAD], [EL, HL], [ER, HR], [KL, FL], [KR, FR], [NECK, EL], [NECK, ER], [HIP, KL], [HIP, KR]];
const BALL = [[HIP], [CHEST], [HEAD], [EL], [ER], [KL], [KR], [HL], [HR], [HIP, CHEST], [HIP, KL], [HIP, KR], [KL, FL], [KR, FR]];             // spheres on points or half way between two
const BR = BALL.map(b => b.length > 1 ? (RAD[b[0]] + RAD[b[1]]) / 2 : RAD[b[0]]);
// how firmly each move holds its shape: 1 is pure animation, 0 a rag
const FIRM = { dive: .34, down: .16, ankle: .42, waist: .55, held: .55, pulled: .42, caught: .13, stretch: .30, grab: .75 };
const q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

export class Rag {
  constructor(actor) {
    this.a = actor; this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.t = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.p = new Float32Array(N * 3); this.len = new Float32Array(LINK.length);
    this.w = 0; this.firm = 1; this.on = false; this.idx = PT.map(n => actor.B.i[n]); this.hit = 0; this.y0 = 0; this.fresh = true; this.grip = null; this.k = actor.B.scale;
  }
  read(dt) {                                                 // where the animation wants every joint, in the world
    const A = this.a, B = A.B, c0 = Math.cos(A.face), s0 = Math.sin(A.face), t = this.t, o = this.o; o.set(t);
    for (let i = 0; i < N; i++) { const w = B.wp[this.idx[i]], j = i * 3; t[j] = A.pos.x + w.x * c0 + w.z * s0; t[j + 1] = w.y; t[j + 2] = A.pos.z - w.x * s0 + w.z * c0; }
    if (this.fresh || Math.hypot(t[0] - o[0], t[2] - o[2]) > 1.2) { this.x.set(t); this.v.fill(0); o.set(t); this.fresh = false; this.w = 0; }
    LINK.forEach(([i, j], l) => { this.len[l] = Math.hypot(t[i * 3] - t[j * 3], t[i * 3 + 1] - t[j * 3 + 1], t[i * 3 + 2] - t[j * 3 + 2]); });
  }
}

const near = [];
export function stepRags(rags, dt, state) {                  // state(i) -> { mode, mt }; returns how hard bodies hit the ground, for dust and sound
  if (dt <= 0) return []; const live = [], hits = [];
  rags.forEach((r, i) => {
    const s = state(i); if (!s) { r.on = false; r.fresh = true; return; }
    let f = FIRM[s.mode] ?? 1; if (s.mode === 'dive') f = s.mt < .35 ? 1 : f; if (s.mode === 'down') f = s.mt < .42 ? f : f + (1 - f) * Math.min(1, (s.mt - .42) / .22); if (s.mode === 'stretch' && s.mt < .3) f = 1;
    const want = f < .99; r.firm += (f - r.firm) * (1 - Math.exp(-dt * (f < r.firm ? 16 : 7))); r.read(dt); const was = r.w;
    if (want) r.w = Math.min(1, r.w + dt * 14); else r.w = Math.max(0, r.w - dt * 3.6);
    if (r.w <= 0) { r.on = false; const inv = 1 / Math.max(dt, .004); for (let j = 0; j < N * 3; j++) { r.v[j] += ((r.t[j] - r.o[j]) * inv - r.v[j]) * .5; r.x[j] = r.t[j]; } return; }
    r.on = true; r.grip = s.grip || null; live.push(r);
  });
  if (!live.length) return hits; const n = Math.max(1, Math.min(6, Math.ceil(dt / .0085))), h = dt / n;
  for (let s = 0; s < n; s++) {
    const f = (s + 1) / n;
    for (const r of live) {
      const { x, v, p, t, o } = r, m = r.firm, stiff = 1 - Math.exp(-h * (5 + 62 * m * m)), damp = Math.exp(-h * (1.1 + 5 * m)), g = 9.8 * (1 - m * m * .85);
      p.set(x);
      for (let i = 0; i < N; i++) { const j = i * 3; for (let k = 0; k < 3; k++) { v[j + k] *= damp; if (k === 1) v[j + 1] -= g * h; const goal = o[j + k] + (t[j + k] - o[j + k]) * f; x[j + k] += v[j + k] * h; x[j + k] += (goal - x[j + k]) * stiff * (k === 1 && m < .3 ? .55 : 1); } }
    }
    for (let it = 0; it < 4; it++) {
      for (const r of live) {
        const { x, len } = r;
        for (let l = 0; l < LINK.length; l++) { const [i, j] = LINK[l], A = i * 3, B = j * 3, dx = x[B] - x[A], dy = x[B + 1] - x[A + 1], dz = x[B + 2] - x[A + 2], d = Math.hypot(dx, dy, dz) || 1e-5, L = len[l], lo = l >= 9 ? L * .82 : L, hi = l >= 9 ? L * 1.12 : L, e = d > hi ? d - hi : d < lo ? d - lo : 0; if (!e) continue; const wa = INV[i], wb = INV[j], q0 = e / d / (wa + wb) * (l < 5 ? 1 : .9); x[A] += dx * q0 * wa; x[A + 1] += dy * q0 * wa; x[A + 2] += dz * q0 * wa; x[B] -= dx * q0 * wb; x[B + 1] -= dy * q0 * wb; x[B + 2] -= dz * q0 * wb; }
        if (r.grip) for (const [hand, other, pt] of r.grip) { const P = other.on ? other.x : other.t, A = hand * 3, B = pt * 3, dx = P[B] - x[A], dy = P[B + 1] - x[A + 1], dz = P[B + 2] - x[A + 2], d = Math.hypot(dx, dy, dz) || 1e-5, e = Math.max(0, d - .13) / d; x[A] += dx * e * .8; x[A + 1] += dy * e * .8; x[A + 2] += dz * e * .8; if (other.on) { P[B] -= dx * e * .07; P[B + 1] -= dy * e * .07; P[B + 2] -= dz * e * .07; } }   // a grip pulls both ways
      }
      if (it % 2 === 0) for (let i = 0; i < rags.length; i++) {                     // bodies do not pass through each other
        const A = rags[i]; if (!A.on && !A.solid) continue;
        for (let j = i + 1; j < rags.length; j++) {
          const B = rags[j]; if ((!B.on && !B.solid) || (!A.on && !B.on)) continue; const ax = A.on ? A.x : A.t, bx = B.on ? B.x : B.t; if (Math.hypot(ax[0] - bx[0], ax[2] - bx[2]) > 2.1) continue;
          for (let u = 0; u < BALL.length; u++) for (let w = 0; w < BALL.length; w++) {
            const U = BALL[u], W = BALL[w], u0 = U[0] * 3, u1 = (U[1] ?? U[0]) * 3, w0 = W[0] * 3, w1 = (W[1] ?? W[0]) * 3, dx = (bx[w0] + bx[w1] - ax[u0] - ax[u1]) / 2; const R = (BR[u] + BR[w]) * .92; if (dx > R || dx < -R) continue; const dz = (bx[w0 + 2] + bx[w1 + 2] - ax[u0 + 2] - ax[u1 + 2]) / 2; if (dz > R || dz < -R) continue; const dy = (bx[w0 + 1] + bx[w1 + 1] - ax[u0 + 1] - ax[u1 + 1]) / 2, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R || d2 < 1e-7) continue;
            if (u >= 7 && u < 9 || w >= 7 && w < 9) continue;                       // hands may hold on
            const d = Math.sqrt(d2), e = (R - d) / d * .5, ka = A.on ? B.on ? .5 : 1 : 0, kb = B.on ? A.on ? .5 : 1 : 0;
            if (ka) for (const z of u0 === u1 ? [u0] : [u0, u1]) { ax[z] -= dx * e * ka; ax[z + 1] -= dy * e * ka; ax[z + 2] -= dz * e * ka; }
            if (kb) for (const z of w0 === w1 ? [w0] : [w0, w1]) { bx[z] += dx * e * kb; bx[z + 1] += dy * e * kb; bx[z + 2] += dz * e * kb; }
          }
        }
      }
      for (const r of live) for (let i = 0; i < N; i++) { const j = i * 3 + 1, R = RAD[i] * r.k; if (r.x[j] < R) { const fall = (r.p[j] - r.x[j]) / h; if (it === 0 && fall > 1.5 && (i === HIP || i === CHEST || i === KL || i === KR) && r.p[j] > R + .002) hits.push({ r, x: r.x[j - 1], z: r.x[j + 1], v: fall }); r.x[j] = R; const fr = 1 - Math.exp(-h * 26); r.x[j - 1] += (r.p[j - 1] - r.x[j - 1]) * fr; r.x[j + 1] += (r.p[j + 1] - r.x[j + 1]) * fr; } }
    }
    for (const r of live) for (let j = 0; j < N * 3; j++) { const v = (r.x[j] - r.p[j]) / h; r.v[j] = v > 9 ? 9 : v < -9 ? -9 : v; }
  }
  return hits;
}

// put the loose skeleton back on the body
export function wear(r) {
  const A = r.a, B = A.B, P = A.P, e = r.w * r.w * (3 - 2 * r.w), c0 = Math.cos(A.face), s0 = Math.sin(A.face);
  const at = (i, out) => { const j = i * 3, x = r.t[j] + (r.x[j] - r.t[j]) * e - A.pos.x, y = r.t[j + 1] + (r.x[j + 1] - r.t[j + 1]) * e, z = r.t[j + 2] + (r.x[j + 2] - r.t[j + 2]) * e - A.pos.z; return out.set(x * c0 - z * s0, y, x * s0 + z * c0); };
  const Q = r.Q ??= structuredCloneP(P); copyP(P, Q); const I = B.i;
  a.copy(B.wp[I.neck]).sub(B.wp[I.hips]).normalize(); at(HIP, Q.hip); at(NECK, b).sub(Q.hip).normalize(); B.tilt = q.setFromUnitVectors(a, b);
  for (const [S, h, l, f, k] of [['L', HL, EL, FL, KL], ['R', HR, ER, FR, KR]]) {
    at(h, Q['hand' + S]); at(l, c).sub(a.copy(Q['hand' + S]).add(at(NECK, b)).multiplyScalar(.5)); if (c.lengthSq() > 1e-4) Q['elbow' + S].lerp(c.normalize(), e);
    const ank = B.wp[I['foot' + S]], ft = Q['foot' + S]; at(f, b); ft.add(a.copy(b).sub(ank)); ft.y = Math.max(ft.y, 0); at(k, c).sub(a.copy(b).add(Q.hip).multiplyScalar(.5)); if (c.lengthSq() > 1e-4) Q['knee' + S].lerp(c.normalize(), e);
  }
  applyPose(B, Q); B.tilt = null;
}
const structuredCloneP = P => Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.isVector3 ? v.clone() : v])), copyP = (P, Q) => { for (const k in P) if (P[k].isVector3) Q[k].copy(P[k]); else Q[k] = P[k]; };
export const POINT = { hips: HIP, chest: CHEST, footL: FL, footR: FR, handL: HL, handR: HR };
