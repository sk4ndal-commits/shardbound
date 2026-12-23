// Weapons: rivet gun, pistol, shotgun, sniper, rail. All always available; the equipped loot core
// for each one sets its element, rarity bonus and perks. Hitscan with bounces, piercing, weak spots and shields.
import { G, camera, rand, ELEMENTS } from './core.js';
import { L } from './level.js';
import { P } from './player.js';
import { drones, damageDrone, damageShield, hitBarrel, explode, nearest } from './enemies.js';
import { sfx } from './audio.js';
import { sparks, scorch, tracer, arc } from './fx.js';
import { profile } from './save.js';
import { equipped, RARITY } from './loot.js';

export const WEAPONS = [
  { id: 'rivet', name: 'Rivet gun', short: 'Rivet', dmg: 1, rate: 0.15, mag: 12, reload: 1.1, spread: 0.008, pellets: 1, cost: 1, auto: true, zoom: 1.3, color: 0xffe0a0, kick: 0.012, recoil: 1, sound: 'rivet' },
  { id: 'pistol', name: 'Pistol', short: 'Pistol', dmg: 1.5, rate: 0.18, mag: 10, reload: 0.9, spread: 0.005, pellets: 1, cost: 0, auto: false, zoom: 1.3, color: 0xffe0a0, kick: 0.02, recoil: 1.3, sound: 'pistol' },
  { id: 'shotgun', name: 'Shotgun', short: 'Shotgun', dmg: 0.6, rate: 0.8, mag: 6, reload: 1.5, spread: 0.075, ads: 0.05, pellets: 9, cost: 1, auto: true, knock: 7, zoom: 1.15, color: 0xffc070, kick: 0.035, recoil: 1.6, sound: 'scatter' },
  { id: 'sniper', name: 'Sniper', short: 'Sniper', dmg: 5, rate: 1.1, mag: 5, reload: 2, spread: 0.06, ads: 0, pellets: 1, cost: 1, auto: false, pierce: 1, zoom: 3.6, scope: true, color: 0xffffff, kick: 0.05, recoil: 2, sound: 'sniper' },
  { id: 'rail', name: 'Rail', short: 'Rail', dmg: 2, rate: 0.55, mag: 4, reload: 1.7, spread: 0, pellets: 1, cost: 2, charge: 0.9, pierce: 99, zoom: 1.5, color: 0x8fe3ff, kick: 0.015, recoil: 1, sound: 'rail' },
];
// recoil: v = upward view kick, h(n) = sideways kick for the nth shot of a burst, bloom = spread added per shot
const RECOIL = {
  rivet: { v: 0.011, h: n => Math.sin(n * 0.7) * 0.004 + 0.0015, bloom: 0.0055, maxBloom: 0.03 },
  pistol: { v: 0.022, h: () => rand(-0.004, 0.004), bloom: 0.01, maxBloom: 0.03 },
  shotgun: { v: 0.05, h: () => rand(-0.01, 0.01), bloom: 0, maxBloom: 0 },
  sniper: { v: 0.065, h: () => rand(-0.006, 0.006), bloom: 0, maxBloom: 0 },
  rail: { v: 0.02, h: () => 0, bloom: 0, maxBloom: 0 },
};
export const SKINS = [
  { id: 'rust', name: 'Ember', color: 0xb8502a, metal: 0.3, price: 0 },
  { id: 'sand', name: 'Bone', color: 0xe8dcc0, metal: 0.2, price: 150 },
  { id: 'chrome', name: 'Starsteel', color: 0xd0d6dc, metal: 0.95, price: 400 },
  { id: 'hot', name: 'Rose', color: 0xff5a8a, metal: 0.4, price: 700 },
];
export const W = {
  cur: 0, mags: WEAPONS.map(w => w.mag), reserve: 60, reloading: 0, reloadMax: 1, cool: 0,
  charge: 0, chargeTick: 0, swapT: 0, recoil: 0, flash: 0, aimT: 0, held: false, queued: false,
  items: [], shots: [0, 0, 0, 0, 0], hits: 0, frenzyT: 0, idle: 0, twin: 0, meleeT: 0,
  bloom: 0, rc: 0, rcT: 0, swayX: 0, swayY: 0, lastYaw: 0, lastPitch: 0, spreadNow: 0,
};
export const item = (i = W.cur) => W.items[i];
export const has = (perk, i = W.cur) => !!(W.items[i] && W.items[i].perks.includes(perk));
export const elemOf = (i = W.cur) => (W.items[i] ? W.items[i].element : 'spark');
export const magSize = i => Math.ceil(WEAPONS[i].mag * G.mods.mag * (has('bigmag', i) ? 1.4 : 1));
export const scoped = () => WEAPONS[W.cur].scope && W.aimT > 0.85;

