// One match at a time, with no server of our own. The first player to come in runs the match in his browser;
// everyone after him connects straight to it. A free public service (PeerJS) only helps the browsers find each other.
import { createRoom } from './room.js';

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
let lib = null; const load = () => lib ??= new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('./vendor/peerjs.min.js', import.meta.url); s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; no(new Error('peerjs')); }; document.head.append(s); });
// browsers slow ordinary timers down in the background; a worker keeps the match running if the first player looks at another tab
function ticker(ms, fn) { try { const u = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = fn; return () => { w.terminate(); URL.revokeObjectURL(u); }; } catch { const i = setInterval(fn, ms); return () => clearInterval(i); } }

export function connectP2P({ match, name, token, on }) {
  const N = { id: 0, code: '', ping: .05, ok: false, closed: false, hosting: false, send() {} }, opt = { config: ICE, debug: 0, ...(window.HADUDU_PEER || {}) }; let peer = null, stop = [], tries = 0;
  const end = why => { if (N.closed) return; N.closed = true; clean(); on({ t: 'no', why }); }, clean = () => { stop.forEach(f => f()); stop = []; const p = peer; peer = null; setTimeout(() => { try { p?.destroy(); } catch {} }, 250); }, fresh = () => { stop.forEach(f => f()); stop = []; const p = peer; peer = null; try { p?.destroy(); } catch {} };
  const later = (f, ms) => { const t = setTimeout(f, ms); stop.push(() => clearTimeout(t)); return t; };
  const heard = m => { if (N.closed) return; if (m.t === 'hi') { N.id = m.id; N.ok = true; } if (m.t === 'no') return end(m.why); on(m); };

  async function start() {                                  // take the match's name; if somebody already has it, join him instead
    let Peer; try { Peer = await load(); } catch { return end('lost'); } if (N.closed) return; fresh(); const p = peer = new Peer(match, opt); const slow = later(() => end('lost'), 15000);
    p.on('open', () => { if (p !== peer) return; clearTimeout(slow); host(p); });
    p.on('error', e => { if (p !== peer) return; if (e.type === 'unavailable-id') { clearTimeout(slow); join(Peer); } else if (!N.hosting && e.type !== 'peer-unavailable') end('lost'); });
  }

  function host(p) {
    N.hosting = true; const links = new Map(); let mine = 0, last = performance.now();
    const room = createRoom({ code: '', send: (id, s) => { if (id === mine) { const m = JSON.parse(s); queueMicrotask(() => heard(m)); } else { const c = links.get(id)?.c; if (c?.open) try { c.send(s); } catch {} } } });
    const me = room.join(token, name); mine = me.id; N.send = m => { const c = JSON.parse(JSON.stringify(m)); queueMicrotask(() => room.message(mine, c)); };
    p.on('connection', c => {
      const k = String(c.metadata?.k || '').slice(0, 40), n = c.metadata?.n; let id = 0, budget = 80, at = performance.now(); const no = why => { try { c.send(JSON.stringify({ t: 'no', why })); } catch {} setTimeout(() => c.close(), 600); };
      c.on('open', () => { if (k.length < 8 || k === token) return no('bad'); const q = room.join(k, n); if (!q) return no('full'); id = q.id; const old = links.get(id); links.set(id, { c, seen: performance.now() }); if (old) try { old.c.close(); } catch {} room.welcome(q); });
      c.on('data', s => { const L = links.get(id); if (!id || L?.c !== c || typeof s !== 'string' || s.length > 300) return; const now = performance.now(); L.seen = now; budget = Math.min(80, budget + (now - at) * .05); at = now; if (budget-- < 1) return; let m; try { m = JSON.parse(s); } catch { return; } if (m?.t === 'bye') { links.delete(id); room.leave(id, true); setTimeout(() => c.close(), 100); } else room.message(id, m); });
      const gone = () => { if (id && links.get(id)?.c === c) { links.delete(id); room.leave(id); } }; c.on('close', gone); c.on('error', gone);
    });
    p.on('disconnected', () => { if (p === peer && !N.closed) later(() => { try { if (!p.destroyed) p.reconnect(); } catch {} }, 1500); });   // lost the finding service: the match goes on, and we sign in again so others can still come
    stop.push(ticker(25, () => { const now = performance.now(); room.tick((now - last) / 1000); last = now; for (const [id, L] of links) if (now - L.seen > 9000) { links.delete(id); room.leave(id); try { L.c.close(); } catch {} } }));
    const bye = () => { for (const L of links.values()) try { L.c.send('{"t":"no","why":"hostleft"}'); } catch {} }; N.bye = bye; addEventListener('pagehide', bye); stop.push(() => removeEventListener('pagehide', bye)); room.welcome(me);
  }

  function join(Peer) {
    fresh(); const p = peer = new Peer(opt); let c = null, got = 0, quiet = false; const slow = later(() => end('blocked'), 16000);
    const again = () => { if (p !== peer || N.ok) return; if (++tries > 3) return end('lost'); fresh(); later(start, 700 + Math.random() * 900); };   // he left just now: try to open the match ourselves
    p.on('open', () => {
      c = p.connect(match, { reliable: true, serialization: 'raw', metadata: { k: token, n: name } });
      c.on('open', () => { got = performance.now(); N.send = m => { if (c.open) try { c.send(JSON.stringify(m)); } catch {} }; });
      c.on('data', s => { if (p !== peer) return; got = performance.now(); if (quiet) { quiet = false; on({ t: 'back' }); } let m; try { m = JSON.parse(s); } catch { return; } if (m.t === 'hi') clearTimeout(slow); if (m.t === 'pong') { N.ping += ((performance.now() - m.c) / 1000 - N.ping) * .3; return; } heard(m); });
      c.on('close', () => { if (p === peer && N.ok) end('hostleft'); });
    });
    p.on('error', e => { if (p !== peer) return; if (e.type === 'peer-unavailable') again(); else if (!N.ok) end('lost'); });
    const i = setInterval(() => { if (!c?.open || !N.ok) return; N.send({ t: 'ping', c: performance.now() }); const q = performance.now() - got; if (q > 30000) end('hostleft'); else if (q > 4500 && !quiet) { quiet = true; on({ t: 'drop' }); } }, 1500); stop.push(() => clearInterval(i));
  }
  N.leave = () => { if (N.closed) return; if (N.hosting) N.bye?.(); else N.send({ t: 'bye' }); N.closed = true; clean(); };
  start(); return N;
}
