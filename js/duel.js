// 1v1 duels over an invite link. Each player's game runs its own movement and health. Whoever shoots
// decides what they hit and tells the other game, which takes the damage. The host keeps the score.
import { G, $, scene, clamp, baseMods, ELEMENTS } from './core.js';
import { profile, save, owns } from './save.js';
import { ARENAS, DUELS, ALL_ARENAS, L, cellX, cellZ, canMove, losClear, groundUnder, removeBarrel } from './level.js';
import { P, resetPlayer, eyePos, hurtPlayer } from './player.js';
import { drones, clearEnemies, explode } from './enemies.js';
import { W, WEAPONS, SKINS, swapTo, resetWeapons, addAmmo } from './weapons.js';
import { resetAbilities, clearAbilities, placeRift, placeWall, foeThrow, foeLand, wearWall, myWall } from './abilities.js';
import { SUPERS, SU, CAST_T, maulModel, domeModel, resetSuper, endSuper } from './super.js';
import { makeWayfarer, poseWayfarer, setLook, handWorld, throwSwing } from './avatar.js';
import { sparks, shockwave, tracer, arc } from './fx.js';
import { clearDrops } from './loot.js';
import { clearOverlay } from './overlay.js';
import { initAudio, sfx, sfxAt, music } from './audio.js';
import * as UI from './ui.js';
import * as net from './net.js';
import { RULES, PRESETS, cleanRules, describe, samePreset, gunFor } from './rules.js';

const VERSION = 9, RESPAWN = 3, DELAY = 100;
// Raise VERSION whenever the messages between the two games or the rules of a fight change, so an old cached copy can't join a new one.
// Health points per unit of weapon damage. A player has 100.
const PVP = { rivet: 12, pistol: 14, shotgun: 11, sniper: 14, rail: 9.5, melee: 10, nade: 7, maul: 10, lance: 6, dome: 10, burn: 5, cast: 5, barrel: 5 };
const REGEN = { wait: 5, rate: 12 }; // seconds without being hit, then health per second
const PING = 2; // seconds a shot keeps you on your rival's map, if the rules say so
const HEAD = 0.75; // eye shots do double damage against the Choir, 1.5x here
const STREAM = { lance: 1, dome: 1, burn: 1 }; // damage that ticks: sent less often
const NAMES = { rivet: 'Rivet gun', pistol: 'Pistol', shotgun: 'Shotgun', sniper: 'Sniper', rail: 'Rail', melee: 'Melee', nade: 'Grenade', maul: 'Storm maul', lance: 'Sun lance', dome: 'Null dome', burn: 'Burning', cast: 'Super', barrel: 'Crystal' };
const known = src => (typeof src === 'string' && Object.hasOwn(NAMES, src) ? src : '');
const nameOf = src => NAMES[known(src)] || '';

let main = null; // functions from main.js
let role = null, code = '', linked = false, beat = 0, missed = 0, ready = false, foeReady = false, endTimer = 0;
const PAUSES = 3; // per player and match
const D = { on: false, me: 0, foe: 0, match: 0, life: 0, respawn: 0, sendT: 0, slowT: 0, hit: null, dome: null, shotHit: false, st: null, foeSt: null,
  rules: cleanRules(), lock: -1, endAt: 0, sudden: false, pause: null, pauses: { h: PAUSES, g: PAUSES }, finale: null };
const PAUSE = 60000, COUNTDOWN = 3000, FINALE = 4500;
let theirRules = null, theirArena = -1; // the host's choice, as shown to the guest
const freshStats = () => ({ shots: 0, hits: 0, kills: {}, streak: 0, best: 0, eyes: 0, taken: 0 });
let foe = null, pend = null, pendT = 0;

