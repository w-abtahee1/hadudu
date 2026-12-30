// The village field at golden hour: ground, sky, trees, tea stall, bunting and the crowd.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, rng, lungi, sari, gamchha, faceMap } from './looks.js';
import { Body, newPose, applyPose } from './human.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const FLOOD = [[7.0, 6.0, 9.4], [-7.4, 5.8, -5.2]];
export const SUN = V(.50, .43, .92).normalize();            // direction towards the sun (behind the defenders)
const HAZE = new THREE.Color('#f0b878');
const O = new THREE.Object3D();

function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN.clone() }, uT: { value: 0 }, k0: { value: V() }, k1: { value: V() }, k2: { value: V() }, k3: { value: V() }, uCl: { value: V(1, 1, 1) }, uCA: { value: .6 }, uGl: { value: 1 }, uSt: { value: 0 }, uOv: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform vec3 uSun, k0, k1, k2, k3, uCl; uniform float uT, uCA, uGl, uSt, uOv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.; a*=.5; } return s; }
      void main(){ vec3 v = normalize(d); float y = max(v.y,0.);
        vec3 c = mix(k0, k1, smoothstep(0.,.10,y)); c = mix(c, k2, smoothstep(.10,.42,y)); c = mix(c, k3, smoothstep(.3,.95,y));
        float s = max(dot(v, uSun),0.); 
        vec2 q = v.xz/(y+.16); float cl = smoothstep(.46,.80, fb(q*vec2(.55,1.5)+uT*.006)) * smoothstep(.02,.2,y);
        c = mix(c, uCl*(1.+.5*uGl*pow(s,6.)), cl*uCA);
        if (uOv > 0.) { float b = fb(q*vec2(.9,1.3)+vec2(uT*.02,0.)), b2 = fb(q*2.3-vec2(uT*.03,2.)); vec3 g = mix(vec3(.19,.215,.245), vec3(.50,.53,.55), smoothstep(.25,.75, b*.7+b2*.35)); c = mix(c, mix(vec3(.60,.62,.62), g, smoothstep(.0,.20,y)), uOv); }
        c += uGl*(vec3(1.0,.52,.18)*pow(s,7.)*.55 + vec3(1.,.78,.45)*pow(s,60.)*1.3 + vec3(1.,.95,.8)*smoothstep(.9985,.9994,s)*14.);
        if(uSt>0.){ vec3 g = floor(v*170.); float q = fract(sin(dot(g, vec3(12.99,78.23,37.72)))*43758.5); vec3 fq = fract(v*170.)-.5; c += uSt*step(.9965,q)*smoothstep(.30,.0,length(fq))*(.5+.5*sin(uT*2.+q*90.))*vec3(.8,.88,1.)*1.6*smoothstep(.05,.3,y); }
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}

