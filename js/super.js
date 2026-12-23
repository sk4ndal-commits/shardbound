// Supers (storm maul, sun lance, null dome) charged by fighting, and the melee strike.
import { G, scene, camera, rand, ELEMENTS } from './core.js';
import { L, heightAt } from './level.js';
import { P, eyePos } from './player.js';
import { drones, damageDrone, explode, hitBarrel, nearest } from './enemies.js';
import { W } from './weapons.js';
import { sfx } from './audio.js';
import { sparks, arc, scorch, shockwave } from './fx.js';
import { profile } from './save.js';
import { avatar, handWorld, throwSwing } from './avatar.js';

export const SUPERS = [
  { id: 'maul', name: 'Storm maul', element: 'spark', dur: 10, desc: 'For 10 s, throw lightning mauls that blow up and jump between enemies.' },
  { id: 'lance', name: 'Sun lance', element: 'flare', dur: 7, desc: 'For 7 s, hold fire to sweep a burning beam across everything in front of you.' },
  { id: 'dome', name: 'Null dome', element: 'null', dur: 12, desc: 'A dome for 12 s. Inside you take 75% less damage, enemy shots vanish and enemies crawl.' },
];
export const SU = { charge: 0, active: null, t: 0, cool: 0, meleeCd: 0, dome: null, tick: 0, castT: 0 };
export const CAST_T = 0.8;
export const MELEE_CD = 5;
export const superDef = () => SUPERS.find(s => s.id === profile.super) || SUPERS[0];

const noSupers = () => !!G.duel && G.duel.rules.powers === 'off';
G.addSuper = x => {
  if (SU.active || G.state !== 'play' || noSupers()) return;
  const was = SU.charge < 1;
  SU.charge = Math.min(1, SU.charge + x * G.mods.superGain);
  if (was && SU.charge >= 1) sfx.superReady();
};
G.playerDmgMul = () => (SU.dome && inDome(P.pos.x, P.pos.y + 1, P.pos.z) ? 0.25 : 1);
G.speedMulAt = p => (SU.dome && inDome(p.x, p.y, p.z) ? 0.4 : 1);
G.boltBlockers.push(p => !!SU.dome && inDome(p.x, p.y, p.z));
function inDome(x, y, z) { const d = SU.dome; return (x - d.x) ** 2 + (y - d.y) ** 2 + (z - d.z) ** 2 < d.R * d.R; }

// ---------- hand models ----------
const glow = c => new THREE.MeshBasicMaterial({ color: c });
const sparkM = glow(ELEMENTS.spark.color), flareM = glow(ELEMENTS.flare.color);
export function maulModel(scale = 1) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0x3a3330, metalness: 0.6 }));
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), sparkM);
  head.position.y = 0.3; g.add(handle, head); g.scale.setScalar(scale);
  return g;
}
// held in your Wayfarer's right hand (supers are seen from behind)
const handMaul = maulModel(1); handMaul.position.set(0, -0.12, 0.05); handMaul.rotation.set(Math.PI / 2, 0, 0); handMaul.visible = false;
const handOrb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), flareM); handOrb.position.set(0, -0.12, 0.08); handOrb.visible = false;
avatar.rig.arms[0].hand.add(handMaul, handOrb);
const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
const beamCore = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
beam.visible = beamCore.visible = false;
scene.add(beam, beamCore);
const mauls = [];

// ---------- casting ----------
export function resetSuper() { endSuper(); SU.charge = 0; SU.meleeCd = 0; mauls.forEach(m => scene.remove(m.m)); mauls.length = 0; }
export function castSuper() {
  if (G.state !== 'play' || G.halt || SU.active || SU.charge < 1 || noSupers()) return;
  const s = superDef(), c = ELEMENTS[s.element].color;
  SU.active = s; SU.t = s.dur + CAST_T; SU.charge = 0; SU.cool = 0.25; SU.castT = CAST_T;
  G.superBlocks = s.id; P.iframes = Math.max(P.iframes, CAST_T + 0.2);
  G.send('super', { id: s.id, p: P.pos.toArray() });
  sfx.superCast(); G.shake = Math.max(G.shake, 0.45); G.fovKick = 1;
  const at = new THREE.Vector3(P.pos.x, P.pos.y + 0.3, P.pos.z);
  sparks(at, 40, [c, 0xffffff], 9, 0.9, 3); shockwave(at, 7, c);
  for (const d of drones) { // the cast itself knocks nearby drones back
    if (d.dead || d.demo) continue;
    const v = d.c.clone().sub(at).setY(0), l = v.length();
    if (l < 6) damageDrone(d, 2 * G.mods.dmg, { src: 'cast', knock: v.normalize().multiplyScalar(14) });
  }
  if (s.id === 'dome') placeDome();
  G.banner(s.name);
}
export function endSuper() {
  if (SU.active) G.send('superEnd', {});
  SU.active = null; G.superBlocks = false; SU.castT = 0;
  handMaul.visible = handOrb.visible = false;
  beam.visible = beamCore.visible = false;
  if (SU.dome) { scene.remove(SU.dome.g); SU.dome.g.traverse(o => { if (o.material) o.material.dispose(); }); SU.dome = null; }
}