// ---------- checking what the other game sends ----------
const num = (v, a, b, d = 0) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d);
const vec = (a, m = 500) => (Array.isArray(a) && a.length === 3 && a.every(v => typeof v === 'number' && isFinite(v)) ? a.map(v => clamp(v, -m, m)) : null);
const elem = e => (Object.keys(ELEMENTS).includes(e) ? e : 'spark');
const cleanName = s => [...String(s ?? '').slice(0, 200).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
const V3 = a => new THREE.Vector3(...a);

// ---------- lobby ----------
const arenaChoices = () => [...DUELS, ...ARENAS.filter(a => owns(a.id))];
const arenaNow = () => arenaChoices().find(a => a.id === profile.duelArena) || DUELS[0];
const rulesNow = () => (role === 'guest' ? theirRules || cleanRules() : cleanRules(profile.duelRules));
const sendRules = () => { if (role === 'host' && linked) net.send('rules', { rules: rulesNow(), arena: ALL_ARENAS.indexOf(arenaNow()) }); };
// Your super, and for the host the rules and arena: before a duel and before a rematch.
let setupSlot = 'dpickslot';
function showSetup(slot = setupSlot) {
  setupSlot = slot;
  const rules = rulesNow(), again = () => { save(); sendRules(); showSetup(); };
  $(slot).appendChild($('dsetup'));
  $('dsuperbox').hidden = rules.powers === 'off';
  UI.renderDuelSupers(id => { main.pickSuper(id); showSetup(); });
  $('dpickbox').hidden = role !== 'host'; $('darena').hidden = role === 'host'; // the host sees the buttons
  $('darena').textContent = role === 'guest' && !theirRules ? 'Your friend picks the arena and the rules.'
    : 'Rules: ' + describe(rules) + '.' + (role === 'guest' && ALL_ARENAS[theirArena] ? ' Arena: ' + ALL_ARENAS[theirArena].name + '.' : '');
  if (role !== 'host') return;
  UI.renderDuelRules(RULES, PRESETS, rules, samePreset(rules), r => { profile.duelRules = r; again(); });
  UI.renderDuelArenas(arenaChoices(), arenaNow().id, id => { profile.duelArena = id; again(); });
}
const foeName = () => look2.name || 'Rival';
const showNames = () => UI.setNames(cleanName(profile.name) || 'You', foeName());
const hereText = () => (look2.name || 'Your friend') + ' is here!';
function lobby(text, o = {}) {
  G.state = 'menu';
  UI.showCard('duel');
  $('dstat').textContent = text;
  $('dlinkrow').hidden = !o.link;
  $('dlocal').hidden = !(o.link && /^(localhost|127\.|\[::1\])/.test(location.hostname));
  $('dstart').hidden = !o.start; $('djoin').hidden = !o.join; $('dretry').hidden = !o.retry;
  $('dname').value = profile.name;
  showSetup('dpickslot');
}
const inviteLink = () => { const u = new URL(location.href); u.hash = 'duel=' + code; return u.href; };
export function openHost() {
  initAudio();
  role = 'host'; code = '';
  lobby('Opening a room…');
  net.host({
    ready: c => { code = c; $('dlink').value = inviteLink(); lobby('Send this link to a friend and keep this page open.', { link: true }); },
    open: opened, msg, fast: snapshot, lost,
    error: t => { stopBeat(); lobby(t, { retry: true }); },
  });
}
export function openJoin(c) { role = 'guest'; code = c; theirRules = null; theirArena = -1; lobby('A friend has challenged you to a duel.', { join: true }); }
function doJoin() {
  initAudio();
  lobby('Connecting…');
  net.join(code, { open: opened, msg, fast: snapshot, lost, error: t => { stopBeat(); lobby(t, { join: true }); } });
}
const look = () => ({ v: VERSION, name: cleanName(profile.name), attune: profile.attune, skin: profile.skin });
function opened() {
  linked = false; missed = 0; ready = foeReady = false; stopBeat();
  beat = setInterval(() => { net.send('beat', {}); if (++missed > (D.pause ? 75 : 12)) { net.drop(); lost(); return; } tickDuel(); if (role === 'host' && timed()) net.send('clock', { m: D.match, t: Math.round(D.endAt - performance.now()) }); }, 1000);
  net.send('hello', look());
}
function stopBeat() { clearInterval(beat); beat = 0; linked = false; }
function lost() {
  stopBeat();
  const was = D.on; cleanup();
  if (was) main.backdrop();
  if (role === 'host') lobby('Your friend disconnected. The same link still works.', { link: true });
  else if (role === 'guest') lobby('The connection to your friend was lost.', { join: true });
}
export function leave() {
  net.send('bye', {});
  stopBeat(); role = null; cleanup();
  setTimeout(() => { if (!role) net.close(); }, 200); // give the goodbye time to arrive
  if (/duel=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  document.title = 'Shardbound';
  main.toMenu();
}

// ---------- match ----------
function hostStart() {
  if (role !== 'host' || !linked) return;
  const m = { arena: ALL_ARENAS.indexOf(arenaNow()), match: D.match + 1, rules: rulesNow() };
  net.send('start', { ...m, ...look() });
  begin(m);
}
function begin({ arena, match, rules }) {
  clearTimeout(endTimer);
  removeFoe(); clearEnemies(); clearDrops(); clearOverlay(); clearDome();
  Object.assign(D, { on: true, me: 0, foe: 0, match, life: 0, respawn: 0, sendT: 0, slowT: 0, hit: null, st: freshStats(), foeSt: null,
    rules, lock: gunFor(rules, 0), endAt: performance.now() + rules.time * 60000, sudden: false, pause: null, pauses: { h: PAUSES, g: PAUSES }, finale: null, last: null });
  document.body.classList.remove('finale');
  G.halt = false; G.grav = rules.lowGrav ? 0.45 : 1;
  document.body.classList.toggle('nopowers', rules.powers === 'off');
  UI.clearKills();
  ready = foeReady = false; pend = null;
  G.duel = D; G.duelMenu = false;
  G.mods = baseMods(); if (rules.powers === 'fast') G.mods.superGain = 3;
  G.picked = {}; G.rng = Math.random; G.daily = null;
  Object.assign(G, { swarm: 1, scoreMul: 1, ammoMul: 1, enemySpeed: 1, wave: 0, score: 0, combo: 1, comboT: 0, queue: [], between: 0, boss: null, hurtT: 0, hitT: 0, shake: 0, hitStop: 0, runLoot: [] });
  main.rebuild(arena); // fresh crystals
  findSpawns();
  resetAbilities(); resetSuper();
  makeFoe();
  document.body.classList.add('duel');
  document.title = 'Shardbound';
  showNames(); showScore();
  spawn(role === 'host' ? spots.a : spots.b);
  initAudio(); main.enter(); music(true); sfx.wave();
  UI.banner(ALL_ARENAS[arena].name, describe(rules));
}
function cleanup() {
  clearTimeout(endTimer);
  D.on = false; G.duel = null; G.duelMenu = false; G.slowMul = 1; pend = null;
  D.pause = null; D.finale = null; P.fall = 0; D.lock = -1; G.halt = false; G.grav = 1; $('dtime').hidden = true;
  removeFoe(); clearDome(); clearAbilities(); resetSuper(); UI.clearKills();
  music(false);
  document.body.classList.remove('duel', 'nopowers', 'finale');
  if (document.pointerLockElement) document.exitPointerLock();
}

// Open ground that can be walked to, and the two spots furthest apart for the opening.
const spots = { all: [], a: null, b: null };
function findSpawns() {
  const [si, sj] = [Math.floor((L.start.x - L.ox) / 4), Math.floor((L.start.z - L.oz) / 4)];
  const seen = new Set([sj * L.W + si]), q = [...seen];
  for (let h = 0; h < q.length; h++) for (const n of [q[h] + 1, q[h] - 1, q[h] + L.W, q[h] - L.W]) if (!seen.has(n) && canMove(q[h], n)) { seen.add(n); q.push(n); }
  spots.all = q.sort((x, y) => x - y).filter(k => L.level[k] === 0 && !L.stair[k]).map(k => ({ x: cellX(k % L.W), z: cellZ((k / L.W) | 0) }))
    .filter(s => !L.boxes.some(b => s.x > b.x0 - 0.8 && s.x < b.x1 + 0.8 && s.z > b.z0 - 0.8 && s.z < b.z1 + 0.8) && !L.pads.some(p => Math.hypot(p.x - s.x, p.z - s.z) < 2));
  if (L.spawns.A && L.spawns.B) { spots.a = L.spawns.A; spots.b = L.spawns.B; return; }
  let best = -1;
  for (const a of spots.all) for (const b of spots.all) {
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d > best) { best = d; spots.a = a; spots.b = b; }
  }
}
function respawnSpot() {
  const f = foe.pos, eye = new THREE.Vector3(f.x, f.y + 1.6, f.z), at = new THREE.Vector3();
  const list = spots.all.map(s => ({ s, d: Math.hypot(s.x - f.x, s.z - f.z), los: losClear(eye, at.set(s.x, 1.6, s.z)) })).sort((a, b) => b.d - a.d);
  const far = list.filter(o => o.d > list[0].d * 0.55), hidden = far.filter(o => !o.los), from = hidden.length ? hidden : far;
  return from[(Math.random() * from.length) | 0].s;
}
function spawn(s) {
  const gun = D.lock >= 0 ? D.lock : D.life ? W.cur : 0; // you come back with the weapon you had
  D.life++; D.respawn = 0; D.slowT = 0; D.hit = null;
  resetPlayer(); resetWeapons(); swapTo(gun);
  P.pos.set(s.x, 0, s.z);
  const t = foe.seen ? foe.pos : { x: 0, z: 0 };
  P.yaw = Math.atan2(s.x - t.x, s.z - t.z);
  P.iframes = 1.5; P.crouch = 0; P.moving = false; P.fall = 0;
  G.deathT = 0; G.thirdT = 0; G.hurtT = 0; G.dashReq = false;
  G.state = 'play';
}
export function died() {
  G.state = 'dead'; G.aim = false; main.release();
  P.vel.set(0, 0, 0); P.vy = 0; D.respawn = RESPAWN;
  endSuper();
  // no hit from the rival: only a crystal you set off yourself can do that
  const k = D.hit ? { src: D.hit.src, w: D.hit.w, self: false } : { src: 'barrel', w: false, self: true };
  net.send('died', { l: D.life, m: D.match, ...k });
  D.last = { name: nameOf(k.src), eye: k.w, self: k.self };
  D.st.streak = 0;
  UI.killFeed(false, known(k.src), nameOf(k.src), k.w, k.self);
  UI.banner('You fell', (nameOf(k.src) ? nameOf(k.src) + ' · ' : '') + 'back in ' + RESPAWN + ' seconds');
  if (role === 'host') { D.foe++; tellScore(); }
}
// The host keeps the score and says when it is over.
function tellScore(timeUp = false) {
  const over = Math.max(D.me, D.foe) >= D.rules.win || ((timeUp || D.sudden) && D.me !== D.foe);
  net.send('score', { h: D.me, g: D.foe, m: D.match, over }); showScore();
  if (over) finish();
}
function showScore() {
  $('dme').textContent = D.me; $('dfoe').textContent = D.foe;
  const gun = gunFor(D.rules, D.me);
  if (gun === D.lock) return;
  D.lock = gun; // gun game: on to the next weapon
  if (G.state === 'play') { swapTo(gun); W.mags[gun] = WEAPONS[gun].mag; }
}

// ---------- the clock and pausing ----------
const timed = () => D.on && D.rules.time > 0 && !D.sudden && !D.pause && G.state !== 'duelover';
const mine = () => (role === 'host' ? 'h' : 'g');
const clockText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function suddenDeath() { D.sudden = true; UI.banner('Time is up', 'The next kill wins'); sfx.wave(); }
// Runs every frame, and once a second while the page is in the background.
export function tickDuel() {
  if (!D.on) return;
  const now = performance.now(), p = D.pause;
  $('dtime').hidden = !D.rules.time;
  if (p) {
    const mineNow = p.by === mine();
    UI.setText('dmtext', p.going ? 'The match goes on in ' + Math.max(1, Math.ceil((p.until - now) / 1000)) + '…' : (mineNow ? 'You' : look2.name || 'Your friend') + ' paused the match for both of you. ' + clockText(p.until - now) + ' left.' + (mineNow ? ' Pauses you have after this one: ' + D.pauses[p.by] + '.' : ''));
    UI.setText('dresume', 'Resume'); $('dresume').hidden = p.going || !mineNow;
    if (role === 'host' && now >= p.until) { if (p.going) { net.send('go', { m: D.match }); go(); } else countIn(); }
    return;
  }
  UI.setText('dmtext', D.pauses[mine()] ? 'Pausing…' : 'You have used all your pauses. The match goes on!');
  UI.setText('dresume', 'Keep fighting'); $('dresume').hidden = false;
  if (!D.rules.time) return;
  const left = D.endAt - now;
  if (G.state !== 'duelover') UI.setText('dtime', D.sudden ? 'Next kill wins' : clockText(left));
  $('dtime').classList.toggle('low', D.sudden || left < 30000);
  if (role === 'host' && timed() && left <= 0) {
    if (D.me !== D.foe) tellScore(true);
    else { net.send('sudden', { m: D.match }); suddenDeath(); }
  }
}
// Opening the menu stops the match for both, a few times per player. The guest asks, the host decides, so both always agree.
function hostPause(by) {
  if (!D.on || D.pause || G.state === 'duelover' || !D.pauses[by]) return;
  net.send('pause', { m: D.match, by }); freeze(by);
}
export function askPause() { if (role === 'host') hostPause('h'); else if (D.on && D.pauses.g) net.send('askpause', {}); }
function freeze(by) {
  D.pauses[by]--;
  D.left = D.endAt - performance.now();
  D.pause = { by, until: performance.now() + PAUSE, going: false };
  G.halt = true; G.duelMenu = true; G.aim = false; main.release();
  for (const k in G.keys) G.keys[k] = false;
  if (document.pointerLockElement) document.exitPointerLock();
  UI.showCard('dmenu'); tickDuel();
}
function countIn() { net.send('countin', { m: D.match }); D.pause.going = true; D.pause.until = performance.now() + COUNTDOWN; }
function go() {
  D.pause = null; G.halt = false; D.endAt = performance.now() + D.left;
  foe.snaps.length = 0; foe.lastAt = performance.now();
  G.touch.lx = G.touch.ly = 0;
  main.enter(); tickDuel();
}

function finish() {
  if (G.state === 'duelover') return;
  D.pause = null; G.halt = false;
  const won = D.me > D.foe;
  G.state = 'duelover'; G.aim = false; G.duelMenu = false; main.release(); endSuper(); music(false);
  if (document.pointerLockElement) document.exitPointerLock();
  // The last kill gets its moment: slow motion and a camera on whoever fell. No kill if the clock ended it.
  const byKill = D.sudden || Math.max(D.me, D.foe) >= D.rules.win, k = byKill && D.last, long = k ? FINALE : 2500;
  P.vel.set(0, 0, 0); P.moving = P.sprint = false; P.slideT = 0;
  D.finale = k ? { t: 0, who: won ? foe : P, by: won ? P : foe, a: Math.random() < 0.5 ? 1 : -1 } : null;
  document.body.classList.add('finale'); UI.hideMenu(false);
  UI.banner(won ? 'Victory' : 'Defeat', !k ? 'Time is up' : [k.self ? (won ? foeName() : 'You') + ' fell to a crystal' : won ? 'You took out ' + foeName() : foeName() + ' took you out', !k.self && k.name, k.eye && 'Eye shot'].filter(Boolean).join(' · '), long);
  if (won) sfx.upgrade();
  $('dresult').textContent = won ? 'You won' : (look2.name || 'Your rival') + ' won';
  $('dfinal').textContent = D.me + ' : ' + D.foe;
  $('drematch').disabled = false; $('dagain').textContent = foeReady ? 'Your friend wants a rematch.' : '';
  showSetup('dpickslot2'); showStats();
  const m = D.match;
  setTimeout(() => { if (D.on && D.match === m) { net.send('stats', { m, ...myStats() }); showStats(); } }, 0); // after the last hit is counted
  endTimer = setTimeout(() => { if (D.on && G.state === 'duelover') UI.showCard('dover'); }, long);
}
function myStats() {
  const s = D.st, fav = Object.keys(s.kills).sort((a, b) => s.kills[b] - s.kills[a])[0] || '';
  return { acc: s.shots ? Math.round(s.hits / s.shots * 100) : 0, fav, best: s.best, eyes: s.eyes, taken: Math.round(s.taken) };
}
function showStats() {
  const a = myStats(), b = D.foeSt, fav = id => (id ? { icon: id, name: nameOf(id) } : '–'), their = f => (b ? f(b) : '…');
  UI.renderDuelStats([
    ['Accuracy', a.acc + '%', their(s => s.acc + '%')],
    ['Damage dealt', their(s => s.taken), a.taken], // what you dealt is what they took
    ['Best weapon', fav(a.fav), their(s => fav(s.fav))],
    ['Best streak', a.best, their(s => s.best)],
    ['Eye-shot kills', a.eyes, their(s => s.eyes)],
  ]);
}
function rematch() {
  ready = true; $('drematch').disabled = true;
  $('dagain').textContent = 'Waiting for your friend…';
  net.send('rematch', {});
  if (role === 'host' && foeReady) hostStart();
}

// ---------- the other player ----------
const hitMat = new THREE.MeshBasicMaterial();
const beamMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
let look2 = { attune: 'spark', skin: 'rust', name: '' };
function makeFoe() {
  const view = makeWayfarer();
  view.root.visible = true;
  view.capeM.color.setHex(0xff3a52); view.capeM.emissive.setHex(0x7a1020); // easy to spot
  // simple invisible shapes for shots, so the cape and limbs don't count
  const g = new THREE.Group(); g.visible = false;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.45, 0.5), hitMat); body.position.y = 0.76;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 8), hitMat); head.position.y = 1.72;
  head.userData.weak = true; g.add(body, head); scene.add(g);
  const maul = maulModel(1); maul.position.set(0, -0.12, 0.05); maul.rotation.set(Math.PI / 2, 0, 0); maul.visible = false;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: ELEMENTS.flare.color })); orb.position.set(0, -0.12, 0.08); orb.visible = false;
  view.rig.arms[0].hand.add(maul, orb);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), beamMat(0xffb060, 0.85)); beam.visible = false; scene.add(beam);
  foe = {
    remote: true, dead: false, demo: false, type: 'rival', T: { name: 'Rival', tier: 'elite', walker: false }, hp: 100, maxHp: 100, r: 0.45,
    c: new THREE.Vector3(0, -50, 0), barY: 0, los: false, shown: 0, burn: 0, burnDps: 0, burnAcc: 0, emerge: 0, shield: null, spin: [], knock: new THREE.Vector3(), g, view, head, body,
    pos: new THREE.Vector3(0, -50, 0), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: true, crouch: 0, slideT: 0, sprint: false, fall: 0,
    snaps: [], off: null, seen: false, life: 0, deadLife: 0, inv: false, beaming: false, beam, maul, orb, sup: null, mauls: [], tick: 0, ping: 0, lastAt: performance.now(),
  };
  body.userData.drone = head.userData.drone = foe;
  drones.push(foe);
  applyFoeLook();
}
function applyFoeLook() { if (foe) setLook(look2.attune, (SKINS.find(k => k.id === look2.skin) || SKINS[0]).color, foe.view); }
function removeFoe() {
  if (!foe) return;
  const i = drones.indexOf(foe); if (i >= 0) drones.splice(i, 1);
  scene.remove(foe.view.root, foe.g, foe.beam); foe.mauls.forEach(o => scene.remove(o.m));
  foe.view.accent.dispose(); foe.view.visor.dispose(); foe.view.capeM.dispose(); foe.beam.material.dispose(); foe.orb.material.dispose();
  foe = null;
}
function clearDome() {
  if (!D.dome) return;
  scene.remove(D.dome.g); D.dome.g.traverse(o => o.material && o.material.dispose()); D.dome = null;
}
const near = p => clamp(1 - Math.hypot(p.x - P.pos.x, p.z - P.pos.z) / 55, 0.12, 0.9);

