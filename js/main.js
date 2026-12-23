// Game flow: menus, runs, waves, upgrades, daily challenge, input and the frame loop.
import { G, $, camera, renderer, scene, canvas, rand, grand, reduceMotion, isTouch, mulberry32, hashStr, today, baseMods } from './core.js';
import { profile, save, owns } from './save.js';
import { initAudio, sfx, music, musicTick, setIntensity, applyVolume } from './audio.js';
import { ARENAS, build, L, updateLevel } from './level.js';
import { updateFx, clearFx } from './fx.js';
import { P, resetPlayer, updatePlayer, eyeY } from './player.js';
import { spawnGroup, spawnDemo, clearEnemies, liveCount, flow, updateDrones, updateBolts } from './enemies.js';
import { W, WEAPONS, SKINS, resetWeapons, updateWeapons, updateGun, swapTo, cycle, startReload, addAmmo, setSkin, armGlow } from './weapons.js';
import { ABILITIES, useAbility, updateAbilities, resetAbilities, clearAbilities } from './abilities.js';
import { board, initBoard, topScores, submit } from './board.js';
import { initTouch } from './touch.js';
import * as UI from './ui.js';
import { SUPERS, SU, castSuper, melee, updateSuper, resetSuper, endSuper } from './super.js';
import { ensureVault, updateDrops, clearDrops, equip as equipCore, dismantle, itemById } from './loot.js';
import { drawOverlay, resizeOverlay, clearOverlay } from './overlay.js';
import { render, resizeGlow } from './glow.js';
import { updateAvatar, setLook } from './avatar.js';
import { heightAt, groundUnder } from './level.js';
import { ELEMENTS } from './core.js';
import { updateAssist, resetAssist, looked } from './assist.js';
import { initDuel, updateDuel, sendDuel, tickDuel, askPause, died as duelDied } from './duel.js';