function paintGround(size, span, dapple) {          // span metres across; returns colour and height canvases
  const r = rng(21), k = size / span, X = m => (m + span / 2) * k;   // canvas x = world x
  const Z = m => size - (m + span / 2 - 2) * k;                       // canvas up = +z, centre at z = 2
  const col = document.createElement('canvas'), bmp = document.createElement('canvas'); col.width = col.height = bmp.width = bmp.height = size;
  const c = col.getContext('2d'), b = bmp.getContext('2d');
  c.fillStyle = '#8d8a45'; c.fillRect(0, 0, size, size); b.fillStyle = '#808080'; b.fillRect(0, 0, size, size);
  const blot = (g, x, y, R, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, col + a + ')'); q.addColorStop(1, col + '0)'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); };
  for (let i = 0; i < 700; i++) blot(c, r() * size, r() * size, (.3 + r() * 1.2) * k, r() > .5 ? 'rgba(150,140,70,' : 'rgba(84,98,38,', .35);
  // worn earth where people play and stand
  for (let i = 0; i < 900; i++) { const a = r() * 7, d = Math.sqrt(r()); blot(c, X(Math.cos(a) * d * 9.6), Z(3 + Math.sin(a) * d * 9.4), (1.0 + r()) * k, 'rgba(196,158,116,', .55); }
  c.fillStyle = 'rgba(200,163,121,.9)'; c.beginPath(); c.roundRect(X(-6.2), Z(8), 12.4 * k, 15 * k, 2 * k); c.fill();
  for (let i = 0; i < 1500; i++) blot(c, X((r() - .5) * 17), Z(2 + (r() - .5) * 18), (.12 + r() * .8) * k, r() > .5 ? 'rgba(222,188,146,' : 'rgba(158,120,84,', .10 + r() * .13);
  // grit, straw, cracks
  for (let i = 0; i < 26000; i++) { const v = r(); c.fillStyle = v > .5 ? `rgba(230,190,140,${.10 + r() * .25})` : `rgba(80,50,30,${.10 + r() * .22})`; const s = .6 + r() * 1.8, x = r() * size, y = r() * size; c.fillRect(x, y, s, s); if (i % 3 === 0) { b.fillStyle = v > .5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.35)'; b.fillRect(x, y, s * 1.4, s * 1.4); } }
  for (let i = 0; i < 420; i++) { c.save(); c.translate(X((r() - .5) * 20), Z(2 + (r() - .5) * 20)); c.rotate(r() * 7); c.strokeStyle = `rgba(226,190,120,${.25 + r() * .4})`; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, r() * 6 - 3, 8 + r() * 14, 0); c.stroke(); c.restore(); }
  // bare footprints and drag marks
  const foot = (x, y, a, s, al) => { for (const [g, dk] of [[c, `rgba(98,64,38,${al})`], [b, `rgba(40,40,40,${al})`]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = dk; g.beginPath(); g.ellipse(0, -.055 * k, .042 * k, .06 * k, 0, 0, 7); g.ellipse(0, .075 * k, .032 * k, .045 * k, 0, 0, 7); g.fill(); for (let t = 0; t < 5; t++) { g.beginPath(); g.arc((-.036 + t * .017) * k, (-.128 + .006 * t) * k, (.011 - t * .001) * k, 0, 7); g.fill(); } g.restore(); } };
  for (let i = 0; i < 620; i++) foot(X((r() - .5) * 11), Z(1.6 + (r() - .5) * 13), r() * 7, .85 + r() * .25, .10 + r() * .22);
  for (let i = 0; i < 44; i++) { const x = X((r() - .5) * 8), y = Z(3 + (r() - .5) * 7), a = r() * 7, l = (.3 + r() * .9) * k; for (const g of [c, b]) { g.strokeStyle = g === c ? 'rgba(140,104,72,.13)' : 'rgba(80,80,80,.2)'; g.lineWidth = (.04 + r() * .05) * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 8, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  // lines of white lime powder, laid by hand and already scuffed
  const lime = (x1, z1, x2, z2, w = .055, al = .95) => { const L = Math.hypot(x2 - x1, z2 - z1), N = Math.round(L * 190); for (let i = 0; i < N; i++) { const t = r(), e = (r() + r() - 1) * w * (1 + .35 * Math.sin(t * L * 3)), nx = -(z2 - z1) / L, nz = (x2 - x1) / L, wob = .012 * Math.sin(t * L * 2.1 + x1); const px = X(x1 + (x2 - x1) * t + nx * (e + wob)), py = Z(z1 + (z2 - z1) * t + nz * (e + wob)); c.fillStyle = `rgba(255,250,238,${al * (.25 + r() * .6)})`; const s = 1 + r() * 2.6; c.fillRect(px, py, s, s); if (i % 4 === 0) { b.fillStyle = 'rgba(255,255,255,.3)'; b.fillRect(px, py, 2, 2); } } };
  lime(-5, 0, 5, 0, .075, 1); for (const s of [1, -1]) { lime(-5, 6.5 * s, 5, 6.5 * s); lime(5 * s, -6.5, 5 * s, 6.5); lime(4 * s, -6.5, 4 * s, 6.5, .04, .8); lime(-4, 3.75 * s, 4, 3.75 * s, .05); lime(-4, 4.75 * s, 4, 4.75 * s, .045, .85); }
  for (let i = 0; i < 90; i++) blot(c, X((r() - .5) * 10), Z([0, 3.75, 4.75, 6.5][i % 4] + (r() - .5) * .2), (.10 + r() * .22) * k, 'rgba(200,163,121,', .5);
  // long leaf shadow from the big tree, lying across one side
  c.save(); c.globalCompositeOperation = 'multiply';
  if (dapple) for (let i = 0; i < 1500; i++) { const t = r(), wd = .7 + t * 1.6, x = 6.4 - t * 3.4 + (r() - .5) * wd * 3.0, z = 11.5 - t * 13 + (r() - .5) * 4.2; blot(c, X(x), Z(z), (.16 + r() * .42) * k, 'rgba(118,96,108,', .26); }
  if (dapple) for (let i = 0; i < 700; i++) { const x = -5.6 - r() * 5, z = -3 + r() * 13; blot(c, X(x), Z(z), (.2 + r() * .5) * k, 'rgba(112,98,112,', .25); }
  c.restore();
  return [col, bmp];
}

function leafTex(kind) {
  return canvasTex(256, 256, (x, w) => { const r = rng(kind); x.translate(w / 2, w / 2);
    for (let i = 0; i < 26; i++) { const a = r() * 7, d = 18 + r() * 78, s = .7 + r() * .7; x.save(); x.rotate(a); x.translate(d, 0); x.rotate(r() * 1.6 - .8); const v = 165 + r() * 90; x.fillStyle = `rgb(${v * .93},${v},${v * .62})`; x.beginPath(); x.moveTo(-24 * s, 0); x.quadraticCurveTo(0, -13 * s, 26 * s, 0); x.quadraticCurveTo(0, 13 * s, -24 * s, 0); x.fill(); x.strokeStyle = 'rgba(60,70,20,.35)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-22 * s, 0); x.lineTo(22 * s, 0); x.stroke(); x.restore(); } });
}
const sway = (m, amt, u) => { m.onBeforeCompile = s => { s.uniforms.uT = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <project_vertex>', `
    vec4 mvPosition = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition; 
    #endif
    vec4 kw = modelMatrix * mvPosition; float kh = max(kw.y,0.)*${amt.toFixed(4)};
    kw.x += (sin(uT*1.1+kw.x*.35+kw.z*.3)+.45*sin(uT*2.9+kw.y*1.7+kw.x))*kh; kw.z += sin(uT*.9+kw.x*.5)*kh*.6;
    mvPosition = viewMatrix * kw; gl_Position = projectionMatrix * mvPosition;`); }; return m; };

function canopy(list, tex, u, seed) {        // list of {c, r, n, dark}: clumps of leaf cards with painted light
  const r = rng(seed), N = list.reduce((a, l) => a + l.n, 0), g = new THREE.PlaneGeometry(1, 1);
  const m = new THREE.InstancedMesh(g, sway(new THREE.MeshBasicMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide }), .006, u), N), C = new THREE.Color(), n = V();
  let i = 0; const lit = new THREE.Color('#d9b23a'), mid = new THREE.Color('#5f7422'), dk = new THREE.Color('#1c2c12');
  for (const l of list) for (let j = 0; j < l.n; j++) {
    n.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const d = Math.pow(r(), .4);
    O.position.copy(n).multiplyScalar(d).multiply(l.r).add(l.c); O.rotation.set(r() * 6, r() * 6, r() * 6); O.scale.setScalar((l.s || 1.15) * (.7 + r() * .7)); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
    const e = n.dot(SUN) * d * .5 + .5 + (r() - .5) * .28 + n.y * .12; C.copy(dk).lerp(mid, THREE.MathUtils.smoothstep(e, .12, .62)).lerp(lit, THREE.MathUtils.smoothstep(e, .62, 1.05) * .95); if (l.haze) C.lerp(HAZE, l.haze); m.setColorAt(i++, C);
  }
  m.frustumCulled = false; m.castShadow = true; return m;
}
function trunk(pts, r0, r1, mat, seg = 9) {
  const cu = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cu, 14, 1, seg), p = g.attributes.position, v = V();
  for (let i = 0; i <= 14; i++) { const c = cu.getPointAt(i / 14), R = r0 + (r1 - r0) * Math.pow(i / 14, .7); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(R * (1 + .10 * Math.sin(j * 2.4 + i))).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

function crowdSets(D, assets, low) {
  const P = (f, g) => ({ a: f, b: g }), k = B => B.scale;
  const up = (p, h = 1.85, w = .32) => { p.handL.set(w, h, .10); p.handR.set(-w, h + .06, .08); p.elbowL.set(1, 0, .1); p.elbowR.set(-1, 0, .1); p.gripL = p.gripR = .8; p.jaw = .8; p.spine.x -= .1; };
  const stand = (p, B, v) => { p.hip.set(.02, B.hipH * .975, 0); p.footL.set(.11, 0, .03); p.footR.set(-.12, 0, -.03); p.look.set(0, 1.1, 5);
    if (v === 0) { p.handL.set(-.10, 1.12 * k(B), .22); p.handR.set(.09, 1.08 * k(B), .25); p.elbowL.set(1, -.8, .1); p.elbowR.set(-1, -.8, .1); }            // arms folded
    else if (v === 1) { p.handL.set(.22, .98 * k(B), .03); p.handR.set(-.22, .98 * k(B), .03); p.elbowL.set(1, 0, -.5); p.elbowR.set(-1, 0, -.5); }        // hands on hips
    else { p.handL.set(.24, .80 * k(B), .10); p.handR.set(-.08, 1.30 * k(B), .28); p.elbowR.set(-.5, -1, 0); } };
  const squat = (p, B) => { p.hip.set(0, .29 * k(B), -.12); p.hipR.x = .35; p.spine.x = .38; p.footL.set(.15, 0, .10); p.footR.set(-.15, 0, .08); p.kneeL.set(.35, 1, .7); p.kneeR.set(-.35, 1, .7); p.handL.set(.12, .40, .56); p.handR.set(-.10, .42, .55); p.elbowL.set(1, .2, 0); p.elbowR.set(-1, .2, 0); p.look.set(0, .9, 5); };
  const cross = (p, B) => { p.hip.set(0, .12, -.10); p.hipR.x = .10; p.spine.x = .22; p.footL.set(-.12, .03, .20); p.footR.set(.13, .05, .30); p.yawL = -1; p.yawR = 1; p.kneeL.set(1, .25, .55); p.kneeR.set(-1, .25, .55); p.handL.set(.32, .22, .22); p.handR.set(-.30, .24, .24); p.look.set(0, .9, 5); };
  const clap = (p, h) => { p.handL.set(.045, h, .34); p.handR.set(-.045, h, .34); p.elbowL.set(1, -.5, -.2); p.elbowR.set(-1, -.5, -.2); p.gripL = p.gripR = 0; p.jaw = .5; };
  // variant, garments, idle pose, excited pose, cloth painter
  const tee = (x, c, s) => { x.fillStyle = c; x.fillRect(0, 0, 512, 262); if (s) { x.fillStyle = s; for (let i = 0; i < 9; i++) x.fillRect(0, 96 + i * 18, 512, 7); } };
  const low_ = (x, t) => x.drawImage(t.image, 0, 0, t.image.width, t.image.height, 0, 256, 512, 256);
  const check = (a, b, c, n) => x => low_(x, lungi(a, b, c, n));
  const flat = c => x => { x.fillStyle = c; x.fillRect(0, 256, 512, 256); };
  const S = [
    ['boy', ['shorts', 'tee'], cross, (p, B) => { cross(p, B); up(p, 1.05, .30); }, [x => tee(x, '#d8691f'), flat('#27406e')], 0, .85],
    ['boy', ['shorts', 'tee'], cross, (p, B) => { cross(p, B); clap(p, .74); }, [x => tee(x, '#2f8f6a', '#e8dcb8'), flat('#6a2a22')], 0, .75],
    ['boy', ['shorts', 'tee'], squat, (p, B) => { squat(p, B); p.hip.y = .46; up(p, 1.35, .30); }, [x => tee(x, '#e2c044'), flat('#33302c')], 0, .95],
    ['man', ['skirt', 'tee'], squat, (p, B) => { squat(p, B); clap(p, .82); p.handL.z = p.handR.z = .5; }, [x => tee(x, '#e9e3d2'), check('#26436e', '#7fa0c0', '#e9d9a8', 12)], 0, .8],
    ['man', ['skirt', 'tee'], (p, B) => stand(p, B, 0), (p, B) => { stand(p, B, 0); up(p, 1.95); }, [x => tee(x, '#f0ead8'), check('#2f6b4f', '#8fc09a', '#f0e2b0', 13)], 1, .85],
    ['lean', ['skirt', 'tee'], (p, B) => stand(p, B, 1), (p, B) => { stand(p, B, 1); clap(p, 1.30); }, [x => tee(x, '#6f8fb5', '#e8e6dc'), check('#7c2f2a', '#d59a6a', '#f2e6c0', 11)], 1, .75],
    ['lean', ['shorts', 'tee'], (p, B) => stand(p, B, 2), (p, B) => { stand(p, B, 2); up(p, 2.1); }, [x => tee(x, '#a63a2e'), flat('#3a4250')], 1, .9],
    ['woman', ['skirt', 'tee', 'veil'], (p, B) => stand(p, B, 0), (p, B) => { stand(p, B, 0); clap(p, 1.22); }, [x => { tee(x, '#c2264b'); }, x => low_(x, sari('#c2264b', '#f0c040', 'rgba(255,214,120,.8)', 3))], 1, .95],
    ['woman', ['skirt', 'tee', 'veil'], (p, B) => stand(p, B, 2), (p, B) => { stand(p, B, 2); clap(p, 1.2); }, [x => tee(x, '#e08a1e'), x => low_(x, sari('#e08a1e', '#9a1f2a', 'rgba(150,30,40,.75)', 5))], 1, .85],
    ['woman', ['skirt', 'tee', 'veil'], (p, B) => stand(p, B, 1), (p, B) => { stand(p, B, 1); clap(p, 1.25); }, [x => tee(x, '#1f7f86'), x => low_(x, sari('#1f7f86', '#f3e2a2', 'rgba(250,236,190,.7)', 7))], 1, 1] ];
  const one = (p, h) => { p.handL.set(.36, h, .06); p.elbowL.set(1, 0, .1); p.handR.set(-.24, 1.0, .10); p.gripL = .9; p.jaw = .8; p.spine.x -= .06; p.spine.z = -.08; };
  const ride = (p, B) => { p.hip.set(0, .10, -.04); p.hipR.x = .05; p.spine.x = .12; p.footL.set(.10, -.42, .22); p.footR.set(-.10, -.40, .22); p.kneeL.set(.3, .5, 1); p.kneeR.set(-.3, .5, 1); p.handL.set(.07, .30, .20); p.handR.set(-.07, .30, .20); p.look.set(0, .4, 5); };
  const drum = (p, B, l, q) => { stand(p, B, 1); p.hip.y = B.hipH * .965; p.spine.x = .08; p.handL.set(l ? .30 : .44, l ? 1.04 : 1.22, .30); p.handR.set(q ? -.30 : -.46, q ? 1.04 : 1.26, .30); p.elbowL.set(1, -.3, -.4); p.elbowR.set(-1, -.3, -.4); p.gripL = p.gripR = .3; };
  S.push(
    ['man', ['skirt', 'tee'], (p, B) => stand(p, B, 2), (p, B) => { stand(p, B, 1); one(p, 2.02); }, [x => tee(x, '#f6f3ea'), check('#8a8f98', '#3c4a63', '#f2efe4', 10)], 1, .9, 'habib'],
    ['man', ['shorts', 'tee'], (p, B) => stand(p, B, 0), (p, B) => { stand(p, B, 0); one(p, 1.98); }, [x => tee(x, '#0c6b3c', '#c8201f'), flat('#1c2733')], 1, .9, 'badal'],
    ['lean', ['skirt', 'tee'], squat, (p, B) => { squat(p, B); clap(p, .80); p.handL.z = p.handR.z = .5; }, [x => tee(x, '#a8894a'), check('#5a3a7a', '#c9b0dc', '#f0e6c0', 12)], 0, .85, 'jahid'],
    ['lean', ['shorts', 'tee'], cross, (p, B) => { cross(p, B); one(p, 1.16); p.handR.set(-.30, .3, .24); }, [x => tee(x, '#c94f7c', '#f3e3c0'), flat('#2b3a4a')], 0, .9, 'roni'],
    ['woman', ['skirt', 'tee', 'veil'], (p, B) => stand(p, B, 0), (p, B) => { stand(p, B, 1); one(p, 1.75); }, [x => tee(x, '#6b2f8a'), x => low_(x, sari('#6b2f8a', '#f0c040', 'rgba(240,200,255,.7)', 4))], 1, .9],
    ['boy', ['shorts', 'tee'], ride, (p, B) => { ride(p, B); up(p, 1.02, .28); }, [x => tee(x, '#f0b81c'), flat('#7a2a2a')], 3, .95],
    ['man', ['skirt', 'tee'], (p, B) => drum(p, B, 1, 0), (p, B) => drum(p, B, 0, 1), [x => tee(x, '#d8321f'), check('#c98a1e', '#7a2a0c', '#fff0c8', 11)], 4, .85, 'kalam']);
  [[3, 'kalam'], [4, 'shahin'], [5, 'tuhin'], [6, 'rubel']].forEach(([i, n]) => { S[i][7] = n; });
  const team = ['lean', ['shorts', 'tee'], (p, B) => stand(p, B, 1), (p, B) => { stand(p, B, 1); up(p, 2.1); }, [x => tee(x, '#c0281c', 0), flat('#7a1512')], 2, .85];
  const mat = new THREE.MeshBasicMaterial(), out = [];
  for (const [variant, parts, pa, pb, paint, row, tone, who] of [...S, team]) {
    const B = new Body(D, variant); const names = ['full', 'hair', ...parts.filter(q => q !== 'veil')]; if (parts.includes('veil')) names.push('hair');
    names.forEach((q, i) => { const m = B.add(q, mat, low ? 1 : 0, false); if (i === names.length - 1 && parts.includes('veil')) m.userData.part = 'veil'; });
    const pose = f => { const p = newPose(); f(p, B); applyPose(B, p); const nk = B.wp[B.i.neck]; nks.push(nk.y, nk.z); return B.bake(); }, nks = [];
    const A = pose(pa), C = pose(pb), mk = pick => { const gs = A.map((q, i) => [q, C[i]]).filter(([q]) => pick(q.part)).map(([q, c]) => { const g = new THREE.BufferGeometry(); let P0 = q.pos, P1 = c.pos;
        if (q.part === 'veil') { const grow = P => { const o = new Float32Array(P), m = [0, 0, 0]; for (let i = 0; i < P.length; i++) m[i % 3] += P[i] / (P.length / 3); for (let i = 0; i < P.length; i++) o[i] = m[i % 3] + (P[i] - m[i % 3]) * (i % 3 === 1 ? 1.12 : 1.22) - (i % 3 === 1 ? .012 : i % 3 === 2 ? .02 : 0); for (let i = 0; i < P.length; i += 3) { const d = Math.max(0, m[1] - .01 - o[i + 1]) * 9, bk = Math.max(0, 1 - Math.max(0, P[i + 2] - m[2] + .02) * 14); const f = Math.min(1, d) * bk; o[i + 1] -= .17 * f; o[i + 2] -= .035 * f; o[i] = m[0] + (o[i] - m[0]) * (1 + .35 * f); } return o; }; P0 = grow(P0); P1 = grow(P1); }
        if (q.part === 'tee') { const lower = P => { const o = new Float32Array(P); for (let i = 0; i < P.length; i += 3) o[i + 1] -= .11 * THREE.MathUtils.smoothstep(1.16 - q.uv[i / 3 * 2 + 1], 0, .16); return o; }; P0 = lower(P0); P1 = lower(P1); }
        const nor = P => { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(P, 3)); t.setIndex(new THREE.BufferAttribute(q.index, 1)); t.computeVertexNormals(); return t.attributes.normal; };
        g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setAttribute('normal', nor(P0)); g.setAttribute('posB', new THREE.BufferAttribute(P1, 3)); g.setAttribute('norB', nor(P1));
        const uv = q.uv.slice(); if (q.part === 'veil') for (let i = 0; i < uv.length; i += 2) { uv[i] = .5; uv[i + 1] = 1.25; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(q.index, 1)); return g; }); return mergeGeometries(gs); };
    const tex = canvasTex(512, 512, x => paint.forEach(f => f(x)), { repeat: true }); tex.repeat.set(1, .5);
    out.push({ row, tone, who, nk: nks, skin: mk(q => q === 'full' || q === 'hair'), cloth: mk(q => q !== 'full' && q !== 'hair'), tex });
  }
  return out;
}

export async function buildVillage({ crowdData, base, low, font }) {
  let bannerM; const team = [], G = new THREE.Group(), u = { value: 0 }, ex = { value: 0 }, R = rng(77), upd = [];
  const sk = sky(); G.add(sk);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, ...o });

  // ground
  const span = 26, [cc, bc] = paintGround(low ? 1536 : 2048, span, false), gt = new THREE.CanvasTexture(cc), gb = new THREE.CanvasTexture(bc); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8; gb.anisotropy = 4;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-PI / 2).rotateY(PI), new THREE.MeshStandardMaterial({ map: gt, bumpMap: gb, bumpScale: 3, roughness: .95 }));
  { const p = court.geometry.attributes.position, uv = court.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / span + .5, p.getZ(i) / span + .5); court.geometry.computeVertexNormals(); const n = court.geometry.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  court.position.set(0, .0, 2); court.receiveShadow = true; G.add(court);
  const field = canvasTex(512, 512, (x, w) => { const r = rng(2); x.fillStyle = '#8b8a42'; x.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { const v = r(); x.fillStyle = v > .6 ? 'rgba(190,176,84,.30)' : v > .3 ? 'rgba(88,104,38,.32)' : 'rgba(150,120,66,.25)'; x.fillRect(r() * w, r() * w, 1 + r() * 2, 3 + r() * 9); } }, { repeat: true }); field.repeat.set(26, 26);
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(220, 220).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: field, roughness: 1 })); plain.position.y = -.03; plain.receiveShadow = false; G.add(plain);

  // paddy field and far tree lines, paler with distance
  const paddy = canvasTex(1024, 128, (x, w, h) => { const r = rng(4), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e8c56a'); g.addColorStop(1, '#a99a3a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(${200 + r() * 55},${170 + r() * 60},${60 + r() * 60},.35)`; x.fillRect(r() * w, r() * h, 1, 4 + r() * 10); } });
  const pd = new THREE.Mesh(new THREE.PlaneGeometry(90, 26).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: paddy })); pd.position.set(-6, .0, 40); G.add(pd);
  const far = [], line = (dist, hgt, colr, seed, palms) => {
    const t = canvasTex(2048, 256, (x, w, h) => {
      const r = rng(seed), leaf = (X, Y, R0, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(X, Y, R0, R0 * (.55 + r() * .3), r() * 3, 0, 7); x.fill(); };
      for (let i = 0; i < 900; i++) { const X = r() * w; leaf(X, h - r() * h * .24, 5 + r() * 12, colr); }                       // hedges
      for (let i = 0; i < 74; i++) { const X = r() * w, H = (.34 + r() * r() * .42) * h, W = 16 + r() * 34; x.strokeStyle = colr; x.lineWidth = 2 + r() * 2.5; x.beginPath(); x.moveTo(X, h); x.quadraticCurveTo(X + r() * 8 - 4, h - H * .5, X, h - H * .8); x.stroke();
        for (let j = 0; j < 46; j++) { const a = r() * 6.3, d = Math.sqrt(r()); leaf(X + Math.cos(a) * d * W, h - H * .78 + Math.sin(a) * d * W * .62, 3 + r() * 6.5, colr); } }
      x.strokeStyle = colr; x.lineCap = 'round';
      for (let i = 0; i < palms; i++) { const X = r() * w, H = (.60 + r() * .34) * h, ln = r() * 22 - 11, cx = X + ln, cy = h - H; x.lineWidth = 2.6; x.beginPath(); x.moveTo(X, h); x.quadraticCurveTo(X + ln * .2, h - H * .5, cx, cy); x.stroke();
        for (let q = 0; q < 13; q++) { const a = -PI * (.02 + q / 12 * .96) + (r() - .5) * .2, l = 17 + r() * 9; let px = cx, py = cy; for (let k = 1; k <= 7; k++) { const e = k / 7, nx = cx + Math.cos(a) * l * e, ny = cy + Math.sin(a) * l * e * .8 + e * e * 20; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); x.lineWidth = 1; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + (Math.cos(a) > 0 ? 1 : -1) * 2, ny + 7 * (1 - e * .6)); x.stroke(); px = nx; py = ny; } } }
      x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 5200; i++) { x.fillStyle = r() > .5 ? 'rgba(255,226,140,.16)' : 'rgba(54,58,22,.16)'; x.beginPath(); x.ellipse(r() * w, r() * h, 1.5 + r() * 5, 1 + r() * 3, 0, 0, 7); x.fill(); }
      const g = x.createLinearGradient(0, h * .45, 0, h); g.addColorStop(0, 'rgba(246,196,130,0)'); g.addColorStop(1, 'rgba(246,196,130,.62)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    });
    t.wrapS = THREE.RepeatWrapping; const m = new THREE.Mesh(new THREE.CylinderGeometry(dist, dist, hgt, 48, 1, true, -1.25, 2.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.position.y = hgt / 2 - .4; m.renderOrder = -5 + 40 / dist; far.push(m.material); G.add(m); };
  line(88, 19, '#d2ab68', 3, 26); line(70, 15, '#b19650', 8, 20); line(55, 11, '#87803a', 5, 13);

  // trees
  const bark = std('#5a4130'), barkTex = canvasTex(128, 256, (x, w, h) => { const r = rng(6); x.fillStyle = '#6a4e38'; x.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { x.fillStyle = r() > .5 ? 'rgba(40,26,18,.4)' : 'rgba(170,130,92,.28)'; x.fillRect(r() * w, r() * h, 1 + r() * 3, 6 + r() * 30); } }, { repeat: true }); barkTex.repeat.set(2, 4); bark.map = barkTex; bark.color.set('#c9a888');
  const T1 = V(12.2, 0, 15.5);                               // the big rain tree, up-left of the court
  G.add(trunk([T1.clone(), T1.clone().add(V(-.3, 1.8, 0)), T1.clone().add(V(-.5, 3.4, -.3)), T1.clone().add(V(-1.6, 5.8, -1))], .75, .3, bark), trunk([T1.clone().add(V(-.5, 3, -.2)), T1.clone().add(V(.8, 4.6, .2)), T1.clone().add(V(2.4, 6.2, .3))], .36, .16, bark), trunk([T1.clone().add(V(-.5, 3.1, -.3)), T1.clone().add(V(-2.2, 4.3, -1.4)), T1.clone().add(V(-4.6, 5.6, -2.8))], .32, .12, bark));
  const lt = leafTex(3), q = low ? .5 : 1, cl = (x, y, z, a, b, c, n, s, haze) => ({ c: V(x, y, z), r: V(a, b, c), n: Math.round(n * q), s: (s || 1.15) * (low ? 1.3 : 1), haze });
  G.add(canopy([cl(10.4, 7.6, 14, 3.4, 1.7, 2.8, 430), cl(13.6, 8.0, 15.5, 3.2, 1.8, 3, 380), cl(7.4, 6.6, 12.4, 2.6, 1.15, 2.2, 300), cl(11.4, 9.4, 15.5, 2.8, 1.3, 2.6, 280), cl(15.6, 6.4, 14.5, 2.2, 1.4, 2, 170),
    cl(-13.5, 5.4, 17, 2.6, 2.2, 2.4, 260, 1.2, .08), cl(-11.6, 6.8, 18.4, 2.0, 1.6, 2, 170, 1.2, .08), cl(-16.5, 6.6, 14, 2.8, 2.6, 2.6, 260, 1.3, .03), cl(3.5, 4.6, 26, 3.2, 2.4, 2, 170, 1.7, .28), cl(-3.6, 4.0, 28, 3.6, 2.2, 2, 170, 1.7, .32), cl(20, 4.6, 24, 4, 3, 2.5, 190, 1.8, .22), cl(-22, 5, 23, 4, 3.2, 2.5, 190, 1.8, .25)], lt, u, 12));
  G.add(trunk([V(-13, 0, 17.2), V(-13.2, 2, 17.2), V(-12.8, 5, 17.5)], .34, .16, bark), trunk([V(-16.4, 0, 14.2), V(-16.6, 3, 14), V(-16.4, 6, 14)], .4, .2, bark));

  // coconut and betel palms
  const frond = canvasTex(256, 64, (x, w, h) => { x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); for (let i = 0; i < 58; i++) { const X = 8 + i * 4.2, L = Math.sin(Math.min(1, (i + 6) / 40) * PI * .5) * (1 - Math.max(0, i - 36) / 30) * h * .5; for (const s of [-1, 1]) { x.fillStyle = i % 2 ? '#fff' : '#dfe8c8'; x.beginPath(); x.moveTo(X, h / 2); x.lineTo(X + 14, h / 2 + s * L); x.lineTo(X + 4.6, h / 2); x.fill(); } } });
  const fg = (() => { const g = new THREE.PlaneGeometry(1, .42, 8, 2).rotateX(-PI / 2).translate(.5, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, .34 * x - .80 * x * x - Math.abs(z) * .42); } return g; })();
  const palmsAt = [[-8.6, 19, 8.2, .5, 2.7], [-10.4, 21.5, 9.6, -.6, 2.8], [5.6, 21, 9.0, .8, 2.7], [17.5, 18, 8.4, -.9, 2.6], [-19, 18, 9.2, .7, 2.8]], betel = [[-5.0, 17.5, 8.6], [-4.0, 18.6, 9.6], [-5.9, 18.8, 9.2], [2.6, 20.5, 8.8], [3.6, 21.4, 9.8]];
  const FR = new THREE.InstancedMesh(fg, sway(new THREE.MeshBasicMaterial({ map: frond, alphaTest: .4, side: THREE.DoubleSide }), .010, u), palmsAt.length * 16 + betel.length * 9); let fi = 0; const C = new THREE.Color();
  const crown = (p, n, len) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + R() * .3, tl = i % 2 ? .25 : -.12; O.position.copy(p); O.rotation.set(0, a, tl + R() * .3, 'YXZ'); O.scale.set(len * (.85 + R() * .3), len * .9, len * (.8 + R() * .3)); O.updateMatrix(); FR.setMatrixAt(fi, O.matrix); const e = (Math.cos(a) * SUN.x - Math.sin(a) * SUN.z) * .5 + .5; C.set('#2f3f16').lerp(new THREE.Color('#c9a934'), Math.pow(e, 1.6) * .9).lerp(HAZE, .12); FR.setColorAt(fi++, C); } };
  const pb = std('#a08a6c');
  for (const [x, z, h, b, l] of palmsAt) { G.add(trunk([V(x, 0, z), V(x + b * .3, h * .45, z), V(x + b * 1.3, h, z)], .19, .11, pb, 7)); crown(V(x + b * 1.3, h, z), 16, l); }
  for (const [x, z, h] of betel) { G.add(trunk([V(x, 0, z), V(x + .05, h * .5, z), V(x + .1, h, z)], .075, .055, std('#b8a88c'), 6)); crown(V(x + .1, h, z), 9, 1.35); }
  G.add(FR); FR.frustumCulled = false;

  // banana clump by the stall
  const bl = canvasTex(256, 96, (x, w, h) => { const r = rng(15), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b9d060'); g.addColorStop(.5, '#e8f090'); g.addColorStop(1, '#a5c050'); x.fillStyle = g; x.beginPath(); x.moveTo(0, h / 2); x.bezierCurveTo(30, -8, 190, -4, w, h / 2); x.bezierCurveTo(190, h + 4, 30, h + 8, 0, h / 2); x.fill(); x.strokeStyle = 'rgba(80,110,30,.35)'; for (let i = 0; i < 40; i++) { x.beginPath(); x.moveTo(i * 7, h / 2); x.lineTo(i * 7 + 12, 0); x.moveTo(i * 7, h / 2); x.lineTo(i * 7 + 12, h); x.stroke(); } x.fillStyle = '#f4f4b0'; x.fillRect(0, h / 2 - 2, w, 4); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 13; i++) { const X = 30 + r() * 200, s = r() > .5 ? 0 : h; x.beginPath(); x.moveTo(X, s); x.lineTo(X + 4, h / 2 + (s ? 8 : -8)); x.lineTo(X + 9, s); x.fill(); } });
  const bg = (() => { const g = new THREE.PlaneGeometry(1, .30, 10, 2).rotateX(-PI / 2).translate(.5, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setX(i, x * .86); p.setY(i, .95 * x - 1.05 * x * x + Math.abs(z) * .5); } return g; })();
  const bananas = [[-9.8, 11.6], [-10.7, 12.6], [-9.2, 13.0], [-11.6, 11.4], [-10.2, 13.9], [8.4, 13.4], [7.7, 14.6], [9.3, 14.4]], BN = new THREE.InstancedMesh(bg, sway(new THREE.MeshBasicMaterial({ map: bl, alphaTest: .5, side: THREE.DoubleSide }), .014, u), bananas.length * 8); let bi = 0;
  for (const [x, z] of bananas) { const h = 1.7 + R() * 1.0; G.add(trunk([V(x, 0, z), V(x + .05, h * .5, z), V(x, h, z)], .13, .09, std('#8f8a4a'), 7)); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + R() * .5; O.position.set(x, h - .1, z); O.rotation.set((R() - .5) * .5, a, .15 + R() * .5, 'YXZ'); O.scale.setScalar(1.9 + R() * .8); O.updateMatrix(); BN.setMatrixAt(bi, O.matrix); const e = (Math.cos(a) * SUN.x - Math.sin(a) * SUN.z) * .5 + .5; BN.setColorAt(bi++, C.set('#4a5f22').lerp(new THREE.Color('#f0d860'), Math.pow(e, 1.3) * .85)); } }
  BN.frustumCulled = false; G.add(BN);

  // houses
  const tin = (a, b, rust) => canvasTex(256, 256, (x, w, h) => { const r = rng(rust * 9); for (let i = 0; i < 32; i++) { const g = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); g.addColorStop(0, a); g.addColorStop(.5, b); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(i * 8, 0, 8, h); } for (let i = 0; i < 120 * rust; i++) { x.fillStyle = `rgba(${120 + r() * 50},${58 + r() * 24},28,${.10 + r() * .3})`; const W = 4 + r() * 26; x.fillRect(r() * w, r() * h, W, 8 + r() * 70); } x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, h * .5, w, 2); }, { repeat: true });
  const box = (w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; o.castShadow = !low; return o; };
  const wood = std('#7a5638'), house = (x, z, w, d, h, ry, wall, roof) => { const g = new THREE.Group(); g.add(box(w, h, d, wall, 0, h / 2, 0)); const sl = Math.hypot(d / 2 + .7, 1.15), an = Math.atan2(1.15, d / 2 + .7); for (const s of [1, -1]) { const p = box(w + 1.0, .05, sl, roof, 0, h + .58, s * (d / 4 + .35)); p.rotation.x = s * an; g.add(p); } const gb = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, 1.05)]); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(gb), wall); m.rotation.y = PI / 2; m.position.set(s * w / 2, h, 0); g.add(m); } for (let i = 0; i < 4; i++) g.add(box(.09, h, .09, wood, -w / 2 + i * w / 3, h / 2, -d / 2 - .75)); g.add(box(.9, 1.8, .06, std('#4b3626'), -w * .12, .9, -d / 2 - .03)); g.add(box(.7, .7, .06, std('#33261c'), w * .26, 1.35, -d / 2 - .03)); g.position.set(x, 0, z); g.rotation.y = ry; G.add(g); };
  const t1 = tin('#5f8f8c', '#a9cdc4', 1), t2 = tin('#7a4a34', '#c08a60', 2.4), t3 = tin('#8d8478', '#cfc6b4', 1.8); t1.repeat.set(3, 1.4); t2.repeat.set(4, 1.4); t3.repeat.set(3, 1.4);
  house(-13.5, 21.5, 8, 4.4, 2.6, .30, new THREE.MeshStandardMaterial({ map: t1, roughness: .55, metalness: .25, side: 2 }), new THREE.MeshStandardMaterial({ map: t2, roughness: .6, metalness: .3 }));
  house(8.2, 24, 7.5, 4.2, 2.5, -.22, std('#b98a5e', { side: 2 }), new THREE.MeshStandardMaterial({ map: t3, roughness: .5, metalness: .35 }));
  // tea stall
  { const g = new THREE.Group(), sh = tin('#1f5f9a', '#4f97cc', .8); sh.repeat.set(1.4, 1); const sm = new THREE.MeshStandardMaterial({ map: sh, roughness: .5, metalness: .25 }); g.add(box(3.6, 2.2, .08, sm, 0, 1.1, 1.0), box(.08, 2.2, 2, sm, -1.8, 1.1, 0), box(.08, 2.2, 2, sm, 1.8, 1.1, 0), box(3.7, .95, .5, wood, 0, .48, -.9)); const rf = box(4.4, .05, 3.4, new THREE.MeshStandardMaterial({ map: t2, roughness: .6, metalness: .3 }), 0, 2.42, -.3); rf.rotation.x = -.13; g.add(rf); for (const s of [-1, 1]) g.add(box(.09, 2.3, .09, wood, s * 1.95, 1.15, -1.8)); for (const y of [1.25, 1.65]) g.add(box(3.3, .04, .3, wood, 0, y, .8)); const cols = ['#c23a22', '#e0a020', '#3a8f4a', '#d8d8c8', '#2f62a8', '#e06a8a']; for (let i = 0; i < 34; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .22, 7), std(cols[i % 6], { roughness: .35 })); b.position.set(-1.5 + (i % 17) * .19, (i < 17 ? 1.38 : 1.78), .78); g.add(b); } const kt = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), std('#9a9a96', { metalness: .8, roughness: .3 })); kt.position.set(.9, 1.1, -.9); g.add(kt); for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(.055, 6, 6), std(i % 2 ? '#e8c030' : '#c88a20')); p.position.set(-1.3 + .06 * i, 1.95 - .05 * (i % 3), -1.0); g.add(p); } g.add(box(2.2, .06, .3, wood, -.2, .45, -2.5), box(.07, .45, .25, wood, -1.1, .22, -2.5), box(.07, .45, .25, wood, .7, .22, -2.5)); g.position.set(-10.6, 0, 9.6); g.rotation.y = PI * .5 - .62 - PI / 2 + 1.05; G.add(g);
    const sb = canvasTex(1024, 192, (x, w, h) => { x.fillStyle = '#f3e3b8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b3261e'; x.lineWidth = 14; x.strokeRect(12, 12, w - 24, h - 24); x.fillStyle = '#b3261e'; x.font = `800 112px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ভাই ভাই টি স্টল', w / 2, h / 2 + 8); }); const s = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .62), new THREE.MeshStandardMaterial({ map: sb, roughness: .8, side: 2 })); s.position.set(0, 2.32, -2.02); s.rotation.y = PI; g.add(s); }

  // bamboo poles, banner, loudspeaker, bunting
  const bam = std('#b79a5a'), pole = (x, z, h) => G.add(trunk([V(x, 0, z), V(x + .04, h / 2, z), V(x, h, z)], .055, .035, bam, 6));
  const PL = [[-6.6, 8.6, 4.3], [0, 10.9, 5.0], [6.6, 8.6, 4.3], [-7.2, 1.6, 4.1], [7.2, 1.6, 4.1], [-7.0, -4.5, 4.0], [7.0, -4.5, 4.0]]; for (const a of PL) pole(...a);
  const flagN = [], tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.13, 0, 0, .13, 0, 0, 0, -.30, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); tri.computeVertexNormals();
  const rope = (a, b, sag) => { const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20, p = V(...a).lerp(V(...b), t); p.y -= sag * 4 * t * (1 - t); pts.push(p); } G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x6b5238 }))); const L = V(...a).distanceTo(V(...b)), n = Math.floor(L / .36), ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]); for (let i = 1; i < n; i++) { const t = i / n, p = V(...a).lerp(V(...b), t); p.y -= sag * 4 * t * (1 - t); flagN.push([p, ry]); } };
  const top = i => [PL[i][0], PL[i][2] - .05, PL[i][1]]; rope(top(0), top(1), .5); rope(top(1), top(2), .5); rope(top(0), top(3), .5); rope(top(2), top(4), .5); rope(top(3), top(5), .45); rope(top(4), top(6), .45); rope(top(0), [T1.x - 1.2, 5.4, T1.z - 1], .7);
  const fm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); fm.onBeforeCompile = s => { s.uniforms.uT = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat kq = -position.y*3.3; transformed.z += kq*.13*sin(uT*4.+instanceMatrix[3].x*3.+instanceMatrix[3].z*2.) + kq*.05;'); };
  const FL = new THREE.InstancedMesh(tri, fm, flagN.length), fc = ['#d8321f', '#f2c02a', '#1f8a4c', '#f2ede0', '#d83a7a', '#2a78c0']; flagN.forEach(([p, ry], i) => { O.position.copy(p); O.rotation.set(0, ry, 0); O.scale.setScalar(1); O.updateMatrix(); FL.setMatrixAt(i, O.matrix); FL.setColorAt(i, C.set(fc[i % 6]).multiplyScalar(.95)); }); FL.frustumCulled = false; FL.castShadow = true; G.add(FL);
  { const bt = canvasTex(1536, 288, (x, w, h) => { const r = rng(5); x.fillStyle = '#b8231b'; x.fillRect(0, 0, w, h); x.fillStyle = '#f6c437'; x.fillRect(0, 0, w, 16); x.fillRect(0, h - 16, w, 16); x.fillStyle = '#fff3d2'; x.font = `800 150px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('হা-ডু-ডু প্রতিযোগিতা', w / 2, h / 2 + 12); for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(0,0,0,${r() * .07})`; x.fillRect(r() * w, r() * h, 6, 1); } });
    const g = new THREE.PlaneGeometry(5.6, 1.05, 24, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .07 * Math.sin(p.getX(i) * 2.6) + .05 * Math.sin(p.getY(i) * 4 + p.getX(i))); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bt, roughness: .9, side: 2, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: .32 })); m.rotation.y = PI; m.position.set(0, 3.05, 9.9); m.castShadow = true; G.add(m); bannerM = m.material; pole(-2.9, 9.95, 3.8); pole(2.9, 9.95, 3.8); }
  { const h = new THREE.Mesh(new THREE.CylinderGeometry(.30, .06, .46, 16, 1, true), std('#8f9aa0', { side: 2, metalness: .5, roughness: .4 })); h.rotation.x = -PI / 2 - .1; h.position.set(-6.6, 4.25, 8.3); G.add(h); }

  // the crowd
  const L = new THREE.TextureLoader(), skT = await L.loadAsync(base + 'skin.jpg'); skT.colorSpace = THREE.SRGBColorSpace;
  const sets = crowdSets(crowdData, base, low), spots = [], jit = a => (R() - .5) * a, face = (x, z) => Math.atan2(0 - x, 2.2 - z) + jit(.35);
  const add = (row, x, z, s = 1) => spots.push({ row, x: x + jit(.18), z: z + jit(.18), s: s * (.94 + R() * .12) });
  for (let x = -6.0; x <= 6.01; x += .72) add(0, x, 7.55); for (let x = -6.6; x <= 6.61; x += .80) add(0, x, 8.25 + .25 * Math.sin(x)); for (const s of [1, -1]) for (let z = -1.5; z <= 7; z += .74) { add(0, s * 6.0, z); if (z > .2) add(0, s * 6.7, z + .3); }
  for (let x = -7.4; x <= 7.41; x += .66) { add(1, x, 9.1); if (!low) add(1, x + .3, 9.85); } for (const s of [1, -1]) for (let z = -.6; z <= 8.8; z += .70) { add(1, s * 7.55, z); if (!low && z > 1) add(1, s * 8.25, z + .3); }
  spots.filter(p => p.row === 1 && p.z > 8.6).forEach((p, i) => { if (i % 9 === 4) { p.carry = true; spots.push({ row: 3, x: p.x, z: p.z, s: .92, y: 1.50, on: p }); } }); for (const [x, z] of [[-4.75, 7.35], [4.9, 7.4]]) { for (let i = spots.length - 1; i >= 0; i--) if (Math.hypot(spots[i].x - x, spots[i].z - z) < .62) spots.splice(i, 1); spots.push({ row: 4, x, z, s: 1.03, f: Math.atan2(-x * .5, -6) }); }
  for (const [x, z] of [[5.9, -1.5], [6.2, -2.4], [6.0, -3.5], [-6.0, -1.7], [-6.2, -2.7], [-5.95, -3.7]]) add(2, x, z);
  const by = sets.map(() => []); const rows = [0, 1, 2, 3, 4].map(r => sets.map((s, i) => [s, i]).filter(([s]) => s.row === r).map(([, i]) => i));
  let last = -1; for (const s of spots) { const c = rows[s.row]; let i = s.carry ? c.find(q => sets[q].who === 'badal') : c[Math.floor(R() * c.length)]; if (!s.carry && c.length > 1 && i === last) i = c[(c.indexOf(i) + 1) % c.length]; last = i; by[i].push(s); }
  const rimC = { value: new THREE.Color(1, .52, .22) }, look = { value: V(0, 1, 2) }, anim = (m, nk, beat) => { m.onBeforeCompile = s => { s.uniforms.uT = u; s.uniforms.uEx = ex; s.uniforms.uLk = look; s.uniforms.uNk = { value: new THREE.Vector4(...nk) }; s.uniforms.uBt = { value: beat ? 1 : 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 posB, norB; attribute vec2 iP; uniform float uT, uEx, uBt; uniform vec3 uLk; uniform vec4 uNk; vec2 kTurn(vec3 p, float km){ vec2 k = mix(uNk.xy, uNk.zw, km); vec3 l = transpose(mat3(instanceMatrix)) * (uLk - instanceMatrix[3].xyz); float a = clamp(atan(l.x, l.z), -1.1, 1.1), w = smoothstep(k.x - .03, k.x + .07, p.y) * (1. - smoothstep(.14, .20, length(vec2(p.x, p.z - k.y - .03)))); return vec2(a * (w * .78 + .22 * smoothstep(k.x * .55, k.x, p.y)), k.y); }
      float kMix(){ if (uBt > .5) return smoothstep(-.6, .6, sin(uT*(13.+4.*uEx))); float e = clamp(uEx*1.5 - iP.y*.6, 0., 1.); return e*(.62+.38*sin(uT*(7.+iP.y*3.)+iP.x)); }`)
      .replace('#include <beginnormal_vertex>', 'float km = kMix(); vec3 objectNormal = normalize(mix(normal, norB, km)); vec2 kT = kTurn(mix(position, posB, km), km); { float c = cos(kT.x), s = sin(kT.x); objectNormal.xz = vec2(c * objectNormal.x + s * objectNormal.z, c * objectNormal.z - s * objectNormal.x); }')
      .replace('#include <begin_vertex>', `vec3 transformed = mix(position, posB, km); { float c = cos(kT.x), s = sin(kT.x); vec2 q = transformed.xz - vec2(0., kT.y); transformed.xz = vec2(c * q.x + s * q.y, c * q.y - s * q.x) + vec2(0., kT.y); } transformed.y += (.05 + .17 * step(.62, iP.y) * step(.5, uNk.x - .55)) * clamp(uEx*1.5-iP.y*.5,0.,1.)*max(0.,sin(uT*8.+iP.x*3.)) * (1. - uBt); transformed.xz += .012*vec2(sin(uT*1.3+iP.x), cos(uT*1.1+iP.x*2.))*position.y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float kr = pow(1.-saturate(dot(normalize(vViewPosition), normal)), 2.6); outgoingLight += uRc*kr*(diffuseColor.rgb*1.3+.05);\n#include <opaque_fragment>`).replace('#include <common>', '#include <common>\nuniform vec3 uRc;'); s.uniforms.uRc = rimC; }; m.customProgramCacheKey = () => 'crowd2'; return m; };
  const crowdDepth = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { s.uniforms.uT = u; s.uniforms.uEx = ex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 posB; attribute vec2 iP; uniform float uT, uEx;').replace('#include <begin_vertex>', 'float e0 = clamp(uEx*1.5 - iP.y*.6, 0., 1.), km = e0*(.62+.38*sin(uT*(7.+iP.y*3.)+iP.x)); vec3 transformed = mix(position, posB, km);'); }; m.customProgramCacheKey = () => 'crowdDepth'; return m; };
  sets.forEach((s, i) => { const list = by[i]; if (!list.length) return; const ip = new Float32Array(list.length * 2); list.forEach((_, j) => { ip[j * 2] = R() * 6.3; ip[j * 2 + 1] = R(); });
    for (const [geo, m, tint] of [[s.skin, anim(new THREE.MeshStandardMaterial({ map: (s.who && faceMap(s.who)) || skT, roughness: .7 }), s.nk, s.row === 4), 0], [s.cloth, anim(new THREE.MeshStandardMaterial({ map: s.tex, roughness: .9, side: 2 }), s.nk, s.row === 4), 1]]) {
      geo.setAttribute('iP', new THREE.InstancedBufferAttribute(ip, 2)); const I = new THREE.InstancedMesh(geo, m, list.length); I.frustumCulled = false; I.receiveShadow = !low; if (!low) { I.castShadow = true; I.customDepthMaterial = crowdDepth(); } if (s.row === 2) team.push(I);
      const rr = rng(i * 31 + 5); list.forEach((p, j) => { O.position.set(p.x, p.y || 0, p.z); p.f ??= p.on ? (p.on.f ??= face(p.x, p.z)) : face(p.x, p.z); O.rotation.set(0, p.f, 0); O.scale.setScalar(p.s); O.updateMatrix(); I.setMatrixAt(j, O.matrix); const a = rr(); if (tint) { C.setHSL(a, s.row === 2 ? 0 : .32 * (a > .35), .80 + .15 * rr()); if (s.row === 2) C.set('#fff'); } else { const t = s.tone * (1.0 + .42 * a); C.setRGB(t, t * .98, t * .96); } I.setColorAt(j, C); }); G.add(I); } });
  // two dhols, gamchhas swung overhead when the crowd is up, and umbrellas for the rain
  for (const p of spots.filter(p => p.row === 4)) { const g = new THREE.Group(); const sh_ = canvasTex(128, 32, (x, w, h) => { x.fillStyle = '#8a3a16'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f0dcae'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(i * 16 - 8, 0); x.lineTo(i * 16, h); x.lineTo(i * 16 + 8, 0); x.stroke(); } }, { repeat: true }); const b = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .46, 18, 5, true), std('#ffffff', { map: sh_ })); const q = b.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 + .22 * (1 - (q.getY(i) / .23) ** 2); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } b.geometry.computeVertexNormals(); b.rotation.z = PI / 2; g.add(b); for (const s of [1, -1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(.152, .152, .02, 18), std('#e8d8b4')); e.rotation.z = PI / 2; e.position.x = s * .235; g.add(e); const c = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .022, 12), std('#2a1a12')); c.rotation.z = PI / 2; c.position.x = s * .236; g.add(c); } const o = new THREE.Group(); g.position.set(0, .98, .33); g.traverse(m => { m.castShadow = !low; }); o.add(g); o.position.set(p.x, 0, p.z); o.rotation.y = p.f; G.add(o); }
  { const L2 = spots.filter((p, i) => p.row === 1 && i % 5 === 2 && !p.carry), g = new THREE.PlaneGeometry(.95, .34, 14, 3).translate(.475, 0, 0), ip = new Float32Array(L2.length * 2); L2.forEach((_, i) => { ip[i * 2] = R() * 6.3; ip[i * 2 + 1] = R(); }); g.setAttribute('iP', new THREE.InstancedBufferAttribute(ip, 2));
    const m = new THREE.MeshStandardMaterial({ map: gamchha('#e8e0c8', '#b3261a', '#b3261a'), side: 2, roughness: .9 }); m.map.repeat.set(3, 1); m.onBeforeCompile = s => { s.uniforms.uT = u; s.uniforms.uEx = ex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iP; uniform float uT, uEx;').replace('#include <begin_vertex>', `vec3 transformed; { float on = clamp(uEx * 2.2 - .7 - iP.y * .5, 0., 1.), a = uT * (7.5 + iP.y * 2.) + iP.x, r = position.x, b = a - r * 1.25; vec3 h = vec3(.30 + .10 * cos(a), 2.02 + .05 * sin(a * 2.), .05 + .10 * sin(a)); transformed = h + vec3(cos(b) * r, position.y * .8 + .05 * sin(r * 9. - uT * 16.), sin(b) * r); transformed = mix(vec3(0., -3., 0.), transformed, step(.05, on)); transformed = mix(h, transformed, on); if (on < .05) transformed.y = -3.; }`); }; m.customProgramCacheKey = () => 'swing';
    const I = new THREE.InstancedMesh(g, m, L2.length); L2.forEach((p, i) => { O.position.set(p.x, 0, p.z); O.rotation.set(0, p.f || 0, 0); O.scale.setScalar(p.s); O.updateMatrix(); I.setMatrixAt(i, O.matrix); I.setColorAt(i, C.setHSL(R(), .55, .72)); }); I.frustumCulled = false; G.add(I); }
  const brollies = new THREE.Group(); brollies.visible = false; G.add(brollies);
  { const L3 = spots.filter((p, i) => p.row === 1 && !p.carry && i % 3 !== 1), g = new THREE.SphereGeometry(.60, 8, 4, 0, 2 * PI, 0, 1.0).scale(1, .82, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)) * 8 / (2 * PI), f = Math.abs(a - Math.round(a)); q.setY(i, q.getY(i) - .30); if (q.getY(i) < .09) q.setY(i, q.getY(i) + .05 * f); } const n = g.toNonIndexed(); n.computeVertexNormals(); const I = new THREE.InstancedMesh(n, std('#ffffff', { side: 2, roughness: .45 }), L3.length), S2 = new THREE.InstancedMesh(new THREE.CylinderGeometry(.009, .009, .95, 5).translate(0, -.30, 0), std('#30343a', { roughness: .5 }), L3.length), cols = ['#17191c', '#17191c', '#1d2a44', '#7c1d1d', '#23262b', '#1f4a3a', '#c79a1e'];
    L3.forEach((p, i) => { O.position.set(p.x + Math.sin(p.f || 0) * .18, 1.98 * p.s + R() * .10, p.z + Math.cos(p.f || 0) * .18); O.rotation.set((R() - .5) * .3, R() * 6, (R() - .5) * .3); O.scale.setScalar(.95 + R() * .15); O.updateMatrix(); I.setMatrixAt(i, O.matrix); S2.setMatrixAt(i, O.matrix); I.setColorAt(i, C.set(cols[Math.floor(R() * cols.length)])); }); I.frustumCulled = S2.frustumCulled = false; I.castShadow = false; brollies.add(I, S2); }
  // soft shadows the crowd throws towards us
  const st = canvasTex(64, 128, (x, w, h) => { x.filter = 'blur(6px)'; const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(50,28,30,0)'); g.addColorStop(1, 'rgba(46,26,28,.85)'); x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h * .62, w * .24, h * .34, 0, 0, 7); x.fill(); });
  const sh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.95, 2.3).rotateX(-PI / 2).translate(0, 0, .85), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, opacity: .62 }), spots.length); const sa = Math.atan2(-SUN.x, -SUN.z);
  spots.forEach((p, i) => { O.position.set(p.x, p.y ? -2 : .012, p.z); O.rotation.set(0, sa, 0); O.scale.set(1, 1, p.row ? 1.25 : .72); O.updateMatrix(); sh.setMatrixAt(i, O.matrix); }); sh.frustumCulled = false; sh.visible = low; G.add(sh);

  // grass at the edges
  { const gt2 = canvasTex(128, 64, (x, w, h) => { const r = rng(8); for (let i = 0; i < 46; i++) { const X = r() * w, H = 18 + r() * 44, b = r() * 18 - 9; x.strokeStyle = `hsl(${54 + r() * 20},${48 + r() * 20}%,${38 + r() * 30}%)`; x.lineWidth = 1.5 + r() * 1.5; x.beginPath(); x.moveTo(X, h); x.quadraticCurveTo(X, h - H * .6, X + b, h - H); x.stroke(); } });
    const n = low ? 260 : 700, g = new THREE.PlaneGeometry(.7, .30).translate(0, .14, 0), m = new THREE.InstancedMesh(g, sway(new THREE.MeshBasicMaterial({ map: gt2, alphaTest: .35, side: 2 }), .05, u), n); for (let i = 0; i < n; i++) { let x, z; do { x = (R() - .5) * 40; z = -6 + R() * 26; } while (Math.abs(x) < 9.2 && z < 11.2 && z > -9); O.position.set(x, 0, z); O.rotation.set(0, R() * 3, 0); O.scale.setScalar(.7 + R() * 1.1); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, C.setHSL(.13 + R() * .05, .5, .55 + R() * .25)); } m.frustumCulled = false; G.add(m); }

  const shafts = []; let motes;
  // sun shafts and floating dust
  if (!low) { const t = canvasTex(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,190,110,0)'); g.addColorStop(.5, 'rgba(255,200,120,1)'); g.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,.0)'); v.addColorStop(.25, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = v; x.fillRect(0, 0, w, h); });
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 + R() * 1.6, 15), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .10 + R() * .07, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: 2 })); m.position.set(8.4 - i * 1.6 + R(), 4.0, 10.5 - i * .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), SUN.clone().setZ(SUN.z * .25).normalize()); G.add(m); shafts.push(m); const o = m.material.opacity; upd.push(t => { m.material.opacity = o * (.75 + .25 * Math.sin(t * .4 + i * 2)); }); } }
  { const n = low ? 90 : 260, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (R() - .5) * 16; p[i * 3 + 1] = .2 + R() * 4.2; p[i * 3 + 2] = -5 + R() * 15; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const dt = canvasTex(32, 32, x => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,226,170,1)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: dt, size: .045, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false })); m.frustumCulled = false; motes = m; G.add(m); upd.push(t => { m.position.set(Math.sin(t * .13) * .8, Math.sin(t * .21) * .3, Math.cos(t * .11) * .8); }); }

  // bulbs on the bunting ropes and two floodlights on poles, lit at night
  const lampG = new THREE.Group(), bp = []; for (const [p] of flagN.filter((_, i) => i % 3 === 0)) bp.push(p.x, p.y - .05, p.z); const bgm = new THREE.BufferGeometry(); bgm.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  const glow = canvasTex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.22, 'rgba(255,236,190,1)'); g.addColorStop(.35, 'rgba(255,190,90,.35)'); g.addColorStop(1, 'rgba(255,150,50,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const bl2 = new THREE.Points(bgm, new THREE.PointsMaterial({ map: glow, size: .34, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(5, 3.6, 2), fog: false })); bl2.frustumCulled = false; lampG.add(bl2);
  for (const [x, y, z] of FLOOD) { const f = new THREE.Mesh(new THREE.PlaneGeometry(.62, .40), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 14.5, 11), side: 2, fog: false })); f.position.set(x, y, z); f.lookAt(0, .5, 1.5); lampG.add(f); const h = new THREE.Mesh(new THREE.BoxGeometry(.74, .52, .16), std('#22252a')); h.position.copy(f.position); h.quaternion.copy(f.quaternion); h.translateZ(-.10); G.add(h); pole(x, z + (z > 0 ? .1 : -.1), y + .1); }
  lampG.visible = false; G.add(lampG);
  const basics = []; G.traverse(o => { const m = o.material; if (m?.isMeshBasicMaterial && !lampG.children.includes(o) && o !== sh && !basics.includes(m)) { m.userData.c = m.color.clone(); basics.push(m); } });
  const setLook = L => { const q = sk.material.uniforms; q.uSun.value.copy(L.dir).normalize(); L.sky.forEach((c, i) => q['k' + i].value.set(c.r, c.g, c.b)); q.uCl.value.set(...L.cloud); q.uCA.value = L.cloudA; q.uGl.value = L.glow; q.uSt.value = L.stars; for (const m of basics) { m.color.copy(m.userData.c).multiply(L.tint); if (L.wet) { const g = m.color.r * .3 + m.color.g * .55 + m.color.b * .15; m.color.lerp(C.setRGB(g * .82, g, g * .86), .5); } if (far.includes(m) && L.lamps) m.color.multiplyScalar(.16); } for (const m of shafts) { m.material.color.set(L.sun); m.visible = L.rays > .3; } motes.material.opacity = L.motes; lampG.visible = !!L.lamps; brollies.visible = !!L.wet; rimC.value.setRGB(...(L.wet ? [.16, .19, .22] : L.lamps ? [.5, .38, .22] : [1, .52, .22])); sk.material.uniforms.uSt.value = L.stars; sk.material.uniforms.uOv.value = L.over || 0; for (const m of G.children) if (m.material?.roughness !== undefined && m.isMesh && m !== court) { m.material.userData.r0 ??= m.material.roughness; m.material.roughness = L.wet ? m.material.userData.r0 * .55 : m.material.userData.r0; } bannerM.emissiveIntensity = L.lamps ? .10 : .30; sh.material.opacity = .62 * Math.min(1, L.sunI / 5); };

  return { group: G, team, setLook, court, look, excite: ex, update: t => { u.value = t; sk.material.uniforms.uT.value = t; for (const f of upd) f(t); } };
}

