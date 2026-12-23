// The connection between two players: PeerJS introduces the browsers, then game data goes directly between them.
// Two channels: a reliable one for events, and a fast one that may drop messages for positions.
let peer = null, conn = null, fast = null, cb = {};
const PREFIX = 'shardbound-duel-';
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => bad(new Error('load'));
    document.head.appendChild(s);
  });
}
function makePeer(id) {
  // for testing on one computer: ?signal=9000 uses a PeerServer running on that local port
  const port = local && +new URLSearchParams(location.search).get('signal');
  const opts = port ? { host: location.hostname, port, path: '/', secure: false } : {};
  return id ? new window.Peer(id, opts) : new window.Peer(opts);
}
const ERR = {
  'peer-unavailable': 'This invite isn’t open any more. Ask your friend for a new link.',
  'browser-incompatible': 'This browser can’t make direct connections.',
  network: 'Couldn’t reach the matchmaking service. Check your connection and try again.',
  'server-error': 'The matchmaking service isn’t answering. Try again in a moment.',
};
function onPeerError(p) {
  p.on('error', e => {
    if (p !== peer) return;
    if (conn && conn.open) { console.warn('peer:', e.type); return; } // a running match doesn't need the service
    cb.error(ERR[e.type] || 'Couldn’t connect. Try again.');
  });
  // the waiting host must stay reachable
  p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) p.reconnect(); }, 2000));
}
function use(c) {
  conn = c;
  c.on('open', () => {
    if (c !== conn) return;
    try {
      const f = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 900, ordered: false, maxRetransmits: 0 });
      f.onmessage = e => { if (c === conn) receive(e.data, true); };
      fast = f;
    } catch (e) { fast = null; }
    cb.open();
  });
  c.on('data', d => { if (c === conn) receive(d, false); });
  const gone = () => { if (c === conn) { drop(); cb.lost(); } };
  c.on('close', gone); c.on('error', gone);
}
function receive(raw, isFast) {
  if (typeof raw !== 'string' || raw.length > 4000) return;
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (Array.isArray(m) && (isFast || m[0] === 'fast')) cb.fast(isFast ? m : m[1]);
  else if (m && typeof m.t === 'string') cb.msg(m.t, m.d && typeof m.d === 'object' ? m.d : {});
}

export async function host(callbacks) {
  close(); cb = callbacks;
  const mine = cb;
  try { await loadPeer(); } catch (e) { cb.error('The multiplayer code didn’t load. Reload the page and try again.'); return; }
  if (cb !== mine) return;
  const code = [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const p = peer = makePeer(PREFIX + code);
  onPeerError(p);
  let told = false;
  p.on('open', () => { if (p === peer && !told) { told = true; cb.ready(code); } });
  p.on('connection', c => {
    if (p !== peer) return;
    if (conn) { c.on('open', () => { c.send(JSON.stringify({ t: 'full' })); setTimeout(() => c.close(), 500); }); return; }
    use(c);
    setTimeout(() => { if (c === conn && !c.open) drop(); }, 25000);
  });
}
export async function join(code, callbacks) {
  close(); cb = callbacks;
  const mine = cb;
  try { await loadPeer(); } catch (e) { cb.error('The multiplayer code didn’t load. Reload the page and try again.'); return; }
  if (cb !== mine) return;
  const p = peer = makePeer();
  onPeerError(p);
  let dialled = false;
  p.on('open', () => {
    if (p !== peer || dialled) return;
    dialled = true;
    const c = p.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
    use(c);
    setTimeout(() => {
      if (c === conn && !c.open) { close(); mine.error('The two browsers couldn’t reach each other. A strict network or VPN can cause this; try another network.'); }
    }, 20000);
  });
}
export function send(t, d) { if (conn && conn.open) conn.send(JSON.stringify({ t, d })); }
export function sendFast(a) {
  if (fast && fast.readyState === 'open') { if (fast.bufferedAmount < 8000) fast.send(JSON.stringify(a)); }
  else if (conn && conn.open) conn.send(JSON.stringify(['fast', a]));
}
// Let go of the other player but keep the invite open.
export function drop() { const c = conn; conn = null; fast = null; if (c) try { c.close(); } catch (e) {} }
export function close() { drop(); const p = peer; peer = null; cb = {}; if (p) try { p.destroy(); } catch (e) {} }
addEventListener('pagehide', close);