// ---------- models: the gun, and your hands on it ----------
const root = new THREE.Group();
const BASE = new THREE.Vector3(0.2, -0.13, -0.66);
root.position.copy(BASE);
camera.add(root);
const dark = new THREE.MeshStandardMaterial({ color: 0x3a3330, metalness: 0.6, roughness: 0.45 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xb8502a, metalness: 0.3, roughness: 0.55 });
const sandM = new THREE.MeshStandardMaterial({ color: 0xe8c48a, roughness: 0.8 });
const coilMat = new THREE.MeshStandardMaterial({ color: 0x8fe3ff, emissive: 0x2a8fb0, emissiveIntensity: 0.3 });
const glass = new THREE.MeshStandardMaterial({ color: 0x8fe3ff, emissive: 0x1a4a60, metalness: 0.9, roughness: 0.1 });
const elemMat = new THREE.MeshStandardMaterial({ color: 0x6fd3ff, emissive: 0x6fd3ff, emissiveIntensity: 2 });
const sightM = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
const magM = new THREE.MeshStandardMaterial({ color: 0x8a8490, metalness: 0.6, roughness: 0.35, emissive: 0x1a1820 });
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const C = (r, l) => new THREE.CylinderGeometry(r, r, l, 12);
const T = () => new THREE.TorusGeometry(0.06, 0.015, 8, 18);
const R90 = Math.PI / 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// grip: right hand; fore: left hand; sight: [height of the sight line, how far back the eye sits]; mag: the part a reload swaps
function model(parts, spec, strip = [0.062, 0.02, -0.05, 0.26]) {
  const g = new THREE.Group();
  parts.push([B(0.012, 0.025, strip[3]), elemMat, strip[0], strip[1], strip[2]], [B(0.012, 0.025, strip[3]), elemMat, -strip[0], strip[1], strip[2]]);
  for (const [geo, m, x, y, z, rx = 0] of parts) { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.rotation.x = rx; g.add(p); }
  const [mg, mm, mx, my, mz] = spec.mag;
  const mag = new THREE.Mesh(mg, mm); mag.position.set(mx, my, mz); g.add(mag);
  g.userData = { ...spec, mag, magHome: mag.position.clone(), flash: spec.flash || 1 };
  g.visible = false; root.add(g); return g;
}
const post = (x, y, z, h = 0.035) => [B(0.012, h, 0.012), dark, x, y, z];
const models = [
  model([ // rivet gun
    [B(0.12, 0.14, 0.42), skinMat, 0, 0, 0], [C(0.035, 0.34), dark, 0, 0.02, -0.34, R90], [C(0.05, 0.06), dark, 0, 0.02, -0.5, R90],
    [B(0.03, 0.04, 0.3), dark, 0, 0.09, -0.02], [B(0.08, 0.18, 0.1), sandM, 0, -0.13, 0.12, -0.3],
    [B(0.1, 0.1, 0.16), sandM, 0, -0.01, 0.26], [B(0.07, 0.05, 0.16), dark, 0, -0.08, -0.3],
    post(0, 0.125, -0.15), [B(0.01, 0.003, 0.01), sightM, 0, 0.143, -0.15], post(-0.017, 0.125, 0.1), post(0.017, 0.125, 0.1),
  ], { muzzleZ: -0.56, grip: V(0, -0.15, 0.13), fore: V(0, -0.1, -0.3), sight: [0.14, 0.34], mag: [C(0.06, 0.09), magM, 0, -0.08, -0.08] }),
  model([ // pistol
    [B(0.07, 0.09, 0.28), skinMat, 0, 0.03, -0.08], [C(0.022, 0.1), dark, 0, 0.035, -0.26, R90], [B(0.075, 0.03, 0.26), dark, 0, 0.09, -0.08],
    [B(0.06, 0.17, 0.08), sandM, 0, -0.08, 0.02, -0.25],
    post(0, 0.115, -0.19, 0.025), [B(0.01, 0.003, 0.01), sightM, 0, 0.128, -0.19], post(-0.014, 0.115, 0.03, 0.025), post(0.014, 0.115, 0.03, 0.025),
  ], { muzzleZ: -0.32, flash: 0.8, grip: V(0, -0.09, 0.04), fore: V(-0.035, -0.13, 0.0), sight: [0.122, 0.36], mag: [B(0.045, 0.05, 0.06), magM, 0, -0.18, 0.06] }, [0.037, 0.03, -0.08, 0.2]),
  model([ // shotgun
    [B(0.17, 0.15, 0.48), skinMat, 0, 0, -0.02], [C(0.036, 0.46), dark, -0.042, 0.035, -0.4, R90], [C(0.036, 0.46), dark, 0.042, 0.035, -0.4, R90],
    [B(0.13, 0.07, 0.2), sandM, 0, -0.07, -0.32], [B(0.11, 0.13, 0.22), sandM, 0, -0.03, 0.3], [B(0.08, 0.18, 0.1), dark, 0, -0.14, 0.1, -0.3],
    [B(0.02, 0.012, 0.3), dark, 0, 0.081, -0.3], [new THREE.SphereGeometry(0.011, 8, 6), sightM, 0, 0.095, -0.6],
  ], { muzzleZ: -0.64, flash: 1.6, grip: V(0, -0.15, 0.11), fore: V(0, -0.11, -0.32), sight: [0.095, 0.4], mag: [B(0.08, 0.1, 0.12), magM, 0, -0.11, -0.08] }, [0.087, 0.02, -0.02, 0.3]),
  model([ // sniper
    [B(0.09, 0.11, 0.62), skinMat, 0, 0, -0.06], [C(0.022, 0.62), dark, 0, 0.02, -0.66, R90], [B(0.055, 0.055, 0.09), dark, 0, 0.02, -1.0],
    [C(0.038, 0.3), dark, 0, 0.12, -0.08, R90], [C(0.046, 0.03), glass, 0, 0.12, -0.24, R90], [C(0.042, 0.03), glass, 0, 0.12, 0.08, R90],
    [B(0.08, 0.15, 0.26), sandM, 0, -0.02, 0.34], [B(0.07, 0.17, 0.08), dark, 0, -0.13, 0.08, -0.3], [B(0.03, 0.03, 0.06), dark, 0, 0.07, -0.08],
  ], { muzzleZ: -1.05, flash: 1.3, grip: V(0, -0.14, 0.09), fore: V(0, -0.08, -0.42), sight: [0.12, 0.3], mag: [B(0.06, 0.12, 0.1), magM, 0, -0.1, -0.16] }, [0.047, 0, -0.1, 0.4]),
  model([ // rail
    [B(0.1, 0.12, 0.56), skinMat, 0, 0, -0.04], [C(0.026, 0.6), dark, 0, 0.01, -0.52, R90],
    [T(), coilMat, 0, 0.01, -0.32], [T(), coilMat, 0, 0.01, -0.46], [T(), coilMat, 0, 0.01, -0.6],
    [B(0.02, 0.05, 0.3), dark, 0, 0.1, -0.62], [B(0.02, 0.05, 0.3), dark, 0, -0.08, -0.62],
    [B(0.05, 0.06, 0.18), dark, 0, 0.1, -0.02], [B(0.08, 0.18, 0.1), sandM, 0, -0.13, 0.1, -0.3], [B(0.09, 0.1, 0.18), sandM, 0, -0.01, 0.3],
    [new THREE.TorusGeometry(0.02, 0.004, 6, 16), sightM, 0, 0.148, -0.08],
  ], { muzzleZ: -0.82, flash: 1.3, grip: V(0, -0.15, 0.11), fore: V(0, -0.09, -0.36), sight: [0.148, 0.34], mag: [B(0.05, 0.1, 0.12), coilMat, 0, -0.1, -0.14] }, [0.052, 0.02, 0.05, 0.25]),
];

