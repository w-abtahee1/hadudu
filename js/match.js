// A whole match: two halves, scores, players going out and coming back, and a tie-break.
// No graphics here either, so an online server can run the same file.
import { createRaid } from './rules.js';
export const HALF = 180;
export const LENGTH = { short: { half: 75, tie: 3 }, full: { half: 180, tie: 5 } };   // seconds on the clock per half, raids each in a tie-break                                 // seconds in each half

export function createMatch({ level = 'medium', seed = 1, squads, people = [true, false], half = HALF, tie = 5 }) {   // squads: [your seven, their seven], each { id, spd, reach, str }
  let s = seed >>> 0 || 1; const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 >>> 0, (s ^ s >>> 13) >>> 0) / 4294967296;
  const team = p => ({ all: p, on: p.map(x => x.id), out: [], score: 0, empties: 0, turn: 0, raids: 0, won: 0, tackles: 0 });
  const M = { level, people, half: 1, clock: half, tie, teams: [team(squads[0]), team(squads[1])], first: rnd() < .5 ? 0 : 1, turn: 0, raid: null, raider: null, shoot: 0, golden: false, over: false, winner: -1, stats: {}, toss: false };
  M.turn = M.first; const P = {}; for (const sq of squads) for (const p of sq) { P[p.id] = p; M.stats[p.id] = { raid: 0, tackle: 0 }; }
  M.player = id => P[id];
  M.next = () => {                                       // set up the next raid
    const A = M.teams[M.turn], B = M.teams[1 - M.turn], pool = M.shoot ? A.all.map(p => p.id) : A.on;
    const id = M.shoot && !M.golden ? pool[Math.floor((M.shoot - 1) / 2) % 5] : pool.includes(M.pick) && M.people[M.turn] ? M.pick : pool.slice().sort((a, b) => (A.last?.[a] ?? -1) - (A.last?.[b] ?? -1) || A.all.findIndex(p => p.id === a) - A.all.findIndex(p => p.id === b))[0];
    M.pick = null; (A.last ??= {})[id] = ++A.turn; const d = (M.shoot ? B.all.map(p => p.id) : B.on).slice();
    d.sort((a, b) => P[b].str - P[a].str); const line = []; d.forEach((x, i) => i % 2 ? line.push(x) : line.unshift(x));       // strongest men on the corners
    M.raider = id; M.must = !M.shoot && A.empties >= 2;
    return M.raid = createRaid({ level, seed: Math.floor(rnd() * 2 ** 31), off: P[id], def: line.map(x => P[x]), youDefend: M.turn === 1, helpers: M.people[1 - M.turn], human: M.people[M.turn], baulkBonus: !!M.shoot, wary: M.people[M.turn] ? wary[M.turn] : 0 });
  };
  M.choose = id => { const A = M.teams[M.turn]; if (A.last?.[M.raider] === A.turn) A.last[M.raider] = -1; M.pick = id; return M.next(); };   // you pick another raider
  M.tick = dt => { if (!M.shoot && M.raid.phase !== 'over') M.clock = Math.max(0, M.clock - dt); };
  const back = (T, n) => { const r = T.out.splice(0, n); T.on.push(...r); return r; };
  const wary = [0, 0];                                          // quick smash-and-grab raids teach their line to expect the next one
  M.finish = () => {
    if (M.raid) { const q = M.raid, t = M.turn; wary[t] = q.result.type === 'score' && q.t < 4.2 ? Math.min(1, wary[t] + (level === 'easy' ? .22 : .34)) : Math.max(0, wary[t] - .4); }                                     // apply a finished raid; returns what happened
    const R = M.raid.result, a = M.turn, b = 1 - a, A = M.teams[a], B = M.teams[b], w = { by: a, raider: M.raider, type: R.type, reason: R.reason, pts: [0, 0], outs: [], back: [], allOut: -1, must: M.must, superRaid: R.super, superTackle: R.superTackle, bonus: R.bonus };
    A.raids++; const live = !M.shoot, touched = M.raid.touched.map(i => M.raid.defs[i].id), held = M.raid.raider.held.map(i => M.raid.defs[i].id);
    if (R.type === 'out') {
      w.pts[b] += R.defence; for (const i of held) M.stats[i].tackle++; if (held.length) B.tackles++; A.empties = 0;
      if (live) { A.on.splice(A.on.indexOf(M.raider), 1); A.out.push(M.raider); w.outs.push(M.raider); w.back.push(...back(B, 1)); }
    } else {
      w.pts[a] += R.raid; M.stats[M.raider].raid += R.raid; if (R.raid) { A.won++; A.empties = 0; } else A.empties++;
      if (live) { for (const i of touched) { B.on.splice(B.on.indexOf(i), 1); B.out.push(i); w.outs.push(i); } w.back.push(...back(A, touched.length)); }
      if (live && R.type === 'empty' && w.must) { w.pts[b]++; A.empties = 0; A.on.splice(A.on.indexOf(M.raider), 1); A.out.push(M.raider); w.outs.push(M.raider); w.back.push(...back(B, 1)); w.type = 'dead'; }
    }
    for (const [T, i] of [[A, a], [B, b]]) if (live && !T.on.length) { w.pts[1 - i] += 2; w.allOut = i; T.out = []; T.on = T.all.map(p => p.id); w.back = w.back.concat(T.on); }
    M.teams[0].score += w.pts[0]; M.teams[1].score += w.pts[1];
    const [x, y] = M.teams.map(t => t.score); w.then = 'raid'; M.turn = b;
    if (M.golden) { M.over = true; if (R.type === 'empty') { M.toss = true; M.winner = rnd() < .5 ? 0 : 1; } else M.winner = x > y ? 0 : 1; }
    else if (M.shoot) { if (M.shoot >= tie * 2) { if (x !== y) { M.over = true; M.winner = x > y ? 0 : 1; } else { M.golden = true; M.shoot++; M.turn = rnd() < .5 ? 0 : 1; w.then = 'golden'; } } else M.shoot++; }
    else if (M.clock <= 0) {
      if (M.half === 1) { M.half = 2; M.clock = half; M.turn = 1 - M.first; w.then = 'half'; }
      else if (x === y) { M.shoot = 1; M.turn = M.first; w.then = 'shoot'; } else { M.over = true; M.winner = x > y ? 0 : 1; }
    }
    if (M.over) w.then = 'end'; return w;
  };
  return M;
}