// ---------- your hits on them ----------
G.hitRemote = (d, amt, o) => {
  if (!G.duel || d.dead || G.state === 'duelover') return false;
  if (d.inv) { if (o.point && Math.random() < 0.4) sparks(o.point, 3, [0xffffff], 3, 0.25); return false; }
  const n = amt * (PVP[o.src] || 7) * (o.weak ? HEAD : 1);
  if (!(n > 0)) return false;
  if (!pend) pend = { d: 0, kx: 0, kz: 0, s: 0, w: false, src: o.src };
  D.shotHit = true;
  pend.d += n; pend.w = pend.w || !!o.weak;
  if (!STREAM[o.src]) pend.src = o.src;
  if (o.knock) { pend.kx += o.knock.x; pend.kz += o.knock.z; }
  if (o.src === 'melee' && o.el === 'null') pend.s = 2;
  G.onDamage(o.point || d.c, n / 10, !!o.weak, null, d);
  G.addSuper(n * 0.0025);
  return false; // their game decides whether that was the last hit
};
function flushHits(dt) {
  pendT -= dt;
  if (!pend || (STREAM[pend.src] && pendT > 0)) return;
  const l = Math.hypot(pend.kx, pend.kz), k = l > 9 ? 9 / l : 1;
  net.send('hit', { l: foe.life, d: +pend.d.toFixed(2), kx: +(pend.kx * k).toFixed(2), kz: +(pend.kz * k).toFixed(2), s: pend.s, w: pend.w, src: pend.src });
  pend = null; pendT = 0.1;
}
G.hitFoeWall = (w, o, at) => {
  const n = o.dmg * (PVP[WEAPONS[o.slot].id] || 7);
  wearWall(w, n); net.send('wallHit', { id: w.id, d: +n.toFixed(1) });
  sparks(at, 6, [w.m.material.color.getHex(), 0xffffff], 4, 0.3); sfx.barrierHit();
};
G.send = (t, d) => { if (D.on) net.send(t, d); };