// your forearms: armored sleeve, glove, and a glowing strip in your attunement color
const armM = new THREE.MeshStandardMaterial({ color: 0x8a909c, metalness: 0.45, roughness: 0.45, emissive: 0x1a1c22 });
const gloveM = new THREE.MeshStandardMaterial({ color: 0x6a5240, roughness: 0.8, emissive: 0x1a120c });
const trimM = new THREE.MeshStandardMaterial({ color: 0xc9a45a, metalness: 0.8, roughness: 0.35 });
export const armGlow = new THREE.MeshBasicMaterial({ color: 0x6fd3ff });
const fistGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
function makeArm(left) {
  const g = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 1, 10), armM); g.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 10), trimM); g.add(cuff);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.01), armGlow); g.add(strip);
  const hand = new THREE.Group(); g.add(hand);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.1), gloveM); hand.add(palm);
  const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.06), gloveM); fingers.position.set(0, -0.03, -0.06); hand.add(fingers);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.06), gloveM); thumb.position.set(left ? 0.045 : -0.045, 0.02, -0.04); hand.add(thumb);
  const knuck = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.02, 0.03), trimM); knuck.position.set(0, 0.04, -0.04); hand.add(knuck);
  camera.add(g);
  return { g, sleeve, cuff, strip, hand, fingers };
}
const arms = [makeArm(false), makeArm(true)];
arms[1].hand.add(fistGlow);
const ELBOW = [V(0.42, -0.62, -0.1), V(-0.1, -0.66, -0.2)];
const UP = V(0, 1, 0), tmpD = V(0, 0, 0), tmpM = V(0, 0, 0), qa = new THREE.Quaternion(), qh = new THREE.Quaternion(), eu = new THREE.Euler();
function placeArm(a, hand, elbow, handRot) {
  tmpD.copy(elbow).sub(hand);
  const len = tmpD.length(); tmpD.normalize();
  qa.setFromUnitVectors(UP, tmpD);
  const sl = Math.max(0.05, len - 0.07);
  tmpM.copy(hand).addScaledVector(tmpD, 0.07 + sl / 2);
  a.sleeve.position.copy(tmpM); a.sleeve.quaternion.copy(qa); a.sleeve.scale.set(1, sl, 1);
  a.cuff.position.copy(hand).addScaledVector(tmpD, 0.08); a.cuff.quaternion.copy(qa);
  a.strip.position.copy(hand).addScaledVector(tmpD, 0.22); a.strip.quaternion.copy(qa);
  a.strip.translateZ(-0.056);
  a.hand.position.copy(hand);
  a.hand.quaternion.setFromEuler(eu.set(handRot[0], handRot[1], handRot[2]));
}
const flashTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const muzzle = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
muzzle.visible = false; root.add(muzzle);
const gunLight = new THREE.PointLight(0xffc070, 0, 9); root.add(gunLight);

