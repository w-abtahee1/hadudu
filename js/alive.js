// The small things that make a body look alive: faces, blinking, hair and cloth that lag behind, sweat, mud.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), { clamp } = THREE.MathUtils, p0 = V(), a0 = V(), q = new THREE.Quaternion(), t0 = V();
//            strain, joy, hurt
const MOOD = { held: [.9, 0, .25], waist: [.95, 0, 0], ankle: [1, 0, 0], stretch: [.85, 0, .1], reach: [.6, 0, 0], kick: [.65, 0, 0], dive: [.8, 0, 0], grab: [.8, 0, 0], dodge: [.55, 0, 0], win: [0, 1, 0], cheer: [0, .95, 0], caught: [.45, 0, .9], down: [.25, 0, .75], dejected: [0, 0, .8], sit: [0, 0, .15], proud: [.10, .08, 0] };

export class Alive {
  constructor(actor, seed) {
    const B = actor.B; this.a = actor; this.seed = seed; this.body = B.meshes.find(m => m.userData.part === 'body'); this.blink = 1 + seed % 5; this.shut = 0; this.f = [0, 0, 0]; this.lo = null; this.sweat = .25; this.mud = 0; this.dirt = .12;
    this.cloth = B.meshes.filter(m => m.material.userData.u?.uSwing).map(m => m.material.userData.u); this.hair = B.meshes.filter(m => m.material.userData.u?.uSway).map(m => m.material.userData.u); this.skin = B.meshes.filter(m => m.material.userData.u?.uSweat).map(m => m.material.userData.u);
    this.mk = n => ({ i: B.i[n], p: V(), v: V(), s: V(), sv: V(), on: false }); this.hip = this.mk('hips'); this.head = this.mk('head'); this.tug = 0; this.tugP = V(); this.tugD = V();
  }
  lag(b, dt, k, d, gain, out) {                              // a spring that trails behind a bone, returned in that bone's own directions
    const M = this.a.B.bones[b.i].matrixWorld; p0.setFromMatrixPosition(M); if (!b.on || p0.distanceTo(b.p) > .8) { b.p.copy(p0); b.v.set(0, 0, 0); b.s.set(0, 0, 0); b.sv.set(0, 0, 0); b.on = true; }
    const h = Math.max(dt, .004); a0.copy(p0).sub(b.p).divideScalar(h); b.p.copy(p0); t0.copy(a0).sub(b.v).divideScalar(h).clampLength(0, 90); b.v.copy(a0);
    const n = Math.max(1, Math.ceil(dt / .01)), e = dt / n; for (let i = 0; i < n; i++) { b.sv.addScaledVector(b.s, -k * e).addScaledVector(t0, -gain * e).multiplyScalar(Math.exp(-d * e)); b.s.addScaledVector(b.sv, e); }
    b.s.addScaledVector(b.v, 0).clampLength(0, .10); return out.copy(b.s).applyQuaternion(q.setFromRotationMatrix(M).invert());
  }
  update(dt, s, c) {                                         // c: { wet, work, grab: world position of a hand that has his shirt, or null }
    if (dt <= 0) return; const e = (a, b, r) => a + (b - a) * (1 - Math.exp(-dt * r)), sp = Math.hypot(s.vx, s.vz), m = MOOD[s.mode] || [.10 + clamp((sp - 2.5) / 3, 0, 1) * .45, 0, 0];
    for (let i = 0; i < 3; i++) this.f[i] = e(this.f[i], Math.max(m[i], i === 2 ? this.a.flinch * .8 : 0), 9);
    this.blink -= dt; if (this.blink < 0) { this.shut = 1; this.blink = 1.4 + Math.random() * 3.6; } this.shut = Math.max(0, this.shut - dt * 6.5); const w = this.body?.morphTargetInfluences, live = Math.sin(this.a.t * 5.3 + this.seed) * .10;
    if (w) { w[0] = Math.max(Math.sin(Math.min(1, this.shut) * Math.PI), s.mode === 'caught' ? .55 : 0) * .96; w[1] = clamp(this.f[0] * (1 + live), 0, 1.05); w[2] = clamp(this.f[1] * (1 + live), 0, 1.05); w[3] = clamp(this.f[2] * (1 + live), 0, 1.05); }
    this.lag(this.hip, dt, 240, 7, .55, t0); for (const u of this.cloth) { u.uSwing.value.copy(t0); u.uSwing.value.y = clamp(t0.y, -.03, .05); }
    if (this.hair.length) { this.lag(this.head, dt, 420, 9, .30, t0); t0.multiplyScalar(.30); for (const u of this.hair) { u.uSway.value.copy(t0); u.uWet.value = c.wet; } }
    // a hand on the shirt: the cloth is pulled out towards it
    this.tug = e(this.tug, c.grab ? 1 : 0, c.grab ? 10 : 5); if (c.grab) { const M = this.a.B.bones[this.hip.i].matrixWorld; p0.copy(c.grab).sub(t0.setFromMatrixPosition(M)).applyQuaternion(q.setFromRotationMatrix(M).invert()); p0.y = 0; if (p0.lengthSq() < 1e-4) p0.set(0, 0, 1); p0.normalize(); this.tugD.lerp(p0, .2); const k = this.a.k; this.tugP.set(this.tugD.x * .165 * k, 1.20 * k, this.tugD.z * .125 * k + .03); }
    for (const u of this.cloth) { u.uTug.value.set(this.tugP.x, this.tugP.y, this.tugP.z, this.tug); u.uTugD.value.copy(this.tugD).multiplyScalar(.075); u.uTugD.value.y = .01; }
    // work makes you sweat; the ground leaves its mark
    const lying = s.mode === 'down' || s.mode === 'caught' || s.mode === 'ankle' || s.mode === 'dive' || s.mode === 'stretch'; this.sweat = clamp(this.sweat + dt * (sp * .0016 + (MOOD[s.mode] ? .004 : 0)), .25, 1.15);
    if (lying) { this.dirt = Math.min(1, this.dirt + dt * .10); if (c.wet > .3) this.mud = Math.min(1, this.mud + dt * .22); } else if (c.wet > .3) this.mud = clamp(this.mud + dt * (sp > 2 ? .012 : -.004), 0, 1);
    const mud = c.wet > .3 ? this.mud : 0; for (const u of this.skin) { u.uSweat.value = this.sweat; u.uWet.value = c.wet; u.uMud.value = mud; } for (const u of this.cloth) { u.uWet.value = Math.max(c.wet, this.sweat * .16); u.uMud.value = mud; u.uDust.value = c.wet > .3 ? .05 : .10 + this.dirt * .75; }
  }
  clean() { this.mud = 0; this.dirt = .12; this.sweat = .25; }
}
