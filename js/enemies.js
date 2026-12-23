// The Hollow Choir: walking soldiers that take cover, flank and charge; floating Wisps and Watchers;
// the Hymnwarden and its bells. How they arrive (portals and a drop barge), their bolts, explosions,
// volatile crystals, pickups and the falling star.
import { G, scene, rand, grand, Y, clamp, ELEMENTS, ELEM_IDS } from './core.js';
import { L, cellX, cellZ, cellOf, losClear, removeBarrel, heightAt, canMove, groundUnder, collide, PLAT } from './level.js';
import { P, eyePos, hurtPlayer } from './player.js';
import { sfx } from './audio.js';
import { sparks, boom, shockwave, scorch, tracer } from './fx.js';
import { makeRig, poseRig, part, box, tube } from './rig.js';

export const TYPES = {
  grunt:    { name: 'Acolyte', tier: 'minor', walker: true, hp: 3, speed: 3.4, r: 0.45, height: 1.95, eye: 1.72, cy: 1.1, score: 100, pref: 13, cd: 2.5, burst: 3, dmg: 6, cover: true, dodge: true, color: 0x4a3058, superGain: 0.035 },
  captain:  { name: 'Cantor', tier: 'elite', walker: true, hp: 8, speed: 3.2, r: 0.55, height: 2.3, eye: 2.0, cy: 1.3, score: 250, pref: 15, cd: 2.4, burst: 4, dmg: 7, cover: true, dodge: true, blink: true, color: 0x5a2440, superGain: 0.08 },
  shield:   { name: 'Warden', tier: 'elite', walker: true, hp: 5, speed: 2.8, r: 0.6, height: 2.1, eye: 1.85, cy: 1.15, score: 150, pref: 9, cd: 2.6, burst: 1, dmg: 9, turn: 1.6, color: 0x2e3e52, superGain: 0.07 },
  brute:    { name: 'Bulwark', tier: 'elite', walker: true, hp: 9, speed: 2.7, r: 0.8, height: 2.7, eye: 2.35, cy: 1.45, score: 300, pref: 8, cd: 2.8, burst: 1, dmg: 12, charges: true, color: 0x5a4636, superGain: 0.09 },
  kamikaze: { name: 'Wisp', tier: 'minor', hp: 1.5, speed: 7.5, hover: [1.4, 1.8], r: 0.5, score: 80, scale: 0.8, color: 0xff5a2a, superGain: 0.025 },
  sniper:   { name: 'Watcher', tier: 'minor', hp: 3, speed: 2.8, hover: [3.2, 3.8], r: 0.6, score: 200, pref: 22, cd: 3.4, scale: 1, color: 0x6a5a48, superGain: 0.05 },
  boss:     { name: 'The Hymnwarden', tier: 'boss', hp: 110, speed: 2.4, hover: [4.6, 4.6], r: 2.2, score: 2500, scale: 3.2, color: 0x3a2040, superGain: 0.35 },
  bell:     { name: 'Choir Bell', tier: 'elite', hp: 6, speed: 0, hover: [2.4, 2.4], r: 0.8, score: 100, scale: 1, color: 0x3a2040, superGain: 0.05, noLoot: true },
};
export const drones = [], bolts = [], pickups = [];
const pendingBarrels = [], corpses = [];
export const arrivals = [];
const GLOW = 0x9bffd8;

const geo = {
  robeW: new THREE.ConeGeometry(0.75, 1.4, 8, 1, true),
  robeT: new THREE.ConeGeometry(0.42, 1.9, 8, 1, true),
  hood: new THREE.SphereGeometry(0.38, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  face: new THREE.SphereGeometry(0.27, 12, 10),
  eye: new THREE.SphereGeometry(0.13, 14, 10),
  eyeS: new THREE.SphereGeometry(0.1, 12, 8),
  halo: new THREE.TorusGeometry(0.34, 0.025, 6, 30),
  trim: new THREE.TorusGeometry(0.36, 0.04, 6, 24),
  staff: new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6),
  lens: new THREE.TorusGeometry(0.13, 0.03, 6, 18),
  shard: new THREE.ConeGeometry(0.1, 0.5, 4),
  core: new THREE.IcosahedronGeometry(0.34, 1),
  shell: new THREE.IcosahedronGeometry(0.55, 0),
  shield: new THREE.SphereGeometry(1, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.42),
  bubble: new THREE.IcosahedronGeometry(1.15, 2),
  bubbleS: new THREE.IcosahedronGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  horn: new THREE.ConeGeometry(0.09, 0.45, 6),
  bolt: new THREE.SphereGeometry(0.14, 10, 8),
  mote: new THREE.OctahedronGeometry(0.32, 0),
  orb: new THREE.SphereGeometry(0.26, 14, 10),
  bell: new THREE.CylinderGeometry(0.32, 0.75, 1.0, 10, 1, true),
  ring: new THREE.TorusGeometry(1.3, 0.08, 8, 40),
  ring2: new THREE.TorusGeometry(1.55, 0.03, 6, 40),
  disc: new THREE.CircleGeometry(1.25, 32),
};
const M = {
  dark: new THREE.MeshStandardMaterial({ color: 0x14101a, roughness: 0.9 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x241c2c, roughness: 0.95 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a45a, metalness: 0.8, roughness: 0.35, emissive: 0x2a1c00, side: THREE.DoubleSide }),
  bone: new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.6 }),
  hull: new THREE.MeshStandardMaterial({ color: 0x3a2e40, roughness: 0.7, flatShading: true }),
  eye: new THREE.MeshBasicMaterial({ color: GLOW }),
  halo: new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
  wisp: new THREE.MeshBasicMaterial({ color: 0xe8642a }),
  bolt: new THREE.MeshBasicMaterial({ color: 0x7dffb8 }),
  snipe: new THREE.MeshBasicMaterial({ color: 0xfff3a0 }),
  bossBolt: new THREE.MeshBasicMaterial({ color: 0xff5a7a }),
  laser: new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
  ammo: new THREE.MeshStandardMaterial({ color: 0xd8a640, emissive: 0x6a4400, emissiveIntensity: 0.8, roughness: 0.3, flatShading: true }),
  health: new THREE.MeshStandardMaterial({ color: 0x6ad8a8, emissive: 0x1a7a50, emissiveIntensity: 0.7, roughness: 0.3 }),
};
const shieldMat = (c, op = 0.4) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, flatShading: true });
const addMat = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const bossMarker = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.4, 36), new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
bossMarker.rotation.x = -Math.PI / 2; bossMarker.position.y = 0.06; bossMarker.visible = false;
scene.add(bossMarker);

// ---------- the walkers ----------
function buildWalker(d) {
  const t = d.type, T = d.T, body = d.mat;
  let r;
  if (t === 'grunt' || t === 'captain') {
    const s = t === 'captain' ? 1.15 : 1;
    r = makeRig({ leg: 0.88 * s, thigh: 0.45 * s, shin: 0.45 * s, hipW: 0.12 * s, torso: 0.55 * s, shW: 0.2 * s, upper: 0.32 * s, fore: 0.3 * s, headR: 0.17 * s, limbR: 0.07 * s }, { body, limb: M.cloth, dark: M.dark });
    tube(r.hips, 0.2 * s, 0.42 * s, 0.78 * s, body, 0, -0.38 * s, 0, 8);
    tube(r.spine, 0.31 * s, 0.25 * s, 0.1, M.gold, 0, 0.52 * s, 0, 10);
    part(r.head, geo.hood, body, 0, 0.02, -0.01).scale.setScalar(0.66 * s);
    part(r.head, geo.face, M.dark, 0, -0.01, 0.05).scale.setScalar(0.56 * s);
    part(r.head, geo.eye, M.eye, 0, 0, 0.15 * s).scale.setScalar(0.75);
    const hand = r.arms[0].hand;
    tube(hand, 0.022, 0.022, 1.35 * s, M.gold, 0, -0.32 * s, 0, 6);
    d.muzzle = part(hand, geo.eyeS, M.eye, 0, -1.0 * s, 0); d.muzzle.scale.setScalar(0.55);
    d.hold = 'staff';
    if (t === 'captain') {
      for (let k = 0; k < 5; k++) { const a = -0.8 + k * 0.4; part(r.head, geo.horn, M.gold, Math.sin(a) * 0.2, 0.26, Math.cos(a) * 0.04 - 0.03).scale.setScalar(k === 2 ? 0.9 : 0.6); }
      d.cape = box(r.spine, 0.5, 1.15, 0.03, M.gold, 0, 0.55 * s - 0.6, -0.2);
      d.cape.material = new THREE.MeshStandardMaterial({ color: 0x8a1a3a, roughness: 0.9, side: THREE.DoubleSide });
      d.ownMats.push(d.cape.material);
      for (const a of r.arms) box(a.sh, 0.2, 0.1, 0.24, M.gold, 0, 0.03, 0);
    }
  } else if (t === 'shield') {
    r = makeRig({ leg: 0.95, thigh: 0.48, shin: 0.48, hipW: 0.15, torso: 0.62, shW: 0.27, upper: 0.34, fore: 0.32, headR: 0.18, limbR: 0.09 }, { body, limb: M.cloth, dark: M.dark });
    for (const a of r.arms) box(a.sh, 0.28, 0.14, 0.32, M.gold, 0, 0.03, 0);
    box(r.head, 0.3, 0.34, 0.32, body, 0, 0, 0);
    box(r.head, 0.32, 0.06, 0.34, M.gold, 0, 0.1, 0);
    box(r.head, 0.2, 0.05, 0.04, M.eye, 0, -0.01, 0.16);
    const hand = r.arms[0].hand;
    box(hand, 0.12, 0.5, 0.14, M.dark, 0, -0.22, 0);
    d.muzzle = part(hand, geo.eyeS, M.eye, 0, -0.5, 0);
    d.hold = 'shield';
  } else {
    r = makeRig({ leg: 1.05, thigh: 0.55, shin: 0.52, hipW: 0.2, torso: 0.8, shW: 0.38, upper: 0.42, fore: 0.4, headR: 0.2, limbR: 0.13 }, { body: M.dark, limb: M.cloth, dark: M.dark });
    box(r.spine, 0.98, 0.66, 0.62, body, 0, 0.5, 0.02);
    box(r.spine, 0.56, 0.4, 0.04, M.gold, 0, 0.5, 0.34);
    for (const a of r.arms) box(a.sh, 0.46, 0.26, 0.6, M.gold, 0, 0.04, 0);
    box(r.head, 0.42, 0.42, 0.44, M.bone, 0, 0, 0);
    for (const x of [-0.17, 0.17]) { const h = part(r.head, geo.horn, M.bone, x, 0.3, -0.05); h.rotation.z = -x * 2.2; }
    box(r.head, 0.3, 0.06, 0.04, M.eye, 0, 0.02, 0.22);
    box(r.arms[0].el, 0.26, 0.44, 0.26, M.dark, 0, -0.24, 0);
    d.muzzle = part(r.arms[0].hand, geo.eyeS, M.eye, 0, -0.12, 0);
    d.hold = 'cannon';
  }
  r.head.traverse(o => { if (o.isMesh) o.userData.weak = true; });
  d.g.add(r.root);
  d.rig = r;
  const grow = 1 + 0.07 * Math.max(0, G.wave - 1);
  if (t === 'shield') {
    const el = ELEM_IDS[(G.rng() * 3) | 0];
    const m = new THREE.Mesh(geo.shield, shieldMat(ELEMENTS[el].color));
    m.rotation.x = Math.PI / 2; m.position.set(0, 0.36, 0.42); m.scale.set(0.8, 0.5, 0.85);
    m.userData.shield = true;
    r.spine.add(m);
    Object.assign(d, { shield: m, shieldEl: el, shieldHp: 6 * grow, shieldMax: 6 * grow });
  }
  if (t === 'captain') {
    const el = ELEM_IDS[(G.rng() * 3) | 0];
    const m = new THREE.Mesh(geo.bubbleS, shieldMat(ELEMENTS[el].color, 0.22));
    m.position.y = T.cy; m.scale.setScalar(1.05);
    m.userData.shield = true;
    d.g.add(m);
    Object.assign(d, { shield: m, shieldEl: el, shieldHp: 7 * grow, shieldMax: 7 * grow, bubble: true });
  }
}