// ---------- messages ----------
function msg(t, d) {
  missed = 0;
  if (t === 'beat') return;
  if (t === 'full') { net.close(); stopBeat(); lobby('Someone else is already in this duel.', { join: true }); return; }
  if (t === 'bye') { net.drop(); lost(); return; }
  if (t === 'hello') {
    if (d.v !== VERSION) { net.drop(); stopBeat(); lobby('You two have different versions of the game. Both reload with Ctrl+Shift+R (Cmd+Shift+R on a Mac), then try again.', { retry: role === 'host', join: role === 'guest' }); return; }
    linked = true; takeLook(d); sendRules();
    if (role === 'host') { lobby(hereText(), { start: true }); document.title = '● Friend joined · Shardbound'; sfx.superReady(); }
    else lobby('Connected. Waiting for your friend to start…');
    return;
  }
  if (!linked) return;
  if (t === 'start') {
    if (role !== 'guest') return;
    takeLook(d);
    begin({ arena: Math.round(num(d.arena, 0, ALL_ARENAS.length - 1)), match: num(d.match, 0, 1e6), rules: cleanRules(d.rules) });
    net.send('look', look());
    return;
  }
  if (t === 'rules') {
    if (role !== 'guest') return;
    theirRules = cleanRules(d.rules); theirArena = Math.round(num(d.arena, 0, ALL_ARENAS.length - 1, -1)); showSetup();
    return;
  }
  if (t === 'look') { takeLook(d); if (!D.on && role === 'host') $('dstat').textContent = hereText(); return; }
  if (!D.on || !foe) return;
  const h = EVENTS[t];
  if (Object.prototype.hasOwnProperty.call(EVENTS, t)) h(d);
}
function takeLook(d) { look2 = { attune: elem(d.attune), skin: String(d.skin), name: cleanName(d.name) }; showNames(); applyFoeLook(); }

