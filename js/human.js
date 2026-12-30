// Human bodies: loads the shared meshes, builds a skeleton, and poses it with
// simple inverse kinematics. Bodies come from MakeHuman's CC0 base mesh.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function loadHumans(url) {
  const d = await (await fetch(url)).json();
  for (const k in d.parts) {
    const p = d.parts[k];
    const uv16 = new Uint16Array(bytes(p.uv).buffer), uv = new Float32Array(uv16.length);
    for (let i = 0; i < uv.length; i++) uv[i] = uv16[i] / 65535 * 4 - .5;
    p.uv = uv; p.si = bytes(p.si); p.sw = bytes(p.sw);
    if (p.face) p.face = { i: new Uint16Array(bytes(p.face.i).buffer), d: new Int8Array(bytes(p.face.d).buffer) };
    p.lod = p.lod.map(l => new Uint16Array(bytes(l).buffer));
    for (const v in p.v) {
      const q = new Int16Array(bytes(p.v[v].p).buffer), pos = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) pos[i] = q[i] / 10000;
      p.v[v] = { pos, nrm: new Int8Array(bytes(p.v[v].n).buffer) };
    }
  }
  return d;
}

const geoCache = new Map();
export function geometry(data, part, variant, lod) {
  const p = data.parts[part], key = part + variant + lod + (data.id || '');
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.v[variant].pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.v[variant].nrm, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(p.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(p.sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(p.lod[Math.min(lod, p.lod.length - 1)], 1));
  if (p.face) {                              // expressions: blink, strain, joy, hurt
    const sc = p.v[variant].pos, H = sc.reduce((m, v, i) => i % 3 === 1 && v > m ? v : m, 0) / 1.75; g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = [];
    for (let f = 0; f < 4; f++) { const P = new Float32Array(sc.length), N = new Float32Array(sc.length); p.face.i.forEach((v, a) => { for (let j = 0; j < 3; j++) { P[v * 3 + j] = p.face.d[a * 24 + f * 6 + j] / 5000 * H; N[v * 3 + j] = p.face.d[a * 24 + f * 6 + 3 + j] / 63; } }); g.morphAttributes.position.push(new THREE.BufferAttribute(P, 3)); g.morphAttributes.normal.push(new THREE.BufferAttribute(N, 3)); }
  }
  geoCache.set(key, g);
  return g;
}
// every triangle becomes four, pushed out to the curve its normals suggest
function round(g) {
  const A = g.attributes, P = A.position.array, N = A.normal.array, uv = A.uv.array, si = A.skinIndex.array, sw = A.skinWeight.array, ix = g.index.array, n = A.position.count, p = [...P], nn = [...N], u = [...uv], s = [...si], w = [...sw], I = [], mid = new Map(); let c = n;
  const M = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; if (mid.has(k)) return mid.get(k); const q = [0, 1, 2].map(j => (P[a * 3 + j] + P[b * 3 + j]) / 2), na = [0, 1, 2].map(j => N[a * 3 + j] / 127), nb = [0, 1, 2].map(j => N[b * 3 + j] / 127), da = q.reduce((t, v, j) => t + (v - P[a * 3 + j]) * na[j], 0), db = q.reduce((t, v, j) => t + (v - P[b * 3 + j]) * nb[j], 0); let nm = na.map((v, j) => v + nb[j]); const L = Math.hypot(...nm) || 1; nm = nm.map(v => v / L);
    p.push(...q.map((v, j) => v - .5 * (da * na[j] + db * nb[j]) * .75)); nn.push(...nm.map(v => Math.round(v * 127))); u.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); for (let j = 0; j < 4; j++) { s.push(si[a * 4 + j]); w.push(sw[a * 4 + j]); } mid.set(k, c); return c++; };
  for (let t = 0; t < ix.length; t += 3) { const [a, b, d] = [ix[t], ix[t + 1], ix[t + 2]], x = M(a, b), y = M(b, d), z = M(d, a); I.push(a, x, z, x, b, y, z, y, d, x, y, z); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); o.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nn), 3, true)); o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); o.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(s), 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(w), 4, true)); o.setIndex(I); return o;
}
// The same patch of scalp many times over, each layer a little further out: cut into strands by the hair material
export function shells(data, part, variant, layers) {
  const g0 = layers > 10 ? round(geometry(data, part, variant, 0)) : geometry(data, part, variant, 0), n = g0.attributes.position.count, ix = g0.index.array, g = new THREE.BufferGeometry(), edge = new Float32Array(n).fill(9), pos = g0.attributes.position.array;
  const weld = new Map(), id = new Int32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(j => Math.round(pos[i * 3 + j] * 5000)).join(); if (!weld.has(k)) weld.set(k, i); id[i] = weld.get(k); }
  const E = new Map(); for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const u = id[ix[t + e]], v = id[ix[t + (e + 1) % 3]], k = u < v ? u * 65536 + v : v * 65536 + u; E.set(k, (E.get(k) || 0) + 1); }
  for (const [k, c] of E) if (c === 1) { edge[Math.floor(k / 65536)] = 0; edge[k % 65536] = 0; }
  for (let it = 0; it < 7; it++) for (const k of E.keys()) { const u = Math.floor(k / 65536), v = k % 65536, d = Math.hypot(pos[u * 3] - pos[v * 3], pos[u * 3 + 1] - pos[v * 3 + 1], pos[u * 3 + 2] - pos[v * 3 + 2]); edge[u] = Math.min(edge[u], edge[v] + d); edge[v] = Math.min(edge[v], edge[u] + d); }
  for (const [n_, a] of Object.entries(g0.attributes)) { const A = new a.array.constructor(a.array.length * layers); for (let l = 0; l < layers; l++) A.set(a.array, l * a.array.length); g.setAttribute(n_, new THREE.BufferAttribute(A, a.itemSize, a.normalized)); }
  const S = new Float32Array(n * layers * 2), I = new Uint32Array(ix.length * layers); for (let l = 0; l < layers; l++) { for (let i = 0; i < n; i++) { S[(l * n + i) * 2] = l / (layers - 1); S[(l * n + i) * 2 + 1] = edge[id[i]]; } for (let i = 0; i < ix.length; i++) I[l * ix.length + i] = ix[i] + l * n; }
  g.setAttribute('aShell', new THREE.BufferAttribute(S, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

// ---- small maths helpers, reused to avoid garbage
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const m1 = new THREE.Matrix4(), a = V(), b = V(), c = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V();
const UP = V(0, 1, 0);

function basis(out, dir, pole) {           // y along dir, z towards pole
  b.copy(dir).normalize();
  c.copy(pole).addScaledVector(b, -pole.dot(b));
  if (c.lengthSq() < 1e-8) c.set(b.y, b.z, b.x).addScaledVector(b, -(b.y * b.x + b.z * b.y + b.x * b.z));
  c.normalize(); a.crossVectors(b, c);
  m1.makeBasis(a, b, c);
  return out.setFromRotationMatrix(m1);
}

export class Body {
  constructor(data, variant) {
    this.data = data; this.variant = variant;
    const N = data.bones, J = data.joints[variant];
    this.group = new THREE.Group();
    this.bones = N.map(n => { const o = new THREE.Bone(); o.name = n; return o; });
    this.i = Object.fromEntries(N.map((n, i) => [n, i]));
    this.rest = J.map(j => V(...j));
    this.off = J.map((j, i) => { const p = data.parent[i]; return p === null ? V(...j) : V(...j).sub(V(...J[p])); });
    this.bones.forEach((o, i) => {
      const p = data.parent[i];
      o.position.copy(this.off[i]); (p === null ? this.group : this.bones[p]).add(o);
    });
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    this.wq = N.map(() => new THREE.Quaternion());   // rotation in body space
    this.wp = N.map(() => V());                      // joint position in body space
    this.meshes = [];
    const R = n => this.rest[this.i[n]];
    this.limb = {};
    for (const s of 'LR') {
      this.limb['arm' + s] = this.mkLimb('arm' + s, 'fore' + s, 'hand' + s, V(0, -.25, -1));
      this.limb['leg' + s] = this.mkLimb('thigh' + s, 'shin' + s, 'foot' + s, V(0, 0, 1));
    }
    this.curl = Object.fromEntries('LR'.split('').map(s => [s, data.curl[variant][s].map(a => V(...a))]));
    this.hipH = R('hips').y; this.ankH = R('footL').y;
    this.scale = this.hipH / .95;
  }
  mkLimb(u, l, e, pole) {
    const A = this.rest[this.i[u]], B = this.rest[this.i[l]], C = this.rest[this.i[e]];
    const d1 = B.clone().sub(A), d2 = C.clone().sub(B);
    return { u: this.i[u], l: this.i[l], e: this.i[e], L1: d1.length(), L2: d2.length(),
      r1: basis(new THREE.Quaternion(), d1, pole).invert(), r2: basis(new THREE.Quaternion(), d2, pole).invert() };
  }
  add(part, material, lod = 0, shadow = true, layers = 0) {
    const m = new THREE.SkinnedMesh(layers ? shells(this.data, part, this.variant, layers) : geometry(this.data, part, this.variant, lod), material);
    m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;
    this.group.add(m); this.meshes.push(m); m.userData.part = part;
    return m;
  }
  mouth(ivory, dark) {                       // two rows of teeth and the dark behind them; you only see them when he opens his mouth
    const [ux, uy, uz, lx, ly, lz, cx] = this.data.mouth[this.variant], hw = Math.min(.030, cx * .50), at = (bone, m, y, z) => { const r = this.rest[this.i[bone]]; m.position.set(-r.x, y - r.y, z - r.z); this.bones[this.i[bone]].add(m); m.frustumCulled = false; };
    const row = (h, dir) => { const p = [], c = [], ix = [], n = 40; for (let i = 0; i <= n; i++) { const a = (i / n - .5) * 2.5, x = Math.sin(a) * hw, z = Math.cos(a) * hw * .80 - hw * .80, gap = i % 4 === 0 ? .42 : 1, f = gap * (1 - .35 * Math.abs(i / n - .5) * 2); for (const [y, k] of [[0, .78], [-dir * h * .55, 1], [-dir * h * (i % 4 === 0 ? .86 : 1), .92]]) { p.push(x, y, z + (y ? .0006 : 0)); c.push(f * k, f * k * .97, f * k * .88); } if (i) { const q = i * 3; for (const e of [0, 1]) ix.push(q - 3 + e, q - 2 + e, q + e, q + e, q - 2 + e, q + 1 + e); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, ivory); };
    at('head', row(.0088, 1), uy + .0035, uz - .0105); at('jaw', row(.0075, -1), ly - .0075, lz - .0095); const b = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), dark); b.scale.set(hw * 1.05, .024, .016); at('head', b, (uy + ly) / 2 - .006, uz - .0265);
  }
  // rotation given in body space; children positions follow from parents
  set(i, quat) { this.wq[i].copy(quat); }
  place(i) {
    const p = this.data.parent[i];
    this.wp[i].copy(this.off[i]).applyQuaternion(this.wq[p]).add(this.wp[p]);
  }
  ik(limb, target, pole, reachMax = .999) {   // two-bone; target and pole in body space
    const L = this.limb[limb], A = this.wp[L.u];
    t1.copy(target).sub(A);
    let d = t1.length(); const mx = (L.L1 + L.L2) * reachMax, mn = Math.abs(L.L1 - L.L2) + .06;
    if (d < 1e-5) { t1.set(0, -1, 0); d = 1; } else t1.divideScalar(d);
    d = Math.min(mx, Math.max(mn, d));
    const x = (L.L1 * L.L1 - L.L2 * L.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L.L1 * L.L1 - x * x));
    t2.copy(pole).addScaledVector(t1, -pole.dot(t1));
    if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z);
    t2.normalize();
    t3.copy(t1).multiplyScalar(x).addScaledVector(t2, h);              // elbow, from A
    basis(this.wq[L.u], t3, t2).multiply(L.r1);
    t4.copy(t1).multiplyScalar(d).sub(t3);                             // lower segment
    basis(this.wq[L.l], t4, t2).multiply(L.r2);
    this.wp[L.l].copy(A).add(t3); this.wp[L.e].copy(A).addScaledVector(t1, d);
  }
  commit() {                                  // write local bone transforms
    const par = this.data.parent;
    for (let i = 0; i < this.bones.length; i++) {
      const p = par[i], o = this.bones[i];
      if (p === null) { o.position.copy(this.wp[i]); o.quaternion.copy(this.wq[i]); }
      else o.quaternion.copy(q1.copy(this.wq[p]).invert()).multiply(this.wq[i]);
    }
  }
  bake(parts) {                               // static copy in the current pose, for the crowd
    this.group.updateMatrixWorld(true); this.skeleton.update();
    const out = [];
    for (const m of this.meshes) {
      const n = m.geometry.attributes.position.count, P = new Float32Array(n * 3), v = V();
      const inv = m1.copy(this.group.matrixWorld).invert().clone();
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(m.geometry.attributes.position, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); v.toArray(P, i * 3); }
      out.push({ part: m.userData.part, pos: P, uv: m.geometry.attributes.uv.array, index: m.geometry.index.array });
    }
    return out;
  }
}