// ---------- the floaters ----------
function buildFloater(d) {
  const t = d.type, g = d.g, mat = d.mat;
  const add = (gm, m, x, y, z) => part(g, gm, m, x, y, z);
  const weak = o => { o.userData.weak = true; return o; };
  if (t === 'kamikaze') {
    weak(add(geo.core, M.wisp, 0, 0, 0));
    const sh = add(geo.shell, mat, 0, 0, 0);
    sh.material = new THREE.MeshBasicMaterial({ color: 0xff5a2a, wireframe: true, transparent: true, opacity: 0.7 });
    d.ownMats.push(sh.material);
    d.spin.push([sh, 'y', 3]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, s = add(geo.shard, M.bone, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0); s.rotation.z = a - Math.PI / 2; }
  } else if (t === 'sniper') {
    add(geo.robeT, mat, 0, -0.6, 0);
    add(geo.hood, mat, 0, 0.45, 0);
    add(geo.face, M.dark, 0, 0.41, 0.1);
    add(geo.trim, M.gold, 0, 0.43, 0).rotation.x = Math.PI / 2;
    weak(add(geo.eye, M.eye, 0, 0.45, 0.3));
    add(geo.staff, M.gold, 0.45, -0.1, 0.25).rotation.x = 0.15;
    add(geo.lens, M.eye, 0.45, 0.85, 0.25).rotation.y = Math.PI / 2;
    add(geo.eyeS, M.halo, 0.45, 0.85, 0.25);
    d.laser = new THREE.Mesh(geo.box, M.laser); d.laser.visible = false; scene.add(d.laser);
  } else if (t === 'boss') {
    add(geo.robeW, mat, 0, -0.5, 0).scale.set(1, 1.2, 1);
    add(geo.hood, mat, 0, 0.4, 0).scale.setScalar(1.25);
    add(geo.face, M.dark, 0, 0.36, 0.14).scale.setScalar(1.2);
    add(geo.trim, M.gold, 0, 0.38, 0).rotation.x = Math.PI / 2;
    for (const [x, y] of [[-0.14, 0.44], [0.14, 0.44], [0, 0.3]]) weak(add(geo.eyeS, M.eye, x, y, 0.42));
    for (let k = 0; k < 7; k++) { const a = -1.2 + k * 0.4, c = add(geo.horn, M.gold, Math.sin(a) * 0.36, 0.86, Math.cos(a) * 0.1 - 0.05); c.scale.y = k === 3 ? 1.4 : 1; }
    const h1 = add(geo.halo, M.halo, 0, 0.55, -0.32); h1.scale.setScalar(1.9); d.spin.push([h1, 'z', 0.6]);
    const h2 = add(geo.halo, M.halo, 0, 0.55, -0.34); h2.scale.setScalar(1.4); d.spin.push([h2, 'z', -0.9]);
    for (const x of [-0.75, 0.75]) { const o = add(geo.orb, M.eye, x, -0.1, 0.35); d.spin.push([o, 'y', 0]); }
  } else if (t === 'bell') {
    const inner = new THREE.MeshBasicMaterial({ color: ELEMENTS[d.bellEl].color });
    d.ownMats.push(inner);
    add(geo.bell, M.gold, 0, 0, 0);
    weak(add(geo.orb, inner, 0, -0.25, 0)).scale.setScalar(1.3);
    const rg = add(geo.halo, M.halo, 0, 0.1, 0); rg.scale.setScalar(2.6); rg.rotation.x = Math.PI / 2; d.spin.push([rg, 'z', 1.4]);
    add(geo.staff, M.gold, 0, 1.4, 0).scale.y = 0.8;
  }
}

let bellCount = 0;
function makeDrone(type, demo = false) {
  const T = TYPES[type], g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: T.color, roughness: 0.75, flatShading: true, side: THREE.DoubleSide });
  scene.add(g);
  const tier = Math.max(1, Math.floor(G.wave / 5));
  const grow = 1 + 0.07 * Math.max(0, G.wave - 1);
  const hp = type === 'boss' ? T.hp * (1 + 0.6 * (tier - 1)) : type === 'bell' ? T.hp * (1 + 0.5 * (tier - 1)) : T.hp * grow;
  const d = {
    g, type, T, mat, spin: [], hp, maxHp: hp, r: T.r, hoverY: T.hover ? grand(T.hover[0], T.hover[1]) : 0,
    phase: rand(0, 6.28), cd: grand(1, 2) * (T.cd || 1), los: false, losT: rand(0, 0.2),
    flashT: 0, wob: 0, demo, dead: false, yaw: 0,
    charge: 0, aim: new THREE.Vector3(), laser: null, beepT: 0,
    mode: 'move', atkT: 3, atkIdx: 0, burst: 0, burstT: 0, ring2: 0, slamT: 0,
    knock: new THREE.Vector3(), shown: 0, c: new THREE.Vector3(), barY: 0, baseY: 0,
    shield: null, shieldEl: null, shieldHp: 0, shieldMax: 0, shieldFlash: 0,
    burn: 0, burnDps: 0, burnAcc: 0, slowT: 0, phases: type === 'boss' ? [0.66, 0.33] : [],
    foot: 0, vy: 0, vel: new THREE.Vector3(), eyeP: new THREE.Vector3(), goal: new THREE.Vector3(), cover: null,
    thinkT: rand(0.2, 0.8), modeT: 0, stagger: 0, flinch: 0, knockH: 0, chargeCd: 3, burstLeft: 0, stuckT: 0, emerge: 0,
    blinkAcc: 0, retreated: false, hitT: 0, bellEl: null, immune: false, ownMats: [],
  };
  if (type === 'bell') d.bellEl = ELEM_IDS[bellCount++ % 3];
  if (T.walker) { buildWalker(d); d.mode = 'advance'; } else { buildFloater(d); g.scale.setScalar(T.scale); }
  g.traverse(o => { o.userData.drone = d; });
  drones.push(d);
  return d;
}

