// Materials: skin with dust and sweat, woven cloth, hair. All cloth patterns are painted here.
import * as THREE from 'three';

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; return t;
}
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const faces = {}; let skinMap, skinMask, eyeMap, weave;
export const faceMap = n => faces[n];
export async function loadLooks(base, who = []) {
  const L = new THREE.TextureLoader(), g = (f, s) => new Promise((ok, no) => L.load(base + f, t => { if (s) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, no));
  [skinMap, skinMask, eyeMap] = await Promise.all([g('skin.jpg', 1), g('skinmask.jpg', 0), g('eye.jpg', 1)]);
  await Promise.all(who.map(async n => { faces[n] = await g(`p_${n}.jpg`, 1); }));
  weave = canvasTex(64, 64, (x, w) => { const r = rng(3); for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) { const v = 120 + ((i + j) % 4 < 2 ? 40 : 0) + r() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 1, 1); } }, { srgb: false, repeat: true });
}

// light that wraps round the edge of skin and cloth when the sun is behind
const RIM = `
  float rimF = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.2);
  outgoingLight += uRim * rimF * (diffuseColor.rgb * 1.1 + .05);`;

export function skin(name, tone = 1, dust = .25, sweat = .5) {
  const m = new THREE.MeshStandardMaterial({ map: faces[name] || skinMap, roughness: .62, metalness: 0, color: new THREE.Color(tone, tone * .985, tone * .965) });
  m.userData.u = { uMask: { value: skinMask }, uDust: { value: dust }, uSweat: { value: sweat }, uRim: { value: new THREE.Color(1.0, .55, .25) }, uFlash: { value: 0 }, uMud: { value: 0 }, uWet: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uMask; uniform float uDust,uSweat,uFlash,uMud,uWet; uniform vec3 uRim; vec3 kMask; float kMud; varying vec3 vRest;
      float mudN(vec3 p){ return sin(p.x*23.+sin(p.y*17.)*2.)*sin(p.y*19.+sin(p.z*21.)*2.)*.5+sin(p.z*41.+p.y*33.)*sin(p.x*47.)*.3; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      kMask = texture2D(uMask, vMapUv).rgb;
      float kd = saturate(kMask.r * min(1., uDust * 1.6) + kMask.b * smoothstep(.35, 1., uDust)) * .82;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.27,.165), kd * (1. - uWet * .8)); diffuseColor.rgb *= 1. - .16 * uWet;
      kMud = smoothstep(.62, .95, uMud * 1.2 * mix(.45, 1., smoothstep(1.5, .3, vRest.y)) + .42 + .5 * mudN(vRest) * (1. - uMud * .4) - .30) * step(.001, uMud) * (1. - .85 * smoothstep(1.50, 1.56, vRest.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.165,.10,.058), kMud * .92);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(kMask.g + .06, kMask.g * .62, uSweat) + kd * .3 * (1. - uWet), .20 + kMask.g * .25, uWet); { float kb = fract(sin(dot(floor(vMapUv * 900.), vec2(12.98, 78.23))) * 43758.5); roughnessFactor *= mix(1., .45, step(.93 - .1 * uSweat, kb) * uSweat); } roughnessFactor = mix(roughnessFactor, .32, kMud);`)
      .replace('#include <opaque_fragment>', `
      // soft red glow where light leaves the skin
      outgoingLight += diffuseColor.rgb * vec3(.10,.028,.012) * (1. - uWet * .8) * (1. - saturate(dot(normal, vec3(0.,1.,0.)))) ;
      ${RIM}
      outgoingLight = mix(outgoingLight, vec3(1.,.42,.18), uFlash * (.25 + rimF));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'skin3';
  return m;
}

