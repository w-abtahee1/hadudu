// All sound is made in code: crowd, dhol, chant, slaps and thuds.
let C, out, bus = {}, on = true, buf = {}, timer, beat = 0, next = 0, heat = 0, chantOn = false, chantNext = 0, syl = 0, breath = 1, mouth = 0;
const R = Math.random;

function make(sec, fn) { const n = Math.floor(sec * C.sampleRate), b = C.createBuffer(1, n, C.sampleRate); fn(b.getChannelData(0), n, C.sampleRate); return b; }
// a tiny voice: a buzzy source through three resonances
function voice(d, at, sr, { f0, f1 = f0, dur, F, G = [1, .5, .22], gain = 1, air = .12, onset = 0, closure = 0 }) {
  const n = Math.floor(dur * sr), a = Math.floor(at * sr), z = F.map(() => [0, 0]), co = F.map((f, i) => { const r = Math.exp(-Math.PI * (60 + i * 45) / sr); return [2 * r * Math.cos(2 * Math.PI * f / sr), -r * r, 1 - r]; });
  let p = 0, jit = 1; for (let i = 0; i < n && a + i < d.length; i++) {
    const t = i / n; if (i % 400 === 0) jit = 1 + (R() - .5) * .022; p += (f0 + (f1 - f0) * t) * jit / sr; const q = p % 1;
    const src = (q < .6 ? Math.sin(Math.PI * q / .6) : 0) - .38 + (R() - .5) * air * (onset && t < onset ? 6 : 1); let s = 0;
    for (let k = 0; k < F.length; k++) { const y = src * co[k][2] * 9 + co[k][0] * z[k][0] + co[k][1] * z[k][1]; z[k][1] = z[k][0]; z[k][0] = y; s += y * G[k]; }
    const e = Math.min(1, i / (sr * (closure ? .012 : .03))) * Math.min(1, (n - i) / (sr * .05)); d[a + i] += s * e * gain;
  } }
const norm = (d, v) => { let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); if (m) for (let i = 0; i < d.length; i++) d[i] *= v / m; };
const VOW = [[730, 1090, 2440], [520, 900, 2400], [360, 800, 2250], [560, 1700, 2500]];