// ---------- arrivals: portals and the drop barge ----------
function spawnSpot(minD = 22) {
  const ok = (i, j) => { const k = j * L.W + i; return L.level[k] === 0 && !L.stair[k]; };
  const far = d => L.floorCells.filter(([i, j]) => ok(i, j) && Math.hypot(cellX(i) - P.pos.x, cellZ(j) - P.pos.z) > d
    && !arrivals.some(a => Math.hypot(a.x - cellX(i), a.z - cellZ(j)) < 6));
  let cells = far(minD);
  if (!cells.length) cells = far(12);
  if (!cells.length) cells = L.floorCells.filter(([i, j]) => ok(i, j));
  const [i, j] = cells[(G.rng() * cells.length) | 0];
  return { x: cellX(i), z: cellZ(j) };
}
function makePortal(x, z, s) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: GLOW }));
  const ring2 = new THREE.Mesh(geo.ring2, addMat(0xffe2a0, 0.7));
  const disc = new THREE.Mesh(geo.disc, addMat(0x6a3aa8, 0.55));
  g.add(ring, ring2, disc);
  g.position.set(x, 1.5 * s, z);
  g.rotation.y = Math.atan2(P.pos.x - x, P.pos.z - z);
  g.scale.setScalar(0.01);
  scene.add(g);
  return { g, ring2, disc, mats: [ring.material, ring2.material, disc.material] };
}
function makeBarge() {
  const g = new THREE.Group();
  const hull = tube(g, 1.7, 1.0, 10, M.hull, 0, 0, 0, 6); hull.rotation.x = Math.PI / 2;
  const prow = part(g, new THREE.ConeGeometry(1.0, 3, 6), M.hull, 0, 0, 6.5); prow.rotation.x = Math.PI / 2;
  part(g, new THREE.ConeGeometry(0.7, 5, 6), M.gold, 0, 3, -1);
  part(g, new THREE.ConeGeometry(0.5, 2.5, 6), M.gold, 0, -2, 1).rotation.x = Math.PI;
  for (const x of [-1, 1]) {
    const w = box(g, 4, 0.2, 3, M.hull, x * 3, 0.3, -1); w.rotation.z = x * 0.25;
    part(g, geo.orb, M.eye, x * 1.2, 0, -5.2).scale.setScalar(2);
  }
  part(g, geo.bell, M.gold, 0, -1.7, -2).scale.setScalar(0.8);
  part(g, geo.orb, M.eye, 0, -2, -2);
  scene.add(g);
  return g;
}
// Groups of enemies arrive together, through a portal or dropped from a barge.
export function spawnGroup(types) {
  if (!types.length) return;
  const boss = types[0] === 'boss';
  const { x, z } = spawnSpot(boss ? 16 : 22);
  if (!boss && G.wave >= 2 && G.rng() < 0.32) {
    const away = Math.atan2(x - P.pos.x, z - P.pos.z) + grand(-0.6, 0.6);
    const g = makeBarge();
    const from = new THREE.Vector3(x + Math.sin(away) * 240, 70, z + Math.cos(away) * 240);
    g.position.copy(from); g.lookAt(x, 16, z);
    arrivals.push({ kind: 'ship', g, x, z, from, queue: types.slice(), t: 0, dropT: 0, away });
    sfx.wave();
  } else {
    const s = boss ? 2.4 : 1;
    arrivals.push({ kind: 'portal', x, z, s, queue: types.slice(), t: 0, dropT: 0.7, closeT: 0, ...makePortal(x, z, s) });
    sfx.rift();
  }
}
function emerge(type, x, y, z, faceX, faceZ) {
  const d = makeDrone(type);
  if (d.T.walker) {
    d.foot = groundUnder(x, z, 0.4, 0.2);
    d.g.position.set(x, Math.max(d.foot, y), z);
    if (y > d.foot + 0.5) d.foot = y; // dropped from the barge: falls
    d.yaw = Math.atan2(faceX, faceZ); d.g.rotation.y = d.yaw;
    d.goal.set(x + faceX * 2.6, 0, z + faceZ * 2.6);
    d.mode = 'enter'; d.modeT = 1.2;
    d.emerge = 0.45; d.g.scale.setScalar(0.3);
  } else {
    d.g.position.set(x, y, z);
  }
  d.c.set(x, y + 1, z);
  if (type === 'boss') {
    G.boss = d; sfx.bossRoar();
    G.banner('The Hymnwarden', 'Jump its shockwave. Shoot the eyes.');
  }
  return d;
}
function updateArrivals(dt) {
  for (let i = arrivals.length - 1; i >= 0; i--) {
    const a = arrivals[i]; a.t += dt;
    if (a.kind === 'portal') {
      const open = Math.min(1, a.t / 0.6), close = a.queue.length ? 1 : Math.max(0, 1 - a.closeT / 0.4);
      a.g.scale.setScalar(a.s * Math.max(0.01, Math.min(open, close)));
      a.ring2.rotation.z += dt * 1.5; a.disc.material.opacity = 0.4 + 0.2 * Math.sin(G.time * 8);
      if (Math.random() < 0.5) sparks(a.g.position, 1, [GLOW, 0xb58cff], 3 * a.s, 0.5);
      a.dropT -= dt;
      if (a.queue.length && a.dropT <= 0 && open >= 1) {
        const fx = Math.sin(a.g.rotation.y), fz = Math.cos(a.g.rotation.y), t = a.queue.shift();
        emerge(t, a.x + fx * 0.6, TYPES[t].walker ? 0 : 1.5 * a.s, a.z + fz * 0.6, fx, fz);
        a.dropT = 0.45;
        sparks(a.g.position, 10, [GLOW, 0xffffff], 5, 0.5);
      }
      if (!a.queue.length) {
        a.closeT += dt;
        if (a.closeT > 0.4) { scene.remove(a.g); a.mats.forEach(m => m.dispose()); arrivals.splice(i, 1); }
      }
    } else {
      const g = a.g;
      if (a.t < 3.2) {
        const k = 1 - Math.pow(1 - a.t / 3.2, 3);
        g.position.set(a.from.x + (a.x - a.from.x) * k, a.from.y + (16 - a.from.y) * k, a.from.z + (a.z - a.from.z) * k);
      } else if (a.queue.length) {
        g.position.y = 16 + Math.sin(G.time * 2) * 0.3;
        a.dropT -= dt;
        if (a.dropT <= 0) {
          const t = a.queue.shift(), fx = -Math.sin(a.away), fz = -Math.cos(a.away);
          const d = emerge(t, a.x + rand(-1.5, 1.5), 14.5, a.z + rand(-1.5, 1.5), fx, fz);
          if (d.T.walker) { d.emerge = 0; d.g.scale.setScalar(1); d.mode = 'advance'; }
          a.dropT = 0.5;
          sfx.throwIt();
        }
      } else {
        a.leave = (a.leave || 0) + dt;
        g.position.y += dt * (6 + a.leave * 10);
        g.translateZ(dt * (8 + a.leave * 25));
        if (a.leave > 4) { scene.remove(g); arrivals.splice(i, 1); }
      }
    }
  }
}
const pending = () => arrivals.reduce((n, a) => n + a.queue.length, 0);

// Spawn one right away (used by tests).
export function spawnDrone(type) {
  const { x, z } = spawnSpot();
  const d = emerge(type, x, TYPES[type].walker ? 0 : 3, z, 0, 1);
  d.emerge = 0; d.g.scale.setScalar(d.T.walker ? 1 : d.T.scale); d.mode = d.T.walker ? 'advance' : 'move';
  return d;
}
export function spawnDemo() {
  const sx = L.start.x, sz = L.start.z;
  [['grunt', -4, -9], ['brute', 4.5, -12], ['shield', 0.5, -15], ['sniper', -6, -16], ['kamikaze', 6, -7], ['captain', -1.5, -11]].forEach(([t, x, z]) => {
    const d = makeDrone(t, true);
    if (d.T.walker) { d.foot = groundUnder(sx + x, sz + z, 0.4, 0.2); d.g.position.set(sx + x, d.foot, sz + z); d.yaw = Math.atan2(-x, -z) + rand(-0.3, 0.3); d.g.rotation.y = d.yaw; }
    else d.g.position.set(sx + x, d.hoverY + 1, sz + z);
  });
}

// Shots that hit a shield wear it down. A matching element tears through three times as fast and bursts when it breaks.
export function damageShield(d, amt, point, el) {
  if (!d.shield || d.dead || d.demo) return;
  if (d.immune) { d.shieldFlash = 1; sparks(point || d.c, 4, [0xffe2a0, 0xffffff], 3, 0.3); return; }
  const match = el && el === d.shieldEl;
  const n = amt * (match ? 3 : 1);
  d.shieldHp -= n; d.shieldFlash = 1;
  G.onDamage(point || d.c, n, false, ELEMENTS[d.shieldEl].css, d);
  G.addSuper(0.002 * n);
  if (d.shieldHp > 0) return;
  const c = ELEMENTS[d.shieldEl].color, at = (point || d.c).clone();
  d.shield.parent.remove(d.shield); d.shield.material.dispose(); d.shield = null;
  sparks(at, 30, [c, 0xffffff], 8, 0.8);
  sfx.shieldBreak();
  if (match) {
    shockwave(at, 5, c);
    explode(at, 4, 0, { hurtsPlayer: false, droneDmg: 5 * G.mods.dmg, color: c, size: 1.6, quiet: true, el: d.shieldEl });
  }
  if (d.T.walker) d.stagger = Math.max(d.stagger, 0.5);
}
export function nearest(pos, n, range, skip) {
  return drones.filter(d => !d.dead && !d.demo && !(skip && skip.has(d)) && d.c.distanceTo(pos) < range)
    .sort((a, b) => a.c.distanceTo(pos) - b.c.distanceTo(pos)).slice(0, n);
}

function disposeDrone(d) {
  scene.remove(d.g); if (d.laser) scene.remove(d.laser);
  d.mat.dispose(); d.ownMats.forEach(m => m.dispose());
  if (d.shield) d.shield.material.dispose();
  if (d.cover) d.cover.taken = null;
}
export function clearEnemies() {
  for (const d of drones) if (!d.remote) disposeDrone(d);
  for (const c of corpses) { scene.remove(c.d.g); (c.faded || []).forEach(m => m.dispose()); c.d.mat.dispose(); }
  for (const b of bolts) scene.remove(b.m);
  for (const p of pickups) scene.remove(p.g);
  for (const a of arrivals) { scene.remove(a.g); (a.mats || []).forEach(m => m.dispose()); }
  drones.length = bolts.length = pickups.length = pendingBarrels.length = corpses.length = arrivals.length = 0;
  for (const c of L.cover || []) c.taken = null;
  bossMarker.visible = false; G.boss = null; bellCount = 0;
}
export const liveCount = () => drones.reduce((n, d) => n + (!d.dead && !d.demo ? 1 : 0), 0) + pending();