export const TIME = { value: 0 };
export function cloth(tex, opt = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: opt.rough ?? .86, side: THREE.DoubleSide, bumpMap: weave, bumpScale: opt.bump ?? .6, color: opt.color ?? 0xffffff });
  const u = m.userData.u = { uDust: { value: opt.dust ?? .15 }, uRim: { value: new THREE.Color(.95, .5, .22) }, uFold: { value: opt.fold ?? 1 }, uWet: { value: 0 }, uMud: { value: 0 }, uSwing: { value: new THREE.Vector3() }, uTug: { value: new THREE.Vector4() }, uTugD: { value: new THREE.Vector3() }, uHang: { value: new THREE.Vector4(...(opt.hang || [0, 0, 0, 0])) }, uTime: TIME };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vTug; uniform vec3 uSwing,uTugD; uniform vec4 uTug,uHang; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; float kh = (1. - smoothstep(uHang.x, uHang.y + .001, position.y)) * uHang.z, ka = atan(position.x, position.z);          // the loose edge swings, ripples and lags behind
      transformed += (uSwing * (.75 + .25 * sin(ka * 5. + position.y * 20.)) + normal * (.010 * sin(ka * 4. + position.y * 26. - uTime * 9.) * clamp(length(uSwing) * 14., 0., 1.) + max(0., dot(normal, uSwing)) * .5)) * kh;
      float kt = exp(-dot(position - uTug.xyz, position - uTug.xyz) / .0085) * uTug.w; transformed += uTugD * kt; vTug = exp(-dot(position - uTug.xyz, position - uTug.xyz) / .045) * uTug.w;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying float vTug; uniform float uDust,uFold,uWet,uMud; uniform vec3 uRim; uniform vec4 uTug;
      float mudN(vec3 p){ return sin(p.x*23.+sin(p.y*17.)*2.)*sin(p.y*19.+sin(p.z*21.)*2.)*.5+sin(p.z*41.+p.y*33.)*sin(p.x*47.)*.3; }
      float fold(vec3 p){ float a = atan(p.x, p.z);
        return sin(a*17.+p.y*9.+sin(p.y*21.+a*3.)*1.3)*.5 + sin(a*31.-p.y*14.+sin(a*7.)*1.7)*.32 + sin(p.y*46.+a*8.)*.18; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      float kf = fold(vRest); { vec3 kd = vRest - uTug.xyz; float a = atan(kd.y, length(kd.xz) * sign(kd.x + kd.z)); kf = mix(kf, sin(a * 11.) * 1.9, clamp(vTug, 0., 1.)); } diffuseColor.rgb *= 1. + uFold * .12 * kf; diffuseColor.rgb *= 1. - .42 * uWet;
      float kMud = smoothstep(.62, .95, uMud * 1.15 * smoothstep(1.75, .35, vRest.y) + .42 + .5 * mudN(vRest) * (1. - uMud * .4) - .30) * step(.001, uMud); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.155,.095,.055), kMud * .93);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.28,.17), uDust * (.55 + .45*kf) * smoothstep(1.25,.5,vRest.y));`)
      .replace('#include <bumpmap_pars_fragment>', '#include <bumpmap_pars_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 kg = vec2(dFdx(kf), dFdy(kf)); vec3 kx = dFdx(-vViewPosition), ky = dFdy(-vViewPosition);
        float kl = max(length(kx) + length(ky), 1e-5); normal = normalize(normal - uFold * .010 * (kx*kg.x + ky*kg.y) / (kl*kl) ); }`)
      .replace('#include <opaque_fragment>', `${RIM}\n#include <opaque_fragment>`);
  };
  { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, uWet); roughnessFactor = mix(roughnessFactor, .34, kMud * max(uWet, .35));'); }; }
  m.customProgramCacheKey = () => 'cloth3';
  return m;
}