export function start() {
  if (C) { C.resume(); return; }
  C = new (window.AudioContext || window.webkitAudioContext)(); out = C.createGain(); const cp = C.createDynamicsCompressor(); cp.threshold.value = -14; out.connect(cp).connect(C.destination); out.gain.value = on ? .9 : 0;
  for (const [k, v] of [['crowd', .20], ['cheer', .8], ['drum', .34], ['chant', .5], ['fx', .8], ['rain', 0]]) { bus[k] = C.createGain(); bus[k].gain.value = v; bus[k].connect(out); }
  buf.murmur = make(7, (d, n, sr) => { for (let i = 0; i < 190; i++) { const f = 105 + R() * 190; voice(d, R() * 6.5, sr, { f0: f, f1: f * (.85 + R() * .3), dur: .12 + R() * .3, F: VOW[Math.floor(R() * 4)], gain: .25 + R() * .5, air: .3 }); } let b = 0; for (let i = 0; i < n; i++) { b = b * .985 + (R() - .5) * .03; d[i] += b * .7; } norm(d, .8); for (let i = 0; i < sr * .4; i++) { const k = i / (sr * .4); d[i] = d[i] * k + d[n - Math.floor(sr * .4) + i] * (1 - k); } });
  buf.cheer = make(2.8, (d, n, sr) => { for (let i = 0; i < 130; i++) { const f = 170 + R() * 260, t = R() * .5; voice(d, t, sr, { f0: f * .85, f1: f * 1.18, dur: .9 + R() * 1.3, F: VOW[Math.floor(R() * 2)], gain: .3 + R() * .5, air: .5 }); } for (let i = 0; i < 230; i++) { const a = Math.floor((.1 + R() * 2.5) * sr); for (let k = 0; k < 500 && a + k < n; k++) d[a + k] += (R() - .5) * Math.exp(-k / 70) * .5; } norm(d, .9); });
  buf.gasp = make(1.1, (d, n, sr) => { for (let i = 0; i < 70; i++) { const f = 150 + R() * 200; voice(d, R() * .15, sr, { f0: f * 1.1, f1: f * .75, dur: .5 + R() * .4, F: VOW[2], gain: .4, air: .6 }); } norm(d, .8); });
  buf.ha = make(.24, (d, n, sr) => { voice(d, 0, sr, { f0: 138, f1: 146, dur: .22, F: VOW[0], air: .14, onset: .3 }); norm(d, .85); });
  buf.du = make(.20, (d, n, sr) => { for (let i = 0; i < sr * .012; i++) d[i] = (R() - .5) * .5 * (1 - i / (sr * .012)); voice(d, .012, sr, { f0: 152, f1: 134, dur: .17, F: VOW[2], G: [1, .45, .12], air: .08, closure: 1 }); norm(d, .85); });
  buf.dha = make(.5, (d, n, sr) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (62 + 70 * Math.exp(-t * 26)) / sr; d[i] = Math.sin(p * 6.283) * Math.exp(-t * 9) + (R() - .5) * Math.exp(-t * 160) * .7; } norm(d, .95); });
  buf.tin = make(.16, (d, n, sr) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sin(t * 6.283 * 392) + .6 * Math.sin(t * 6.283 * 628) + .4 * Math.sin(t * 6.283 * 905)) * Math.exp(-t * 34) + (R() - .5) * Math.exp(-t * 90) * .8; } norm(d, .7); });
  buf.slap = make(.14, (d, n, sr) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l = l * .55 + (R() - .5); d[i] = l * Math.exp(-t * 55) + Math.sin(t * 6.283 * 170) * Math.exp(-t * 40) * .5; } norm(d, .9); });
  buf.thud = make(.4, (d, n, sr) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l = l * .93 + (R() - .5) * .3; d[i] = l * Math.exp(-t * 16) + Math.sin(6.283 * (58 * t + 1.2 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 13); } norm(d, .95); });
  buf.step = make(.10, (d, n, sr) => { let l = 0; for (let i = 0; i < n; i++) { l = l * .8 + (R() - .5) * .5; d[i] = l * Math.exp(-i / sr * 60); } norm(d, .5); });
  buf.whistle = make(.75, (d, n, sr) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (2750 + 120 * Math.sin(t * 6.283 * 34)) / sr; d[i] = (Math.sin(p * 6.283) * .8 + (R() - .5) * .25) * Math.min(1, t * 40) * Math.min(1, (.75 - t) * 14) * (.75 + .25 * Math.sin(t * 6.283 * 34)); } });
  buf.rain = make(4, (d, n, sr) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = R() - .5; a = a * .6 + w * .4; b = b * .97 + w * .06; d[i] = a * .5 + b * .8; } for (let i = 0; i < 700; i++) { const k = Math.floor(R() * (n - 300)), g = .15 + R() * .5, f = 700 + R() * 2600; for (let j = 0; j < 260; j++) d[k + j] += Math.sin(j / sr * 6.283 * f) * Math.exp(-j / 45) * g; } norm(d, .7); for (let i = 0; i < sr * .3; i++) { const k = i / (sr * .3); d[i] = d[i] * k + d[n - Math.floor(sr * .3) + i] * (1 - k); } });
  buf.thunder = make(4.5, (d, n, sr) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr; a = a * .985 + (R() - .5) * .12; b = b * .997 + a * .02; d[i] = (a * .7 + b * 3) * Math.min(1, t * 5) * Math.exp(-t * .9) * (.6 + .4 * Math.sin(t * 7 + Math.sin(t * 3) * 2)); } norm(d, .9); });
  buf.splash = make(.22, (d, n, sr) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l = l * .5 + (R() - .5); d[i] = l * Math.exp(-t * 22) * Math.min(1, t * 90); } norm(d, .6); });
  const rn = C.createBufferSource(); rn.buffer = buf.rain; rn.loop = true; rn.connect(bus.rain); rn.start(); bus.rain.gain.value = wetOn ? .34 : 0;
  const m = C.createBufferSource(); m.buffer = buf.murmur; m.loop = true; m.connect(bus.crowd); m.start();
  next = C.currentTime + .1; timer = setInterval(tick, 40);
}
export function play(n, { v = 1, r = 1, b = 'fx', at = 0 } = {}) { if (!C || !buf[n]) return; const s = C.createBufferSource(), g = C.createGain(); s.buffer = buf[n]; s.playbackRate.value = r; g.gain.value = v; s.connect(g).connect(bus[b]); s.start(at || C.currentTime); }
const PAT = [[1, 1], 0, [0, .5], [0, .8], [1, .7], 0, [0, .9], [0, .5], [1, 1], [0, .4], [0, .8], 0, [1, .8], [1, .5], [0, .9], [0, .7]];
function tick() {
  if (C.state !== 'running') return; const now = C.currentTime;
  if (next < now - .3) next = now; while (next < now + .12) { const p = PAT[beat++ % 16]; if (p && (heat > .15 || beat % 32 < 17)) play(p[0] ? 'dha' : 'tin', { v: p[1] * (.45 + .55 * heat), r: .97 + R() * .06, b: 'drum', at: next }); next += .152 - .04 * heat; }
  if (chantOn) { if (chantNext < now - .3) chantNext = now; while (chantNext < now + .10) { const h = syl % 4 === 0, tired = 1 - breath; play(h ? 'ha' : 'du', { v: (.55 + .45 * breath) * (h ? 1 : .85), r: 1.02 - tired * .12 + heat * .06 + R() * .015, b: 'chant', at: chantNext }); mouth = 1; syl++; chantNext += (h ? .235 : .185) * (1 + tired * .28 - heat * .12); } }
}
export function mix(h, br, chanting) { heat += (h - heat) * .06; breath = br; if (chanting && !chantOn) { syl = 0; if (C) chantNext = C.currentTime + .05; } chantOn = chanting; if (C) bus.crowd.gain.value += ((.15 + .32 * h) - bus.crowd.gain.value) * .05; }
export const mouthOpen = dt => { if (!C || C.state !== 'running') { mouth = chantOn ? .5 + .5 * Math.sin(performance.now() * .031) : 0; return mouth; } mouth *= Math.exp(-dt * 11); return mouth; };
export function mute(v) { on = !v; if (out) out.gain.value = on ? .9 : 0; }
export const pause = p => { if (C) p ? C.suspend() : C.resume(); };
export const _buffers = buf;

let wetOn = false; export function rain(v) { wetOn = v; if (C) bus.rain.gain.value = v ? .34 : 0; }