// ---------- path fields: one for walkers (stairs and terraces), one for floaters ----------
let distW = new Int16Array(1), distF = new Int16Array(1);
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function bfs(dist, start, pass) {
  dist.fill(-1);
  const q = [];
  for (const s of start) { dist[s] = 0; q.push(s); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % L.W, j = (c / L.W) | 0;
    for (const [a, b] of N4) {
      const x = i + a, y = j + b;
      if (x < 0 || y < 0 || x >= L.W || y >= L.D) continue;
      const n = y * L.W + x;
      if (dist[n] >= 0 || !pass(n, c)) continue;
      dist[n] = dist[c] + 1; q.push(n);
    }
  }
}
export function flow() {
  if (distW.length !== L.W * L.D) { distW = new Int16Array(L.W * L.D); distF = new Int16Array(L.W * L.D); }
  const [pi, pj] = cellOf(P.pos.x, P.pos.z);
  if (pi < 0 || pj < 0 || pi >= L.W || pj >= L.D) return;
  const pc = pj * L.W + pi;
  bfs(distF, [pc], n => !L.blocked[n]);
  // standing on a dais or a monolith: walkers head for the cells around it
  let seeds = [pc];
  if (L.level[pc] < 0) seeds = N4.map(([a, b]) => (pj + b) * L.W + pi + a).filter(n => L.level[n] >= 0);
  bfs(distW, seeds, (n, c) => canMove(n, c));
}
function nextFloat(x, z) {
  const [i, j] = cellOf(x, z);
  let best = null, bd = 1e9;
  for (const [a, b] of N4) {
    const u = i + a, v = j + b;
    if (u < 0 || v < 0 || u >= L.W || v >= L.D) continue;
    const dd = distF[v * L.W + u];
    if (dd >= 0 && dd < bd) { bd = dd; best = [u, v]; }
  }
  return best && { x: cellX(best[0]), z: cellZ(best[1]) };
}
function nextWalk(x, z) {
  const [i, j] = cellOf(x, z), c = j * L.W + i;
  if (distW[c] === 0) return null;
  let best = null, bd = distW[c] >= 0 ? distW[c] : 1e9;
  for (const [a, b] of N4) {
    const u = i + a, v = j + b;
    if (u < 0 || v < 0 || u >= L.W || v >= L.D) continue;
    const n = v * L.W + u, dd = distW[n];
    if (dd >= 0 && dd < bd && (distW[c] < 0 || canMove(c, n))) { bd = dd; best = [u, v]; }
  }
  return best && { x: cellX(best[0]), z: cellZ(best[1]) };
}
function pushOut(p, r, y) {
  for (const b of L.boxes) {
    if (b.h < y - 0.6) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 < 1e-8) { p.x += r; continue; }
    const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k;
  }
}

// Walls, monoliths, terraces, barriers and smoke all block the Choir's view.
const canSee = (from, eye) => losClear(from, eye) && !G.inSmoke(from) && !G.visionBlocked(from, eye);

// ---------- combat ----------
const volAt = p => Math.max(0.12, 1 - p.distanceTo(P.pos) / 45);
function shootBolt(from, dir, speed, dmg, mat = M.bolt, size = 1) {
  const m = new THREE.Mesh(geo.bolt, mat);
  m.position.copy(from); m.scale.setScalar(size); scene.add(m);
  bolts.push({ m, v: dir.clone().multiplyScalar(speed), life: 5, dmg, from: from.clone(), size });
}
const mzV = new THREE.Vector3();
function walkerShot(d, eye) {
  const from = d.muzzle.getWorldPosition(mzV).clone();
  const dir = eye.clone().sub(from).normalize();
  dir.x += rand(-0.02, 0.02); dir.y += rand(-0.02, 0.01); dir.normalize();
  const brute = d.type === 'brute';
  for (const a of brute ? [-0.12, 0, 0.12] : [0]) shootBolt(from, dir.clone().applyAxisAngle(Y, a), brute ? 13 : 17, d.T.dmg);
  sparks(from, 3, [GLOW, 0xffffff], 2, 0.2);
  sfx.zap(volAt(from));
}

export function damageDrone(d, amt, o = {}) {
  if (d.dead || d.demo) return false;
  if (d.remote) return G.hitRemote(d, amt, o); // the other player in a duel: their game applies it
  if ((d.type === 'boss' || d.bubble) && d.shield) { damageShield(d, amt, o.point, o.el); return false; } // the ward soaks everything
  if (d.immune) return false;
  if (d.type === 'boss' && d.mode === 'kneel') amt *= 1.5;
  if (d.type === 'brute' && d.mode === 'stun') amt *= 1.5;
  if (d.type === 'bell' && o.el && o.el === d.bellEl) amt *= 2;
  d.hp -= amt; d.flashT = 1; d.wob = Math.min(1.5, d.wob + 0.5 + amt * 0.15); d.hitT = 0.6;
  if (o.knock && d.type !== 'boss' && d.type !== 'bell') d.knock.add(o.knock.clone().multiplyScalar(d.type === 'brute' ? 0.35 : 1)).setY(0);
  if (d.T.walker) {
    d.flinch = Math.min(1, d.flinch + 0.35 + amt * 0.12);
    if (o.weak) d.knockH = 1;
    if (amt >= d.maxHp * 0.3 || o.melee) d.stagger = Math.max(d.stagger, d.type === 'brute' ? 0.4 : 0.65);
    if (d.T.blink && (d.blinkAcc += amt) > d.maxHp * 0.3 && d.hp > 0) { d.blinkAcc = 0; blink(d); }
  }
  if (!o.silent) G.onDamage(o.point || d.c, amt, !!o.weak, null, d);
  G.addSuper(0.0025 * amt * (o.superMul || 1));
  if (d.type === 'boss' && d.phases.length && d.hp / d.maxHp < d.phases[0] && d.hp > 0 && d.mode !== 'kneel') { d.phases.shift(); bellPhase(d); }
  if (d.hp <= 0) { kill(d, o); return true; }
  return false;
}

function blink(d) {
  const p = d.g.position;
  sparks(d.c, 22, [GLOW, 0xb58cff, 0xffffff], 6, 0.6);
  const cells = L.floorCells.filter(([i, j]) => { const k = j * L.W + i, dd = Math.hypot(cellX(i) - P.pos.x, cellZ(j) - P.pos.z); return L.level[k] === 0 && !L.stair[k] && dd > 8 && dd < 18; });
  if (!cells.length) return;
  const [i, j] = cells[(Math.random() * cells.length) | 0];
  p.set(cellX(i), 0, cellZ(j)); d.foot = groundUnder(p.x, p.z, 0.4); p.y = d.foot; d.vy = 0;
  if (d.cover) { d.cover.taken = null; d.cover = null; }
  d.mode = 'advance'; d.vel.set(0, 0, 0);
  d.c.set(p.x, d.foot + d.T.cy, p.z);
  sparks(d.c, 22, [GLOW, 0xb58cff, 0xffffff], 6, 0.6);
  sfx.dash();
}

function kill(d, o = {}) {
  d.dead = true;
  if (d.cover) { d.cover.taken = null; d.cover = null; }
  if (d.laser) scene.remove(d.laser);
  const pos = d.c.clone();
  if (d.T.walker) {
    corpses.push({ d, t: 0, dir: Math.random() < 0.7 ? 1 : -1 });
    sparks(pos, 16, [GLOW, 0xffe2a0, 0xffffff], 4, 0.6);
    sfx.boom(volAt(pos) * 0.45);
  } else {
    scene.remove(d.g);
    boom(pos, d.T.scale * 1.3, d.type === 'bell' ? ELEMENTS[d.bellEl].color : undefined);
    sfx.boom(volAt(pos));
  }
  G.shake = Math.max(G.shake, 0.14);
  G.hitStop = Math.max(G.hitStop, 0.04);
  if (d === G.boss) {
    G.boss = null; bossMarker.visible = false; G.hitStop = 0.3; G.shake = 1;
    for (let k = 0; k < 5; k++) boom(pos.clone().add(new THREE.Vector3(rand(-2, 2), rand(-1, 2), rand(-2, 2))), 3);
    for (const b of drones) if (b.type === 'bell' && !b.dead) kill(b, { noScore: true });
    G.banner('Hymnwarden silenced', '+' + d.T.score + ' points');
  }
  if (!o.noScore) {
    G.addScore(d.T.score, !!o.weak);
    G.addSuper(d.T.superGain);
    if (!d.T.noLoot) G.dropLoot(pos, d.T.tier);
    G.onKill(d, o);
    if (G.mods.leech) P.hp = Math.min(G.mods.maxHp, P.hp + G.mods.leech);
  }
  if (d.type === 'kamikaze') explode(pos, 3.2, o.noScore ? 24 : 10, { droneDmg: 3, size: 1.3 });
  if (d.type === 'bell') { bellDown(); return; }
  const chance = (d.type === 'boss' ? 1 : d.type === 'brute' ? 0.8 : d.type === 'captain' ? 0.7 : 0.25) * (1 + 0.4 * (G.mods.magnet - 1));
  const n = d.type === 'boss' ? 4 : 1;
  for (let k = 0; k < n; k++) {
    if (G.rng() < chance) {
      const p = pos.clone().add(new THREE.Vector3(grand(-1.5, 1.5) * (n > 1), 0, grand(-1.5, 1.5) * (n > 1)));
      drop(p, P.hp < G.mods.maxHp * 0.6 && G.rng() < 0.55 ? 'health' : 'ammo');
    }
  }
}