const EVENTS = {
  hit(d) {
    if (d.l !== D.life || G.state !== 'play' || D.pause) return;
    D.hit = { src: String(d.src), w: d.w === true }; // died() reads this if the hit is the last one
    const before = P.hp, hurt = hurtPlayer(num(d.d, 0, 200), foe.pos);
    D.st.taken += before - P.hp;
    D.hit = null;
    if (!hurt || P.hp <= 0) return;
    P.vel.x += num(d.kx, -9, 9); P.vel.z += num(d.kz, -9, 9);
    if (d.s) D.slowT = Math.max(D.slowT, num(d.s, 0, 3));
  },
  died(d) {
    if (d.m !== D.match || G.state === 'duelover') return;
    foe.dead = true; foe.deadLife = num(d.l, 0, 1e6); foe.burn = 0; foe.sup = null; pend = null;
    sparks(foe.c, 24, [0xff5a6a, 0xffe2a0, 0xffffff], 6, 0.8); sfx.boom(near(foe.pos) * 0.6); sfx.crit();
    if (G.state === 'play') { P.hp = Math.min(G.mods.maxHp, P.hp + 50); addAmmo(40); G.addSuper(0.1); UI.banner(foeName() + ' down', '+50 health'); }
    D.last = { name: nameOf(d.src), eye: d.w === true, self: d.self === true };
    if (d.self !== true) {
      const s = D.st, k = known(d.src);
      if (k) s.kills[k] = (s.kills[k] || 0) + 1;
      s.best = Math.max(s.best, ++s.streak); if (d.w === true) s.eyes++;
    }
    UI.killFeed(true, known(d.src), nameOf(d.src), d.w === true, d.self === true);
    if (role === 'host') { D.me++; tellScore(); }
  },
  score(d) {
    if (role !== 'guest' || d.m !== D.match) return;
    D.me = num(d.g, 0, 99); D.foe = num(d.h, 0, 99); showScore(); if (d.over === true) finish();
  },
  clock(d) { if (role === 'guest' && d.m === D.match && timed()) D.endAt = performance.now() + num(d.t, 0, 6e5); },
  sudden(d) { if (role === 'guest' && d.m === D.match && !D.sudden) suddenDeath(); },
  askpause() { if (role === 'host') hostPause('g'); },
  askresume() { if (role === 'host' && D.pause && D.pause.by === 'g' && !D.pause.going) countIn(); },
  pause(d) { if (role === 'guest' && d.m === D.match && !D.pause && G.state !== 'duelover') freeze(d.by === 'g' ? 'g' : 'h'); },
  countin(d) { if (role === 'guest' && d.m === D.match && D.pause) { D.pause.going = true; D.pause.until = performance.now() + COUNTDOWN; } },
  go(d) { if (role === 'guest' && d.m === D.match && D.pause) go(); },
  stats(d) {
    if (d.m !== D.match) return;
    D.foeSt = { acc: Math.round(num(d.acc, 0, 100)), fav: known(d.fav), best: Math.round(num(d.best, 0, 99)), eyes: Math.round(num(d.eyes, 0, 99)), taken: Math.round(num(d.taken, 0, 99999)) };
    if (G.state === 'duelover') showStats();
  },
  rematch() {
    foeReady = true;
    if (role === 'host' && ready) hostStart();
    else if (!ready) $('dagain').textContent = 'Your friend wants a rematch.';
  },
  shot(d) {
    foe.ping = PING;
    const w = WEAPONS[Math.round(num(d.w, 0, 4))], from = foe.view.gun.getWorldPosition(new THREE.Vector3()), k = num(d.k, 0, 1, 1);
    const c = num(d.c, 0, 0xffffff, 0xffe0a0), wide = w.charge ? 0.06 + 0.1 * k : w.id === 'sniper' ? 0.05 : 0.03;
    for (const e of (Array.isArray(d.e) ? d.e : []).slice(0, 12)) { const p = vec(e); if (p) { tracer(from, V3(p), c, wide, 0.1); sparks(V3(p), 3, [c, 0xffe0a0], 3, 0.3); } }
    sparks(from, 3, [c, 0xffffff], 2, 0.15);
    sfxAt(w.sound, near(foe.pos), k);
  },
  melee() { throwSwing(foe.view); sfxAt('melee', near(foe.pos)); },
  rift(d) { const p = vec(d.p); if (p) { placeRift({ p, el: look2.attune }); sfxAt('rift', near(foe.pos)); } },
  wall(d) { const p = vec(d.p); if (p) { placeWall({ id: num(d.id, 0, 1e9), p, yaw: num(d.yaw, -1e4, 1e4), el: elem(d.el) }); sfxAt('barrier', near(foe.pos)); } },
  wallHit(d) { const w = myWall(d.id); if (w) { wearWall(w, num(d.d, 0, 300)); sfxAt('barrierHit', near({ x: w.cx, z: w.cz })); } },
  throw(d) { const p = vec(d.p), v = vec(d.v, 60); if (p && v) { foeThrow({ id: num(d.id, 0, 1e9), kind: d.kind === 'smoke' ? 'smoke' : 'nade', p, v, el: look2.attune }); sfxAt('throwIt', near(foe.pos)); } },
  land(d) {
    const p = vec(d.p); if (!p) return;
    const kind = d.kind === 'smoke' ? 'smoke' : 'nade';
    foeLand({ id: d.id, kind, p, el: look2.attune });
    const me = eyePos(); me.y -= 0.5;
    if (kind === 'nade' && look2.attune === 'spark' && P.hp > 0 && me.distanceTo(V3(p)) < 10) arc(V3(p), me, ELEMENTS.spark.color);
  },
  barrel(d) {
    const b = L.barrels[d.i]; if (!b || !b.alive) return;
    const p = b.pos.clone(); p.y = 0.8;
    removeBarrel(b); explode(p, 4.5, 0, { visual: true, size: 2.2 });
  },
  super(d) {
    const s = SUPERS.find(x => x.id === d.id), p = vec(d.p); if (!s || !p) return;
    const c = ELEMENTS[s.element].color, at = V3(p); at.y += 0.3;
    foe.sup = { id: s.id, cast: CAST_T, t: s.dur + CAST_T };
    sparks(at, 40, [c, 0xffffff], 9, 0.9, 3); shockwave(at, 7, c); sfxAt('superCast', near(foe.pos));
    UI.banner(foeName() + ': ' + s.name);
    if (s.id === 'dome') { clearDome(); D.dome = { ...domeModel(p), t: s.dur + CAST_T }; }
  },
  superEnd() { foe.sup = null; clearDome(); },
  maul(d) {
    foe.ping = PING;
    const p = vec(d.p), v = vec(d.v, 60); if (!p || !v || foe.mauls.length > 8) return;
    const m = maulModel(0.9); m.position.set(...p); m.lookAt(V3(p).add(V3(v))); scene.add(m);
    foe.mauls.push({ m, v: V3(v), t: 0 }); throwSwing(foe.view); sfxAt('maul', near(foe.pos));
  },
  maulHit(d) {
    const p = vec(d.p); if (!p) return;
    const o = foe.mauls.shift(); if (o) scene.remove(o.m);
    const at = V3(p), me = eyePos(); me.y -= 0.5;
    explode(at, 4, 0, { visual: true, color: ELEMENTS.spark.color, size: 2 });
    if (P.hp > 0 && me.distanceTo(at) < 11) arc(at, me, ELEMENTS.spark.color);
  },
};