// ---------- upgrades and daily modifiers ----------
const UPGRADES = [
  { id: 'ricochet', name: 'Ricochet', desc: 'Shots bounce off walls one more time.', max: 3, apply: m => { m.bounce++; } },
  { id: 'pierce', name: 'Punch-through', desc: 'Shots pass through one more enemy or shield.', max: 3, apply: m => { m.pierce++; } },
  { id: 'heavy', name: 'Heavy rounds', desc: '+25% damage with every weapon.', max: 5, apply: m => { m.dmg += 0.25; } },
  { id: 'trigger', name: 'Hair trigger', desc: '+20% fire rate.', max: 4, apply: m => { m.rate *= 0.83; } },
  { id: 'mag', name: 'Deep magazine', desc: '+50% magazine size.', max: 3, apply: m => { m.mag += 0.5; } },
  { id: 'hands', name: 'Fast hands', desc: 'Reload 30% faster.', max: 3, apply: m => { m.reload *= 0.7; } },
  { id: 'leech', name: 'Soul leech', desc: 'Every kill restores 4 health.', max: 3, apply: m => { m.leech += 4; } },
  { id: 'volatile', name: 'Volatile rounds', desc: 'Hits burst and damage enemies nearby.', max: 2, apply: m => { m.explosive++; } },
  { id: 'eagle', name: 'Eagle eye', desc: 'Eye hits deal 50% more.', max: 3, apply: m => { m.crit += 0.5; } },
  { id: 'hull', name: 'Warded body', desc: '+25 max health and a full heal.', max: 4, apply: m => { m.maxHp += 25; P.hp = m.maxHp; } },
  { id: 'boots', name: 'Quick boots', desc: '+12% move speed.', max: 3, apply: m => { m.speed += 0.12; } },
  { id: 'coil', name: 'Blink coil', desc: 'Dash recharges 30% faster.', max: 2, apply: m => { m.dashCd *= 0.7; } },
  { id: 'magnet', name: 'Magnet', desc: 'Pickups fly to you from further away, and drop more often.', max: 2, apply: m => { m.magnet += 1; } },
  { id: 'capacitor', name: 'Capacitor', desc: 'The rail charges 40% faster.', max: 2, apply: m => { m.charge *= 0.6; } },
  { id: 'deadeye', name: 'Deadeye', desc: 'Sniper shots deal 40% more.', max: 3, apply: m => { m.sniperDmg += 0.4; } },
  { id: 'recharge', name: 'Quick recharge', desc: 'Abilities recharge 25% faster.', max: 3, apply: m => { m.abilityCd *= 0.75; } },
  { id: 'surge', name: 'Surge', desc: 'Your super charges 35% faster.', max: 3, apply: m => { m.superGain += 0.35; } },
  { id: 'brawler', name: 'Brawler', desc: 'Melee recharges 35% faster.', max: 2, apply: m => { m.meleeCd *= 0.65; } },
];
const DAILY = [
  { name: 'Glass cannon', desc: '+60% damage, but only 60 health.', apply: m => { m.dmg += 0.6; m.maxHp = 60; } },
  { name: 'Ricochet day', desc: 'Every shot starts with 2 bounces.', apply: m => { m.bounce += 2; } },
  { name: 'Swarm', desc: '50% more enemies, and points are worth 30% more.', apply: () => { G.swarm = 1.5; G.scoreMul = 1.3; } },
  { name: 'Scarcity', desc: 'Half the ammo drops, but shots pierce once.', apply: m => { m.pierce++; G.ammoMul = 0.5; } },
  { name: 'Fast forward', desc: 'You and the Choir move 20% faster. Points are worth 25% more.', apply: m => { m.speed += 0.2; G.enemySpeed = 1.2; G.scoreMul = 1.25; } },
];
const INTRO = {
  2: ['Wave 2', 'Wisps dive at you and burst'],
  3: ['Wave 3', 'Wardens and Cantors carry element shields. Match the color to shatter them.'],
  4: ['Wave 4', 'Watchers snipe: move when the beam locks on'],
};
function dailyInfo() {
  const day = today(), seed = hashStr('scrapyard-' + day), r = mulberry32(seed);
  return { day, seed, arena: Math.floor(r() * ARENAS.length), mod: DAILY[Math.floor(r() * DAILY.length)] };
}

// ---------- hooks used by other modules ----------
G.banner = UI.banner;
G.addAmmo = addAmmo;
G.addScore = (base, weak) => {
  G.combo = G.comboT > 0 ? Math.min(5, G.combo + 1) : 1;
  G.comboT = 2.5;
  G.score += Math.round((base + (weak ? 50 : 0)) * G.combo * G.scoreMul);
};
G.onDeath = () => (G.duel ? duelDied() : endRun());
G.onLoot = it => UI.lootToast(it);

// ---------- runs ----------
let selArena = Math.max(0, ARENAS.findIndex(a => a.id === profile.arena && owns(a.id)));
let firing = false, locked = false, fallback = false, touchOn = false, lastShift = 0;
G.queue = [];
G.queueCount = () => G.queue.reduce((n, g) => n + (Array.isArray(g) ? g.length : 1), 0);
G.thirdT = 0; G.kickP = 0; G.kickY = 0; G.castK = 1; G.between = 0; G.spawnT = 0; G.flowT = 0; G.deathT = 0;