export function setSkin() {
  const s = SKINS.find(k => k.id === profile.skin) || SKINS[0];
  skinMat.color.setHex(s.color); skinMat.metalness = s.metal; skinMat.roughness = s.metal > 0.8 ? 0.2 : 0.55;
}
setSkin();

// ---------- state ----------
export function resetWeapons() {
  Object.assign(W, { cur: 0, reserve: 60, reloading: 0, cool: 0, charge: 0, swapT: 0, recoil: 0, flash: 0, aimT: 0, held: false, queued: false, frenzyT: 0, idle: 0, twin: 0, hits: 0, meleeT: 0, bloom: 0, rc: 0 });
  G.kickP = G.kickY = 0;
  // duels are fought with plain weapons so nobody's loot decides it; the element (looks only) stays
  W.items = WEAPONS.map((w, i) => { const it = equipped(i); return G.duel && it ? { ...it, rarity: 0, perks: [], name: w.name } : it; });
  if (G.duel) W.reserve = 120;
  W.shots = [0, 0, 0, 0, 0];
  W.mags = WEAPONS.map((w, i) => magSize(i));
  showModel();
}
function showModel() {
  models.forEach((m, i) => { m.visible = i === W.cur; });
  const c = ELEMENTS[elemOf()].color; elemMat.color.setHex(c); elemMat.emissive.setHex(c);
  G.moveMul = has('light') ? 1.1 : 1;
}
export function swapTo(i) {
  if (G.duel && G.duel.lock >= 0 && i !== G.duel.lock) return; // the rules decide the weapon
  if (i === W.cur || i < 0 || i >= WEAPONS.length) return;
  W.cur = i; W.reloading = 0; W.charge = 0; W.swapT = 1; W.queued = false; W.cool = 0; sfx.swap(); showModel();
}
export function cycle(dir) { swapTo((W.cur + dir + WEAPONS.length) % WEAPONS.length); }
export function addAmmo(n) { W.reserve += n; }
export function startReload() {
  const i = W.cur, w = WEAPONS[i];
  if (W.reloading > 0 || W.mags[i] >= magSize(i) || W.reserve < w.cost) return;
  W.reloading = W.reloadMax = w.reload * G.mods.reload; W.charge = 0; sfx.reload();
}
function finishReload() {
  const i = W.cur, w = WEAPONS[i];
  const can = w.cost ? Math.floor(W.reserve / w.cost) : Infinity;
  const take = Math.min(magSize(i) - W.mags[i], can);
  W.mags[i] += take; W.reserve -= take * w.cost; W.reloading = 0;
}

export function updateWeapons(dt, held) {
  W.cool -= dt;
  W.frenzyT = Math.max(0, W.frenzyT - dt);
  W.meleeT = Math.max(0, W.meleeT - dt * 3.5);
  if (G.superBlocks || W.meleeT > 0.3) { W.held = held; return; }
  // Endless: the rivet magazine refills itself after a second without firing
  W.idle = held ? 0 : W.idle + dt;
  if (has('endless') && W.idle > 1 && W.mags[W.cur] < magSize(W.cur) && W.reloading <= 0) { W.mags[W.cur] = magSize(W.cur); W.idle = -9; sfx.ready(); }
  if (W.twin > 0) { W.twin -= dt; if (W.twin <= 0 && W.mags[W.cur] > 0) fire(1, true); }
  if (W.reloading > 0) { W.reloading -= dt; if (W.reloading <= 0) finishReload(); }
  const i = W.cur, w = WEAPONS[i];
  const aimWanted = G.aim && W.reloading <= 0 && W.swapT < 0.2 && !P.mantle;
  W.aimT += ((aimWanted ? 1 : 0) - W.aimT) * Math.min(1, dt * 12);
  const ready = W.reloading <= 0 && W.cool <= 0 && W.swapT < 0.1 && P.sprintT < 0.5 && !P.mantle;
  const pressed = held && !W.held;
  W.held = held;
  if (w.charge) {
    if (held && ready && W.mags[i] > 0) {
      W.charge = Math.min(1, W.charge + dt / (w.charge * G.mods.charge));
      W.chargeTick -= dt;
      if (W.chargeTick <= 0) { sfx.charge(W.charge); W.chargeTick = 0.07; }
    } else if (!held && W.charge > 0) {
      if (W.charge > 0.12) fire(W.charge);
      W.charge = 0;
    } else if (pressed && ready && W.mags[i] <= 0) { W.cool = 0.3; sfx.empty(); startReload(); }
    return;
  }
  if (!w.auto) { // one shot per click, but a click just before the gun is ready still counts
    if (pressed) W.queued = true;
    if (!held && W.cool < -0.25) W.queued = false;
    if (!(W.queued && ready)) return;
    W.queued = false;
  } else if (!(held && ready)) return;
  if (W.mags[i] <= 0) { W.cool = 0.3; sfx.empty(); startReload(); }
  else fire(1);
}