export function hair(tint = 0xffffff) {
  const strands = canvasTex(256, 256, (x, w, h) => { const r = rng(9); x.fillStyle = '#120d0b'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 14 + r() * 40; x.strokeStyle = `rgba(${v + 12},${v + 4},${v},.55)`; x.lineWidth = .6 + r(); const a = r() * w, b = r() * h, l = 10 + r() * 24; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l * .6, b + r() * 8 - 4, a + l, b + r() * 10 - 5); x.stroke(); } }, { repeat: true });
  strands.repeat.set(3, 3);
  const m = new THREE.MeshStandardMaterial({ map: strands, color: tint, roughness: .55, bumpMap: strands, bumpScale: 2.2 });
  m.userData.u = { uRim: { value: new THREE.Color(.42, .24, .12) } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, m.userData.u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <opaque_fragment>', RIM.replace('+ .05', '+ .16') + '\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'hair2';
  return m;
}
// Strands. Each layer keeps only the hairs that are still that long; they lean, sway and thin out at the hairline.
export function strands(tint = 0xffffff, len = .014, lean = [0, -.3, .5]) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: .46, side: THREE.DoubleSide }), u = m.userData.u = { uLen: { value: len }, uLean: { value: new THREE.Vector3(...lean) }, uSway: { value: new THREE.Vector3() }, uWet: { value: 0 }, uRim: { value: new THREE.Color(.42, .24, .12) } }; m.defines = { USE_UV: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aShell; uniform float uLen,uWet; uniform vec3 uLean,uSway; varying vec2 vShell; varying vec2 vHair;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vShell = aShell; vHair = uv; float kh = aShell.x, kl = uLen * smoothstep(0., .02, aShell.y + .004) * (1. - .5 * uWet);
      vec3 kt = vec3(sin(position.x * 130. + position.z * 60.), 0., sin(position.z * 140. - position.y * 90.)) * .28 + vec3(sin(position.y * 210. + position.x * 90.) * .16);      // hair falls in tufts
      transformed += normal * kl * kh * (1. - .28 * kh) * (1. + .22 * sin(position.x * 170. + position.z * 120.) * sin(position.z * 150. + position.y * 80.)) + ((uLean + kt) * uLen + uSway) * kh * kh * smoothstep(0., .03, aShell.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vShell; varying vec2 vHair; uniform vec3 uRim; uniform float uWet;
      vec2 hh(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.xx + p.yx) * p.xy); }`)
      .replace('#include <map_fragment>', `
      vec2 kg = vHair * 760. + vec2(sin(vHair.y * 90.), cos(vHair.x * 80.)) * .8, kc = floor(kg), kr = hh(kc); float fw = max(fwidth(kg.x), fwidth(kg.y)), kd = length(fract(kg) - .5 - (kr - .5) * .5);
      float thin = smoothstep(0., .022, vShell.y), tall = (.45 + .55 * kr.x) * mix(.35, 1., thin), rad = mix(.66, .16, vShell.x / max(tall, .05)) * (1. + .25 * uWet);
      if (vShell.x < .01) rad = 9.; float keep = mix(step(kd, rad) * step(vShell.x, tall), step(vShell.x, .66 * mix(.3, 1., thin)), smoothstep(.6, 1.2, fw)); if (keep < .5 || kr.y > .02 + thin * 2.2) discard;
      diffuseColor.rgb *= vec3(.052, .037, .029) * (.40 + 1.15 * vShell.x) * (.65 + .8 * kr.y) * (1. - .35 * uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.50, .40, uWet) + .18 * kr.x;')
      .replace('#include <opaque_fragment>', RIM.replace('+ .05', '+ .14') + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'strand1'; return m;
}
export function eyes() { const m = new THREE.MeshStandardMaterial({ map: eyeMap, roughness: .10, envMapIntensity: 3.2, emissiveMap: eyeMap, emissive: 0x30302e }); return m; }
export const ivory = () => new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xf4eee0, roughness: .3, side: THREE.DoubleSide, emissive: 0x1c1a16 }), dark = () => new THREE.MeshBasicMaterial({ color: 0x180504 });