function useArena(i) {
  if (L.arena !== ARENAS[i]) { build(i); clearFx(); }
}
function startRun(daily) {
  initAudio();
  G.daily = daily ? dailyInfo() : null;
  clearEnemies();
  useArena(G.daily ? G.daily.arena : selArena);
  clearFx();
  G.mods = baseMods(); G.picked = {};
  G.swarm = G.scoreMul = G.ammoMul = G.enemySpeed = 1;
  G.rng = G.daily ? mulberry32(G.daily.seed) : Math.random;
  if (G.daily) G.daily.mod.apply(G.mods);
  resetPlayer();
  resetWeapons();
  resetAbilities();
  resetSuper(); clearDrops(); clearOverlay(); G.runLoot = [];
  Object.assign(G, { wave: 0, score: 0, combo: 1, comboT: 0, queue: [], between: 0, deathT: 0, boss: null, hurtT: 0, hitT: 0, shake: 0 });
  nextWave();
  resume();
}
function resume() {
  initAudio();
  G.state = 'play'; firing = false;
  UI.hideMenu(touchOn);
  lock();
  music(true);
}
function nextWave() {
  G.wave++;
  G.queue = composeWave(G.wave);
  G.spawnT = 1.2;
  if (G.wave % 5 !== 0) {
    const intro = INTRO[G.wave];
    if (intro) UI.banner(intro[0], intro[1]);
    else UI.banner('Wave ' + G.wave, G.daily && G.wave === 1 ? 'Daily challenge · ' + G.daily.mod.name : '');
  }
  sfx.wave();
}
// A wave is a list of groups; each group arrives together through one portal or one drop barge.
function composeWave(n) {
  const groups = [];
  const split = list => { // squads of 2 to 4
    list.sort(() => G.rng() - 0.5);
    while (list.length) groups.push(list.splice(0, Math.min(list.length, 2 + ((G.rng() * 3) | 0))));
  };
  if (n % 5 === 0) {
    groups.push(['boss']);
    const esc = [];
    for (let k = 0; k < Math.floor(n / 5) * 2; k++) esc.push(G.rng() < 0.5 ? 'grunt' : 'kamikaze');
    split(esc);
    return groups;
  }
  const pool = [['grunt', 10]];
  if (n >= 2) pool.push(['kamikaze', 4]);
  if (n >= 3) pool.push(['shield', 3]);
  if (n >= 4) pool.push(['sniper', 2], ['brute', 2]);
  if (n >= 7) pool.push(['brute', 2], ['sniper', 1], ['shield', 1]);
  const total = pool.reduce((s, p) => s + p[1], 0);
  let count = Math.round((3 + (n - 1) * 1.8) * G.swarm);
  // captains lead squads of acolytes from wave 3 on
  const squads = n >= 3 ? 1 + Math.floor((n - 3) / 4) : 0;
  for (let k = 0; k < squads; k++) { groups.push(['captain', 'grunt', 'grunt', 'grunt']); count -= 4; }
  const q = [];
  // each new type shows up at least once in the wave it is introduced
  if (n === 2) q.push('kamikaze', 'kamikaze');
  if (n === 3) q.push('shield');
  if (n === 4) q.push('sniper', 'brute');
  while (q.length < Math.max(2, count)) {
    let r = G.rng() * total;
    for (const [t, w] of pool) { r -= w; if (r <= 0) { q.push(t); break; } }
  }
  split(q);
  return groups.sort(() => G.rng() - 0.5);
}
function updateWaves(dt) {
  G.flowT -= dt;
  if (G.flowT <= 0) { G.flowT = 0.25; flow(); }
  if (G.queue.length) {
    G.spawnT -= dt;
    const cap = Math.min(16, 9 + Math.floor(G.wave / 2));
    const next = G.queue[0], size = Array.isArray(next) ? next.length : 1;
    if (G.spawnT <= 0 && (liveCount() + size <= cap || liveCount() === 0)) {
      spawnGroup(Array.isArray(next) ? next : [next]); G.queue.shift();
      G.spawnT = grand(2.4, 4);
    }
  } else if (liveCount() === 0) {
    if (!G.between) {
      G.between = 1.6;
      const bonus = Math.round(200 * G.wave * G.scoreMul);
      G.score += bonus; addAmmo(20); P.hp = Math.min(G.mods.maxHp, P.hp + 10);
      UI.banner('Wave ' + G.wave + ' cleared', '+' + bonus + ' bonus');
    } else {
      G.between -= dt;
      if (G.between <= 0) { G.between = 0; openUpgrade(); }
    }
  }
}