// how far shots can stray from the crosshair right now (radians)
export function curSpread() {
  const w = WEAPONS[W.cur], moving = Math.hypot(P.vel.x, P.vel.z) > 1;
  const base = (w.spread + ((w.ads ?? w.spread * 0.3) - w.spread) * W.aimT) * (has('steady') ? 0.6 : 1);
  if (w.pellets > 1 || w.charge) return base;
  return base + ((moving ? 0.012 : 0) + (P.onGround ? 0 : 0.025) + W.bloom * (has('steady') ? 0.6 : 1)) * (1 - 0.6 * W.aimT);
}
const ray = new THREE.Raycaster(), ray2 = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function fire(k, second = false) {
  const i = W.cur, w = WEAPONS[i], it = item(i), el = elemOf(i);
  W.mags[i]--; W.cool = w.rate * G.mods.rate; W.flash = 1;
  if (has('twinfang') && !second) W.twin = 0.07;
  const fifth = has('fifth') && ++W.shots[i] % 5 === 0;
  W.recoil = w.recoil * (w.charge ? 1 + k : 1) * (1 - 0.5 * W.aimT);
  const rc = RECOIL[w.id], steady = (1 - 0.4 * W.aimT) * (has('steady') ? 0.7 : 1);
  const v = (rc.v + (w.charge ? 0.04 * k : 0)) * steady, h = rc.h(W.rc++) * steady;
  W.rcT = 0.32;
  P.pitch = Math.min(1.5, P.pitch + v * 0.3); G.kickP += v * 0.7; // 30% stays, the rest settles back
  P.yaw -= h * 0.3; G.kickY -= h * 0.7;
  if (w.sound === 'rail') sfx.rail(k); else sfx[w.sound]();
  if (w.id === 'sniper' || w.id === 'rail') G.shake = Math.max(G.shake, 0.12 + 0.12 * k);
  if (w.id === 'shotgun') G.shake = Math.max(G.shake, 0.12);
  const spread = curSpread();
  W.bloom = Math.min(rc.maxBloom, W.bloom + rc.bloom);
  const from = scoped() ? null : muzzleWorld();
  const dmg = (w.charge ? 2 + 6 * k : w.dmg) * G.mods.dmg * (w.id === 'sniper' ? G.mods.sniperDmg : 1)
    * (it ? RARITY[it.rarity].mult : 1) * (W.frenzyT > 0 ? 1.25 : 1) * (fifth ? 3 : 1);
  const ec = ELEMENTS[el].color, color = new THREE.Color(w.color).lerp(new THREE.Color(ec), 0.65).getHex();
  const hitSet = new Set();
  if (G.duel) { G.shotEnds = []; G.duel.shotHit = false; }
  for (let p = 0; p < w.pellets; p++) {
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * spread;
    ndc.set(Math.cos(a) * r, Math.sin(a) * r);
    ray.setFromCamera(ndc, camera);
    const origin = ray.ray.origin.clone();
    trace(origin, ray.ray.direction.clone(), {
      dmg, pierce: (w.pierce || 0) + G.mods.pierce, bounce: G.mods.bounce + (has('carom') ? 1 : 0), knock: w.knock || 0,
      hitSet: w.pellets > 1 ? new Set() : hitSet, color, el, slot: i, overload: has('overload') && k > 0.97,
      width: (w.charge ? 0.06 + 0.1 * k : w.id === 'sniper' ? 0.05 : w.id === 'shotgun' ? 0.02 : 0.03) * (fifth ? 1.8 : 1),
    }, 0, from || origin.clone().add(new THREE.Vector3(0, -0.15, 0)));
  }
  if (G.duel) { G.send('shot', { w: i, k, c: color, e: G.shotEnds }); G.shotEnds = null; G.duel.st.shots++; if (G.duel.shotHit) G.duel.st.hits++; }
  if (W.mags[i] === 0) startReload();
}
function muzzleWorld() {
  const m = models[W.cur];
  root.updateMatrixWorld();
  return root.localToWorld(new THREE.Vector3(0, 0.02, m.userData.muzzleZ));
}