// p: where it stands, as [x, y, z]
export function domeModel(p) {
  const R = 6.5, c = ELEMENTS.null.color, g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const wire = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.12, 8, 64), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = Math.PI / 2;
  g.add(shell, wire, ring);
  g.position.set(...p);
  scene.add(g);
  return { g, shell, wire, x: p[0], y: p[1], z: p[2], R };
}
function placeDome() {
  SU.dome = domeModel(P.pos.toArray());
  sfx.dome();
}

// ---------- melee ----------
const fwd = new THREE.Vector3();
export function melee() {
  if (G.state !== 'play' || G.halt || SU.meleeCd > 0) return;
  SU.meleeCd = MELEE_CD * G.mods.meleeCd; W.meleeT = 1; sfx.melee(); G.send('melee', {});
  fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  P.vel.x += fwd.x * 7; P.vel.z += fwd.z * 7;
  const el = profile.attune, c = ELEMENTS[el].color, eye = eyePos();
  let hit = false;
  for (const d of drones) {
    if (d.dead || d.demo) continue;
    const v = d.c.clone().sub(eye), dist = v.length();
    if (dist > 3.6 + d.r) continue;
    v.y = 0; v.normalize();
    if (v.dot(fwd) < 0.45) continue;
    hit = true;
    if (el === 'flare') { d.burn = Math.max(d.burn, 3); d.burnDps = 1.2 * G.mods.dmg; }
    if (el === 'null') d.slowT = 3;
    damageDrone(d, 3.5 * G.mods.dmg, { knock: fwd.clone().multiplyScalar(12), point: d.c, melee: true, src: 'melee', el });
    if (el === 'spark') for (const o of nearest(d.c, 2, 8, new Set([d]))) { arc(d.c, o.c, c); damageDrone(o, 1.5 * G.mods.dmg, { point: o.c, el }); }
    sparks(d.c, 14, [c, 0xffffff], 6, 0.5);
  }
  const mid = eye.clone().addScaledVector(fwd, 1.6);
  sparks(mid, 10, [c, 0xffffff], 4, 0.3);
  if (hit) { G.hitStop = Math.max(G.hitStop, 0.06); G.shake = Math.max(G.shake, 0.25); G.hitT = 1; G.crit = false; }
}

// ---------- update ----------
const dirV = new THREE.Vector3(), ray = new THREE.Raycaster();
export function updateSuper(dt, held) {
  SU.meleeCd = Math.max(0, SU.meleeCd - dt);
  // small steps in a duel, so a slow frame can't carry a maul straight through a barrier or a player
  const steps = G.duel ? Math.ceil(dt * 60) : 1;
  for (let k = 0; k < steps; k++) updateMauls(dt / steps);
  if (!SU.active) { if (!noSupers()) SU.charge = Math.min(1, SU.charge + dt / 200 * (G.duel ? G.mods.superGain : 1)); return; }
  SU.t -= dt; SU.cool -= dt;
  const s = SU.active;
  camera.getWorldDirection(dirV);
  // the cast: a short moment seen from behind, you cannot be hurt
  if (SU.castT > 0) {
    SU.castT -= dt;
    const c = ELEMENTS[s.element].color;
    if (Math.random() < 0.6) sparks(handWorld(tmp).clone(), 2, [c, 0xffffff], 3, 0.4, 2);
    if (SU.castT <= 0) {
      handMaul.visible = s.id === 'maul';
      handOrb.visible = s.id === 'lance';
      if (s.id === 'dome') G.superBlocks = false;
      sparks(handWorld(tmp).clone(), 20, [c, 0xffffff], 6, 0.5);
    }
    return;
  }
  if (s.id === 'maul') {
    if (held && SU.cool <= 0) { throwMaul(); SU.cool = 0.5; }
  } else if (s.id === 'lance') {
    handOrb.scale.setScalar(1 + Math.sin(G.time * 30) * 0.15);
    beam.visible = beamCore.visible = held;
    if (held) lance(dt);
  } else if (s.id === 'dome') {
    const d = SU.dome;
    d.shell.material.opacity = 0.12 + 0.05 * Math.sin(G.time * 3);
    d.wire.rotation.y += dt * 0.2;
    if (SU.t < 1.5) d.g.scale.setScalar(Math.max(0.01, SU.t / 1.5));
    for (const e of drones) {
      if (e.dead || e.demo || !inDome(e.c.x, e.c.y, e.c.z)) continue;
      e.domeAcc = (e.domeAcc || 0) + dt * 1.2 * G.mods.dmg;
      if (e.domeAcc > 0.6) { damageDrone(e, e.domeAcc, { burn: true, src: 'dome', point: e.c, el: 'null' }); e.domeAcc = 0; }
    }
  }
  if (SU.t <= 0) endSuper();
}