let offers = [];
function openUpgrade() {
  const pool = UPGRADES.filter(u => (G.picked[u.id] || 0) < u.max);
  offers = [];
  while (offers.length < 3 && pool.length) offers.push(pool.splice(Math.floor(G.rng() * pool.length), 1)[0]);
  G.state = 'upgrade'; firing = false; G.aim = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('uptitle').textContent = 'Wave ' + G.wave + ' cleared';
  UI.renderUpgrades(offers, chooseUpgrade);
  UI.showCard('upgrade');
  sfx.upgrade();
}
function chooseUpgrade(i) {
  const u = offers[i];
  if (!u || G.state !== 'upgrade') return;
  u.apply(G.mods);
  G.picked[u.id] = (G.picked[u.id] || 0) + 1;
  nextWave();
  resume();
}

// In a duel the menu pauses the match for both, until your pauses are used up.
const live = () => G.state === 'play' && !G.duelMenu && !G.halt;
function pause() {
  if (G.duel) {
    if (G.duelMenu || (G.state !== 'play' && G.state !== 'dead')) return;
    G.duelMenu = true; firing = false; G.aim = false;
    for (const k in G.keys) G.keys[k] = false;
    if (document.pointerLockElement) document.exitPointerLock();
    UI.showCard('dmenu');
    askPause();
    return;
  }
  if (G.state !== 'play') return;
  G.state = 'paused'; firing = false; G.aim = false;
  $('pw').textContent = G.wave; $('ps').textContent = G.score.toLocaleString();
  UI.renderPicks(UPGRADES);
  UI.showCard('paused');
  music(false);
}

function endRun() {
  if (G.state === 'over' || G.state === 'menu') return;
  G.state = 'over'; firing = false; G.aim = false; G.boss = null;
  if (document.pointerLockElement) document.exitPointerLock();
  music(false);
  const earned = Math.floor(G.score / 40);
  const newBest = G.score > profile.best;
  profile.scrap += earned; profile.runs++;
  profile.best = Math.max(profile.best, G.score);
  if (G.daily) {
    if (profile.daily.day !== G.daily.day) profile.daily = { day: G.daily.day, best: 0 };
    profile.daily.best = Math.max(profile.daily.best, G.score);
  }
  save();
  $('fw').textContent = G.wave; $('fs').textContent = G.score.toLocaleString();
  $('earn').innerHTML = `<b>+${earned}</b> shards, ${profile.scrap.toLocaleString()} in total.${newBest && G.score > 0 ? ' <b>New best score!</b>' : ''}`;
  UI.renderRunLoot(G.runLoot);
  endSuper();
  UI.renderStats();
  const sub = $('subnote');
  if (board.status === 'ready' && G.score > 0) {
    sub.textContent = 'Saving to the shared scores…';
    const kind = G.daily ? 'daily' : 'all';
    const jobs = [submit('all', G.score, G.wave, L.arena.id)];
    if (kind === 'daily') jobs.push(submit('daily', G.score, G.wave, L.arena.id));
    Promise.all(jobs).then(res => {
      sub.textContent = res.includes('saved') ? 'Saved to the shared scores.'
        : res.every(r => r === 'kept') ? 'Your shared best still stands.'
        : 'Couldn’t save to the shared scores from this view.';
    });
  } else sub.textContent = '';
  setTimeout(() => { if (G.state === 'over') UI.showCard('over'); }, 900);
}

function toMenu() {
  G.state = 'menu'; G.boss = null;
  clearEnemies(); clearAbilities(); endSuper(); clearDrops(); clearOverlay(); useArena(selArena); spawnDemo();
  refreshMenu();
  UI.showCard('start');
}