// Puffs of dust kicked up by feet and falling bodies.
export class Dust {
  constructor(n = 90) {
    const t = canvasTex(128, 128, (x, w) => { const r = rng(31); for (let i = 0; i < 40; i++) { const a = r() * 7, d = r() * 34, R0 = 10 + r() * 20, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, R0); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); } });
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, T: 1, p: V(), v: V(), s: 1, r: 0 }));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('iA', this.a);
    const m = new THREE.MeshBasicMaterial({ map: t, color: '#f2bf85', transparent: true, depthWrite: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iA; varying float kA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkA = iA;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float kA;').replace('#include <opaque_fragment>', 'diffuseColor.a *= kA;\n#include <opaque_fragment>'); };
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  puff(x, y, z, size = .4, n = 1, sp = .5) { for (let k = 0; k < n; k++) { const q = this.d[this.i = (this.i + 1) % this.n], a = Math.random() * 6.3; q.t = 0; q.T = .7 + Math.random() * .7; q.p.set(x + Math.cos(a) * .06, y + .05, z + Math.sin(a) * .06); q.v.set(Math.cos(a) * sp * Math.random(), .25 + Math.random() * .4, Math.sin(a) * sp * Math.random()); q.s = size * (.7 + Math.random() * .6); q.r = Math.random() * 6; if (this.wet) { q.T = .45 + Math.random() * .35; q.v.set(Math.cos(a) * sp * (.6 + 1.6 * Math.random()), 1.0 + Math.random() * 1.7 * Math.min(1.4, sp + .4), Math.sin(a) * sp * (.6 + 1.6 * Math.random())); q.s = size * (.08 + Math.random() * .16); } } }
  update(dt, cam) { this.d.forEach((q, i) => { q.t += dt; const e = q.t / q.T; if (e >= 1) { this.a.setX(i, 0); O.scale.setScalar(0); O.position.set(0, -5, 0); } else { q.p.addScaledVector(q.v, dt); if (this.wet) { q.v.y -= 9.2 * dt; if (q.p.y < .02) { q.p.y = .02; q.v.set(0, 0, 0); } this.a.setX(i, 1.6 * Math.min(1, (1 - e) * 4)); } else { q.v.multiplyScalar(Math.exp(-dt * 2.2)); this.a.setX(i, .55 * (1 - e) * Math.min(1, e * 8)); } O.position.copy(q.p); O.quaternion.copy(cam.quaternion); O.rotateZ(q.r); O.scale.setScalar(q.s * (this.wet ? 1 : .5 + e * 1.7)); } O.updateMatrix(); this.mesh.setMatrixAt(i, O.matrix); }); this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; }
}