// where the crosshair points, out to 60 m
const aimRay = new THREE.Raycaster();
export function aimPoint(out = new THREE.Vector3()) {
  aimRay.setFromCamera({ x: 0, y: 0 }, camera); aimRay.far = 60;
  const targets = L.solids.concat(drones.filter(d => !d.dead && !d.demo).map(d => d.g));
  const h = aimRay.intersectObjects(targets, true).find(h => !h.object.userData.shield || h.object.userData.drone.shield);
  return h ? out.copy(h.point) : out.copy(aimRay.ray.origin).addScaledVector(aimRay.ray.direction, 60);
}
function throwMaul() {
  const m = maulModel(0.9);
  const from = handWorld(new THREE.Vector3()), to = aimPoint();
  const dir = to.clone().sub(from).normalize();
  m.position.copy(from);
  m.lookAt(from.clone().add(dir));
  scene.add(m);
  G.send('maul', { p: from.toArray(), v: [dir.x * 32, dir.y * 32 + 1.5, dir.z * 32] });
  mauls.push({ m, v: dir.multiplyScalar(32).add(new THREE.Vector3(0, 1.5, 0)), t: 0 });
  sfx.maul(); throwSwing();
}
function updateMauls(dt) {
  for (let i = mauls.length - 1; i >= 0; i--) {
    const o = mauls[i], p = o.m.position;
    o.t += dt; o.v.y -= 7 * dt;
    p.addScaledVector(o.v, dt);
    o.m.rotateX(dt * 18);
    if (Math.random() < 0.5) sparks(p, 1, [ELEMENTS.spark.color, 0xffffff], 2, 0.25);
    let go = o.t > 2.2 || p.y < 0.15 || heightAt(p.x, p.z) > p.y;
    if (!go) go = drones.some(d => !d.dead && !d.demo && d.c.distanceTo(p) < d.r + 0.8);
    if (!go) go = !!G.duel && G.foeWallAt(p);
    if (!go) for (const b of L.barrels) if (b.alive && b.pos.distanceTo(p) < 1.2) { go = true; break; }
    if (go) {
      scene.remove(o.m); mauls.splice(i, 1);
      const c = ELEMENTS.spark.color;
      G.send('maulHit', { p: p.toArray() });
      explode(p.clone(), 4, 0, { hurtsPlayer: false, droneDmg: 6 * G.mods.dmg, color: c, size: 2, src: 'maul' });
      for (const d of nearest(p, 3, 11)) { arc(p, d.c, c); damageDrone(d, 3 * G.mods.dmg, { point: d.c, src: 'maul', el: 'spark' }); }
      sfx.arc();
    }
  }
}

const seg = new THREE.Vector3(), tmp = new THREE.Vector3();
function lance(dt) {
  const from = handOrb.getWorldPosition(new THREE.Vector3());
  ray.set(camera.getWorldPosition(new THREE.Vector3()), dirV); ray.far = 45;
  const hit = ray.intersectObjects(L.solids, false)[0];
  const end = hit ? hit.point : ray.ray.origin.clone().addScaledVector(dirV, 45);
  const len = from.distanceTo(end);
  for (const [m, w] of [[beam, 0.32 + Math.sin(G.time * 40) * 0.05], [beamCore, 0.1]]) {
    m.position.copy(from).lerp(end, 0.5); m.lookAt(end); m.scale.set(w, w, len);
  }
  seg.subVectors(end, from);
  const l2 = seg.lengthSq() || 1;
  for (const d of drones) {
    if (d.dead || d.demo) continue;
    const t = Math.max(0, Math.min(1, tmp.subVectors(d.c, from).dot(seg) / l2));
    tmp.copy(from).addScaledVector(seg, t);
    if (tmp.distanceTo(d.c) < d.r + 0.6) {
      d.burn = Math.max(d.burn, 2); d.burnDps = 1.2 * G.mods.dmg;
      damageDrone(d, 16 * dt * G.mods.dmg, { src: 'lance', point: d.c, el: 'flare' });
      if (Math.random() < 0.3) sparks(d.c, 2, [0xff8a3a, 0xfff0c0], 4, 0.3);
    }
  }
  for (const b of L.barrels) {
    if (!b.alive) continue;
    const t = Math.max(0, Math.min(1, tmp.subVectors(b.pos, from).dot(seg) / l2));
    if (tmp.copy(from).addScaledVector(seg, t).distanceTo(b.pos) < 0.9) hitBarrel(b);
  }
  SU.tick -= dt;
  if (SU.tick <= 0) {
    SU.tick = 0.1;
    sparks(end, 4, [0xff8a3a, 0xfff0c0], 5, 0.4);
    if (hit) scorch(end, hit.face ? hit.face.normal.clone().transformDirection(hit.object.isInstancedMesh ? new THREE.Matrix4() : hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0), 0.9);
    sfx.lance(1);
  }
  G.shake = Math.max(G.shake, 0.06);
}
