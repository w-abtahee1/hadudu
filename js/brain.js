// How a computer raider thinks: wait, pick a man, strike, get home.
const SKILL = {
  easy:   { react: .42, dodge: .15, tap: 3.3, wait: [3.2, 7.5], give: 15, miss: .30, greed: .05 },
  medium: { react: .26, dodge: .30, tap: 4.7, wait: [2.2, 5.5], give: 13, miss: .15, greed: .15 },
  hard:   { react: .17, dodge: .42, tap: 5.4, wait: [1.4, 4.0], give: 11, miss: .05, greed: .30 } };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function createBrain(S, { level = 'medium', must = false, rnd = Math.random } = {}) {
  const K = SKILL[level], R = S.raider, B = { t: 0, wait: K.wait[0] + (K.wait[1] - K.wait[0]) * rnd(), tap: 0, side: rnd() > .5 ? 1 : -1, sway: rnd() * 6, saw: {}, hold: .35 + rnd() * .5, feint: 0, deep: rnd() < K.greed + .15, safe: !must && rnd() < .30 };
  if (must) B.wait *= .7;
  return dt => {
    const I = { mx: 0, mz: 0, run: true, reach: false, kick: false, dodge: false }; B.t += dt; B.tap -= dt;
    const live = S.defs.filter(d => d.st !== 'down'), q = d => Math.hypot(d.x - R.x, d.z - R.z);
    if (S.phase === 'ready') { B.hold -= dt; if (B.hold < 0) { I.mz = .62; I.mx = B.side * .35; } return I; }
    if (R.held.length) {
      I.mz = -1; if (B.tap <= 0) { B.tap = 1 / (K.tap * (.75 + rnd() * .5)); if (R.z < 1.75) I.reach = true; else I.kick = true; } return I;
    }
    // slip a diving defender, if he sees it in time
    for (const d of live) if (d.st === 'lunge' && q(d) < 1.9) { const k = d.i + ':' + Math.round((d.t + S.t) * 4); if (!(k in B.saw)) B.saw[k] = rnd() < K.dodge ? S.t + K.react * .45 * rnd() : 1e9; if (S.t > B.saw[k] && !R.act) { I.dodge = true; B.saw[k] = 1e9; } }
    const near = live.slice().sort((a, b) => q(a) - q(b))[0];
    if (S.contact) { B.turn = (B.turn ?? K.react) - dt; if (B.turn > 0) { I.mz = -.15; return I; } }        // the moment it takes to turn for home
    const late = S.breath < 7 || S.clock < 5;
    if (S.contact || (S.bonus && B.t > 2 && !B.deep) || (!must && S.baulk && S.t > (B.safe ? 5 : K.give)) || (late && (S.baulk || !must))) {
      I.mz = -1; let push = 0; for (const d of live) { const dx = R.x - d.x, dz = R.z - d.z; if (dz > -.6 && dz < 2.6 && Math.abs(dx) < 1.5) push += (dx >= 0 ? 1 : -1) * (1.5 - Math.abs(dx)); } I.mx = clamp(push * .8, -1, 1) - clamp(R.x / 4.4, -1, 1) ** 3; return I;
    }
    if (!near) { I.mz = .6; return I; }
    // circle, drift towards the lonelier side, and strike when the moment comes
    let aim = near, best = 9; for (const d of live) { let mates = 0; for (const o of live) if (o !== d && Math.hypot(o.x - d.x, o.z - d.z) < 1.5) mates++; const c = q(d) + mates * .55; if (c < best) { best = c; aim = d; } }
    const strike = B.t > B.wait && !(B.safe && S.baulk), d = q(aim), dx = (aim.x - R.x) / (d || 1), dz = (aim.z - R.z) / (d || 1), keep = strike || (B.safe && !S.baulk && B.t > 3) ? .9 : 1.95 + .3 * Math.sin(B.t * 1.7 + B.sway);
    const go = clamp((d - keep) * 1.3, -1, 1), sway = Math.sin(B.t * 2.1 + B.sway) * (strike ? .25 : .75); I.run = strike && d > 1.3;
    I.mx = dx * go + dz * sway; I.mz = dz * go - dx * sway * .4; const m = Math.hypot(I.mx, I.mz); if (m > 1) { I.mx /= m; I.mz /= m; } if (!strike) { I.mx *= .7; I.mz *= .7; }
    if (B.deep && S.defs.length >= 6 && !S.bonus && strike) I.mz = Math.max(I.mz, .5);
    if (!R.act && !R.cool) { if (d < (B.safe ? .95 : 1.12) * R.long || (strike && d < 1.28 * R.long)) { if (rnd() > K.miss * .2) I.reach = true; } else if (d < 1.62 * R.long && strike && rnd() < dt * 5) I.kick = true; else if (!strike && !B.safe && d < 1.7 && rnd() < dt * .4) I.reach = true; }
    return I;
  };
}
