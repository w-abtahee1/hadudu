// Puts the raid on screen: camera, input, display, slow motion and replay.
import * as THREE from 'three';
import { LOOKS, Post } from './light.js';
import { loadHumans, Body } from './human.js';
import * as LK from './looks.js';
import { Actor, Tail, smooth, loadMoves } from './actor.js';
import { Ground, Rain } from './weather.js';
import { Alive } from './alive.js';
import { Rag, stepRags, wear, POINT } from './physics.js';
import { buildVillage, Dust, SUN, FLOOD } from './village.js';
import { createRaid, MOVES, COURT } from './rules.js';
import { createBrain } from './brain.js';
import { createMatch, LENGTH } from './match.js';
import { connect, mirror } from './net.js';
import { connectP2P } from './p2p.js';
import { SERVER, MATCH } from './config.js';
const ONLINE = SERVER !== null || !!MATCH;
import { AT, BLUE, RED, stats } from './squad.js';
import { TEXT } from './text.js';
import * as SFX from './audio.js';

const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils;
const TEST = location.hash.startsWith('#test'), FONT = '"Baloo Da 2"', base = new URL('../assets/', import.meta.url).href;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('raid.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('raid.' + k, JSON.stringify(v)); } catch {} } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
let lang = store.get('lang', 'en'), level = store.get('level', 'easy'), tally = store.get('tally', { best: 0, won: 0, n: 0 }), games = store.get('games', { won: 0, n: 0 }), look = store.get('look', 'golden'), muted = store.get('muted', false), len = store.get('len', 'short'), N = null, room = null, T = TEXT[lang];
const low = !location.hash.endsWith('high') && (touch || (navigator.hardwareConcurrency || 8) <= 3);
const progress = (p, m) => { $('bar').style.width = p + '%'; if (m) $('loadmsg').textContent = m; };

// ---------- words
function words() {
  T = TEXT[lang]; document.documentElement.lang = lang; $('lang').textContent = T.lang; $('lang').lang = lang === 'en' ? 'bn' : 'en'; $('snd').setAttribute('aria-label', T.sound); $('pause').setAttribute('aria-label', T.pause);
  $('intro').textContent = T.intro; $('play').textContent = T.play; $('quick').textContent = T.quick; $('keys').textContent = touch ? T.keysTouch : T.keysPC; $('brl').textContent = T.breath;
  lobbyUI(); $('len').innerHTML = ['short', 'full'].map(l => `<button data-n="${l}" aria-pressed="${l === len}">${T.len[l]}</button>`).join(''); $('level').innerHTML = ['easy', 'medium', 'hard'].map(l => `<button data-l="${l}" aria-pressed="${l === level}">${T.level[l]}</button>`).join(''); $('look').innerHTML = Object.keys(LOOKS).map(l => `<button data-k="${l}" aria-pressed="${l === look}">${T.look[l]}</button>`).join('');
  $('mk1').textContent = T.baulk; $('mk2').textContent = T.bonus; $('replay').textContent = M ? T.best1 : T.replay; $('again').textContent = M ? T.rematch : T.again; $('tomenu').textContent = N ? T.net.lobby : T.menu; $('rep').textContent = T.skip; $('go').textContent = T.go; $('resume').textContent = T.resume; $('quit').textContent = T.quit; $('ph').textContent = T.paused;
  $('n0').textContent = T.team[0]; $('n1').textContent = T.team[1]; lab = ''; labels('raid'); if (S?.result && state === 'over') card(); if (state === 'final') finalCard(); if (state === 'ready') readyCard();
}
let lab = ''; function labels(k) { if (k === lab) return; lab = k; const key = c => touch ? '' : `<small>${c}</small>`, w = T.btn[k]; $('bR').innerHTML = w[0] + key('J'); $('bK').innerHTML = w[1] + key('K'); $('bD').innerHTML = w[2] + key('L'); $('acts').classList.toggle('held', k === 'held' || k === 'dive' || k === 'hold'); $('acts').classList.toggle('reach', k === 'dive' || k === 'hold'); }

// ---------- renderer
let gl; try { gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { progress(0, T.nogl); throw new Error('no webgl'); }
document.body.prepend(gl.domElement); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(44, 1, .1, 320); scene.fog = new THREE.FogExp2(0xeab477, .0105);
const hemi = new THREE.HemisphereLight(0xb4c6e6, 0xb87a48, 1.30), sun = new THREE.DirectionalLight(0xffb062, 5.8), bounce = new THREE.DirectionalLight(0xffd9b0, .85);
sun.target.position.set(0, 0, 1.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1536 : 4096); Object.assign(sun.shadow.camera, low ? { left: -8.5, right: 8.5, top: 7, bottom: -7, near: 6, far: 66 } : { left: -12, right: 12, top: 10, bottom: -9, near: 6, far: 66 }); sun.shadow.normalBias = .022; sun.shadow.bias = -.0004; sun.shadow.radius = 3;
bounce.position.set(-3, 3.5, -9); scene.add(hemi, sun, sun.target, bounce, bounce.target);
const key = new THREE.SpotLight(0xffe9c4, 0, 30, .95, .55, 1.1), fill = new THREE.SpotLight(0xffd7a0, 0, 30, .95, .6, 1.2); key.position.set(...FLOOD[0]); fill.position.set(...FLOOD[1]); key.target.position.set(0, 0, 1.5); fill.target.position.set(0, 0, 2.5); key.shadow.mapSize.setScalar(low ? 1024 : 2048); key.shadow.normalBias = .03; key.shadow.bias = -.0008; key.shadow.camera.near = 2;
const DPR = devicePixelRatio || 1; let ratio = low ? Math.min(DPR, 2) : Math.max(1.35, Math.min(DPR, 2)), post = new Post(gl, !low), lookName = 'golden', L = LOOKS.golden;
function envOf(l) { const pm = new THREE.PMREMGenerator(gl), es = new THREE.Scene(), u = { s: { value: l.dir.clone().normalize() }, a: { value: l.sky[1] }, b: { value: l.sky[3] }, g: { value: new THREE.Color(l.hemi[1]).multiplyScalar(l.lamps ? .25 : .75) }, k: { value: new THREE.Color(l.sun).multiplyScalar(l.lamps ? .3 : 3) } }; es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 s,a,b,g,k; void main(){ vec3 v=normalize(d); vec3 c=mix(g,mix(a,b,smoothstep(.0,.8,v.y)),smoothstep(-.12,.08,v.y)); c+=k*pow(max(dot(v,s),0.),9.); gl_FragColor=vec4(c,1.); }' }))); const t = pm.fromScene(es, .03).texture; pm.dispose(); return t; }
function setLook(n) {
  lookName = LOOKS[n] ? n : 'golden'; L = LOOKS[lookName]; const d = L.dir.clone().normalize(); scene.fog.color.set(L.fog); scene.fog.density = L.fogD; hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemiI; bounce.intensity = L.bounce;
  sun.color.set(L.sun); sun.intensity = L.sunI; sun.position.copy(d).multiplyScalar(40).add(V(0, 0, 2)); sun.castShadow = !L.lamps; for (const s of [key, fill]) { if (L.lamps) scene.add(s, s.target); else scene.remove(s, s.target); } key.castShadow = !!L.lamps; key.intensity = L.lamps ? 88 : 0; fill.intensity = L.lamps ? 40 : 0;
  gl.toneMappingExposure = L.exp; village.setLook(L); ground.u.uWet.value = L.wet || 0; rain.group.visible = !!L.wet; dust.wet = !!L.wet; dust.mesh.material.color.set(L.wet ? '#33211400'.slice(0, 7) : L.lamps ? '#a5835f' : '#f2bf85'); SFX.rain(!!L.wet); scene.fog.density = L.fogD; scene.environment?.dispose(); scene.environment = envOf(L); scene.environmentIntensity = L.env; for (const a of actors) for (const m of a.B.meshes) { const r = m.material.userData.u?.uRim; if (r) { r.value0 ??= r.value.clone(); r.value.copy(r.value0).multiplyScalar(L.wet ? .20 : L.lamps ? .55 : lookName === 'day' ? .45 : 1); if (L.wet) { const g = r.value.g * 1.5; r.value.setRGB(g * .85, g, g * 1.1); } } }
}
function size() { const w = innerWidth, h = innerHeight; gl.setPixelRatio(ratio); gl.setSize(w, h, false); post?.size(Math.round(w * ratio), Math.round(h * ratio)); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
const draw = () => { ground?.flush(); if (ground && L.wet) ground.mirror(scene, cam, [ground.court, rain.group, dust.mesh, ring, home, arrow, ...actors.flatMap(a => a.fuzz)]); paint(); }, paint = () => post ? post.render(scene, cam, L, sunD.copy(L.dir).normalize()) : (gl.setRenderTarget(null), gl.render(scene, cam)); const sunD = V();

// ---------- cast
let ground, rain, village, dust, raider, actors = [], defs = [], M = null, brain = null, ring, arrow, home, S = null, state = 'load', seed = Date.now() % 1e6;
const X = i => ({ x: 0, z: 0, vx: 0, vz: 0, face: 0, mode: 'guard' });
// The eight players. Each has his own body, face, hair, gamchha, name and number.
export const SQUAD = [
  { id: 'badal', en: 'Badal', bn: 'বাদল', num: '৪', top: 'tee', hair: null, gam: ['#e08a1e', '#7c2a10', '#fff0c8'], style: 1 },
  { id: 'topu', en: 'Topu', bn: 'তপু', num: '৯', top: 'vest', hair: 'hairL', gam: ['#2b8a4b', '#0f4226', '#f3e7bd'], style: 0 },
  { id: 'shahin', en: 'Shahin', bn: 'শাহীন', num: '৫', top: 'vest', hair: 'hair', gam: ['#c2321f', '#5f1010', '#ffe9c4'], style: 2 },
  { id: 'kalam', en: 'Kalam', bn: 'কালাম', num: '১', top: 'tee', hair: 'hair', tint: 0xffffff, grey: 1, gam: ['#f0e6cc', '#a3201c', '#a3201c'], style: 1 },
  { id: 'jahid', en: 'Jahid', bn: 'জাহিদ', num: '৮', top: 'tee', hair: 'hairB', band: 1, gam: ['#f2c230', '#8a4a0c', '#fff6d0'], style: 0 },
  { id: 'mithu', en: 'Mithu', bn: 'মিঠু', num: '২', top: 'tee', hair: 'hairB', gam: ['#7a3a9a', '#35124c', '#f0dcf4'], style: 2 },
  { id: 'roni', en: 'Roni', bn: 'রনি', num: '৬', top: 'tee', hair: 'hairL', gam: ['#1f9a98', '#0c4448', '#e6f6e4'], style: 0 },
  { id: 'raju', en: 'Raju', bn: 'রাজু', num: '৭', top: 'tee', hair: 'hair', gam: ['#e2a32a', '#8f1f18', '#fff2cc'], style: 1, red: 1 },
  { id: 'rubel', en: 'Rubel', bn: 'রুবেল', num: '১০', top: 'vest', hair: 'hairL', band: 1, gam: ['#f0e6cc', '#1c4f8a', '#1c4f8a'], style: 0, red: 1 },
  { id: 'sajal', en: 'Sajal', bn: 'সজল', num: '৩', top: 'tee', hair: 'hairB', gam: ['#2f8a4a', '#124426', '#eef6d8'], style: 2, red: 1 },
  { id: 'nayan', en: 'Nayan', bn: 'নয়ন', num: '১১', top: 'vest', hair: 'hairL', gam: ['#e2711f', '#7a2a0c', '#fff0d0'], style: 2, red: 1 },
  { id: 'habib', en: 'Habib', bn: 'হাবিব', num: '১২', top: 'tee', hair: 'hair', grey: .45, gam: ['#f4efe0', '#2c6b4a', '#2c6b4a'], style: 0, red: 1 },
  { id: 'tuhin', en: 'Tuhin', bn: 'তুহিন', num: '১৪', top: 'tee', hair: 'hair', gam: ['#2a8fa0', '#0c414c', '#e8f7f4'], style: 1, red: 1 },
  { id: 'mizan', en: 'Mizan', bn: 'মিজান', num: '১৫', top: 'tee', hair: null, band: 1, gam: ['#8a2438', '#3c0c18', '#f7d9c8'], style: 0, red: 1 } ];
SQUAD.forEach((p, i) => { p.at = AT[i]; });
const nameOf = i => SQUAD[i][lang];
let IV, DK; function cast(D) {
  const all = SQUAD.map((o, i) => {
    const b = new Body(D, o.id), lod = low ? 1 : 0, sk = LK.skin(o.id, 1.0, .16 + (i * 37 % 10) / 40, .7), gt = LK.cloth(LK.gamchha(...o.gam), { rough: .92 });
    b.add('body', sk, lod); b.add('shorts', LK.cloth(LK.plain(o.red ? '#8a1a14' : '#142a5e', o.red ? '#f2b22c' : '#e9ecf2', i), { hang: [.72, .98, 1] })); b.add('eyes', LK.eyes(), lod, false); b.add('band', gt);
    if (o.hair) { const h = LK.hair(); if (o.grey) h.color.setRGB(10, 9.4, 8.8).multiplyScalar(o.grey); h.colorWrite = false; h.depthWrite = false; b.add(o.hair, h); const f = LK.strands(0xffffff, { hairL: .046, hair: .026, hairB: .009 }[o.hair], o.hair === 'hairL' ? [i % 2 ? .3 : -.3, -.42, .5] : [i % 2 ? .12 : -.12, -.05, .34]); if (o.grey) f.color.setRGB(9, 8.6, 8.2).multiplyScalar(o.grey); b.add(o.hair, f, 0, false, low ? 7 : 16); } if (o.band) b.add('headband', gt);
    b.add(o.top, LK.cloth(LK.jersey({ col: o.red ? '#cc2a1c' : '#1f55b8', dark: o.red ? '#7d120c' : '#0f2a66', trim: o.red ? '#f5b52e' : '#f4f1e6', num: o.num, name: o.bn, font: FONT, style: o.style }), { fold: .8, hang: [1.06, 1.30, .30] }));
    scene.add(b.group); const a = new Actor(b, { seed: i }); a.tail = new Tail(a, gt, { at: V(i % 2 ? .14 : -.14, .035, .085) }); a.skin = sk; b.mouth(IV ??= LK.ivory(), DK ??= LK.dark()); a.rag = new Rag(a); a.alive = new Alive(a, i); scene.add(a.tail.mesh);
    a.fuzz = b.meshes.filter(m => m.material.userData.u?.uLen); a.onStep = (p, sp, k) => { ground.foot(p.x, p.z, a.face + (k ? -.2 : .2), k === 0, clamp(.34 + sp * .11, .4, .9)); if (sp > 2.2 || Math.random() < .25) dust.puff(p.x, 0, p.z, .16 + sp * .055, sp > 3.5 ? 2 : 1, .5); if (S && i === S.raider.id && sp > 1) SFX.play('step', { v: clamp(sp * .12, .1, .6), r: .8 + Math.random() * .5 }); }; return a; });
  actors = all; raider = all[7]; defs = all.slice(0, 7);
}
const M4 = new THREE.Matrix4();
function marks() {
  const rt = LK.canvasTex(256, 256, x => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.setLineDash([46, 21]); x.beginPath(); x.arc(128, 128, 108, 0, 7); x.stroke(); });
  ring = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: rt, color: '#ffe2a0', transparent: true, depthWrite: false, opacity: 0, fog: false })); ring.position.y = .02; ring.renderOrder = 2;
  const ht = LK.canvasTex(8, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(.08, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(.92, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  home = new THREE.Mesh(new THREE.PlaneGeometry(10, .5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ht, color: '#ffcf62', transparent: true, depthWrite: false, opacity: 0, fog: false, blending: THREE.AdditiveBlending })); home.position.y = .02; arrow = new THREE.Mesh(new THREE.ConeGeometry(.11, .20, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd45e', fog: false })); arrow.visible = false; scene.add(ring, home, arrow);
}

// ---------- input
const keys = new Set(), press = { reach: 0, kick: 0, dodge: 0 }, st = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
const KEY = { KeyJ: 'reach', Space: 'reach', KeyK: 'kick', KeyL: 'dodge' };
addEventListener('keydown', e => { if (e.repeat || e.target instanceof HTMLInputElement) return; if (KEY[e.code] && state === 'play') { press[KEY[e.code]] = 1; $({ reach: 'bR', kick: 'bK', dodge: 'bD' }[KEY[e.code]]).classList.add('dn'); e.preventDefault(); } if (/^Arrow/.test(e.code)) e.preventDefault(); keys.add(e.code); if (e.code === 'Escape') { if (state === 'pause' || !$('pausebox').hidden) resume(); else pause(); } if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && !N) { if (state === 'menu') startMatch(); else if (!$('end').hidden) again(); else skipOn(); } });
addEventListener('keyup', e => { keys.delete(e.code); if (KEY[e.code]) $({ reach: 'bR', kick: 'bK', dodge: 'bD' }[KEY[e.code]]).classList.remove('dn'); });
addEventListener('blur', () => { keys.clear(); st.id = null; st.x = st.y = 0; });
for (const [b, k] of [['bR', 'reach'], ['bK', 'kick'], ['bD', 'dodge']]) { const el = $(b); el.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') press[k] = 1; el.classList.add('dn'); }); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(n, () => el.classList.remove('dn')); }
const cv = gl.domElement, nub = $('nub'), stick = $('stick');
cv.addEventListener('pointerdown', e => { if (state !== 'play' || st.id !== null || (e.pointerType !== 'mouse' && e.clientX > innerWidth * .62)) return; st.id = e.pointerId; st.ox = e.clientX; st.oy = e.clientY; if (e.pointerType !== 'mouse') { const r = stick.offsetWidth / 2; stick.style.left = clamp(e.clientX - r, 6, innerWidth) + 'px'; stick.style.bottom = 'auto'; stick.style.top = clamp(e.clientY - r, 0, innerHeight - 2 * r) + 'px'; } });
addEventListener('pointermove', e => { if (e.pointerId !== st.id) return; const dx = e.clientX - st.ox, dy = e.clientY - st.oy, d = Math.hypot(dx, dy), m = Math.min(1, d / 52); st.x = d ? dx / d * m : 0; st.y = d ? dy / d * m : 0; nub.style.transform = `translate(${st.x * 46}px,${st.y * 46}px)`; });
const drop = e => { if (e.pointerId !== st.id) return; st.id = null; st.x = st.y = 0; nub.style.transform = ''; stick.removeAttribute('style'); }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
document.addEventListener('contextmenu', e => e.preventDefault());
function input() { const k = (...a) => a.some(c => keys.has(c)) ? 1 : 0; let x = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA') + st.x, y = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS') - st.y; const I = { mx: -x, mz: y, run: !k('ShiftLeft', 'ShiftRight'), a: !!press.reach, b: !!press.kick, c: !!press.dodge }; press.reach = press.kick = press.dodge = 0; return I; }

// ---------- display
const say = m => { const e = $('say'); e.textContent = m; e.classList.remove('go2'); void e.offsetWidth; e.classList.add('go2'); };
let hintKey = null; const hint = k => { if (k === hintKey) return; hintKey = k; $('hint').hidden = !k; if (k) $('hint').textContent = k === 'watch' ? T.net.oneMore : k === 'mate' ? T.net.mate : T.h[k]; };
const show = (id, v) => { $(id).hidden = !v; }, only = (...on) => { const open = !!N && !$('pausebox').hidden && ['intro', 'ready', 'play', 'over'].includes(state); for (const i of ['menu', 'hud', 'marks', 'pad', 'end', 'pull', 'hint', 'rep', 'ready', 'pausebox', 'tapon', 'lobby']) show(i, on.includes(i) || i === 'pausebox' && open); hintKey = null; show('lang', ['menu', 'final', 'lobby'].includes(state) || state === 'over' && !M || state === 'pause'); show('pause', !!on.length && !['menu', 'lobby', 'final', 'replay', 'pause'].includes(state) && (state !== 'over' || !!M)); show('score', !!M && !['menu', 'lobby', 'replay', 'intro'].includes(state)); document.body.classList.toggle('match', !!M); };
const put = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
const time = s => { const c = Math.ceil(s); return T.num(Math.floor(c / 60)) + ':' + T.num(String(c % 60).padStart(2, '0')); };
function board() { if (!M) return; M.teams.forEach((t, i) => { put('s' + i, T.num(t.score)); const e = $('p' + i), h = t.all.map(p => t.on.includes(p.id) ? 1 : 0).sort().reverse().join(''); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = [...h].map(c => `<i class="${c === '1' ? 'on' : ''}"></i>`).join(''); } }); put('mt', M.shoot ? T.shoot : `${T.half[M.half - 1]} ${time(M.clock)}`); }
function hud() {
  const R = S.raider, D = S.youDefend, c = Math.max(0, Math.ceil(S.clock)), el = $('clock'); put('clock', T.num(c)); el.classList.toggle('hot', c <= 8 && S.phase === 'raid'); board();
  const b = clamp(S.breath / 30, 0, 1); $('br').firstElementChild.style.transform = `scaleX(${b})`; $('br').classList.toggle('lowb', b < .27); const men = $('men'); if (men.children.length !== S.defs.length) men.innerHTML = '<i></i>'.repeat(S.defs.length); men.classList.toggle('red', D);
  [...men.children].forEach((e, i) => e.classList.toggle('t', S.touched.includes(i))); $('mk1').classList.toggle('on', S.baulk); $('mk2').classList.toggle('on', S.bonus);
  const held = R.held.length > 0; if (N) { show('pad', control()); if (!control()) { show('pull', false); hint(S.youDefend ? S.t > 1 ? 'watch' : null : 'mate'); return; } }
  if (D) {
    const me = S.defs[S.me], hold = me?.st === 'hold'; labels(hold ? 'hold' : 'def'); $('bK').classList.toggle('off', S.helpCool > 0); show('pull', held); if (held) $('pull').firstElementChild.style.width = clamp(S.pin / 1.6 * 100, 4, 100) + '%';
    hint(S.phase === 'ready' ? 'wait' : hold ? (touch ? 'squeeze' : 'squeezeKey') : S.contact ? 'stop' : games.n < 3 && S.t < 12 ? 'guard' : null); return;
  }
  const dive = held && R.z < MOVES.stretch.range + .5; labels(dive ? 'dive' : held ? 'held' : 'raid'); $('bK').classList.remove('off'); show('pull', held); if (held) $('pull').firstElementChild.style.width = clamp(R.pull * 100, 4, 100) + '%';
  hint(S.phase === 'ready' ? 'go' : dive ? 'dive' : held ? (touch ? 'held' : 'heldKey') : S.contact || S.bonus ? 'home' : b < .27 ? 'low' : M?.must && S.t < 6 ? 'must' : tally.n < 3 && S.t < 9 ? 'deep' : R.z < .9 && R.vz < -.5 && !S.baulk ? 'baulk' : null);
}
// N is the connection while playing with friends, room says who is in the match
const myTeam = () => N ? N.team : 0, person = id => room?.people.find(p => p.id === id), control = () => !N ? true : S.youDefend ? S.me >= 0 : N.by === N.id;   // do you play somebody in this raid?
const names = a => a.map(nameOf).join(', ');
function card() {                                         // single raid result
  const r = S.result, ok = r.type === 'score'; $('end').classList.toggle('lost', r.type === 'out'); show('replay', true); show('again', true); show('tomenu', true); show('ewait', false); show('eleave', false);
  put('eh', ok ? (r.super ? T.win.super : T.win.score)(r.raid) : r.type === 'empty' ? T.win.empty : T.out); put('ep', ok ? T.good(S.touched.map(i => nameOf(S.defs[i].id)), r.bonus) : r.type === 'empty' ? T.emptyWhy : T.why[r.reason] + ' ' + T.def); put('es', T.best(tally.best, tally.won, tally.n));
}
const trait = i => { const [a, b, c] = SQUAD[i].at; return T.trait[c >= 1.1 ? 'str' : a >= 1.05 ? 'spd' : b >= 1.05 ? 'reach' : 'all']; };
function readyCard() {
  const D = S.youDefend, p = SQUAD[M.raider], sp = M.golden ? T.golden : M.shoot ? T.shootN(Math.ceil(M.shoot / 2), M.tie) : M.must ? T.must : '';
  const mineRaid = !N || N.by === N.id, who = N && N.by && !mineRaid ? person(N.by)?.name : ''; $('ready').classList.toggle('blue', M.turn === 1); put('rh', D ? T.defend : mineRaid ? T.yourRaid : T.net.mate); put('rn', p[lang]); put('rno', p.num); put('rt', trait(M.raider) + (who ? ' · ' + T.net.raids(who) : '')); put('rs', sp); show('rs', !!sp); show('go', !D && mineRaid);
  const pool = !D && mineRaid && !M.shoot ? M.teams[myTeam()].on : []; $('pick').innerHTML = pool.length > 1 ? pool.map(i => `<button data-i="${i}" aria-pressed="${i === M.raider}"><b>${SQUAD[i].num}</b>${SQUAD[i][lang]}</button>`).join('') : '';
}
function finalCard() {
  const [a, b] = M.teams.map(t => t.score), w = M.winner === myTeam(); $('end').classList.toggle('lost', !w); put('eh', w ? T.won : T.net.won(M.winner)); const st = Object.entries(M.stats), top = k => st.reduce((m, x) => x[1][k] > m[1][k] ? x : m), r = top('raid'), t = top('tackle');
  put('ep', `${T.team[0]} ${T.num(a)} – ${T.num(b)} ${T.team[1]}. ` + (M.toss ? T.byToss : M.golden ? T.byGolden : M.shoot ? T.byShoot : '')); put('es', T.top(nameOf(r[0]), r[1].raid, nameOf(t[0]), t[1].tackle) + (N ? '' : ' ' + T.games(games.won, games.n))); show('replay', !!best); const boss = !N || room?.host === N.id; show('again', boss); show('tomenu', boss); show('ewait', !boss); if (!boss) put('ewait', T.net.waitAgain(person(room?.host)?.name || '')); show('eleave', !!N); put('eleave', T.net.leave);
}

// ---------- bodies. The rules always put defenders at z > 0; when you defend, the picture is turned round.
const F = SQUAD.map(() => ({ ...X(), target: V(), look: V(), linkL: null, linkR: null, lk: V() })), rs = F[7], tv = V(), sim = { x: 0, z: 0, vx: 0, vz: 0, face: 0 };
let sg = 1, after = 0, tape = [], best = null, cast_ = { r: 7, d: BLUE, on: new Set([7, ...BLUE]) };
const at = (v, x, y, z) => v.set(x * sg, y, z * sg), place = (s, o) => { s.x = o.x * sg; s.z = o.z * sg; s.vx = o.vx * sg; s.vz = o.vz * sg; s.face = o.face + (sg < 0 ? Math.PI : 0); };
const snap = ({ lk, ...s }) => ({ ...s, target: s.target.clone(), look: s.look.clone(), linkL: s.linkL?.clone(), linkR: s.linkR?.clone() }), unsnap = ([i, s]) => Object.assign(F[i], snap(s));
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function bench(dt) {                                      // everyone who is not in this raid
  if (!M) return; const A = M.teams[S.youDefend ? 1 - myTeam() : myTeam()], r = rs_(); let j = 0;
  for (const id of M.shoot ? A.all.map(p => p.id) : A.on) {
    if (id === S.raider.id || S.defs.some(d => d.id === id)) continue; const l = j % 2 ? -1 : 1, n = j >> 1, s = F[id]; j++; let x = l * (3.35 + n * .55) * sg, z = -(2.5 + n * .95) * sg;
    for (const [ox, oz, q] of [[r.x, r.z, 2.1], ...(S.phase === 'over' ? [[(r.x + cam.position.x) / 2, (r.z + cam.position.z) / 2, 1.6]] : []), [cam.position.x, cam.position.z, S.phase === 'over' ? 2.6 : 1.5]]) { const dx = x - ox, dz = z - oz, h = Math.hypot(dx, dz); if (h < q) { x = clamp(ox + (dx || l) / (h || 1) * q, -4.9, 4.9); z = oz + dz / (h || 1) * q; } }
    if (dt) { const top = S.phase === 'over' ? 5.5 : 3, k = Math.min(1, dt * (S.phase === 'over' ? 6 : 3.2)), vx = clamp((x - s.x) * k / dt, -top, top), vz = clamp((z - s.z) * k / dt, -top, top); s.vx += (vx - s.vx) * .2; s.vz += (vz - s.vz) * .2; s.x += s.vx * dt; s.z += s.vz * dt; } else { s.x = x; s.z = z; s.vx = s.vz = 0; }
    s.mode = 'guard'; s.mt = 0; s.crouch = .22; s.linkL = s.linkR = null; s.jaw = undefined; s.look.set(r.x, 1.1, r.z); s.face = turn(s.face, Math.atan2(r.x - s.x, r.z - s.z), .1);
  }
  if (!M.shoot) [M.teams[0], M.teams[1]].forEach((t, k) => t.out.forEach((id, n) => { if (id === S.raider.id || S.defs.some(d => d.id === id)) return; const s = F[id], q = k === myTeam() ? -1 : 1; Object.assign(s, { x: 5.42 * q, z: q * (1.0 + n * .66), vx: 0, vz: 0, mode: 'sit', mt: 0, crouch: 0 }); s.look.set(rs_().x, .9, rs_().z); s.face = turn(s.face, Math.atan2(rs_().x - s.x, rs_().z - s.z), .1); }));
}
const rs_ = () => F[S.raider.id];
function pose(dt) {
  const R = S.raider, r = F[R.id], act = actors[R.id], over = S.phase === 'over', res = S.result, won = over && res.type !== 'out', lost = over && !won, you = !S.youDefend;
  if (won) { after += dt; const v = Math.max(0, 1 - after / .8), ly = R.act === 'stretch'; sim.vz = (ly ? -1.4 : Math.min(R.vz, -2.6)) * v; sim.vx = R.vx * v; sim.x += sim.vx * dt; sim.z += sim.vz * dt; const lying = ly && after < 1.0; if (after > .55 && !lying) sim.face = turn(sim.face, (sg > 0 ? Math.PI : 0) + .35, 1 - Math.exp(-dt * 6)); place(r, sim); r.mode = lying ? 'stretch' : after > (ly ? 1.5 : .8) && res.raid > 0 ? 'win' : 'guard'; r.mt = 1; r.crouch = .15; r.look.set(cam.position.x, 1.5, cam.position.z); }
  else if (lost) { after += dt; sim.vx = sim.vz = 0; place(r, sim); r.mode = res.reason === 'pinned' || R.held.length ? 'caught' : 'dejected'; r.mt = 1; r.crouch = 0; }
  else { Object.assign(sim, { x: R.x, z: R.z, vx: R.vx, vz: R.vz, face: R.face }); place(r, sim); const a = R.act; r.mode = a || (R.held.length ? 'held' : 'guard'); r.mt = a ? clamp(R.at / MOVES[a].T, 0, 1) : 0; r.act = clamp(R.pull, 0, 1);
    const g = S.defs[R.target]; if (a && g) at(r.target, g.x, 1.12, g.z); let n = S.defs[0], b = 1e9; for (const d of S.defs) { const q = Math.hypot(d.x - R.x, d.z - R.z); if (q < b) { b = q; n = d; } }
    if (R.held.length || (S.contact && R.vz < -1)) at(r.look, R.x * .7, 1.1, R.z - 5); else r.look.lerp(at(tv, n.x, 1.25, n.z), .12); r.crouch = S.phase === 'ready' ? .35 : S.contact ? .5 : 1; }
  r.linkL = r.linkR = null; r.jaw = S.phase === 'raid' ? SFX.mouthOpen(dt) : undefined; const n7 = S.defs.length, manned = j => N ? S.who?.some(w => w[1] === j) : j === S.me;
  S.defs.forEach((d, i) => {
    const s = F[d.id]; s.linkL = s.linkR = null; s.jaw = undefined;
    if (over) { d.vx *= Math.exp(-dt * 6); d.vz *= Math.exp(-dt * 6); if (won && d.st === 'hold') { d.st = 'down'; d.t = 1.1; d.kind = 'shaken'; } if (d.st === 'down') { d.t -= dt; if (d.t <= 0) d.st = 'done'; } if (d.st === 'lunge') { d.st = 'down'; d.t = .9; d.kind = 'ankle'; } }
    if (over && lost && d.st !== 'hold' && d.st !== 'down') {   // the others step aside so you can see the man on the ground
      const cx = cam.position.x * sg - R.x, cz = cam.position.z * sg - R.z, L_ = Math.hypot(cx, cz) || 1, ux = cx / L_, uz = cz / L_, px = d.x - R.x, pz = d.z - R.z, f = px * ux + pz * uz, l = -px * uz + pz * ux, room = f > -.25 ? 1.35 + .25 * Math.max(0, f) : .75; if (Math.abs(l) < room && f < L_ + .6) { const t = ((l < 0 ? -1 : 1) * room - l) * Math.min(1, real_ * 7), v = clamp(t / Math.max(real_, .004), -3.4, 3.4); d.vx = -uz * v; d.vz = ux * v; d.x += d.vx * real_; d.z += d.vz * real_; } }
    place(s, d); s.mode = 'guard'; s.mt = 0; s.crouch = d.st === 'chase' ? .7 : 1; s.look.set(r.x, 1.05, r.z);
    if (d.st === 'lunge') { s.mode = d.kind === 'ankle' ? 'dive' : 'grab'; s.mt = clamp(1 - d.t / (d.kind === 'ankle' ? .52 : .36), 0, 1); }
    else if (d.st === 'hold' && lost && d.kind !== 'ankle' && after > .10) { s.mode = 'ankle'; act.bone(d.i % 2 ? 'chest' : 'hips', s.target); s.target.y += .05; }      // pinned: they go down on top of him
    else if (d.st === 'hold') { s.mode = d.kind === 'ankle' ? 'ankle' : 'waist'; const f = d.side > 0 ? 'L' : 'R'; if (d.kind === 'ankle') { act.bone('foot' + (S.defs.some((o, j) => j < i && o.st === 'hold' && o.kind === 'ankle' && (o.side > 0) === (d.side > 0)) ? (f === 'L' ? 'R' : 'L') : f), s.target); s.target.y += .06; } else act.bone(d.i % 2 ? 'spine' : 'hips', s.target); }
    else if (d.st === 'down') { if (d.kind === 'waist') s.crouch = .8; else { s.mode = 'down'; s.mt = clamp(1 - d.t / (d.kind === 'ankle' ? 1.05 : 1.1), 0, 1); } }
    else if (over) { s.mode = lost ? 'cheer' : res.type === 'empty' ? 'guard' : 'dejected'; s.crouch = .1; }
    else if (!S.contact && n7 >= 6 && !manned(i)) for (const j of i === 0 || i === n7 - 2 ? [i + 1] : i === 1 || i === n7 - 1 ? [i - 1] : []) { const o = S.defs[j]; if (o.st !== 'guard' || manned(j)) continue; const q = Math.hypot(o.x - d.x, o.z - d.z); if (q > .7 && q < 1.42 && !d.go && !o.go) { at(s.lk, (d.x + o.x) / 2, .92, (d.z + o.z) / 2); const side = (Math.cos(d.face) * (o.x - d.x) - Math.sin(d.face) * (o.z - d.z)) > 0; s[side ? 'linkL' : 'linkR'] = s.lk; s.mode = 'link'; } }
    if (lost && d.st === 'hold' && after > 2.1) d.st = 'done';
  });
  bench(dt); if (over && after > 1.5) return;
  tape.push([dt, [R.id, ...S.defs.map(d => d.id)].map(i => [i, snap(F[i])]), S.touched.map(i => S.defs[i].id), R.id]); let sum = 0; for (let i = tape.length - 1; i >= 0; i--) { sum += tape[i][0]; if (sum > 5.2) { tape.splice(0, i); break; } }
}
let flip = 0;
function flesh(dt, hot, rid) {
  flip ^= 1; const moved = []; actors.forEach((a, i) => {
    const on = cast_.on.has(i); if (a.B.group.visible !== on) { a.B.group.visible = on; a.tail.mesh.visible = on; } if (!on) return; const s = F[i], idle = s.mode === 'sit' || (M && !S.defs.some(d => d.id === i) && i !== rid && state !== 'intro'); if (idle && low && (i & 1) === flip) return;
    a.update(idle && low ? dt * 2 : dt, s); moved.push(i); if (idle) a.rag.solid = false; });
  bodies(dt, rid); LK.TIME.value = clockT; let held1 = null; if (rid >= 0) for (let i = 0; i < 14; i++) if (F[i].mode === 'waist' && cast_.on.has(i)) { held1 = actors[i].bone('handL', gv); break; } for (const i of moved) { const a = actors[i], s = F[i]; a.B.group.updateMatrixWorld(true); a.tail.update(dt); a.alive.update(dt, s, { wet: L.wet || 0, grab: i === rid ? held1 : null }); const u = a.skin.userData.u, h = hot?.includes(i); u.uFlash.value += ((h ? .30 + .16 * Math.sin(clockT * 9) : 0) - u.uFlash.value) * .2;
    if (s.mode === 'down' || s.mode === 'ankle' || s.mode === 'dive' || s.mode === 'caught') { u.uDust.value = Math.min(1, u.uDust.value + dt * .35); if (Math.random() < .3 && Math.abs(s.vx) + Math.abs(s.vz) > .5) dust.puff(s.x, 0, s.z, .5, 1, .7); } }
}
const FLOOR = new Set(['down', 'caught', 'ankle', 'dive', 'stretch']), gv = V(); let thud = 0;
function bodies(dt, rid) {                                 // physics: who is loose, who holds whom
  thud -= dt; const holds = new Set(); if (rid >= 0) for (let i = 0; i < 14; i++) { const m = F[i].mode; if (cast_.on.has(i) && (m === 'ankle' || m === 'waist')) holds.add(i); }
  const hits = stepRags(RAGS ??= actors.map(a => a.rag), dt, i => {
    if (!cast_.on.has(i) || state === 'intro' || state === 'menu' || state === 'lobby') return null; const s = F[i], r = actors[i].rag; r.solid = s.mode !== 'sit' && s.mode !== 'proud'; let grip = null;
    if (holds.has(i)) { const R = actors[rid].rag, t = s.target; let n = 0, b = 9; for (const k of s.mode === 'ankle' ? [POINT.footL, POINT.footR] : [POINT.hips, POINT.chest]) { const d = Math.hypot(R.t[k * 3] - t.x, R.t[k * 3 + 1] - t.y, R.t[k * 3 + 2] - t.z); if (d < b) { b = d; n = k; } } grip = [[POINT.handL, R, n], [POINT.handR, R, n]]; }
    return { mode: i === rid && s.mode === 'held' && holds.size > 1 ? 'pulled' : s.mode, mt: s.mt || 0, grip };
  });
  for (const r of RAGS) if (r.on && r.w > .001) wear(r);
  for (const r of RAGS) if (r.on && r.w > .5) { const i = r.a.seed, s = F[i], sp = Math.hypot(s.vx, s.vz); if (FLOOR.has(s.mode) && (sp > .35 || Math.random() < .03)) ground.drag(r.x[0], r.x[2], Math.random() * 6, .34, .42, .10 + Math.min(.12, sp * .04)); }
  for (const h of hits) { ground.drag(h.x, h.z, Math.random() * 6, .45, .5, clamp(h.v * .12, .2, .6)); if (L.wet && h.v > 2.4) SFX.play('splash', { v: .5 }); if (h.v > 2) dust.puff(h.x, 0, h.z, .5 + h.v * .08, 2, .9); if (thud <= 0 && h.v > 2.4) { thud = .16; SFX.play('thud', { v: clamp(h.v * .12, .2, .7), r: 1.1 }); } }
}
let RAGS = null;
const freshAll = () => { for (const a of actors) { a.fresh = true; a.first = false; a.tail.ready = false; a.rag.fresh = true; } };

// ---------- camera
const cp = V(0, 3, -8), cl = V(0, 1, 3), wp = V(), wl = V(); let fov = 44, shake = 0, boost = 0;
function camera(dt) {
  const port = cam.aspect < .85, a = state === 'replay' ? F[repR] : rs_(), k = port ? 1.32 : 1; let wf = port ? 58 : 46, sp = 4, bl = .28;
  if (state === 'menu' || state === 'lobby') { const t = clockT * .12; wp.set(Math.sin(t) * 2.6 + 1.2, 1.5 + .25 * Math.sin(t * 1.7), -4.3 * k + Math.cos(t) * .6); wl.set(port ? 0 : .5, port ? .55 : 1.05, 2.2); wf = port ? 56 : 40; sp = 1.4; bl = 1; }
  else if (state === 'intro') { const t = introT; if (t < 2.7) { const e = smooth(t, 0, 2.7); wp.set(6.5 - 5 * e, 5.6 - 2.6 * e, -8.5 + 2 * e); wl.set(0, 1.6 - .6 * e, 6); wf = port ? 62 : 48; bl = .2; } else if (t < 5.3) { const e = (t - 2.7) / 2.6; wp.set(3.2 - 6.2 * e, 1.18, -4.6 * (port ? 1.12 : 1)); wl.set(2.9 - 6.2 * e, 1.32, -2.0); wf = port ? 48 : 36; bl = 1; } else { const e = (t - 5.3) / 2.6; wp.set(-3.0 + 6.0 * e, 1.18, -1.1); wl.set(-2.7 + 6.0 * e, 1.32, 1.7); wf = port ? 48 : 36; bl = 1; } sp = introCut ? 400 : 9; introCut = false; }
  else if (state === 'final') { const w = M.winner === myTeam(), t = clockT * .2; wp.set(Math.sin(t) * 1.8, 1.15, -5.6 * k); wl.set(0, port ? .5 : 1.0, w ? -2 : 1); wf = port ? 56 : 42; sp = 2; bl = .9; }
  else if (state === 'replay') { const t = repT, z = Math.sign(repSg); wp.set(a.x + 3.1 * Math.cos(.5 + t * .22), .75 + .10 * t, a.z - 3.0 * Math.sin(.9 + t * .16) - .6); wl.set(a.x, .85, a.z + .35); wf = port ? 58 : 40; sp = 5; bl = 1; }
  else if (S.phase === 'over') { const w = S.result.type !== 'out'; bl = 1; if (w) { const t = after * .25; wp.set(a.x + 1.5 * Math.cos(t) + (port ? 0 : .5), 1.25, a.z - 3.1 * k); wl.set(a.x - (port ? 0 : .5), port ? .72 : 1.08, a.z); wf = port ? 52 : 40; } else if (S.raider.held.length && !S.youDefend) { const t = after * .16 - .3; wp.set(a.x + Math.sin(t) * 2.7 * k, .98 + .12 * after, a.z - Math.cos(t) * 2.7 * k); wl.set(a.x, port ? .30 : .40, a.z); wf = (port ? 50 : 40) - 3 * smooth(after, 0, 1.6); sp = 7; }
    else { const t = after * .14; wp.set(a.x + 2.3 * Math.cos(t), port ? 2.5 : 1.75, a.z - 2.9 * k); wl.set(a.x, port ? .2 : .42, a.z); wf = port ? 50 : 38; sp = 4.5; } if (w) sp = 2.6; }
  else if (S.youDefend) { const m = S.defs[S.me], mx = m ? m.x * sg : 0, mz = m ? m.z * sg : -4, h = S.raider.held.length; wp.set(mx * .5 + a.x * .2, h ? port ? 3.3 : 2.75 : port ? 4.0 : 3.05, Math.max(-11.5, Math.min(mz, a.z) - (h ? 3.5 : port ? 5.2 : 3.9) * (port ? 1.1 : 1))); wl.set(mx * .35 + a.x * .4, .75, Math.min(1.0, a.z * .55 + mz * .45 + 1.7)); wf = port ? 60 : 48; sp = h ? 3.4 : 5; bl = h ? .7 : .22; }
  else if (S.raider.held.length) { wp.set(a.x * .8 + (a.x > 0 ? -1.5 : 1.5), 1.5, Math.max(-6.6, a.z - 3.7 * k)); wl.set(a.x, .85, a.z + .1); wf = port ? 56 : 44; sp = 3.4; bl = .75; }
  else if (S.contact) { wp.set(a.x * .72, 1.75, Math.max(-6.9, a.z - 5.4 * k)); wl.set(a.x * .9, .95, a.z + .5); sp = 5.5; }
  else { wp.set(a.x * .66, port ? 3.5 : 2.45, a.z - (port ? 5.6 : 4.55)); wl.set(a.x * .74, .85, a.z + 2.5); sp = 6; }
  if (snapCam) { sp = 400; snapCam = false; }
  const e = 1 - Math.exp(-dt * sp); cp.lerp(wp, e); cl.lerp(wl, Math.min(1, e * 1.25)); fov += (wf - fov) * e; shake *= Math.exp(-dt * 6);
  cam.position.copy(cp); const q = calm ? 0 : shake; cam.position.x += Math.sin(clockT * 47) * .05 * q; cam.position.y = Math.max(.35, cam.position.y + Math.sin(clockT * 61) * .045 * q); cam.lookAt(cl); cam.fov = fov; cam.updateProjectionMatrix();
  boost += (({ intro: 2.6, final: 2.2, menu: .6, lobby: .6 }[state] ?? (S.phase === 'over' ? 1.6 : state === 'replay' ? 1.4 : .4)) - boost) * Math.min(1, dt * 5); bounce.intensity = L.bounce * (1 + boost); bounce.position.set(cam.position.x - 1.5, 3.2, cam.position.z - 1); bounce.target.position.copy(cl);
  if (post) { let far = cam.position.distanceTo(tv.set(a.x, 1, a.z)); if (state === 'intro') far = cam.position.distanceTo(cl); else if (state !== 'menu' && state !== 'lobby' && state !== 'final') for (const d of S.defs) far = Math.max(far, cam.position.distanceTo(tv.set(F[d.id].x, 1, F[d.id].z)) - .6); post.focus += (far - post.focus) * (post.focus > far ? e : 1); post.blur += (bl - post.blur) * e; }
}

// ---------- flow
let clockT = 0, slow = 1, slowT = 0, endT = 0, repT = 0, repI = 0, repA = 0, repR = 7, repSg = 1, repTape = null, exG = 0, introT = 0, introCut = false, snapCam = false, readyT = 0, held_ = null, acc = 0, bench_ = 0;
function setRaid(raid) {
  S = raid; sg = S.youDefend ? -1 : 1; after = 0; tape = []; acc = 0; const ids = S.defs.map(d => d.id); cast_.r = S.raider.id; cast_.d = ids; cast_.on = new Set(M ? [...BLUE, ...RED] : [S.raider.id, ...ids]); village.team.forEach(t => { t.visible = !M; });
  brain = S.youDefend && !N ? createBrain(S, { level, must: M?.must }) : null; Object.assign(sim, { x: S.raider.x, z: S.raider.z, face: 0, vx: 0, vz: 0 }); freshAll(); const r = rs_(); place(r, sim); if (M) for (const f of F) f.face = Math.atan2(-f.x, -f.z); pose(0);
}
function reset() { M = null; setRaid(createRaid({ level, seed: ++seed * 7919, off: stats(7), def: [0, 1, 2, 3, 4, 5, 6].map(stats) })); }
function sound() { SFX.start(); SFX.mute(muted); document.activeElement?.blur(); }
function begin() { sound(); best = null; reset(); state = 'play'; slowT = 0; words(); only('hud', 'marks', 'pad'); }
function startMatch() {
  sound(); best = null; ground.clear(); actors.forEach(a => a.alive.clean()); M = createMatch({ level, seed: ++seed * 6151, squads: [RED.map(stats), BLUE.map(stats)], ...LENGTH[len] }); setRaid(M.next()); state = 'intro'; introT = 0; introCut = true; words(); only('tapon'); lineUp(); say(T.vs); SFX.play('whistle', { v: .3 }); SFX.play('cheer', { v: .5 });
}
function lineUp() { [RED, BLUE].forEach((sq, k) => sq.forEach((id, i) => { const s = F[id]; Object.assign(s, { x: (i - 3) * .92, z: k ? 1.7 : -2.0, vx: 0, vz: 0, face: Math.PI, mode: 'proud', mt: 0, crouch: 0, linkL: null, linkR: null, jaw: undefined }); s.look.set(s.x * .8, 1.5, -9); })); freshAll(); }
function toReady() { state = 'ready'; for (const f of F) f.face = Math.atan2(-f.x, -f.z); place(rs_(), sim); freshAll(); pose(0); readyT = S.youDefend ? 2.3 : M.teams[0].on.length > 1 && !M.shoot ? 4.2 : 2.3; snapCam = true; readyCard(); only('ready'); board(); fade(); }
function play() { state = 'play'; slowT = 0; only('hud', 'marks', 'pad'); hud(); }
function fade() { const f = $('fade'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function skipOn() { if (N) { if (state === 'intro') N.send({ t: 'go' }); return; } if (state === 'intro') toReady(); else if (state === 'ready') play(); else if (state === 'over' && M && endT < 1.6) endT = 0; }
function toMenu() { if (N) return N.send({ t: 'lobby' }); reset(); best = null; state = 'menu'; words(); only('menu'); }
const again = () => N ? N.send({ t: 'start' }) : M ? startMatch() : begin();
function pause() { if (!['play', 'ready', 'intro'].includes(state) && !(state === 'over' && M)) return; if (N) { show('pausebox', true); show('lang', true); return; } held_ = state; state = 'pause'; show('pausebox', true); show('lang', true); show('pause', false); SFX.pause(true); }
function resume() { if (N) { show('pausebox', false); show('lang', false); return; } if (state !== 'pause') return; state = held_; show('pausebox', false); show('lang', false); show('pause', true); SFX.pause(false); }
function startReplay() { const b = M ? best : { tape, r: S.raider.id, sg }; if (!b?.tape.length) return; held_ = state; state = 'replay'; repTape = b.tape; repR = b.r; repSg = b.sg; repI = 0; repA = 0; repT = 0; freshAll(); const f = repTape[0]; f[1].forEach(unsnap); if (M) { cast_.on = new Set(f[1].map(x => x[0])); } snapCam = true; only('rep'); }
function endReplay() { if (state !== 'replay') return; state = held_; only('end'); if (M) { cast_.on = new Set([...BLUE, ...RED]); lineFinal(); } }
function lineFinal() { const w = M.winner; [RED, BLUE].forEach((sq, k) => sq.forEach((id, i) => { const s = F[id]; Object.assign(s, { x: (i - 3) * (k === w ? .86 : 1.0) + (k ? .2 : 0), z: k === w ? -2.0 - .35 * (i % 2) : 1.6 + .4 * (i % 2), vx: 0, vz: 0, face: Math.PI + (i - 3) * .07, mode: k === w ? 'cheer' : 'dejected', mt: 0, crouch: 0, linkL: null, linkR: null, jaw: undefined }); s.look.set(0, 1.5, -8); })); freshAll(); }
function raidDone() {                                     // apply the raid to the match and move on
  const w = N ? N.w : M.finish(), my = myTeam(), t0 = w.by === my; let msg = w.pts[0] ? T.plus(0, w.pts[0]) : w.pts[1] ? T.plus(1, w.pts[1]) : T.noPts; if (w.pts[0] && w.pts[1]) msg = T.plus(0, w.pts[0]) + '  ' + T.plus(1, w.pts[1]);
  const extra = w.allOut >= 0 ? T.allOut(w.allOut) : w.superTackle ? T.superT : w.superRaid ? T.superR : w.type === 'dead' ? T.dead : ''; say(extra ? `${msg}\n${extra}` : msg); if (w.allOut >= 0) { SFX.play('cheer', { v: 1 }); exG = 1.8; }
  const v = (t0 ? w.pts[my] * 1.2 + (tape.length ? .1 : 0) : w.pts[my] ? 1.5 + (w.superTackle ? 2 : 0) + (S.defs[S.me]?.st === 'done' || S.raider.held.includes(S.me) ? 1 : 0) : w.pts[1 - my] * .5); pend = v > (best?.v ?? 0) ? { v, r: S.raider.id, sg } : null; then_ = w.then; board();
}
let pend = null, then_ = 'raid';
function moveOn() {
  if (pend) { best = { ...pend, tape: tape.slice() }; pend = null; }
  if (then_ === 'end') { state = 'final'; if (!N) { const w = M.winner === 0; games = { won: games.won + (w ? 1 : 0), n: games.n + 1 }; store.set('games', games); } words(); lineFinal(); snapCam = true; fade(); only('end'); finalCard(); SFX.play('cheer', { v: 1 }); exG = 2; return; }
  if (then_ === 'half' || then_ === 'shoot' || then_ === 'golden') { say({ half: T.halfTime, shoot: T.tie, golden: T.golden }[then_]); SFX.play('whistle', { v: .5 }); }
  if (N) return; setRaid(M.next()); toReady();
}
function events(E) {
  const D = S.youDefend, w = i => [S.defs[i].x * sg, S.defs[i].z * sg], nm = i => { const q = N && S.who?.find(w => w[1] === i); return (q && person(q[0])?.name) || nameOf(S.defs[i].id); };
  for (const e of E) switch (e.type) {
    case 'enter': say(T.s.enter); SFX.play('whistle', { v: .35 }); break;
    case 'contact': slow = .22; slowT = .5; shake = .7; SFX.play('gasp', { v: .6 }); break;
    case 'touch': if (e.how !== 'grab') { say(S.touched.length > 1 ? T.s.touches(S.touched.length) : T.s.touch(nm(e.i))); SFX.play('slap', { v: 1 }); exG = 1; SFX.play('cheer', { v: .45, r: 1.08 }); } actors[S.defs[e.i].id].flinch = 1; break;
    case 'grab': say(D ? e.i === S.me ? T.s.gotHim : T.s.mateGot(nm(e.i)) : T.s.grab); shake = 1; SFX.play('thud', { v: .9 }); SFX.play('gasp', { v: .5 }); dust.puff(...[w(e.i)[0], 0, w(e.i)[1]], .8, 6, 1.4); exG = 1; if (navigator.vibrate) try { navigator.vibrate(40); } catch {} break;
    case 'miss': if (e.kind === 'ankle') { SFX.play('thud', { v: .6, r: 1.2 }); dust.puff(w(e.i)[0], 0, w(e.i)[1], .9, 7, 1.5); exG = Math.max(exG, .6); } break;
    case 'slip': say(D ? T.s.heSlipped : T.s.slip); slow = .35; slowT = .28; SFX.play('cheer', { v: .4, r: 1.1 }); exG = 1; break;
    case 'shake': say(D ? T.s.heBroke : T.s.shake); SFX.play('cheer', { v: .5 }); exG = 1; break;
    case 'call': say(T.s.call); SFX.play('slap', { v: .7 }); SFX.play('slap', { v: .6, at: 0 }); break;
    case 'pull': case 'squeeze': if (!D || e.type === 'squeeze') { SFX.play('step', { v: 1, r: .7 }); shake = Math.max(shake, .35); } break;
    case 'bonus': say(T.s.bonus); SFX.play('cheer', { v: .35, r: 1.12 }); exG = Math.max(exG, .7); break;
    case 'baulk': SFX.play('tin', { v: .5 }); break;
    case 'stretch': slow = .30; slowT = .45; break;
    case 'dodge': case 'kick': case 'reach': SFX.play('step', { v: .8, r: 1.4 }); break;
    case 'over': { const ok = S.result.type === 'score', out = S.result.type === 'out', good = D ? out : ok; state = 'over'; endT = M ? (S.result.type === 'empty' ? 1.5 : 2.6) : ok ? 2.7 : 2.1; for (const i of ['pad', 'pull', 'marks', 'hint', ...(M ? ['hud'] : [])]) show(i, false); hintKey = null; const pile = out && S.raider.held.length; slow = pile ? .24 : .32; slowT = pile ? 1.15 : .5; if (pile) { shake = 1.3; for (let k = 0; k < 5; k++) dust.puff(...((r) => [r.x + (Math.random() - .5) * .9, 0, r.z + (Math.random() - .5) * .9])(rs_()), .9, 3, 1.5); SFX.play('thud', { v: 1, r: .85 }); } SFX.play('whistle', { v: .6 });
      if (ok || out) { SFX.play('cheer', { v: good ? 1 : .55, r: good ? 1 : .9 }); if (out) SFX.play('thud'); if (good) setTimeout(() => SFX.play('cheer', { v: .8, r: .94 }), 900); exG = good ? 1.6 : 1.1; }
      if (!D && !N) { tally = { best: Math.max(tally.best, S.result.raid), won: tally.won + (ok ? 1 : 0), n: tally.n + 1 }; store.set('tally', tally); } if (M) { raidDone(); show('tapon', true); } break; }
  }
}
function step(dt) {
  if (N) { const u = input(), k = S.youDefend ? -1 : 1, on = control(), I = on ? { mx: u.mx * k, mz: u.mz * k, run: u.run, a: u.a, b: u.b, c: u.c } : { mx: 0, mz: 0, run: true, a: false, b: false, c: false }; S.input(I, N.send); events(S.advance(dt, on ? I : null, N.ping)); return; }
  acc += dt; let n = 0; const u = input(), H = 1 / 120;
  while (acc >= H && n++ < 8) {
    if (S.youDefend) { S.step(H, brain(H), { mx: -u.mx, mz: -u.mz, grab: u.a, help: u.b, swap: u.c }); } else S.step(H, { mx: u.mx, mz: u.mz, run: u.run, reach: u.a, kick: u.b, dodge: u.c });
    u.a = u.b = u.c = false; if (M) M.tick(H); acc -= H; events(S.events); if (S.phase === 'over') break;
  }
}
let real_ = 0; function frame(real) {
  real = Math.min(real, .05); real_ = real; if (state === 'pause') { camera(0); return; } clockT += real; slowT -= real; const dt = real * (slowT > 0 && !calm && !N ? slow : 1);
  if (state === 'replay') {
    repT += real; repA += real * (repT > .6 ? .5 : .75); while (repI < repTape.length && repA > 0) { const f = repTape[repI++]; repA -= f[0]; f[1].forEach(unsnap); flesh(f[0], f[2], repR); } if (repI >= repTape.length) endReplay();
  } else if (state === 'intro') { const p = introT; introT += real; if ((p < 2.7 && introT >= 2.7) || (p < 5.3 && introT >= 5.3)) { introCut = true; say(T.team[p < 2.7 ? 0 : 1]); SFX.play('dha', { v: 1, b: 'fx' }); SFX.play('cheer', { v: .4 }); } flesh(dt, null, -1); if (introT > 7.9 && !N) toReady(); }
  else if (state === 'final') flesh(dt, null, -1);
  else if (state === 'play') { step(dt); pose(dt); flesh(dt, S.touched.map(i => S.defs[i].id), S.raider.id); if (state === 'play') hud(); }
  else {
    pose(dt); flesh(dt, S.touched.map(i => S.defs[i].id), S.raider.id);
    if (N) { /* the server decides when to go on */ } else if (state === 'ready') { readyT -= real; if (readyT <= 0) play(); } else if (state === 'over') { if (M) { endT -= real; if (endT <= 0) moveOn(); } else if (endT > 0) { endT -= real; if (endT <= 0) { only('end'); card(); } } }
  }
  const R = S.raider, live = state === 'play', D = S.youDefend, heat = live ? (R.held.length ? 1 : S.contact ? .9 : S.phase === 'raid' ? .35 + R.z * .06 : .1) : state === 'over' || state === 'final' ? .5 : state === 'intro' ? .45 : .05;
  exG *= Math.exp(-real * .75); const w = Math.max(exG, heat > .8 ? .55 : state === 'intro' ? .5 : state === 'final' ? .8 : 0); village.excite.value += (clamp(w, 0, 1) - village.excite.value) * (1 - Math.exp(-real * 5));
  SFX.mix(heat, clamp(S.breath / 30, 0, 1), live && S.phase === 'raid');
  let mark = null, op = 0; if (live && D) { mark = S.defs[S.me]; op = mark ? .95 : 0; } else if (live && !R.held.length && S.phase === 'raid') { let nb = 1.95; for (const d of S.defs) { const q = Math.hypot(d.x - R.x, d.z - R.z); if (q < nb && d.st !== 'down' && !S.touched.includes(d.i)) { nb = q; mark = d; } } op = mark ? (nb < MOVES.reach.aim ? .95 : .5) : 0; }
  ring.material.opacity += (op - ring.material.opacity) * .25; if (mark) ring.position.set(mark.x * sg, .02, mark.z * sg); ring.rotation.y = clockT * .9; arrow.visible = !!(live && D && mark); if (arrow.visible) { const hd = actors[mark.id].bone('head', tv); arrow.position.set(hd.x, hd.y + .34 + .04 * Math.sin(clockT * 5), hd.z); arrow.rotation.y = clockT * 2; }
  home.material.opacity += ((live && !D && (S.contact || S.bonus) ? .34 + .16 * Math.sin(clockT * 7) : 0) - home.material.opacity) * .15;
  camera(real); if (N) tags(live); dust.update(dt, cam); { const r = rs_(); village.look.value.set(r.x, 1.1, r.z); } village.update(clockT); if (rain.update(clockT, real, cam, innerHeight * ratio)) SFX.play('thunder', { v: .5, at: 0 }); if (L.wet) { const f = rain.light; hemi.intensity = L.hemiI * (1 + 1.6 * f); }
}
let last = 0, lite = false;
// Keeping it smooth. When a device is too slow, extras go first and sharpness last, and never below a floor.
const shadows = n => { sun.shadow.mapSize.setScalar(n); key.shadow.mapSize.setScalar(Math.min(n, 1024)); for (const l of [sun, key]) { l.shadow.map?.dispose(); l.shadow.map = null; } }, fuzzOff = v => { lite = v; const n = low ? 7 : 16, k = low ? 4 : 7; for (const a of actors) for (const f of a.fuzz) { const g = f.geometry, u = f.material.userData.u.uLen; u.v0 ??= u.value; g.setDrawRange(0, v ? g.index.count / n * k : Infinity); u.value = v ? u.v0 * n / k * .85 : u.v0; } }, toRatio = r => { const was = ratio; ratio = Math.min(ratio, r); size(); return () => { ratio = was; size(); }; }, fx = (k, v) => { if (!post || !post[k]) return null; post[k] = v; post.defs(); return () => { post[k] = true; post.defs(); }; };
const STEPS = low ? [() => DPR > 1.75 && toRatio(1.75), () => { shadows(1024); return () => shadows(1536); }, () => { rain.lines.geometry.setDrawRange(0, 700); return () => rain.lines.geometry.setDrawRange(0, Infinity); }, () => DPR > 1.5 && toRatio(1.5), () => { fuzzOff(true); return () => fuzzOff(false); }, () => DPR > 1.25 && toRatio(1.25)]
  : [() => { const r = DPR < 1.3 ? 1 : 1.5; return ratio > r && toRatio(r); }, () => { ground.on = false; return () => { ground.on = true; }; }, () => { shadows(2048); return () => shadows(4096); }, () => fx('ao', false), () => fx('dof', false), () => ratio > 1.2 && toRatio(1.2), () => { const c = []; village.group.traverse(o => { if (o.isInstancedMesh && o.castShadow) { o.castShadow = false; c.push(o); } }); return () => c.forEach(o => { o.castShadow = true; }); }, () => { fuzzOff(true); return () => fuzzOff(false); }, () => ratio > .99 && toRatio(1)];
let lv = 0, undo = [], fr = 0, sum = 0, cnt = 0, before = 0, settled = false;
function lower() { while (lv < STEPS.length) { const u = STEPS[lv++](); if (u) { undo.push(u); return true; } } return false; }
function measure(n) { const px = new Uint8Array(4), g = gl.getContext(), t = performance.now(); for (let i = 0; i < n; i++) { draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; }
function tune() {                                          // while the loading screen is up: find what this device can draw in time
  try { const t0 = performance.now(), goal = low ? 17 : 11; draw(); let ms = measure(1); if (ms > goal * 5) { while (lower()); draw(); return; } measure(1); while ((ms = measure(3) * 1.15) > goal && lower()) { measure(1); if (performance.now() - t0 > 3000) { if (ms > goal * 1.6) lower(); break; } } } catch {}
}
function watch(d) {                                        // during play: only act on a long slow spell, and take the step back if it did not help
  if (settled || state === 'pause' || document.hidden || d > .6) { fr = sum = cnt = 0; return; } if (++fr < 30) return; sum += d; if (++cnt < 100) return; const avg = sum / cnt; fr = sum = cnt = 0;
  if (before) { if (avg > before * .93) { undo.pop()?.(); if (++bad > 1) settled = true; } before = 0; return; } if (avg > .036) { if (lower()) before = avg; else settled = true; }
}
let bad = 0;
function loop(t) { requestAnimationFrame(loop); const d = (t - last) / 1000 || .016; last = t; frame(d); draw(); watch(d); }

// ---------- buttons
$('lang').onclick = () => { lang = lang === 'en' ? 'bn' : 'en'; store.set('lang', lang); hintKey = null; words(); };
const sndUI = () => { $('wave').style.display = muted ? 'none' : ''; $('snd').setAttribute('aria-pressed', !muted); }; $('snd').onclick = () => { muted = !muted; store.set('muted', muted); SFX.mute(muted); sndUI(); }; sndUI();
$('level').onclick = e => { const l = e.target.closest('button')?.dataset.l; if (!l) return; level = l; store.set('level', l); words(); reset(); };
$('len').onclick = e => { const l = e.target.closest('button')?.dataset.n; if (!l) return; len = l; store.set('len', l); words(); };
$('look').onclick = e => { const l = e.target.closest('button')?.dataset.k; if (!l) return; look = l; store.set('look', l); setLook(l); words(); };
$('pick').onclick = e => { const i = e.target.closest('button')?.dataset.i; if (i === undefined || state !== 'ready') return; if (N) return N.send({ t: 'pick', v: +i }); setRaid(M.choose(+i)); readyT = 3.5; readyCard(); };
$('play').onclick = startMatch; $('quick').onclick = begin; $('again').onclick = again; $('tomenu').onclick = toMenu; $('replay').onclick = startReplay; $('rep').onclick = endReplay; $('go').onclick = () => N ? N.send({ t: 'go' }) : play(); $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = () => { if (N) return leaveNet(); SFX.pause(false); toMenu(); }; $('eleave').onclick = () => leaveNet(); $('tapon').onclick = skipOn;
document.addEventListener('visibilitychange', () => { if (document.hidden) { SFX.pause(true); if (!N) pause(); } else if (state !== 'pause') SFX.pause(false); });

// ---------- playing with friends
const linkCode = () => MATCH ? new URLSearchParams(location.search).has('join') ? 'JOIN' : '' : (new URLSearchParams(location.search).get('m') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), link = () => MATCH ? `${location.origin}${location.pathname}?join` : `${location.origin}${location.pathname}?m=${N?.code || ''}`;
const token = (() => { let t = null; try { t = sessionStorage.getItem('hadudu'); if (!t) sessionStorage.setItem('hadudu', t = crypto.randomUUID()); } catch {} return t || String(Math.random()).slice(2) + Date.now(); })();
let toastT = 0, askCode = '', sorry = ''; const toast = (m, ms = 2600) => { put('toast', m); show('toast', !!m); clearTimeout(toastT); if (m && ms) toastT = setTimeout(() => show('toast', false), ms); };
function lobbyUI() {
  const X = T.net, me = room && person(N?.id), boss = me && room.host === N.id, inRoom = !!(N && room); $('friends').textContent = X.friends; show('ljoin', !inRoom); show('lroom', inRoom);
  put('lh', askCode ? X.join : X.friends); put('nl', X.name); put('lgo', N && !room ? X.connecting : MATCH ? X.enter : askCode ? X.join : X.create); show('lone', !!MATCH); put('lone', sorry ? X[sorry] || X.lost : X.one); $('lone').classList.toggle('sorry', !!sorry); put('cl', X.haveCode); $('lcode').placeholder = X.code; put('lcgo', X.join); put('lback', sorry ? X.solo : X.back); show('lcrow', !askCode && !MATCH); $('lgo').disabled = $('lcgo').disabled = !!N;
  if (!inRoom) return; put('lt', X.title); put('lcd', MATCH ? X.slots(room.people.length, room.max) : room.code); put('maxl', X.maxl); put('lshare', X.share); put('lrand', X.random); put('lstart', X.start); put('lleave', X.leave); put('cpul', X.cpu); put('lenl', X.length); put('lnote', X.empty + (N.hosting ? ' · ' + X.keep : '')); show('lboss', boss); show('lrand', boss); show('lwait', !boss); if (!boss) put('lwait', `${X.waitHost(person(room.host)?.name || '')} · ${T.len[room.len]} · ${T.level[room.level]}`);
  for (const t of [0, 1]) {
    const L = room.people.filter(p => p.team === t), ul = $('lp' + t); put('lt' + t, T.team[t]); put('lj' + t, X.pick(t)); $('lj' + t).disabled = me?.team === t || L.length > 6; ul.textContent = '';
    for (const p of L) { const li = document.createElement('li'); li.textContent = p.name + (p.id === N.id ? ` (${X.you})` : ''); li.className = p.on ? p.id === N.id ? 'me' : '' : 'off'; ul.append(li); } if (!L.length) { const li = document.createElement('li'); li.textContent = X.all; li.className = 'off'; ul.append(li); }
  }
  $('lmax').innerHTML = [2, 4, 6, 10, 14].map(v => `<button data-v="${v}" aria-pressed="${v === room.max}" ${v < room.people.filter(p => p.on).length ? 'disabled' : ''}>${T.num(v)}</button>`).join(''); $('llen').innerHTML = ['short', 'full'].map(l => `<button data-n="${l}" aria-pressed="${l === room.len}">${T.len[l]}</button>`).join(''); $('llevel').innerHTML = ['easy', 'medium', 'hard'].map(l => `<button data-l="${l}" aria-pressed="${l === room.level}">${T.level[l]}</button>`).join('');
}
function openLobby(code = '') { askCode = code; reset(); state = 'lobby'; words(); only('lobby'); $('nick').value = store.get('nick', ''); if (!touch) $('nick').focus(); }
function leaveNet(why) { const n = N; N = null; room = null; n?.leave(); show('tags', false); SFX.pause(false); try { history.replaceState(null, '', location.pathname + location.hash); } catch {} if (why) { sorry = MATCH ? why : ''; openLobby(MATCH ? askCode : ''); toast(MATCH ? '' : T.net[why] || T.net.lost, 6000); } else toMenu(); }
function enter(code) {
  if (N) return; sorry = ''; const name = $('nick').value.trim().slice(0, 16) || SQUAD[7][lang]; store.set('nick', name); sound(); toast('');
  N = MATCH ? connectP2P({ match: MATCH, name, token, on: heard }) : connect({ server: SERVER, code, name, token, on: heard }); N.team = 0; N.by = 0; N.fresh = !code; lobbyUI();
}
function readMatch(m) {
  M ??= { stats: {}, tick() {}, teams: [RED, BLUE].map(ids => ({ all: ids.map(stats) })) }; for (const k of ['turn', 'raider', 'must', 'shoot', 'golden', 'clock', 'half', 'tie', 'winner', 'toss']) M[k] = m[k]; m.teams.forEach((t, i) => Object.assign(M.teams[i], t)); if (m.stats) M.stats = m.stats;
}
function heard(m) {
  if (!N) return;
  switch (m.t) {
    case 'hi': if (MATCH) { if (N.hosting) { N.send({ t: 'level', v: level }); N.send({ t: 'len', v: len }); } toast(''); break; } try { history.replaceState(null, '', `${location.pathname}?m=${m.code}${location.hash}`); } catch {} if (N.fresh) { N.fresh = false; N.send({ t: 'level', v: level }); N.send({ t: 'len', v: len }); } toast(''); break;
    case 'lobby': {
      const old = room; room = m; const me = person(N.id); if (me) N.team = me.team;
      if (old) { for (const p of m.people) { const was = old.people.find(q => q.id === p.id); if (p.id !== N.id && (p.on !== !!was?.on)) toast(p.on ? T.net.came(p.name) : T.net.left(p.name)); } for (const p of old.people) if (p.on && !m.people.some(q => q.id === p.id)) toast(T.net.left(p.name)); }
      if (m.phase === 'lobby' && (state !== 'lobby' || M)) { reset(); best = pend = null; state = 'lobby'; only('lobby'); } if (state === 'final') { words(); finalCard(); } else lobbyUI(); break; }
    case 'raid': {
      const again = state === 'ready' && M && N.match === m.match, fresh = N.match !== m.match; N.by = m.by; if (fresh) { ground.clear(); actors.forEach(a => a.alive.clean()); best = null; M = null; N.match = m.match; then_ = 'raid'; pend = null; }
      if (state === 'over' || state === 'play') moveOn(); if (state === 'replay') $('rep').blur(); readMatch(m); const s = mirror(m, { team: N.team, stats, level: room?.level || 'medium' });
      if (m.phase === 'intro') { sound(); setRaid(s); state = 'intro'; introT = 0; introCut = true; words(); only('tapon'); lineUp(); say(T.vs); SFX.play('whistle', { v: .3 }); SFX.play('cheer', { v: .5 }); }
      else { setRaid(s); if (again) readyCard(); else { words(); toReady(); } } break; }
    case 'play': if (M && S.feed) play(); break;
    case 's': if (S.feed && state === 'play') S.feed(m.s, m, { id: N.id, raider: N.by === N.id }); break;
    case 'over': if (!S.feed || state !== 'play') break; events(S.advance(0, null, 0)); N.w = m.w; readMatch(m); S.result = m.result; S.touched = m.touched; S.phase = 'over'; events([{ type: 'over' }]); break;
    case 'final': M ??= null; readMatch(m); then_ = 'end'; moveOn(); break;
    case 'drop': toast(MATCH ? T.net.wait : T.net.drop, 0); break;
    case 'back': toast(''); break;
    case 'no': leaveNet(m.why); break;
  }
}
const tagEl = []; function tags(live) {                    // friends' names over the players they control
  const L = live && room ? [...(N.by && N.by !== N.id ? [[N.by, S.raider.id]] : []), ...(S.who || []).filter(w => w[0] !== N.id).map(w => [w[0], S.defs[w[1]]?.id])] : []; show('tags', !!L.length); while (tagEl.length < L.length) { const e = document.createElement('span'); $('tags').append(e); tagEl.push(e); }
  tagEl.forEach((e, i) => { const w = L[i]; e.hidden = !w || w[1] === undefined; if (e.hidden) return; const h = actors[w[1]].bone('head', tv); h.y += .34; h.project(cam); e.hidden = h.z > 1; const n = person(w[0])?.name || ''; if (e.textContent !== n) e.textContent = n; e.className = SQUAD[w[1]].red ? 'r' : 'u'; e.style.transform = `translate(${((h.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - h.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; });
}
$('friends').onclick = () => { sorry = ''; openLobby(); }; $('lgo').onclick = () => enter(askCode); $('lcgo').onclick = () => { const c = $('lcode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length >= 3) enter(c); else $('lcode').focus(); }; $('lback').onclick = () => { const s = sorry; sorry = ''; leaveNet(); if (s) startMatch(); }; $('lleave').onclick = () => leaveNet();
$('nick').onkeydown = e => { if (e.key === 'Enter') { e.stopPropagation(); enter(askCode); } }; $('lcode').onkeydown = e => { if (e.key === 'Enter') { e.stopPropagation(); $('lcgo').click(); } };
for (const t of [0, 1]) $('lj' + t).onclick = () => N?.send({ t: 'team', v: t }); $('lrand').onclick = () => N?.send({ t: 'shuffle' }); $('lstart').onclick = () => { sound(); N?.send({ t: 'start' }); };
$('lmax').onclick = e => { const v = +e.target.closest('button')?.dataset.v; if (v) N?.send({ t: 'max', v }); }; $('llen').onclick = e => { const v = e.target.closest('button')?.dataset.n; if (v) N?.send({ t: 'len', v }); }; $('llevel').onclick = e => { const v = e.target.closest('button')?.dataset.l; if (v) N?.send({ t: 'level', v }); };
$('lshare').onclick = async () => { const d = { title: 'Ha-du-du', text: T.net.invite, url: link() }; if (navigator.share && touch) { try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(d.url); toast(T.net.copied); } catch { toast(d.url, 9000); } };


(async () => {
  words();
  try {
    await Promise.race([Promise.all([document.fonts.load(`800 40px ${FONT}`, 'হাডুডু৭A'), document.fonts.load(`700 20px ${FONT}`, 'হাA')]), new Promise(r => setTimeout(r, 3500))]).catch(() => {});
    progress(20); const [pd, cd] = await Promise.all([loadHumans(base + 'players.json'), loadHumans(base + 'crowd.json'), LK.loadLooks(base, SQUAD.map(p => p.id)), loadMoves(base + 'moves.json')]); pd.id = 'p'; cd.id = 'c';
    progress(55, T.loadPeople); await new Promise(r => setTimeout(r, 30));
    village = await buildVillage({ crowdData: cd, base, low, font: FONT }); scene.add(village.group); ground = new Ground(gl, village.court, low); rain = new Rain(low); scene.add(rain.group); dust = new Dust(low ? 60 : 110); scene.add(dust.mesh);
    progress(80, T.loadLast); await new Promise(r => setTimeout(r, 30));
    cast(pd); marks(); setLook(look); reset(); state = 'menu'; for (let i = 0; i < 30; i++) frame(1 / 30); cp.copy(wp); cl.copy(wl); gl.compile(scene, cam); draw(); if (!TEST) tune(); progress(100);
    show('menu', true); show('friends', ONLINE); if (ONLINE && linkCode()) openLobby(linkCode()); const l = $('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 750);
    if (TEST) window.G = { get village() { return village; }, get M() { return M; }, setLook, get post() { return post; }, scene, sun, key, fill, frame, draw, begin, startMatch, toMenu, startReplay, skipOn, pause, resume, keys, press, get S() { return S; }, get state() { return state; }, get N() { return N; }, STEPS, lower, get undo() { return undo; }, setRatio(r) { ratio = r; size(); }, F, flesh, cast: cast_, dust: () => dust, get room() { return room; }, control, draw, set level(l) { level = l; }, gl, cam, rs, raider, defs, actors, SQUAD, get tape() { return tape; } }; else requestAnimationFrame(t => { last = t; loop(t); });
    document.title = document.title; window.raidLoaded = true;
  } catch (e) { console.error(e); progress(0, T.fail); }
})();