export function explode(pos, radius, dmg, opt = {}) {
  const { droneDmg = dmg / 8, hurtsPlayer = true, size = radius * 0.5, color, quiet = false, el, src, visual = false } = opt;
  const pd = Math.hypot(pos.x - P.pos.x, pos.y - (P.pos.y + 1), pos.z - P.pos.z);
  if (quiet) {
    sparks(pos, 8, [color || 0xff8a2a, 0xffe0a0], 5, 0.4);
    shockwave(pos, radius, color || 0xffb04a);
  } else {
    boom(pos, size, color);
    const gy = heightAt(pos.x, pos.z);
    if (gy < PLAT + 0.1 && pos.y - gy < radius) scorch(new THREE.Vector3(pos.x, gy + 0.02, pos.z), Y, radius * 1.2);
    if (radius > 2.5) shockwave(pos, radius * 1.3);
    sfx.boom(Math.max(0.15, 1 - pd / 40));
    G.shake = Math.max(G.shake, Math.max(0, 0.6 - pd / 30));
  }
  if (visual) return; // the other player's explosion: they work out what it hit
  for (const d of drones) {
    if (d.dead || d.demo) continue;
    const dd = d.c.distanceTo(pos);
    if (dd < radius + d.r) {
      const push = d.c.clone().sub(pos).setY(0).normalize().multiplyScalar(9);
      damageDrone(d, droneDmg * (1 - 0.5 * dd / (radius + d.r)), { knock: push, el, src, point: d.c });
    }
  }
  if (hurtsPlayer && pd < radius) hurtPlayer(dmg * (1 - 0.5 * pd / radius), pos);
  for (const b of L.barrels) {
    if (b.alive && !b.queued && b.pos.distanceTo(pos) < radius + 0.6) { b.queued = true; pendingBarrels.push({ b, t: 0.12 }); }
  }
}
export function hitBarrel(b) {
  if (!b.alive) return;
  const p = b.pos.clone(); p.y = 0.8;
  removeBarrel(b);
  sfx.barrel();
  G.send('barrel', { i: L.barrels.indexOf(b) });
  explode(p, 4.5, 45, { droneDmg: 9, size: 2.2, src: 'barrel' });
}

// ---------- the Hymnwarden's bells ----------
function bellPhase(b) {
  b.immune = true;
  const m = new THREE.Mesh(geo.bubble, shieldMat(0xffe2a0, 0.24));
  m.userData.shield = true; m.userData.drone = b;
  b.g.add(m);
  Object.assign(b, { shield: m, shieldEl: 'spark', shieldHp: 1, shieldMax: 1, shieldFlash: 1, mode: 'move' });
  bossMarker.visible = false;
  // three bells, spread out as far from each other as the arena allows
  const cand = L.floorCells.filter(([i, j]) => L.level[j * L.W + i] >= 0 && !L.stair[j * L.W + i]).map(([i, j]) => ({ x: cellX(i), z: cellZ(j), y: L.level[j * L.W + i] }));
  const picks = [];
  for (let k = 0; k < 3 && cand.length; k++) {
    let best = null, bs = -1;
    for (let n = 0; n < 40; n++) {
      const c = cand[(Math.random() * cand.length) | 0];
      const s = Math.min(Math.hypot(c.x - P.pos.x, c.z - P.pos.z) * 0.5, ...picks.map(p => Math.hypot(c.x - p.x, c.z - p.z)));
      if (s > bs) { bs = s; best = c; }
    }
    picks.push(best);
  }
  for (const p of picks) {
    const d = makeDrone('bell');
    d.g.position.set(p.x, p.y + 6, p.z); d.baseY = p.y; d.c.copy(d.g.position);
    sparks(new THREE.Vector3(p.x, p.y + 2, p.z), 20, [ELEMENTS[d.bellEl].color, 0xffffff], 6, 0.7);
  }
  sfx.barrier(); G.shake = Math.max(G.shake, 0.4);
  G.banner('Ring the bells', 'Destroy the three Choir Bells to break its ward. Match a bell’s color for double damage.');
}
function bellDown() {
  const b = G.boss;
  if (!b || !b.immune || drones.some(d => d.type === 'bell' && !d.dead)) return;
  b.immune = false;
  if (b.shield) { b.g.remove(b.shield); b.shield.material.dispose(); b.shield = null; }
  b.mode = 'kneel'; b.slamT = 8;
  shockwave(b.c, 9, 0xffe2a0); sfx.shieldBreak(); G.shake = 0.7;
  G.banner('The ward breaks', 'Damage phase: it takes 50% more for 8 seconds');
}

// ---------- pickups ----------
const groundAt = (x, z) => { const h = heightAt(x, z); return h < PLAT + 0.1 ? h : 0; };
function drop(pos, kind) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(kind === 'health' ? geo.orb : geo.mote, M[kind]); b.castShadow = true; g.add(b);
  if (kind === 'health') { const h = new THREE.Mesh(geo.halo, M.halo); h.scale.setScalar(1.4); g.add(h); }
  else b.scale.set(0.8, 1.3, 0.8);
  const base = groundAt(pos.x, pos.z);
  g.position.set(pos.x, base + 0.6, pos.z); scene.add(g);
  pickups.push({ g, kind, t: rand(0, 6), base });
}
function updatePickups(dt) {
  const pull = 3.5 * G.mods.magnet;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i], gp = p.g.position; p.t += dt;
    p.g.rotation.y += dt * 2;
    gp.y = p.base + 0.6 + Math.sin(p.t * 3) * 0.12;
    const dx = P.pos.x - gp.x, dz = P.pos.z - gp.z, dd = Math.hypot(dx, dz);
    const want = p.kind === 'ammo' || P.hp < G.mods.maxHp;
    if (want && dd < pull && dd > 0.01 && Math.abs(P.pos.y - p.base) < 1.5) { gp.x += dx / dd * dt * 9; gp.z += dz / dd * dt * 9; }
    if (dd < 1.2 && Math.abs(P.pos.y - p.base) < 2 && want) {
      if (p.kind === 'health') P.hp = Math.min(G.mods.maxHp, P.hp + 30);
      else G.addAmmo(Math.round(24 * G.ammoMul));
      sfx.pick(); scene.remove(p.g); pickups.splice(i, 1);
    }
  }
}

// ---------- walker brains ----------
function findCover(d, far) {
  const p = d.g.position, lvl = d.foot > 1.2 ? PLAT : 0, want = far ? d.T.pref + 8 : d.T.pref;
  let best = null, bs = 1e9;
  for (const c of L.cover) {
    if ((c.taken && c.taken !== d) || Math.abs(c.y - lvl) > 0.1) continue;
    const de = Math.hypot(c.x - p.x, c.z - p.z);
    if (de > 15) continue;
    const px = P.pos.x - c.x, pz = P.pos.z - c.z, dp = Math.hypot(px, pz) || 1;
    if (dp < 6 || (px * c.dx + pz * c.dz) / dp < 0.55) continue; // the block must sit between the spot and you
    const sc = de + Math.abs(dp - want) * 0.6 + (c === d.lastCover ? 6 : 0);
    if (sc < bs) { bs = sc; best = c; }
  }
  return best;
}
function takeCover(d, c) {
  if (d.cover) d.cover.taken = null;
  c.taken = d; d.cover = c; d.lastCover = c;
  d.goal.set(c.x, 0, c.z); d.mode = 'cover'; d.modeT = 5;
}
function dropCover(d) { if (d.cover) { d.cover.taken = null; d.cover = null; } }
const tmpE = new THREE.Vector3();
function peekSpot(d, eye) {
  const c = d.cover; if (!c) return null;
  const lx = -c.dz, lz = c.dx;
  for (const s of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
    const x = c.x + lx * s * 1.8, z = c.z + lz * s * 1.8;
    if (heightAt(x, z) > c.y + 0.5) continue;
    if (canSee(tmpE.set(x, c.y + d.T.eye, z), eye)) return { x, z };
  }
  return null;
}
function think(d, dist) {
  d.thinkT = grand(0.6, 1.2);
  const T = d.T;
  if (['windup', 'charge', 'stun', 'recover', 'dodge', 'enter', 'hide', 'peek', 'cover'].includes(d.mode)) return;
  if (T.charges && d.los && dist < 16 && dist > 4.5 && d.chargeCd <= 0 && d.foot < 0.5 && G.rng() < 0.45) {
    d.mode = 'windup'; d.modeT = 0.75; d.chargeCd = grand(6, 9); sfx.slam(volAt(d.g.position) * 0.5); return;
  }
  if (T.cover) {
    if (d.hp < d.maxHp * 0.35 && !d.retreated) { const c = findCover(d, true); if (c) { d.retreated = true; takeCover(d, c); return; } }
    if (dist <= T.pref + 5 && G.rng() < 0.6) { const c = findCover(d); if (c) { takeCover(d, c); return; } }
  }
  if (d.los && dist <= T.pref + 2) {
    const p = d.g.position, tx = P.pos.x - p.x, tz = P.pos.z - p.z, side = G.rng() < 0.5 ? -1 : 1, amt = grand(2, 4.5);
    const fwd = dist > T.pref ? 1.5 : dist < T.pref - 4 ? -1.5 : 0;
    d.goal.set(p.x + (-tz / dist * side) * amt + tx / dist * fwd, 0, p.z + (tx / dist * side) * amt + tz / dist * fwd);
    d.mode = 'strafe'; d.modeT = 1.6;
  } else d.mode = 'advance';
}
const captainNear = d => drones.some(o => o.type === 'captain' && !o.dead && !o.demo && o !== d && o.c.distanceTo(d.c) < 12);