// ---------- menu ----------
function refreshMenu() {
  UI.renderStats();
  UI.renderArenas(selArena, pickArena);
  UI.renderShop(buy, equip);
  UI.renderLoadout(pickSuper, c => { equipCore(c); sfx.swap(); refreshMenu(); }, id => { if (dismantle(id)) { sfx.pick(); refreshMenu(); } });
  const d = dailyInfo();
  const mine = profile.daily.day === d.day ? ' Your best today: ' + profile.daily.best.toLocaleString() + '.' : '';
  $('dailynote').textContent = `Today's challenge: ${ARENAS[d.arena].name}, ${d.mod.name}. ${d.mod.desc} Everyone gets the same waves and upgrades.${mine}`;
}
function pickArena(i) {
  if (!owns(ARENAS[i].id)) { openTab('shop'); return; }
  selArena = i; profile.arena = ARENAS[i].id; save();
  clearEnemies(); useArena(i); spawnDemo();
  UI.renderArenas(selArena, pickArena);
}
function buy(id, price) {
  if (owns(id) || profile.scrap < price) return;
  profile.scrap -= price; profile.owned.push(id);
  if (['sand', 'chrome', 'hot'].includes(id)) { profile.skin = id; setSkin(); applyLook(); }
  save(); initAudio(); sfx.upgrade(); refreshMenu();
}
function equip(id) { profile.skin = id; save(); setSkin(); applyLook(); refreshMenu(); }
function pickSuper(id) {
  const s = SUPERS.find(x => x.id === id); if (!s) return;
  profile.super = s.id; profile.attune = s.element; save(); initAudio(); sfx.ready(); applyLook(); refreshMenu();
}

let boardKind = 'all';
function openTab(name) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  for (const t of ['play', 'gear', 'shop', 'board', 'opts']) $('tab-' + t).hidden = t !== name;
  if (name === 'board') loadBoard();
  if (name === 'gear') refreshMenu();
}
async function loadBoard() {
  const kind = boardKind;
  document.querySelectorAll('#seg button').forEach(b => b.classList.toggle('on', b.dataset.b === kind));
  if (board.status === 'loading') { UI.renderBoard([], 'Connecting to the shared scores…'); return; }
  if (board.status === 'off') { UI.renderBoard([], 'Shared scores aren’t available in this view. Your best here is ' + profile.best.toLocaleString() + '.'); return; }
  UI.renderBoard([], 'Loading scores…');
  const rows = await topScores(kind);
  if (kind !== boardKind) return;
  if (!rows) { UI.renderBoard([], 'The shared scores didn’t load. Try again in a moment.'); return; }
  UI.renderBoard(rows, rows.length
    ? 'Everyone who can open this page sees these scores and the name of whoever set them.'
    : kind === 'daily' ? 'No one has played today’s challenge yet.' : 'No scores yet. Set the first one.', board.myId);
}