function trace(origin, dir, o, depth, visFrom) {
  ray2.set(origin, dir); ray2.far = 150;
  const targets = L.solids.concat(drones.filter(d => !d.dead && !d.demo).map(d => d.g), G.foeWalls());
  const hits = ray2.intersectObjects(targets, true);
  let end = null, pierce = o.pierce;
  for (const h of hits) {
    const obj = h.object, d = obj.userData.drone;
    if (d) {
      if (d.dead) continue;
      if (obj.userData.shield) {
        if (!d.shield) continue; // already broken this shot
        damageShield(d, o.dmg * (has('breaker', o.slot) ? 2 : 1), h.point, o.el);
        G.hitT = 0.6; G.crit = false;
        sparks(h.point, 6, [ELEMENTS[d.shieldEl || o.el].color, 0xffffff], 4, 0.3);
        sfx.shield();
        if (pierce > 0) { pierce--; continue; }
        end = h.point; break;
      }
      if (o.hitSet.has(d)) continue;
      o.hitSet.add(d);
      const weak = !!obj.userData.weak;
      G.hitT = 1; G.crit = weak;
      if (weak) sfx.crit(); else sfx.hit();
      sparks(h.point, weak ? 10 : 6, weak ? [0xff2d55, 0xffffff] : [0xffe0a0, 0xff8a2a], 5, 0.4);
      if (has('dragonmouth', o.slot)) { d.burn = Math.max(d.burn, 3); d.burnDps = 0.8 * G.mods.dmg; }
      const killed = damageDrone(d, o.dmg * (weak ? 2 * G.mods.crit : 1), { weak, src: WEAPONS[o.slot].id, el: o.el, point: h.point, superMul: has('feedback', o.slot) ? 1.5 : 1, knock: o.knock ? dir.clone().multiplyScalar(o.knock) : null });
      onHit(d, h.point, o, weak, killed);
      if (G.mods.explosive) explode(h.point, 1.4 + 0.8 * G.mods.explosive, 0, { hurtsPlayer: false, droneDmg: 0.6 * G.mods.dmg * G.mods.explosive, quiet: true });
      if (pierce > 0) { pierce--; continue; }
      end = h.point; break;
    }
    if (obj.userData.foeWall) { G.hitFoeWall(obj.userData.foeWall, o, h.point); end = h.point; break; }
    if (obj.userData.barrel) { hitBarrel(obj.userData.barrel); end = h.point; break; }
    end = h.point;
    const n = h.face ? h.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    if (!obj.isInstancedMesh) n.transformDirection(obj.matrixWorld);
    scorch(h.point, n, o.width > 0.045 ? 0.8 : 0.35);
    sparks(h.point, 5, [o.color, 0xffe0a0], 4, 0.35);
    if (G.mods.explosive) explode(h.point, 1.4 + 0.8 * G.mods.explosive, 0, { hurtsPlayer: false, droneDmg: 0.6 * G.mods.dmg * G.mods.explosive, quiet: true });
    if (o.bounce > 0 && depth < 5) {
      tracer(visFrom || origin, end, o.color, o.width);
      const nd = dir.clone().sub(n.clone().multiplyScalar(2 * dir.dot(n)));
      trace(end.clone().addScaledVector(n, 0.03), nd, { ...o, bounce: o.bounce - 1, pierce, dmg: o.dmg * 0.85 }, depth + 1, null);
      return;
    }
    break;
  }
  if (!end) end = origin.clone().addScaledVector(dir, 150);
  tracer(visFrom || origin, end, o.color, o.width);
  if (G.shotEnds) G.shotEnds.push([+end.x.toFixed(2), +end.y.toFixed(2), +end.z.toFixed(2)]);
}

// Perks that react to a hit or a kill.
function onHit(d, at, o, weak, killed) {
  const s = o.slot, c = ELEMENTS[o.el].color;
  if (has('secondsight', s) && weak) W.mags[s] = Math.min(magSize(s), W.mags[s] + 1);
  if (has('arcing', s) && ++W.hits % 5 === 0) {
    const n = nearest(at, 1, 8, new Set([d]))[0];
    if (n) { arc(at, n.c, c); damageDrone(n, o.dmg * 0.6, { el: o.el, point: n.c }); }
  }
  if (o.overload) {
    const skip = new Set([d]);
    let from = at;
    for (const n of nearest(at, 4, 12, skip)) { arc(from, n.c, ELEMENTS.spark.color); damageDrone(n, o.dmg * 0.5, { el: 'spark', point: n.c }); from = n.c; }
  }
  if (!killed) return;
  if (has('hotswap', s)) W.mags[s] = Math.min(magSize(s), W.mags[s] + Math.ceil(magSize(s) * 0.3));
  if (has('frenzy', s)) W.frenzyT = 4;
  if (weak && has('siphon', s)) P.hp = Math.min(G.mods.maxHp, P.hp + 10);
  if (weak && has('burst', s)) explode(at.clone(), 3, 0, { hurtsPlayer: false, droneDmg: 3 * G.mods.dmg, color: c, size: 1.4, quiet: true, el: o.el });
}