function updateWalker(d, dt, eye, spMul, cdMul) {
  const g = d.g, T = d.T, p = g.position;
  d.losT -= dt;
  if (d.losT <= 0) { d.losT = 0.15; d.eyeP.set(p.x, d.foot + T.eye, p.z); d.los = canSee(d.eyeP, eye); }
  const tx = eye.x - p.x, tz = eye.z - p.z, dist = Math.hypot(tx, tz) || 1;
  d.thinkT -= dt; d.modeT -= dt; d.stagger -= dt; d.chargeCd -= dt; d.hitT -= dt;
  d.flinch = Math.max(0, d.flinch - dt * 4); d.knockH = Math.max(0, d.knockH - dt * 3);
  if (d.emerge > 0) { d.emerge -= dt; g.scale.setScalar(d.emerge > 0 ? 1 - 0.7 * d.emerge / 0.45 : 1); }
  if (d.thinkT <= 0) think(d, dist);
  let gx = 0, gz = 0, speed = T.speed * spMul * (d.slowT > 0 ? 0.5 : 1) * G.speedMulAt(p), faceP = d.los;
  const toGoal = () => { gx = d.goal.x - p.x; gz = d.goal.z - p.z; return Math.hypot(gx, gz); };
  if (d.stagger > 0) speed = 0;
  else switch (d.mode) {
    case 'enter': if (toGoal() < 0.4 || d.modeT <= 0) { d.mode = 'advance'; d.thinkT = 0; } speed *= 0.7; break;
    case 'advance': {
      if (d.los && dist < T.pref) { d.thinkT = Math.min(d.thinkT, 0.05); speed *= 0.4; }
      const n = d.los && dist < 18 ? null : nextWalk(p.x, p.z);
      if (n) { gx = n.x - p.x; gz = n.z - p.z; } else { gx = tx; gz = tz; }
      break;
    }
    case 'cover':
      if (toGoal() < 0.45) { d.mode = 'hide'; d.modeT = grand(0.9, 2); }
      else if (d.modeT <= 0) { dropCover(d); d.mode = 'advance'; }
      speed *= 1.25; faceP = false;
      break;
    case 'hide':
      if (d.cover) { const px = P.pos.x - d.cover.x, pz = P.pos.z - d.cover.z; if ((px * d.cover.dx + pz * d.cover.dz) / (Math.hypot(px, pz) || 1) < 0.3) { dropCover(d); d.mode = 'advance'; break; } }
      if (d.modeT <= 0) {
        const pk = peekSpot(d, eye);
        if (pk) { d.goal.set(pk.x, 0, pk.z); d.mode = 'peek'; d.modeT = grand(1.4, 2.4); }
        else { dropCover(d); d.mode = 'advance'; d.thinkT = grand(0.5, 1.5); }
      }
      speed = 0;
      break;
    case 'peek':
      if (toGoal() < 0.3) { gx = gz = 0; }
      if (d.modeT <= 0 && d.burstLeft <= 0 && d.cover) { d.goal.set(d.cover.x, 0, d.cover.z); d.mode = 'cover'; d.modeT = 3; }
      break;
    case 'strafe': if (toGoal() < 0.4 || d.modeT <= 0) { d.mode = 'advance'; d.thinkT = 0; } break;
    case 'windup': speed = 0; if (d.modeT <= 0) { d.mode = 'charge'; d.modeT = 1.4; d.goal.set(tx / dist, 0, tz / dist); sfx.dash(); } break;
    case 'charge': {
      d.vel.set(d.goal.x * 11, 0, d.goal.z * 11); speed = -1; faceP = false;
      if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 1.3 + T.r && Math.abs(P.pos.y - d.foot) < 2) {
        if (hurtPlayer(25, p)) { P.vel.x += d.goal.x * 14; P.vel.z += d.goal.z * 14; P.vy = 5; G.shake = 0.7; }
        d.mode = 'recover'; d.modeT = 0.9; d.vel.set(0, 0, 0);
      } else if (d.modeT <= 0) { d.mode = 'recover'; d.modeT = 0.6; }
      break;
    }
    case 'stun': case 'recover': speed = 0; if (d.modeT <= 0) { d.mode = 'advance'; d.thinkT = 0.3; } break;
    case 'dodge': speed = -1; if (d.modeT <= 0) { d.mode = 'advance'; d.thinkT = 0.2; } break;
  }
  // dodge a burst of fire now and then
  if (T.dodge && d.hitT > 0.45 && d.vy === 0 && !['dodge', 'hide', 'cover', 'enter'].includes(d.mode) && d.stagger <= 0 && Math.random() < dt * 2.2) {
    const side = Math.random() < 0.5 ? -1 : 1;
    d.vel.set(-tz / dist * side * 7, 0, tx / dist * side * 7); d.vy = 4.2; d.foot += 0.02;
    d.mode = 'dodge'; d.modeT = 0.45;
  }
  if (speed >= 0) {
    const gl = Math.hypot(gx, gz);
    const tvx = gl > 0.05 ? gx / gl * speed : 0, tvz = gl > 0.05 ? gz / gl * speed : 0;
    const k = Math.min(1, dt * 8);
    d.vel.x += (tvx - d.vel.x) * k; d.vel.z += (tvz - d.vel.z) * k;
  }
  const bx = p.x, bz = p.z;
  p.x += (d.vel.x + d.knock.x) * dt; p.z += (d.vel.z + d.knock.z) * dt;
  if (d.knock.lengthSq() > 0.01) d.knock.multiplyScalar(Math.max(0, 1 - dt * 5));
  for (const o of drones) {
    if (o === d || o.dead || o.demo || !o.T.walker) continue;
    const ex = p.x - o.g.position.x, ez = p.z - o.g.position.z, e = Math.hypot(ex, ez), min = T.r + o.T.r + 0.15;
    if (e > 0.001 && e < min && Math.abs(d.foot - o.foot) < 1.5) { p.x += ex / e * (min - e) * 0.5; p.z += ez / e * (min - e) * 0.5; }
  }
  collide(p, T.r, d.foot);
  G.pushWalls(p, T.r);
  if (d.mode === 'charge' && d.modeT < 1.3) {
    const moved = Math.hypot(p.x - bx, p.z - bz);
    if (moved < 11 * dt * 0.4) { // hit a wall: stunned and open
      d.mode = 'stun'; d.modeT = 1.6; d.vel.set(0, 0, 0);
      sparks(d.c, 20, [0xffe2a0, 0xc9a46c], 6, 0.6); sfx.slam(volAt(p)); G.shake = Math.max(G.shake, 0.3);
    }
  }
  // stuck while heading somewhere: give up on it
  const want = speed > 0 ? speed * dt : 0;
  if (want > 0 && Math.hypot(p.x - bx, p.z - bz) < want * 0.25) { if ((d.stuckT += dt) > 1.2) { d.stuckT = 0; dropCover(d); d.mode = 'advance'; } } else d.stuckT = 0;
  // gravity and steps
  const gnd = groundUnder(p.x, p.z, d.foot, T.r * 0.45);
  if (d.vy !== 0 || d.foot > gnd + 0.05) {
    d.vy -= 22 * dt; d.foot += d.vy * dt;
    if (d.foot <= gnd) { d.foot = gnd; d.vy = 0; }
  } else d.foot += (gnd - d.foot) * Math.min(1, dt * 18);
  p.y = d.foot;
  // facing
  let want2 = d.yaw;
  if (faceP && d.mode !== 'charge') want2 = Math.atan2(tx, tz);
  else if (Math.hypot(d.vel.x, d.vel.z) > 0.5) want2 = Math.atan2(d.vel.x, d.vel.z);
  let diff = want2 - d.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const turn = (d.shield && T.turn ? T.turn : 7) * dt;
  d.yaw += clamp(diff, -turn, turn);
  g.rotation.y = d.yaw;
  // shooting
  const canShoot = d.stagger <= 0 && !['hide', 'windup', 'charge', 'stun', 'enter', 'cover', 'dodge'].includes(d.mode) && Math.abs(diff) < 0.6;
  if (canShoot) {
    d.cd -= dt * (d.type === 'grunt' && captainNear(d) ? 1.35 : 1);
    if (d.los && dist < 38 && d.cd <= 0 && d.burstLeft <= 0) { d.burstLeft = T.burst; d.burstT = 0.15; d.cd = T.cd * cdMul * grand(0.8, 1.25); }
  }
  if (d.burstLeft > 0) {
    d.burstT -= dt;
    if (d.burstT <= 0) { d.burstLeft--; d.burstT = 0.17; if (d.los && canShoot) walkerShot(d, eye); }
  }
  // animate
  const spd = Math.hypot(d.vel.x, d.vel.z);
  d.rig.phase += spd * dt * 2.3 / d.rig.d.leg;
  const pitch = clamp(Math.atan2(eye.y - (d.foot + T.eye - 0.3), dist), -0.8, 0.8);
  poseRig(d.rig, {
    walk: Math.min(1.4, spd / T.speed), phase: d.rig.phase, hold: d.mode === 'charge' ? 'none' : d.hold, pitch: faceP ? pitch : 0,
    lean: d.mode === 'windup' ? 0.4 : d.mode === 'charge' ? 0.55 : d.mode === 'stun' ? -0.3 : 0,
    flinch: d.flinch + (d.stagger > 0 ? 0.6 : 0), knock: d.knockH, crouch: d.mode === 'hide' ? 0.55 : 0,
    air: d.vy !== 0 ? 1 : 0, t: G.time + d.phase,
  });
  if (d.cape) d.cape.rotation.x = 0.1 + spd * 0.06 + Math.sin(G.time * 3 + d.phase) * 0.04;
  if (d.mode === 'windup') d.flashT = Math.max(d.flashT, 0.5 + 0.5 * Math.sin(G.time * 30));
}