// ---------- positions, about 30 a second ----------
function sendState() {
  const f = (P.onGround ? 1 : 0) | (P.slideT > 0 ? 2 : 0) | (P.sprint ? 4 : 0) | (P.iframes > 0 ? 8 : 0) | (SU.active && SU.active.id === 'lance' && SU.castT <= 0 && G.firing && G.state === 'play' ? 16 : 0);
  const r = v => Math.round(v * 1000) / 1000;
  net.sendFast([Math.round(performance.now()), D.match, D.life, r(P.pos.x), r(P.pos.y), r(P.pos.z), r(P.yaw), r(P.pitch), r(P.vel.x), r(P.vel.z), r(P.crouch), f, Math.ceil(P.hp)]);
}
function snapshot(a) {
  missed = 0;
  if (!D.on || !foe || !Array.isArray(a) || a.length !== 13 || !a.every(v => typeof v === 'number' && isFinite(v)) || a[1] !== D.match) return;
  const last = foe.snaps[foe.snaps.length - 1];
  if (last && a[0] <= last.t) return;
  const s = { t: a[0], life: a[2], x: clamp(a[3], -200, 200), y: clamp(a[4], -5, 100), z: clamp(a[5], -200, 200), yaw: a[6], pitch: clamp(a[7], -1.6, 1.6), vx: clamp(a[8], -60, 60), vz: clamp(a[9], -60, 60), cr: clamp(a[10], 0, 1), f: a[11] };
  // their clock against ours: follow the quickest arrivals, drift slowly otherwise
  const off = performance.now() - s.t;
  foe.off = foe.off === null || off < foe.off ? off : foe.off + (off - foe.off) * 0.01;
  foe.snaps.push(s); if (foe.snaps.length > 40) foe.snaps.shift();
  foe.life = s.life; foe.inv = !!(s.f & 8); foe.hp = clamp(a[12], 0, 100); foe.lastAt = performance.now(); foe.seen = true;
  foe.beaming = !!(s.f & 16);
  if (foe.dead && s.life > foe.deadLife) { foe.dead = false; foe.burn = 0; }
}
function placeFoe(dt) {
  const S = foe.snaps; if (!S.length) return;
  const t = performance.now() - foe.off - DELAY;
  while (S.length > 2 && S[1].t <= t) S.shift();
  let a = S[0], b = S[1];
  if (!b || t >= S[S.length - 1].t) { // nothing newer yet: carry on for a moment
    a = S[S.length - 1]; const x = clamp((t - a.t) / 1000, 0, 0.15);
    foe.pos.set(a.x + a.vx * x, a.y, a.z + a.vz * x); foe.yaw = a.yaw; foe.pitch = a.pitch; foe.crouch = a.cr;
  } else if (a.life !== b.life) { // respawned: jump there
    a = t >= b.t ? b : a; foe.pos.set(a.x, a.y, a.z); foe.yaw = a.yaw; foe.pitch = a.pitch; foe.crouch = a.cr;
  } else {
    const k = clamp((t - a.t) / Math.max(1, b.t - a.t), 0, 1), m = (u, v) => u + (v - u) * k;
    foe.pos.set(m(a.x, b.x), m(a.y, b.y), m(a.z, b.z)); foe.yaw = m(a.yaw, b.yaw); foe.pitch = m(a.pitch, b.pitch); foe.crouch = m(a.cr, b.cr);
  }
  foe.vel.set(a.vx, 0, a.vz); foe.onGround = !!(a.f & 1); foe.slideT = a.f & 2 ? 1 : 0; foe.sprint = !!(a.f & 4);
  foe.fall = foe.dead ? Math.min(1, foe.fall + dt * 2.5) : 0;
  const low = foe.crouch * 0.75;
  foe.g.position.copy(foe.pos); foe.g.rotation.y = foe.yaw;
  foe.body.scale.y = 1 - low * 0.5; foe.body.position.y = 0.76 * foe.body.scale.y; foe.head.position.y = 1.72 - low;
  foe.g.updateMatrixWorld(true);
  foe.c.set(foe.pos.x, foe.pos.y + 1.1 - low * 0.5, foe.pos.z); foe.barY = foe.pos.y + 2.25 - low;
}