const pos = new THREE.Vector3(), adsV = new THREE.Vector3(), hR = new THREE.Vector3(), hL = new THREE.Vector3(), magV = new THREE.Vector3();
const inv = new THREE.Matrix4(), fc = new THREE.Vector3();
const smooth = x => x * x * (3 - 2 * x), seg = (u, a, b) => smooth(Math.max(0, Math.min(1, (u - a) / (b - a))));
const lerpV = (out, a, b, t) => out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
const POCKET = V(-0.25, -0.75, -0.25), PUNCH = V(-0.02, -0.07, -0.62), CAST = V(-0.12, -0.05, -0.5), THROW0 = V(-0.3, -0.25, -0.1), THROW1 = V(-0.06, -0.05, -0.75);
export function updateGun(dt, visible) {
  const hidden = !visible || scoped() || G.superBlocks || G.thirdT > 0.5;
  root.visible = !hidden;
  for (const a of arms) a.g.visible = !hidden;
  if (!G.kickP) G.kickP = 0; if (!G.kickY) G.kickY = 0;
  const kd = Math.exp(-dt * 9);
  G.kickP *= kd; G.kickY *= kd;
  W.rcT -= dt; if (W.rcT <= 0) W.rc = 0;
  W.bloom = Math.max(0, W.bloom - dt * (W.rcT > 0 ? 0.008 : 0.09));
  W.spreadNow = curSpread();
  if (hidden) { gunLight.intensity = 0; W.lastYaw = P.yaw; W.lastPitch = P.pitch; return; }
  W.recoil = Math.max(0, W.recoil - dt * 7);
  W.flash = Math.max(0, W.flash - dt * 18);
  W.swapT = Math.max(0, W.swapT - dt * 4);
  const m = models[W.cur].userData;
  // sway: the gun lags behind your view a little
  let dy = P.yaw - W.lastYaw, dp = P.pitch - W.lastPitch;
  W.lastYaw = P.yaw; W.lastPitch = P.pitch;
  dy = Math.max(-0.1, Math.min(0.1, dy)); dp = Math.max(-0.1, Math.min(0.1, dp));
  const sk = Math.min(1, dt * 9);
  W.swayX += (dy * 2.2 - W.swayX) * sk; W.swayY += (dp * 2.2 - W.swayY) * sk;
  const sway = 1 - 0.85 * W.aimT, spr = P.sprintT * (1 - W.aimT);
  const u = W.reloading > 0 ? 1 - W.reloading / W.reloadMax : 0, rl = W.reloading > 0 ? Math.sin(Math.min(1, u * 1.15) * Math.PI) : 0;
  const b = P.bobT * 0.5, jit = W.charge > 0 ? rand(-1, 1) * 0.004 * W.charge : 0;
  const mantle = P.mantle ? Math.sin(Math.min(1, P.mantle.t / 0.35) * Math.PI) : 0;
  adsV.set(0, -m.sight[0], -m.sight[1]);
  pos.lerpVectors(BASE, adsV, W.aimT);
  root.position.set(
    pos.x + Math.cos(b) * 0.012 * sway * (1 + spr) + jit - W.swayX * 0.05 * sway - spr * 0.06 - rl * 0.07,
    pos.y + Math.abs(Math.sin(b)) * 0.012 * sway * (1 + spr * 1.5) + rl * 0.03 - W.swapT * 0.35 - P.crouch * 0.02 + W.swayY * 0.04 * sway - spr * 0.08 - mantle * 0.25,
    pos.z + W.recoil * 0.07 * (1 - 0.5 * W.aimT) + W.charge * 0.03 + spr * 0.05);
  const ml = Math.sin(Math.min(1, W.meleeT) * Math.PI);
  root.position.x += ml * 0.06; root.position.y -= ml * 0.06;
  root.rotation.set(
    W.recoil * 0.12 * (1 - 0.6 * W.aimT) + rl * 0.35 - spr * 0.55 + W.swayY * 0.3 * sway - mantle * 0.5,
    W.swayX * 0.6 * sway + spr * 0.7 - ml * 0.15,
    -rl * 0.95 + P.crouch * 0.15 * sway + spr * 0.25 + W.swayX * 0.4 * sway);
  root.updateMatrix();
  // the hands: the right holds the grip; the left the foregrip, unless it is busy
  hR.copy(m.grip).applyMatrix4(root.matrix);
  hL.copy(m.fore).applyMatrix4(root.matrix);
  const mag = m.mag;
  mag.position.copy(m.magHome); mag.visible = true;
  let lRot = [0.15, 0, W.cur === 1 ? 0.3 : -0.2];
  if (W.reloading > 0) {
    magV.copy(m.magHome).applyMatrix4(root.matrix); // the socket, in view space
    const toMag = seg(u, 0, 0.16), drop = seg(u, 0.16, 0.32), out = seg(u, 0.3, 0.48), back = seg(u, 0.48, 0.68), seat = seg(u, 0.68, 0.78), home = seg(u, 0.8, 1);
    if (u < 0.32) {
      lerpV(hL, hL, magV, toMag); hL.y -= 0.04;
      mag.position.y = m.magHome.y - drop * 0.35; mag.rotation.z = drop * 0.8; mag.visible = drop < 0.95;
    } else if (u < 0.68) {
      const below = tmpM.copy(magV); below.y -= 0.12;
      if (u < 0.48) lerpV(hL, magV, POCKET, out); else lerpV(hL, POCKET, below, back);
      mag.visible = u > 0.48;
      // the fresh magazine rides in the left hand
      inv.copy(root.matrix).invert();
      mag.position.copy(hL).add(tmpD.set(0, 0.04, 0)).applyMatrix4(inv); mag.rotation.z = 0;
    } else {
      const below = tmpM.copy(magV); below.y -= 0.12 * (1 - seat);
      if (u < 0.8) { hL.copy(below); hL.y -= 0.04; mag.position.y = m.magHome.y - 0.12 * (1 - seat); }
      else { fc.copy(hL); lerpV(hL, tmpD.copy(magV).setY(magV.y - 0.04), fc, home); }
      mag.rotation.z = 0;
    }
    lRot = [0.6, 0, -0.3];
  } else mag.rotation.z = 0;
  // the left fist: a melee punch, or an ability's gesture
  if (W.meleeT > 0) {
    const t = 1 - W.meleeT, ph = t < 0.35 ? seg(t, 0, 0.35) : 1 - seg(t, 0.55, 1);
    lerpV(hL, hL, PUNCH, ph); lRot = [-0.2 * ph, 0.3 * ph, 0];
  }
  const ge = G.gesture;
  if (ge) {
    ge.t += dt;
    const d = ge.kind === 'mantle' ? 0.35 : 0.5, t = Math.min(1, ge.t / d);
    if (ge.kind === 'throw') {
      if (t < 0.45) lerpV(hL, hL, THROW0, seg(t, 0, 0.45));
      else if (t < 0.8) lerpV(hL, THROW0, THROW1, seg(t, 0.45, 0.75));
      else { fc.copy(hL); lerpV(hL, THROW1, fc, seg(t, 0.8, 1)); }
      lRot = [-0.6, 0, 0];
    } else if (ge.kind === 'cast' || ge.kind === 'slam') {
      const ph = Math.sin(t * Math.PI), tgt = ge.kind === 'slam' ? tmpM.set(-0.1, -0.35, -0.55) : CAST;
      lerpV(hL, hL, tgt, ph); lRot = ge.kind === 'slam' ? [0.9 * ph, 0, 0] : [-1.2 * ph, 0, 0];
    } else if (ge.kind === 'mantle') {
      lerpV(hL, hL, tmpM.set(-0.18, -0.2, -0.55), Math.sin(t * Math.PI)); lRot = [-1.0, 0, 0];
    }
    if (ge.t >= d) G.gesture = null;
  }
  fistGlow.material.opacity = W.meleeT > 0 ? Math.sin((1 - W.meleeT) * Math.PI) * 0.8 : 0;
  fistGlow.material.color.copy(armGlow.color);
  placeArm(arms[0], hR, ELBOW[0], [-0.3 + root.rotation.x, root.rotation.y, root.rotation.z + 0.2]);
  placeArm(arms[1], hL, ELBOW[1], [lRot[0] + root.rotation.x * 0.5, lRot[1], lRot[2]]);
  muzzle.position.set(0, 0.02, m.muzzleZ - 0.02);
  muzzle.visible = W.flash > 0.3;
  muzzle.rotation.z = Math.random() * 6.28;
  muzzle.scale.setScalar(m.flash);
  gunLight.position.set(0, 0.05, m.muzzleZ - 0.05);
  gunLight.color.setHex(ELEMENTS[elemOf()].color);
  gunLight.intensity = W.flash * 2.5;
  coilMat.emissiveIntensity = 0.3 + W.charge * 2.5;
}
