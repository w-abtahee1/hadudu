// The court under the players' feet: footprints and drag marks that stay, wet mud, puddles with reflections, and rain.
import * as THREE from 'three';
import { canvasTex, rng } from './looks.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S0 = 15, X0 = -7.5, Z0 = -6.5;

export class Ground {
  constructor(gl, court, low) {
    this.gl = gl; this.low = low; this.q = []; this.max = low ? 24 : 64; const n = low ? 640 : 1536;
    this.rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.dirty = true;
    const tex = canvasTex(384, 128, x => {                  // left foot, right foot, soft smear: red is how deep, green the lip pushed up around it
      const foot = (cx, m, c, g) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx + 3 * m, 86, 15 + g, 21 + g, 0, 0, 7); x.ellipse(cx - 1 * m, 48, 19 + g, 20 + g, .15 * m, 0, 7); x.fill(); x.beginPath(); x.ellipse(cx + 8 * m, 66, 10 + g, 26 + g, 0, 0, 7); x.fill(); for (let t = 0; t < 5; t++) { x.beginPath(); x.arc(cx + m * (-16 + t * 9), 21 + t * t * 1.1, (t ? 5.2 - t * .4 : 7.5) + g * .7, 0, 7); x.fill(); } };
      x.fillStyle = '#000'; x.fillRect(0, 0, 384, 128); x.filter = 'blur(3px)'; foot(64, 1, '#00ff00', 5); foot(192, -1, '#00ff00', 5); x.filter = 'blur(1.6px)'; foot(64, 1, '#ff0000', -1); foot(192, -1, '#ff0000', -1); x.filter = 'none';
      const r = rng(4); for (let i = 0; i < 46; i++) { const a = r() * 7, d = Math.sqrt(r()) * 40, g = x.createRadialGradient(320 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0, 320 + Math.cos(a) * d, 64 + Math.sin(a) * d, 7 + r() * 15); g.addColorStop(0, 'rgba(150,60,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(256, 0, 128, 128); }
    }, { srgb: false });
    const g = new THREE.PlaneGeometry(1, 1); this.iK = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2); g.setAttribute('iK', this.iK);
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, vertexShader: 'attribute vec2 iK; varying vec2 u; varying float a; void main(){ u = vec2((uv.x + iK.x) / 3., uv.y); a = iK.y; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 u; varying float a; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb * a, 1.); }', blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false }), this.max); this.m.frustumCulled = false;
    this.sc = new THREE.Scene().add(this.m); this.cam = new THREE.OrthographicCamera(0, S0, S0, 0, -1, 1); this.o = new THREE.Object3D();
    const u = this.u = { uPr: { value: this.rt.texture }, uWet: { value: 0 }, uRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 / n } }, m = court.material;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vR; uniform mat4 uRefM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vR = uRefM * vec4(vW, 1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vR; uniform sampler2D uPr, uRef; uniform float uWet, uRefOn, uT, uPx;
        float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
        vec2 rip(vec2 p, float s){ p *= s; vec2 c = floor(p), f = fract(p) - .5; float h = gh(c + s), t = fract(uT * (.9 + .5 * h) + h * 7.); c = floor(uT * (.9 + .5 * h) + h * 7.) + c; vec2 o = f - (vec2(gh(c + 3.), gh(c + 9.)) - .5) * .5; float d = length(o), w = d - t * .42; return o / max(d, .01) * sin(w * 70.) * smoothstep(.07, .0, abs(w)) * (1. - t) * (1. - t); }
        vec3 kPr; float kPud, kMud;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 pu = (vW.xz - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${S0.toFixed(1)}; vec2 ed = step(vec2(.004), pu) * step(pu, vec2(.996)); kPr = texture2D(uPr, pu).rgb * ed.x * ed.y;
        float lime = smoothstep(.42, .72, dot(diffuseColor.rgb, vec3(.33))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50,.335,.205), lime * (max(kPr.r, kPr.g * .6) * .62 + uWet * .22));
        diffuseColor.rgb *= (1. - .34 * kPr.r) * (1. + .14 * kPr.g * (1. - kPr.r));
        float low = gn(vW.xz * .62 + 3.) * .62 + gn(vW.xz * 1.7) * .28 + gn(vW.xz * 5.) * .10; kPud = uWet * max(smoothstep(.50, .575, low), smoothstep(.35, .8, kPr.r) * .85 * step(.02, uWet)); kMud = uWet * (1. - kPud);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.235,.185,.150) * (.75 + .5 * gn(vW.xz * 2.6)), uWet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.060,.043,.030), kPud * .78);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .40 - .16 * gn(vW.xz * 9.), uWet); roughnessFactor = mix(roughnessFactor, .05, kPud);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = uPx * 1.2; vec2 g = vec2(texture2D(uPr, pu + vec2(e, 0.)).r - texture2D(uPr, pu - vec2(e, 0.)).r, texture2D(uPr, pu + vec2(0., e)).r - texture2D(uPr, pu - vec2(0., e)).r) * ed.x * ed.y; vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
          vec2 k = g * (.55 + .5 * uWet) * (1. - kPud); normal = mix(normal, up, kPud); if (uWet > .01) { vec2 r = (rip(vW.xz, 2.3) + rip(vW.xz + 5.3, 3.1)) * .11 * (.25 + .75 * kPud); k -= r * uWet; } normal = normalize(normal + (viewMatrix * vec4(k.x, 0., k.y, 0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `
        if (uRefOn > .5 && uWet > .01) { vec3 nv = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 dn = normal - up; vec2 r = vR.xy / vR.w + dn.xy * .10; float fr = .05 + .95 * pow(1. - saturate(dot(nv, up)), 4.); vec3 c = min(texture2D(uRef, r).rgb, vec3(4.)); vec2 b = vec2(.006, .012) * (1. + 2. * gn(vW.xz * 7.)); vec3 bl = (texture2D(uRef, r + b).rgb + texture2D(uRef, r - b).rgb + texture2D(uRef, r + b * vec2(-1., 2.)).rgb + texture2D(uRef, r + b * vec2(0., -3.)).rgb) * .25;
          outgoingLight = mix(outgoingLight, c, kPud * clamp(fr * 1.5 + .12, 0., .92)); outgoingLight += min(bl, vec3(3.)) * kMud * (fr + .06) * .55; }
        #include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'court2'; m.needsUpdate = true; this.court = court;
    if (!low) { this.rr = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 }); this.vc = new THREE.PerspectiveCamera(); u.uRef.value = this.rr.texture; }
    this.clear();
  }
  clear() { const g = this.gl, t = g.getRenderTarget(), c = g.getClearColor(new THREE.Color()), a = g.getClearAlpha(); g.setRenderTarget(this.rt); g.setClearColor(0, 1); g.clear(); g.setRenderTarget(t); g.setClearColor(c, a); this.q.length = 0; }
  foot(x, z, yaw, left, a = .8) { this.q.push([x, z, yaw, left ? 0 : 1, .30, .30, a]); }
  drag(x, z, yaw, w = .4, l = .5, a = .4) { this.q.push([x, z, yaw, 2, w, l, a]); }
  flush() {
    if (!this.q.length) return; const n = Math.min(this.q.length, this.max), o = this.o; this.q.splice(0, n).forEach(([x, z, yaw, k, w, l, a], i) => { o.position.set(x - X0, z - Z0, 0); o.rotation.set(0, 0, -yaw); o.scale.set(w, l, 1); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); this.iK.setXY(i, k, a); }); this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.iK.needsUpdate = true;
    const g = this.gl, t = g.getRenderTarget(), ac = g.autoClear, sh = g.shadowMap.autoUpdate; g.autoClear = false; g.shadowMap.autoUpdate = false; g.setRenderTarget(this.rt); g.render(this.sc, this.cam); g.setRenderTarget(t); g.autoClear = ac; g.shadowMap.autoUpdate = sh;
  }
  mirror(scene, cam, hide) {                                // what the puddles see: the scene from below the ground
    if (!this.rr || !this.on || this.u.uWet.value < .3) { this.u.uRefOn.value = 0; return; } const g = this.gl, s = g.getDrawingBufferSize(new THREE.Vector2()), w = s.x >> 1, h = s.y >> 1; if (this.rr.width !== w || this.rr.height !== h) this.rr.setSize(w, h);
    const v = this.vc, f = cam.getWorldDirection(V()), up = V(0, 1, 0).applyQuaternion(cam.quaternion), t = cam.position.clone().add(f); v.position.copy(cam.position); v.position.y *= -1; t.y *= -1; up.y *= -1; up.negate(); v.up.copy(up); v.lookAt(t); v.near = cam.near; v.far = cam.far; v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse); v.updateMatrixWorld();
    this.u.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); const tg = g.getRenderTarget(), sh = g.shadowMap.autoUpdate, tm = g.toneMapping; g.shadowMap.autoUpdate = false; g.toneMapping = THREE.NoToneMapping; g.setRenderTarget(this.rr); g.clear(); g.render(scene, v); g.setRenderTarget(tg); g.shadowMap.autoUpdate = sh; g.toneMapping = tm; hide.forEach((o, i) => { o.visible = was[i]; }); this.u.uRefOn.value = 1;
  }
  on = true;
}

export class Rain {
  constructor(low) {
    const n = low ? 900 : 3600, r = rng(12), p = [], e = [], B = V(15, 8, 15); for (let i = 0; i < n; i++) { const a = [r() * B.x, r() * B.y, r() * B.z], s = r(); for (const t of [0, 1]) { p.push(...a); e.push(t, s); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2)); this.u = { uT: { value: 0 }, uC: { value: V() } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute vec2 e; uniform float uT; uniform vec3 uC; varying float a; const vec3 B = vec3(15., 8., 15.); void main(){ vec3 w = vec3(-1.1, -10.5 - 2.5 * e.y, .5), o = uC + vec3(0., 1.2, 0.) - B * .5; vec3 p = mod(position + w * uT - o, B) + o; p -= w * e.x * (.030 + .016 * e.y); vec4 q = viewMatrix * vec4(p, 1.); float d = -q.z; a = (e.x > .5 ? .02 : .30) * smoothstep(.5, 1.6, d) * smoothstep(10., 5., d) * step(.02, p.y); gl_Position = projectionMatrix * q; }`, fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(vec3(.72, .78, .84), a); }' });
    this.lines = new THREE.LineSegments(g, m); this.lines.frustumCulled = false; this.lines.renderOrder = 6;
    const k = low ? 140 : 520, q = []; for (let i = 0; i < k; i++) q.push(r(), r(), r()); const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); this.u2 = { uT: this.u.uT, uH: { value: 700 } };
    const m2 = new THREE.ShaderMaterial({ uniforms: this.u2, transparent: true, depthWrite: false, vertexShader: `uniform float uT, uH; varying float a; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } void main(){ float t = uT * (2.6 + position.z) + position.x * 9., n = floor(t), f = fract(t); vec3 p = vec3((h(vec2(n, position.x * 91.)) - .5) * 13., .035, h(vec2(n * 1.7, position.y * 77.)) * 14. - 5.5); vec4 q = viewMatrix * vec4(p, 1.); a = (1. - f) * .7; gl_PointSize = uH * (.030 + .045 * f) / -q.z; gl_Position = projectionMatrix * q; }`, fragmentShader: 'varying float a; void main(){ vec2 p = gl_PointCoord - vec2(.5, .62); float d = length(p * vec2(1., 1.7)), r = smoothstep(.10, .0, abs(d - .32 * (1.15 - a))) , j = smoothstep(.06, .0, abs(p.x)) * step(p.y, 0.) * smoothstep(-.6, 0., p.y); gl_FragColor = vec4(vec3(.80, .84, .88), (r * .42 + j * .22) * a); }' });
    this.dots = new THREE.Points(g2, m2); this.dots.frustumCulled = false; this.dots.renderOrder = 4; this.group = new THREE.Group(); this.group.add(this.lines, this.dots); this.group.visible = false; this.flash = 0; this.next = 7;
  }
  update(t, dt, cam, h) { this.u.uT.value = t % 1000; this.u.uC.value.copy(cam.position); this.u2.uH.value = h; let boom = false; if (this.group.visible) { this.next -= dt; if (this.next < 0) { this.next = 9 + Math.random() * 13; this.flash = 1; boom = true; } } this.flash = Math.max(0, this.flash - dt * 2.4); return boom; }
  get light() { const f = this.flash; return f > 0 ? f * f * (.6 + .4 * Math.sin(f * 40)) : 0; }
}