const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), hand = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
function drawSuper(dt) {
  const s = foe.sup;
  if (s) { s.t -= dt; s.cast -= dt; if (s.t <= 0) foe.sup = null; }
  const id = foe.sup && foe.sup.cast <= 0 ? foe.sup.id : null;
  foe.maul.visible = id === 'maul'; foe.orb.visible = id === 'lance';
  foe.beam.visible = id === 'lance' && foe.beaming && !foe.dead;
  if (foe.beam.visible) {
    handWorld(hand, foe.view);
    dir.set(0, 0, -1).applyEuler(eul.set(foe.pitch, foe.yaw, 0));
    ray.set(new THREE.Vector3(foe.pos.x, foe.pos.y + 1.6 - foe.crouch * 0.75, foe.pos.z), dir); ray.far = 45;
    const h = ray.intersectObjects(L.solids, false)[0], end = h ? h.point : ray.ray.origin.clone().addScaledVector(dir, 45), w = 0.32 + Math.sin(G.time * 40) * 0.05;
    foe.beam.position.copy(hand).lerp(end, 0.5); foe.beam.lookAt(end); foe.beam.scale.set(w, w, hand.distanceTo(end));
    foe.tick -= dt;
    if (foe.tick <= 0) { foe.tick = 0.1; sparks(end, 4, [0xff8a3a, 0xfff0c0], 5, 0.4); sfxAt('lance', near(foe.pos), 1); }
  }
  for (let i = foe.mauls.length - 1; i >= 0; i--) {
    const o = foe.mauls[i]; o.t += dt; o.v.y -= 7 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotateX(dt * 18);
    if (Math.random() < 0.5) sparks(o.m.position, 1, [ELEMENTS.spark.color, 0xffffff], 2, 0.25);
    if (o.t > 3) { scene.remove(o.m); foe.mauls.splice(i, 1); }
  }
  if (D.dome) {
    const d = D.dome; d.t -= dt; d.wire.rotation.y += dt * 0.2;
    if (d.t < 1.5) d.g.scale.setScalar(Math.max(0.01, d.t / 1.5));
    if (d.t <= 0) clearDome();
  }
}
const inDome = () => { const d = D.dome; return !!d && (P.pos.x - d.x) ** 2 + (P.pos.y + 1 - d.y) ** 2 + (P.pos.z - d.z) ** 2 < d.R * d.R; };