const e1 = new THREE.Euler();
export const quat = (x, y, z, o = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
const setE = (q, x, y, z) => q.setFromEuler(e1.set(x, y, z, 'YXZ'));

// Pose: every value is in body space (x left, y up, z forward), metres and radians.
export function newPose() {
  return { hip: V(0, .95, 0), hipR: V(), spine: V(), chest: V(), look: V(0, 1.5, 4), jaw: 0,
    footL: V(.14, 0, 0), footR: V(-.14, 0, 0), toeL: 0, toeR: 0, yawL: .15, yawR: -.15,
    handL: V(.35, .95, .3), handR: V(-.35, .95, .3), elbowL: V(.6, -.3, -.8), elbowR: V(-.6, -.3, -.8),
    kneeL: V(.25, 0, 1), kneeR: V(-.25, 0, 1), gripL: .35, gripR: .35, palmL: 0, palmR: 0 };
}
const hq = new THREE.Quaternion(), tmp = V(), tmp2 = V(), fq = new THREE.Quaternion();

export function applyPose(B, p) {
  const I = B.i, k = B.scale;
  B.wp[I.hips].copy(p.hip); setE(B.wq[I.hips], p.hipR.x, p.hipR.y, p.hipR.z); if (B.tilt) B.wq[I.hips].premultiply(B.tilt);
  B.place(I.spine); B.wq[I.spine].copy(B.wq[I.hips]).multiply(setE(q2, p.spine.x, p.spine.y, p.spine.z));
  B.place(I.chest); B.wq[I.chest].copy(B.wq[I.spine]).multiply(setE(q2, p.chest.x, p.chest.y, p.chest.z));
  // neck and head turn towards the look target, limited by the chest
  B.place(I.neck);
  tmp.copy(p.look).sub(B.wp[I.neck]).applyQuaternion(q3.copy(B.wq[I.chest]).invert());
  const yaw = THREE.MathUtils.clamp(Math.atan2(tmp.x, tmp.z), -1.15, 1.15);
  const pit = THREE.MathUtils.clamp(-Math.atan2(tmp.y - .1, Math.hypot(tmp.x, tmp.z)), -.95, .6);
  B.wq[I.neck].copy(B.wq[I.chest]).multiply(setE(q2, pit * .45, yaw * .4, 0));
  B.place(I.head); B.wq[I.head].copy(B.wq[I.chest]).multiply(setE(q2, pit, yaw, 0));
  B.place(I.jaw); B.wq[I.jaw].copy(B.wq[I.head]).multiply(setE(q2, p.jaw * .32, 0, 0));
  for (const s of 'LR') {
    const sg = s === 'L' ? 1 : -1, hand = p['hand' + s];
    // shoulder follows a raised or reaching arm a little
    B.place(I['clav' + s]);
    tmp.copy(hand).sub(B.wp[I['clav' + s]]).applyQuaternion(q3.copy(B.wq[I.chest]).invert()).normalize();
    B.wq[I['clav' + s]].copy(B.wq[I.chest]).multiply(setE(q2, 0, -sg * Math.max(0, tmp.z) * .28, sg * Math.max(0, tmp.y + .1) * .42));
    B.place(I['arm' + s]);
    B.ik('arm' + s, hand, p['elbow' + s]);
    const h = I['hand' + s], f = I['fore' + s];
    B.wq[h].copy(B.wq[f]).multiply(setE(q2, 0, 0, 0));
    // fingers fold about the line of the knuckles, a little at each joint; the thumb folds across the palm
    const g = p['grip' + s], [fa, ta] = B.curl[s], bend = (c, par, ax, r) => { B.place(I[c + s]); B.wq[I[c + s]].copy(B.wq[I[par + s]]).multiply(q2.setFromAxisAngle(ax, r)); };
    bend('fing', 'hand', fa, .10 + g * 1.05); bend('fing2', 'fing', fa, .14 + g * 1.35); bend('fing3', 'fing2', fa, .10 + g * .85);
    bend('thumb', 'hand', ta, .06 + g * .55); bend('thumb2', 'thumb', ta, .08 + g * .7);
    // legs: the target is the sole under the ankle
    B.place(I['thigh' + s]);
    const foot = p['foot' + s], tp = p['toe' + s], yw = p['yaw' + s];
    setE(fq, tp, yw, 0);
    tmp.set(0, B.ankH, -.0).applyQuaternion(fq);
    if (tp > 0) { tmp2.set(0, 0, .13 * k).applyQuaternion(fq); tmp.y += Math.max(0, -tmp2.y); }  // heel up, ball stays down
    tmp.add(foot);
    B.ik('leg' + s, tmp, p['knee' + s]);
    B.wq[I['foot' + s]].copy(fq);
    B.wq[I['toe' + s]].copy(fq).multiply(setE(q2, tp > 0 ? -tp * .85 : 0, 0, 0));
  }
  B.commit();
}