function updateCorpses(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i], d = c.d; c.t += dt;
    const f = Math.min(1, c.t / 0.6);
    poseRig(d.rig, { fall: f * f, fallDir: c.dir, hold: d.hold, t: G.time });
    if (c.t > 0.9) {
      if (!c.faded) {
        c.faded = [];
        d.g.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; c.faded.push(o.material); } });
      }
      const k = (c.t - 0.9) / 0.9;
      for (const m of c.faded) m.opacity = Math.max(0, 1 - k);
      d.g.position.y -= dt * 0.3;
      if (Math.random() < 0.7) sparks({ x: d.g.position.x + rand(-0.5, 0.5), y: d.g.position.y + rand(0.1, 0.8), z: d.g.position.z + rand(-0.5, 0.5) }, 1, [GLOW, 0xffe2a0], 1.5, 0.9, 3);
      if (k >= 1) { scene.remove(d.g); c.faded.forEach(m => m.dispose()); d.mat.dispose(); d.ownMats.forEach(m => m.dispose()); corpses.splice(i, 1); }
    }
  }
}

// ---------- updates ----------
const eyeV = new THREE.Vector3();
export function updateDrones(dt, playing) {
  const eye = eyePos(eyeV);
  const wave = Math.max(1, G.wave);
  const spMul = (1 + Math.min(0.45, wave * 0.03)) * G.enemySpeed;
  const cdMul = Math.max(0.55, 1 - 0.04 * (wave - 1));
  updateCorpses(dt);
  if (playing) updateArrivals(dt);
  for (const d of drones) {
    if (d.dead || d.remote) continue;
    const g = d.g, T = d.T;
    for (const [o, ax, sp] of d.spin) {
      if (sp) o.rotation[ax] += dt * sp;
      else o.position.y = -0.2 + Math.sin(G.time * 2 + d.phase) * 0.12;
    }
    d.flashT = Math.max(0, d.flashT - dt * 6);
    d.mat.emissive.setRGB(d.flashT * 0.32, d.flashT * 0.3, d.flashT * 0.28);
    d.wob = Math.max(0, d.wob - dt * 3);
    if (d.shield) {
      d.shieldFlash = Math.max(0, d.shieldFlash - dt * 5);
      d.shield.material.opacity = (d.type === 'boss' || d.bubble ? 0.2 : 0.32) + 0.3 * d.shieldFlash;
      d.shield.material.emissiveIntensity = 0.6 + 0.9 * d.shieldFlash;
      if (d.type === 'boss' || d.bubble) d.shield.rotation.y += dt * 0.6;
    }
    if (T.walker) { d.c.set(g.position.x, d.foot + T.cy, g.position.z); d.barY = d.foot + T.height + 0.35; }
    else { d.c.copy(g.position); d.barY = g.position.y + T.scale * 0.85 + 0.35; }
    if (d.demo) {
      if (T.walker) poseRig(d.rig, { hold: d.hold, t: G.time + d.phase, pitch: -0.1 });
      else { g.position.y = d.hoverY + 1 + Math.sin(G.time * 1.6 + d.phase) * 0.3; g.rotation.set(0, Math.sin(G.time * 0.5 + d.phase) * 1.2 + d.phase, 0); }
      continue;
    }
    if (!playing) continue;
    if (d.burn > 0) {
      d.burn -= dt; d.burnAcc += d.burnDps * dt;
      if (Math.random() < dt * 14) sparks(d.c, 1, [0xff8a3a, 0xffd070], 2.5, 0.4, -1.5);
      if (d.burnAcc > 0.5 || (d.burn <= 0 && d.burnAcc > 0)) {
        const a = d.burnAcc; d.burnAcc = 0;
        if ((d.type === 'boss' || d.bubble) && d.shield) damageShield(d, a, d.c, 'flare');
        else if (!d.immune) { d.hp -= a; G.onDamage(d.c, a, false, ELEMENTS.flare.css, d); if (d.hp <= 0) { kill(d, {}); continue; } }
      }
    }
    d.slowT = Math.max(0, d.slowT - dt);
    if (T.walker) { updateWalker(d, dt, eye, spMul, cdMul); continue; }
    if (d.type === 'boss') { updateBoss(d, dt, eye); continue; }
    if (d.type === 'bell') {
      g.position.y += (d.baseY + d.hoverY + Math.sin(G.time * 1.3 + d.phase) * 0.3 - g.position.y) * Math.min(1, dt * 2);
      g.rotation.y += dt * 0.4;
      continue;
    }
    // floaters
    d.losT -= dt;
    if (d.losT <= 0) { d.losT = 0.15; d.los = canSee(g.position, eye); }
    const tx = eye.x - g.position.x, tz = eye.z - g.position.z, dh = Math.hypot(tx, tz) || 1;
    let mx = 0, mz = 0, speed = T.speed * spMul * (d.slowT > 0 ? 0.5 : 1) * G.speedMulAt(g.position);
    const h = heightAt(g.position.x, g.position.z);
    if (h < PLAT + 0.1) d.baseY += (h - d.baseY) * Math.min(1, dt * 3);
    if (d.type === 'kamikaze') {
      if (d.los) { mx = tx; mz = tz; } else { const n = nextFloat(g.position.x, g.position.z); mx = (n ? n.x : eye.x) - g.position.x; mz = (n ? n.z : eye.z) - g.position.z; }
      const ty = dh < 9 ? eye.y - 0.3 : d.baseY + d.hoverY;
      g.position.y += (ty - g.position.y) * Math.min(1, dt * 3);
      d.beepT -= dt;
      if (dh < 12 && d.beepT <= 0) { sfx.beep(volAt(g.position)); d.beepT = Math.max(0.08, dh / 30); d.flashT = Math.max(d.flashT, 0.7); }
      if (Math.hypot(tx, eye.y - 0.5 - g.position.y, tz) < 1.1 + d.r) { kill(d, { noScore: true }); continue; }
    } else if (d.los) {
      const sp = dh > T.pref ? 1 : dh < T.pref - 3 ? -0.7 : 0;
      const sw = Math.sin(G.time * 0.9 + d.phase) * 0.8;
      mx = tx / dh * sp - tz / dh * sw; mz = tz / dh * sp + tx / dh * sw;
    } else {
      const n = nextFloat(g.position.x, g.position.z);
      mx = (n ? n.x : eye.x) - g.position.x; mz = (n ? n.z : eye.z) - g.position.z;
    }
    if (d.type === 'sniper' && d.charge > 0) speed *= 0.2;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.01) { g.position.x += mx / ml * speed * dt; g.position.z += mz / ml * speed * dt; }
    if (d.knock.lengthSq() > 0.01) { g.position.addScaledVector(d.knock, dt); d.knock.multiplyScalar(Math.max(0, 1 - dt * 5)); }
    for (const o of drones) {
      if (o === d || o.dead || o.demo || o.T.walker) continue;
      const ex = g.position.x - o.g.position.x, ez = g.position.z - o.g.position.z, e = Math.hypot(ex, ez), min = d.r + o.r + 0.3;
      if (e > 0.001 && e < min) { g.position.x += ex / e * (min - e) * 0.5; g.position.z += ez / e * (min - e) * 0.5; }
    }
    pushOut(g.position, d.r, g.position.y);
    G.pushWalls(g.position, d.r);
    if (d.type !== 'kamikaze') g.position.y += (d.baseY + d.hoverY + Math.sin(G.time * 2 + d.phase) * 0.25 - g.position.y) * Math.min(1, dt * 4);
    g.lookAt(eye);
    g.rotation.z += Math.sin(G.time * 38) * d.wob * 0.4;
    g.rotation.x += Math.cos(G.time * 31) * d.wob * 0.25;
    if (d.type === 'sniper') updateSniper(d, dt, eye, dh, cdMul);
  }
  for (let i = drones.length - 1; i >= 0; i--) {
    const d = drones[i];
    if (!d.dead || d.remote) continue;
    if (!d.T.walker) { d.mat.dispose(); d.ownMats.forEach(m => m.dispose()); }
    drones.splice(i, 1);
  }
  if (!playing) return;
  for (let i = pendingBarrels.length - 1; i >= 0; i--) {
    const pb = pendingBarrels[i]; pb.t -= dt;
    if (pb.t <= 0) { pendingBarrels.splice(i, 1); hitBarrel(pb.b); }
  }
  updatePickups(dt);
  updateCrane(dt);
}

const tipV = new THREE.Vector3();
function updateSniper(d, dt, eye, dh, cdMul) {
  if (d.charge > 0) {
    if (!d.los) { d.charge = 0; d.laser.visible = false; d.cd = 1; return; }
    d.charge += dt;
    const from = d.g.localToWorld(tipV.set(0.45, 0.85, 0.45));
    if (d.charge < 1.1) d.aim.copy(eye);
    const len = from.distanceTo(d.aim) + 2, end = d.aim.clone().sub(from).normalize().multiplyScalar(len).add(from);
    const w = d.charge < 1.1 ? 0.025 : 0.06 + Math.sin(G.time * 60) * 0.02;
    d.laser.visible = true;
    d.laser.position.copy(from).lerp(end, 0.5); d.laser.lookAt(end); d.laser.scale.set(w, w, len);
    if (d.charge >= 1.45) {
      d.charge = 0; d.laser.visible = false;
      shootBolt(from, d.aim.clone().sub(from).normalize(), 55, 22, M.snipe, 0.9);
      tracer(from, end, 0xfff3a0, 0.05, 0.1);
      sfx.snipe(volAt(from));
      d.cd = d.T.cd * cdMul * grand(0.8, 1.2);
    }
  } else {
    d.cd -= dt;
    if (d.los && d.cd <= 0 && dh < 50) { d.charge = 0.001; sfx.snipeCharge(volAt(d.g.position)); }
  }
}