// Runs every frame of a match, before your weapons fire.
export function updateDuel(dt) {
  if (!D.on || !foe) return;
  if (D.finale) { // nobody moves any more: land if you were in the air, and drop if you fell
    P.pos.y = Math.max(groundUnder(P.pos.x, P.pos.z, P.pos.y), P.pos.y - dt * 9); P.onGround = true;
    if (P.hp <= 0) P.fall = Math.min(1, P.fall + dt * 2.5);
  }
  placeFoe(dt);
  foe.ping -= dt;
  foe.view.root.visible = foe.seen;
  poseWayfarer(foe.view, dt, foe, foe.dead ? 'run' : foe.sup ? (foe.sup.cast > 0 ? 'cast' : foe.sup.id === 'dome' ? 'run' : foe.sup.id) : 'run');
  drawSuper(dt);
  const away = performance.now() - foe.lastAt > 2500;
  foe.T.name = away ? foeName() + ' (away)' : foeName();
  const eye = eyePos();
  foe.los = !foe.dead && losClear(eye, foe.c) && !G.visionBlocked(eye, foe.c);
  if (foe.burn > 0 && !foe.dead) {
    foe.burn -= dt; foe.burnAcc += dt;
    if (foe.burnAcc >= 0.5) { G.hitRemote(foe, foe.burnDps * foe.burnAcc, { src: 'burn', point: foe.c }); foe.burnAcc = 0; if (foe.los) sparks(foe.c, 4, [0xff8a3a, 0xfff0c0], 3, 0.4); }
  }
  D.slowT = Math.max(0, D.slowT - dt);
  G.slowMul = D.slowT > 0 ? 0.5 : inDome() ? 0.6 : 1;
  P.sinceHurt += dt;
  D.healing = D.rules.regen && G.state === 'play' && P.hp > 0 && P.hp < G.mods.maxHp && P.sinceHurt >= REGEN.wait;
  if (D.healing) P.hp = Math.min(G.mods.maxHp, P.hp + REGEN.rate * dt);
  if (G.state === 'dead') { D.respawn -= dt; if (D.respawn <= 0) spawn(respawnSpot()); }
}
// Runs last: sends what happened this frame.
export function sendDuel(dt) {
  if (!D.on || !foe) return;
  flushHits(dt);
  D.sendT -= dt;
  if (D.sendT <= 0) { D.sendT = Math.max(0, D.sendT + 0.033); sendState(); }
}

export function initDuel(hooks) {
  main = hooks;
  $('duelgo').addEventListener('click', openHost);
  $('dretry').addEventListener('click', openHost);
  $('djoin').addEventListener('click', doJoin);
  $('dstart').addEventListener('click', hostStart);
  $('drematch').addEventListener('click', rematch);
  for (const id of ['dcancel', 'dleave', 'dquit']) $(id).addEventListener('click', leave);
  $('dname').addEventListener('input', () => { profile.name = cleanName($('dname').value); save(); if (linked) net.send('look', look()); });
  $('dresume').addEventListener('click', () => {
    if (!D.pause) main.enter();
    else if (role === 'host') { if (D.pause.by === 'h' && !D.pause.going) countIn(); } else net.send('askresume', {});
  });
  $('dcopy').addEventListener('click', async () => {
    const i = $('dlink'); i.select();
    try { await navigator.clipboard.writeText(i.value); } catch (e) { try { document.execCommand('copy'); } catch (e2) {} }
    $('dcopy').textContent = 'Copied'; setTimeout(() => { $('dcopy').textContent = 'Copy link'; }, 1500);
  });
  const check = () => { const m = /duel=([a-z0-9]{6,20})/.exec(location.hash); if (m && !D.on && !(role === 'host' && m[1] === code)) openJoin(m[1]); };
  addEventListener('hashchange', check);
  check();
}