// ---- woven patterns. Cloth is mapped once round the waist (u 0..1) and in metres up the body (v).
const weaveNoise = (x, w, h, r, a = .05) => { for (let i = 0; i < w * h / 26; i++) { x.fillStyle = r() > .5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1); } };
export function gamchha(base, line, light) {
  const t = canvasTex(256, 256, (x, w, h) => { const r = rng(5); x.fillStyle = base; x.fillRect(0, 0, w, h); x.globalAlpha = .62; x.fillStyle = line; for (let i = 0; i < 8; i++) { x.fillRect(i * 32, 0, 15, h); x.fillRect(0, i * 32, w, 15); } x.globalAlpha = .75; x.fillStyle = light; for (let i = 0; i < 8; i++) { x.fillRect(i * 32 + 22, 0, 3, h); x.fillRect(0, i * 32 + 22, w, 3); } x.globalAlpha = 1; weaveNoise(x, w, h, r, .12); }, { repeat: true });
  t.repeat.set(5, 6); return t;
}
export function plain(col, stripe, seed = 1) {   // shorts: a side stripe at u .25 and .75
  return canvasTex(512, 128, (x, w, h) => { const r = rng(seed); x.fillStyle = col; x.fillRect(0, 0, w, h); if (stripe) { x.fillStyle = stripe; for (const u of [.25, .75]) x.fillRect(u * w - 6, 0, 12, h); } weaveNoise(x, w, h, r, .10); }, { repeat: true });
}
export function lungi(a, b, c, n = 14) {
  return canvasTex(512, 512, (x, w, h) => { const r = rng(n); x.fillStyle = a; x.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { x.globalAlpha = .7; x.fillStyle = b; x.fillRect(i * w / n, 0, w / n * .42, h); x.fillRect(0, i * h / n, w, h / n * .42); x.globalAlpha = .9; x.fillStyle = c; x.fillRect((i + .7) * w / n, 0, 3, h); x.fillRect(0, (i + .7) * h / n, w, 3); } x.globalAlpha = 1; weaveNoise(x, w, h, r, .09); }, { repeat: true });
}
export function sari(a, border, motif, seed) {
  return canvasTex(512, 512, (x, w, h) => { const r = rng(seed); x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = motif; for (let i = 0; i < 12; i++) for (let j = 0; j < 14; j++) { const X = (i + (j % 2) / 2) * w / 12, Y = j * h / 14; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(X + Math.cos(k) * 6, Y + Math.sin(k) * 6, 4, 2.4, k, 0, 7); x.fill(); } }
    x.fillStyle = border; x.fillRect(0, h * .865, w, h * .035); x.fillRect(0, h * .84, w, h * .01); weaveNoise(x, w, h, r, .08); }, { repeat: true });
}
export function jersey({ col, dark, trim, num, name, font, style = 0 }) {   // name and number on the back, number on the chest
  const t = canvasTex(1024, 1024, (x, w, h) => {
    const r = rng(8), Y = m => h - m / 2 * h;         // v is metres up the body; the texture spans 2 m
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    x.fillStyle = dark; for (const u of [.25, .75]) x.fillRect(u * w - 44, 0, 88, h);
    x.fillStyle = trim; for (const u of [.25, .75]) for (const s of [-1, 1]) x.fillRect(u * w + s * 44 - 5, 0, 10, h);
    x.globalAlpha = .9; if (style === 1) { x.fillStyle = dark; x.fillRect(0, Y(1.17), w, 40); x.fillStyle = trim; x.fillRect(0, Y(1.17) - 7, w, 7); x.fillRect(0, Y(1.17) + 40, w, 7); } if (style === 2) { x.globalAlpha = .38; x.fillStyle = dark; for (let i = 0; i < 24; i++) x.fillRect((i + .5) / 24 * w - 5, 0, 10, h); } x.globalAlpha = 1;
    x.fillStyle = trim; x.fillRect(0, Y(.965), w, 14);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const put = (txt, u, y, px, sy, sx) => { x.save(); x.translate(u * w, Y(y)); x.scale(sx, sy); x.font = `800 ${px}px ${font}`; x.lineWidth = px * .10; x.strokeStyle = dark; x.fillStyle = '#fffaf0'; x.strokeText(txt, 0, 0); x.fillText(txt, 0, 0); x.restore(); };
    for (const u of [0, 1]) { put(num, u, 1.235, 150, .80, 1.6); put(name, u, 1.405, 60, .62, 1.24); }
    put(num, .5, 1.29, 110, .62, 1.24);
    weaveNoise(x, w, h, r, .08);
  }, { repeat: true });
  t.repeat.set(1, .5); return t;
}