$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) openTab(b.dataset.tab); });
$('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { boardKind = b.dataset.b; loadBoard(); } });
$('go').addEventListener('click', () => startRun(false));
$('daily').addEventListener('click', () => startRun(true));
$('again').addEventListener('click', () => startRun(!!G.daily));
$('tomenu').addEventListener('click', toMenu);
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', endRun);
UI.initSettings(k => {
  save();
  if (k === 'vol' || k === 'music') { initAudio(); applyVolume(); if (k === 'vol') sfx.hit(); }
  if (k === 'glow') resize();
});

// ---------- input ----------
function lock() {
  if (touchOn) return;
  fallback = false;
  try {
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => { fallback = true; });
  } catch (e) { fallback = true; }
  setTimeout(() => { if (G.state === 'play' && !locked) fallback = true; }, 600);
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) fallback = false;
  else if ((G.state === 'play' || G.state === 'dead') && !fallback) pause();
});
document.addEventListener('pointerlockerror', () => { fallback = true; });
document.addEventListener('mousemove', e => {
  if (!live() || !(locked || fallback)) return;
  const s = 0.0022 * profile.settings.sens * camera.fov / profile.settings.fov * G.aimSlow;
  looked();
  P.yaw -= e.movementX * s;
  P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - e.movementY * s));
});
canvas.addEventListener('mousedown', e => {
  if (!live()) return;
  if (e.button === 0) { firing = true; if (fallback && !locked) lock(); }
  if (e.button === 2) G.aim = true;
  if (e.button === 1) { e.preventDefault(); melee(); }
});
document.addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) G.aim = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (live()) cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
document.addEventListener('keydown', e => {
  if (G.duelMenu) return;
  G.keys[e.code] = true;
  if (live()) {
    // dash: Alt, or tap Shift twice
    if ((e.code === 'AltLeft' || e.code === 'AltRight') && !e.repeat) { e.preventDefault(); G.dashReq = true; }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
      const now = performance.now();
      if (now - lastShift < 260) { G.dashReq = true; lastShift = 0; } else lastShift = now;
    }
    if (e.code === 'KeyR') startReload();
    const n = /^Digit([1-5])$/.exec(e.code);
    if (n) swapTo(+n[1] - 1);
    const ab = ABILITIES.findIndex(a => a.code === e.code);
    if (ab >= 0 && !e.repeat) useAbility(ab);
    if (e.code === 'KeyV' && !e.repeat) castSuper();
    if (e.code === 'KeyX' && !e.repeat) melee();
    if (e.code === 'KeyP' || (e.code === 'Escape' && !locked)) pause();
    if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code.startsWith('Alt')) e.preventDefault();
  } else if (G.state === 'upgrade' && /^Digit[123]$/.test(e.code)) {
    chooseUpgrade(+e.code.slice(5) - 1);
  }
});
document.addEventListener('keyup', e => { G.keys[e.code] = false; });
addEventListener('blur', () => { for (const k in G.keys) G.keys[k] = false; firing = false; G.aim = false; if (G.state === 'play' || G.state === 'dead') pause(); });
touchOn = initTouch({
  reload: startReload, swap: () => cycle(1), pause, aim: () => { G.aim = !G.aim; },
  ab0: () => useAbility(0), ab1: () => useAbility(1), ab2: () => useAbility(2), ab3: () => useAbility(3),
  melee, super: castSuper,
});
// the menu and the third-person view show your Wayfarer in your colors
function applyLook() {
  const sk = SKINS.find(k => k.id === profile.skin) || SKINS[0];
  setLook(profile.attune, sk.color);
  armGlow.color.setHex(ELEMENTS[profile.attune] ? ELEMENTS[profile.attune].color : 0x6fd3ff);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  resizeGlow(innerWidth, innerHeight); resizeOverlay(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- camera & loop ----------
const camQ = new THREE.Quaternion(), lookQ = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
const fpPos = new THREE.Vector3(), tpPos = new THREE.Vector3(), head = new THREE.Vector3(), lookM = new THREE.Matrix4(), chest = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
const ease = x => x * x * (3 - 2 * x);
// march from your head toward where the camera wants to be, stopping short of walls
function clearTo(from, to) {
  const n = 14;
  let ok = 1;
  for (let k = 1; k <= n; k++) {
    const t = k / n, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
    if (heightAt(x, z) > y - 0.25 || groundUnder(x, z, y, 0.3) > y - 0.25) break;
    ok = t;
  }
  to.lerpVectors(from, to, Math.max(0.15, ok - 0.06));
  return ok;
}
function setFov(target, dt) {
  if (Math.abs(camera.fov - target) > 0.05) { camera.fov += (target - camera.fov) * Math.min(1, dt * 10 + 0.01); camera.updateProjectionMatrix(); }
}
// the end of a duel: circle whoever fell, starting from the side of the one who got them
function finaleCamera(dt, f) {
  updateAvatar(dt, 'third');
  if (!f.t) f.from = Math.atan2(f.by.pos.x - f.who.pos.x, f.by.pos.z - f.who.pos.z) + f.a * 0.5;
  f.t += dt;
  chest.set(f.who.pos.x, f.who.pos.y + 0.8, f.who.pos.z);
  head.set(f.who.pos.x, f.who.pos.y + 1.5, f.who.pos.z);
  const base = f.from + (reduceMotion ? 0 : f.a * f.t * 0.35);
  // if a wall is in the way, look from another side, and stay there
  for (const o of f.side === undefined ? [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI] : [f.side]) {
    tpPos.set(head.x + Math.sin(base + o) * 4.2, head.y + 1, head.z + Math.cos(base + o) * 4.2);
    if (clearTo(head, tpPos) > 0.85) { f.side = o; break; }
  }
  if (f.side === undefined) f.side = 0;
  camera.position.copy(tpPos);
  lookM.lookAt(tpPos, chest, UPV); camera.quaternion.setFromRotationMatrix(lookM);
  setFov(60, 1);
}
function updateCamera(dt) {
  if (G.state === 'menu') {
    // frame your Wayfarer on the right, the Choir behind
    updateAvatar(dt, 'menu');
    const sx = L.start.x, sz = L.start.z, gy = groundUnder(sx, sz, 0.4), a = Math.sin(G.time * 0.15) * 0.25;
    camera.position.set(sx - 1.3 + Math.sin(a) * 0.6, gy + 1.45, sz + 5.6);
    camera.rotation.set(-0.03, 0.13 + a * 0.12, 0, 'YXZ');
    setFov(55, 1);
    return;
  }
  if (G.duel && G.duel.finale) { finaleCamera(dt, G.duel.finale); return; }
  if (G.state === 'over' || G.state === 'dead') G.deathT = Math.min(1, G.deathT + dt * 1.6);
  // third person while a super is cast, and while a maul or lance is out
  const want = SU.active && (SU.castT > 0 || SU.active.id !== 'dome') && G.state !== 'over' ? 1 : 0;
  G.thirdT += (want - G.thirdT) * Math.min(1, dt * (want ? 7 : 5));
  if (G.thirdT < 0.003) G.thirdT = 0;
  const th = ease(G.thirdT);
  const bob = P.moving && P.onGround && P.slideT <= 0 ? Math.sin(P.bobT) * (0.045 + 0.03 * P.sprintT) : 0;
  fpPos.set(P.pos.x, eyeY() + bob - G.deathT * 1.15, P.pos.z);
  const sh = reduceMotion ? 0 : G.shake * 0.05;
  const pitch = P.pitch + G.kickP, yaw = P.yaw + G.kickY;
  eul.set(pitch + rand(-sh, sh), yaw + rand(-sh, sh), (P.crouch * 0.06 + G.deathT * 0.7) * (1 - th), 'YXZ');
  camQ.setFromEuler(eul);
  if (th > 0) {
    updateAvatar(dt, 'third', SU.castT > 0 ? 'cast' : SU.active ? SU.active.id : 'run');
    head.set(P.pos.x, P.pos.y + 1.65, P.pos.z);
    const cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // during the cast the camera swings around to face you
    const cast = SU.castT > 0 ? Math.sin((1 - SU.castT / 0.8) * Math.PI) : 0;
    // try the full swing first, then smaller ones if a wall is in the way
    if (!cast) G.castK = 1;
    for (const k of cast > 0 ? [G.castK, 1, -1, 0.6, -0.6, 0.3, 0] : [0]) {
      const orb = cast * 2.3 * k, dist = 3.3 + cast * 0.9;
      const bx = -fx * Math.cos(orb) + rx * Math.sin(orb), bz = -fz * Math.cos(orb) + rz * Math.sin(orb);
      tpPos.set(head.x + bx * dist + rx * 0.75 * (1 - cast), head.y - fy * dist * (1 - cast) + 0.3 + cast * 0.2, head.z + bz * dist + rz * 0.75 * (1 - cast));
      if (clearTo(head, tpPos) > 0.85 || k === 0) { G.castK = k; break; }
    }
    camera.position.lerpVectors(fpPos, tpPos, th);
    if (cast > 0) {
      chest.set(P.pos.x, P.pos.y + 1.3, P.pos.z);
      lookM.lookAt(camera.position, chest, UPV); lookQ.setFromRotationMatrix(lookM);
      camQ.slerp(lookQ, cast);
    }
  } else {
    updateAvatar(dt, 'hidden');
    camera.position.copy(fpPos);
  }
  camera.quaternion.copy(camQ);
  const zoom = 1 + (WEAPONS[W.cur].zoom - 1) * W.aimT;
  const target = profile.settings.fov / zoom + (reduceMotion || W.aimT > 0.5 ? 0 : G.fovKick * 10 + (P.slideT > 0 ? 6 : 0) + P.sprintT * 7);
  setFov(target, dt);
  G.fovKick = Math.max(0, G.fovKick - dt * 4);
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000); last = now;
  let dt = raw;
  if (G.duel) G.hitStop = 0; // a shared match can't slow down for one player
  if (G.hitStop > 0) { G.hitStop -= raw; dt = raw * 0.05; }
  if (G.duel && G.duel.finale && G.duel.finale.t < 0.9 && !reduceMotion) dt = raw * 0.35; // the match is over, so slow motion is fine
  const playing = G.state === 'play', dueling = !!G.duel;
  if (dueling) tickDuel();
  if (G.state !== 'paused' && G.state !== 'upgrade' && !G.halt) {
    G.time += dt;
    if (playing) {
      if (G.touch.lx || G.touch.ly) {
        const s = 0.005 * profile.settings.sens * camera.fov / profile.settings.fov * G.aimSlow;
        looked();
        P.yaw -= G.touch.lx * s;
        P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - G.touch.ly * s));
        G.touch.lx = G.touch.ly = 0;
      }
      G.firing = firing || G.touch.fire;
      updatePlayer(dt);
    }
    if (playing || dueling) { // in a duel your grenades and mauls fly on after you fall
      updateAbilities(dt);
      updateSuper(dt, playing && (firing || G.touch.fire));
    }
    if (playing && !dueling) { updateDrops(dt); updateWaves(dt); }
    if (dueling) updateDuel(dt);
    if (G.state === 'play') updateAssist(dt); else resetAssist();
    updateCamera(dt);
    camera.updateMatrixWorld();
    if (G.state === 'play') updateWeapons(dt, firing || G.touch.fire);
    if (dueling) sendDuel(dt);
    updateDrones(dt, playing);
    if (playing || G.state === 'over') updateBolts(dt);
    updateFx(dt);
    updateLevel(dt);
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 1; }
    G.shake = Math.max(0, G.shake - dt * 1.5);
  }
  if (!G.halt) updateGun(dt, playing || G.state === 'paused' || G.state === 'upgrade');
  if (playing || G.state === 'dead') UI.updateHud(raw);
  setIntensity(playing ? (G.boss ? 1 : Math.min(1, 0.15 + liveCount() / 8)) : 0.1);
  musicTick();
  render();
  drawOverlay(raw, playing || G.state === 'dead');
  requestAnimationFrame(frame);
}

function boot() {
  ensureVault();
  if (!SUPERS.some(s => s.id === profile.super)) profile.super = 'maul';
  profile.attune = SUPERS.find(s => s.id === profile.super).element;
  applyLook();
  useArena(selArena);
  spawnDemo();
  G.state = 'menu';
  refreshMenu();
  UI.showCard('start');
  $('loading').hidden = true;
  initDuel({
    toMenu, pickSuper,
    rebuild: i => { build(i); clearFx(); },
    release: () => { firing = false; },
    enter: () => { G.duelMenu = false; firing = false; UI.hideMenu(touchOn); lock(); },
    backdrop: () => { clearEnemies(); clearDrops(); clearOverlay(); useArena(selArena); spawnDemo(); refreshMenu(); },
  });
  window.claude?.hot?.snapshot?.(() => ({ best: profile.best, scrap: profile.scrap }));
  requestAnimationFrame(frame);
  initBoard().then(() => { if (!$('tab-board').hidden) loadBoard(); });
}
boot();