function updateBoss(d, dt, eye) {
  const g = d.g, T = d.T;
  d.losT -= dt;
  if (d.losT <= 0) { d.losT = 0.2; d.los = canSee(g.position, eye); }
  const tx = eye.x - g.position.x, tz = eye.z - g.position.z, dh = Math.hypot(tx, tz) || 1;
  const rage = 0.6 + 0.4 * (d.hp / d.maxHp);
  if (d.mode === 'kneel') {
    d.slamT -= dt;
    g.position.y += (groundAt(g.position.x, g.position.z) + 2.2 - g.position.y) * Math.min(1, dt * 3);
    if (Math.random() < 0.3) sparks(d.c, 1, [0xffe2a0, 0xffffff], 2, 0.6);
    if (d.slamT <= 0) {
      d.mode = 'move'; d.atkT = 1.5;
      if (d.phases.length && d.hp / d.maxHp < d.phases[0]) { d.phases.shift(); bellPhase(d); }
    }
  } else if (d.mode === 'move') {
    let mx, mz;
    if (d.los) {
      const sp = dh > 13 ? 1 : dh < 9 ? -0.6 : 0, sw = Math.sin(G.time * 0.5 + d.phase) * 0.6;
      mx = tx / dh * sp - tz / dh * sw; mz = tz / dh * sp + tx / dh * sw;
    } else {
      const n = nextFloat(g.position.x, g.position.z);
      mx = (n ? n.x : eye.x) - g.position.x; mz = (n ? n.z : eye.z) - g.position.z;
    }
    const ml = Math.hypot(mx, mz);
    const bs = T.speed * G.enemySpeed * (d.slowT > 0 ? 0.5 : 1) * G.speedMulAt(g.position);
    if (ml > 0.01) { g.position.x += mx / ml * bs * dt; g.position.z += mz / ml * bs * dt; }
    g.position.y += (d.hoverY + Math.sin(G.time * 1.5) * 0.3 - g.position.y) * Math.min(1, dt * 3);
    if (d.burst > 0) {
      d.burstT -= dt;
      if (d.burstT <= 0) {
        d.burst--; d.burstT = 0.13;
        const from = g.localToWorld(new THREE.Vector3(0, -0.16, 0.7));
        shootBolt(from, eye.clone().sub(from).normalize(), 18, 9, M.bossBolt, 1.3);
        sfx.zap(volAt(from));
      }
    }
    if (d.ring2 > 0) { d.ring2 -= dt; if (d.ring2 <= 0) ring(d, 0.2); }
    d.atkT -= dt;
    if (d.atkT <= 0) {
      const atk = ['ring', 'burst', 'slam', 'spawn', 'burst', 'slam'][d.atkIdx++ % 6];
      if (atk === 'ring') { ring(d, 0); d.ring2 = 0.7; d.atkT = 3; }
      if (atk === 'burst') { d.burst = 6; d.burstT = 0; d.atkT = 2.6; }
      if (atk === 'spawn') {
        for (const s of [-1, 1]) { const k = makeDrone('kamikaze'); k.g.position.set(g.position.x + s * 2.5, 3.5, g.position.z); }
        d.atkT = 2.6;
      }
      if (atk === 'slam') {
        d.mode = 'up'; d.slamT = 1.1; d.aim.set(P.pos.x, 0, P.pos.z);
        bossMarker.visible = true; bossMarker.position.set(d.aim.x, groundAt(d.aim.x, d.aim.z) + 0.06, d.aim.z);
        d.atkT = 3.4;
      }
      d.atkT *= rage;
    }
  } else if (d.mode === 'up') {
    d.slamT -= dt;
    g.position.y += (11 - g.position.y) * Math.min(1, dt * 2.5);
    const ax = d.aim.x - g.position.x, az = d.aim.z - g.position.z, al = Math.hypot(ax, az);
    if (al > 0.1) { const st = Math.min(al, 12 * dt); g.position.x += ax / al * st; g.position.z += az / al * st; }
    bossMarker.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(G.time * 10));
    if (d.slamT <= 0) d.mode = 'down';
  } else if (d.mode === 'down') {
    g.position.y -= 34 * dt;
    const gy = groundAt(g.position.x, g.position.z);
    if (g.position.y <= gy + 2.3) {
      g.position.y = gy + 2.3; d.mode = 'recover'; d.slamT = 0.9; bossMarker.visible = false;
      const c = g.position;
      shockwave(c, 10, 0xffb04a); shockwave(c, 6, 0xffe0a0);
      scorch(new THREE.Vector3(c.x, gy + 0.02, c.z), Y, 7);
      sparks(new THREE.Vector3(c.x, gy + 0.3, c.z), 40, [0x9bffd8, 0xffe2a0, 0xffffff], 10, 1, 0.6);
      sfx.slam(1); G.shake = 1;
      const pd = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
      if (pd < 3.4) hurtPlayer(35, c);
      else if (pd < 10 && P.pos.y < gy + 0.4) hurtPlayer(20, c);
      for (const b of L.barrels) if (b.alive && !b.queued && Math.hypot(b.pos.x - c.x, b.pos.z - c.z) < 4) { b.queued = true; pendingBarrels.push({ b, t: 0.1 }); }
    }
  } else if (d.mode === 'recover') {
    d.slamT -= dt;
    if (d.slamT <= 0) d.mode = 'move';
  }
  pushOut(g.position, d.r, g.position.y);
  g.lookAt(eye);
  if (d.mode === 'kneel') g.rotation.x += 0.35;
  g.rotation.z += Math.sin(G.time * 30) * d.wob * 0.08;
}
function ring(d, off) {
  const g = d.g, gy = groundAt(g.position.x, g.position.z);
  for (let k = 0; k < 16; k++) {
    const a = (k + off * 8) / 16 * Math.PI * 2, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    shootBolt(new THREE.Vector3(g.position.x + dir.x * 2.6, gy + 1.0, g.position.z + dir.z * 2.6), dir, 10, 14, M.bossBolt, 1.6);
  }
  sfx.zap(1);
}

export function updateBolts(dt) {
  const crouch = P.crouch * 0.75;
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i], p = b.m.position;
    p.addScaledVector(b.v, dt); b.life -= dt;
    b.m.scale.setScalar(b.size * (1 + Math.sin(G.time * 40 + i) * 0.2));
    let gone = b.life <= 0 || p.y < 0.05;
    const dx = p.x - P.pos.x, dz = p.z - P.pos.z, rr = 0.5 + 0.14 * b.size;
    if (!gone && G.state === 'play' && dx * dx + dz * dz < rr * rr && p.y > P.pos.y - 0.1 && p.y < P.pos.y + 1.9 - crouch) {
      if (hurtPlayer(b.dmg, b.from)) gone = true;
    }
    if (!gone) {
      if (heightAt(p.x, p.z) > p.y || G.boltBlocked(p, b.dmg)) gone = true;
      for (const br of L.barrels) {
        if (br.alive && Math.hypot(br.pos.x - p.x, br.pos.z - p.z) < 0.7 && p.y < 1.4) { hitBarrel(br); gone = true; break; }
      }
    }
    if (gone) { sparks(p, 5, [b.m.material.color.getHex(), 0xffffff], 3, 0.3); scene.remove(b.m); bolts.splice(i, 1); }
  }
}

// ---------- falling star (Ember Basin) ----------
function updateCrane(dt) {
  const c = L.crane;
  if (!c) return;
  const h = c.hook;
  if (G.duel) { h.visible = c.marker.visible = false; c.phase = 'idle'; return; } // stars don't fall in duels
  c.t -= dt;
  c.rock.rotation.x += dt * 2; c.rock.rotation.y += dt * 3;
  if (c.phase === 'idle') {
    h.visible = false;
    if (c.t <= 0) {
      c.phase = 'aim'; c.t = 1.6;
      c.x = P.pos.x + grand(-1.5, 1.5); c.z = P.pos.z + grand(-1.5, 1.5);
      c.gy = groundAt(c.x, c.z);
      h.position.set(c.x + 30, 95, c.z - 20); h.visible = true;
      c.marker.position.set(c.x, c.gy + 0.05, c.z); c.marker.visible = true;
    }
  } else if (c.phase === 'aim') {
    const k = Math.max(0, c.t / 1.6);
    h.position.set(c.x + 30 * k, c.gy + 2 + 93 * k, c.z - 20 * k);
    h.lookAt(c.x + 60, 190, c.z - 40);
    h.rotateX(Math.PI / 2);
    c.marker.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(G.time * 12));
    if (Math.random() < 0.6) sparks(h.position, 1, [0xffb070, 0xff5a1a], 3, 0.5, -2);
    if (c.t <= 0) {
      c.phase = 'rise'; c.t = 0.6; c.marker.visible = false; h.visible = false;
      const pos = new THREE.Vector3(c.x, c.gy + 0.5, c.z);
      boom(pos, 2.4, 0xff8a3a); shockwave(pos, 6, 0xff8a3a); scorch(new THREE.Vector3(c.x, c.gy + 0.02, c.z), Y, 4.5);
      sparks(pos, 34, [0xffb070, 0xff5a1a, 0xfff0c0], 10, 1, 0.6);
      sfx.slam(Math.max(0.2, 1 - pos.distanceTo(P.pos) / 40)); G.shake = Math.max(G.shake, 0.6);
      if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 3.4 && Math.abs(P.pos.y - c.gy) < 2.5) hurtPlayer(35, pos);
      for (const d of drones) if (!d.dead && !d.demo && Math.hypot(d.c.x - c.x, d.c.z - c.z) < 3.4 + d.r && d.c.y < c.gy + 4) damageDrone(d, 12, { el: 'flare', point: d.c });
      for (const b of L.barrels) if (b.alive && !b.queued && Math.hypot(b.pos.x - c.x, b.pos.z - c.z) < 3.6) { b.queued = true; pendingBarrels.push({ b, t: 0.1 }); }
    }
  } else if (c.phase === 'rise' && c.t <= 0) {
    c.phase = 'idle'; c.t = grand(8, 12);
  }
}
