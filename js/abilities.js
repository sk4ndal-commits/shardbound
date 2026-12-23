// Abilities: healing rift, barrier, smoke orb and grenade, each on its own cooldown.
import { G, scene, camera, canvasTex, rand, clamp, ELEMENTS } from './core.js';
import { heightAt } from './level.js';
import { P, eyePos } from './player.js';
import { drones, explode, damageDrone, nearest } from './enemies.js';
import { profile } from './save.js';
import { arc } from './fx.js';
import { sfx } from './audio.js';
import { sparks } from './fx.js';

export const ABILITIES = [
  { id: 'rift', key: 'Q', code: 'KeyQ', name: 'Rift', full: 'Healing rift', desc: 'A circle on the ground that repairs your hull while you stand in it.', cd: 24 },
  { id: 'wall', key: 'E', code: 'KeyE', name: 'Barrier', full: 'Barrier', desc: 'A wall in front of you. Enemy shots stop at it, yours go through.', cd: 18 },
  { id: 'smoke', key: 'F', code: 'KeyF', name: 'Smoke', full: 'Smoke orb', desc: 'Throw it. The Choir can’t see into or through the cloud.', cd: 20 },
  { id: 'nade', key: 'G', code: 'KeyG', name: 'Grenade', full: 'Grenade', desc: 'Bounces, then blows up in your attunement: Spark chains, Flare burns, Null pulls enemies in.', cd: 10 },
];
export const AB = { cd: [0, 0, 0, 0] };
export const cdMax = i => ABILITIES[i].cd * G.mods.abilityCd;

const rifts = [], walls = [], smokes = [], thrown = [], vortices = [];
const EL = () => profile.attune in ELEMENTS ? profile.attune : 'spark';
const EC = () => ELEMENTS[EL()].color;
const add = c => ({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

// ---------- textures and shared geometry ----------
const hexTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2;
  const r = 16;
  for (let y = -r; y < h + r; y += r * 1.5) for (let x = -r; x < w + r; x += r * Math.sqrt(3)) {
    const ox = ((y / (r * 1.5)) & 1) ? r * Math.sqrt(3) / 2 : 0;
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
});
hexTex.wrapS = hexTex.wrapT = THREE.RepeatWrapping; hexTex.repeat.set(3, 2);
const puffTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.55, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
const wallGeo = new THREE.BoxGeometry(4.6, 2.6, 0.18);
const ringGeo = new THREE.RingGeometry(3.2, 3.55, 48);
const discGeo = new THREE.CircleGeometry(3.2, 48);
const colGeo = new THREE.CylinderGeometry(3.4, 3.4, 4, 40, 1, true);
const orbGeo = new THREE.SphereGeometry(0.16, 12, 8);
const nadeMat = new THREE.MeshStandardMaterial({ color: 0x3a3330, metalness: 0.6, roughness: 0.4, emissive: 0x551800 });
const smokeOrbMat = new THREE.MeshStandardMaterial({ color: 0xd9c7a6, roughness: 0.8 });

export function clearAbilities() {
  for (const r of rifts) { scene.remove(r.g); r.g.traverse(o => o.material && o.material.dispose()); }
  for (const w of walls) { scene.remove(w.m); w.m.material.dispose(); }
  for (const s of smokes) { scene.remove(s.g); s.g.children.forEach(c => c.material.dispose()); }
  for (const t of thrown) { scene.remove(t.m); if (t.m.material !== smokeOrbMat) t.m.material.dispose(); }
  for (const v of vortices) { scene.remove(v.m); v.m.material.dispose(); }
  rifts.length = walls.length = smokes.length = thrown.length = vortices.length = 0;
}
export function resetAbilities() { AB.cd = [0, 0, 0, 0]; clearAbilities(); }

export function useAbility(i) {
  if (G.state !== 'play' || G.halt || AB.cd[i] > 0 || (G.duel && G.duel.rules.powers === 'off')) return false;
  const id = ABILITIES[i].id;
  if (id === 'rift') placeRift();
  if (id === 'wall') placeWall();
  if (id === 'smoke') throwIt('smoke');
  if (id === 'nade') throwIt('nade');
  G.gesture = { kind: id === 'rift' ? 'slam' : id === 'wall' ? 'cast' : 'throw', t: 0 };
  AB.cd[i] = cdMax(i);
  return true;
}

// ---------- healing rift ----------
// s is the other player's cast in a duel: { p, yaw, el, id }. Theirs look the same but act on them, not you.
export function placeRift(s) {
  const g = new THREE.Group();
  const c = s ? ELEMENTS[s.el].color : EC(), light = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.4).getHex();
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial(add(light)));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ ...add(c), opacity: 0.18 }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
  const col = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({ ...add(light), opacity: 0.12 }));
  col.position.y = 2;
  g.add(ring, disc, col);
  if (s) g.position.set(...s.p); else { g.position.copy(P.pos); G.send('rift', { p: P.pos.toArray() }); }
  scene.add(g);
  rifts.push({ foe: !!s, g, ring, col, disc, t: 8, max: 8, tick: 0, c, light });
  if (!s) sfx.rift();
}

// ---------- barrier ----------
let wallId = 0;
export function placeWall(s) {
  const o = s || { id: ++wallId, p: P.pos.toArray(), yaw: P.yaw, el: EL() };
  if (!s) G.send('wall', o);
  const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
  const cx = o.p[0] + fx * 2.4, cz = o.p[2] + fz * 2.4;
  const m = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({ ...add(ELEMENTS[o.el].color), map: hexTex, opacity: 0 }));
  m.position.set(cx, o.p[1] + 1.3, cz); m.rotation.y = o.yaw;
  scene.add(m);
  const w = { id: o.id, foe: !!s, m, cx, cz, y0: o.p[1], h: 2.6, hw: 2.3, ht: 0.12, ux: Math.cos(o.yaw), uz: -Math.sin(o.yaw), nx: fx, nz: fz, hp: 260, t: 12, max: 12, flash: 0, grow: 0 };
  if (s) m.userData.foeWall = w;
  walls.push(w);
  if (!s) sfx.barrier();
}
// Duels: their barrier stops your shots, grenades and mauls, and you can't walk through it.
G.foeWalls = () => (G.duel ? walls.filter(w => w.foe && w.t > 0.3).map(w => w.m) : []);
G.foeWallAt = p => walls.some(w => { if (!w.foe || w.t < 0.3 || p.y < w.y0 || p.y > w.y0 + w.h) return false; const [a, b] = local(w, p.x, p.z); return Math.abs(a) < w.hw && Math.abs(b) < w.ht + 0.35; });
export function wearWall(w, dmg) {
  w.hp -= dmg; w.flash = 1;
  if (w.hp <= 0) w.t = Math.min(w.t, 0.3);
}
export const myWall = id => walls.find(w => !w.foe && w.id === id);
function pushFromFoeWalls() {
  for (const w of walls) {
    if (!w.foe || w.t < 0.3 || P.pos.y > w.y0 + w.h || P.pos.y + 1.8 < w.y0) continue;
    const [a, b] = local(w, P.pos.x, P.pos.z), r = 0.45;
    if (Math.abs(a) < w.hw + r && Math.abs(b) < w.ht + r) {
      const push = (w.ht + r - Math.abs(b)) * (b >= 0 ? 1 : -1);
      P.pos.x += w.nx * push; P.pos.z += w.nz * push;
    }
  }
}
const local = (w, x, z) => { const dx = x - w.cx, dz = z - w.cz; return [dx * w.ux + dz * w.uz, dx * w.nx + dz * w.nz]; };

// ---------- thrown smoke orb and grenade ----------
const dirV = new THREE.Vector3();
function throwIt(kind) {
  camera.getWorldDirection(dirV);
  const m = new THREE.Mesh(orbGeo, kind === 'nade' ? nadeMat.clone() : smokeOrbMat);
  if (kind === 'nade') m.material.emissive.setHex(EC());
  m.castShadow = true;
  m.position.copy(eyePos()).addScaledVector(dirV, 0.6);
  m.position.y -= 0.15;
  scene.add(m);
  const v = dirV.clone().multiplyScalar(17).add(new THREE.Vector3(P.vel.x * 0.4, 4, P.vel.z * 0.4));
  const id = ++wallId;
  G.send('throw', { id, kind, p: m.position.toArray(), v: v.toArray() });
  thrown.push({ id, m, kind, v, fuse: kind === 'nade' ? 1.6 : 4, bounces: 0 });
  sfx.throwIt();
}
// The other player's throw flies here too, but only goes off when their game says so.
export function foeThrow(s) {
  const m = new THREE.Mesh(orbGeo, s.kind === 'nade' ? nadeMat.clone() : smokeOrbMat);
  if (s.kind === 'nade') m.material.emissive.setHex(ELEMENTS[s.el].color);
  m.castShadow = true; m.position.set(...s.p); scene.add(m);
  thrown.push({ foe: true, id: s.id, m, kind: s.kind, v: new THREE.Vector3(...s.v), fuse: 6, bounces: 0 });
}
export function foeLand(s) {
  const i = thrown.findIndex(t => t.foe && t.id === s.id);
  if (i >= 0) { const t = thrown[i]; scene.remove(t.m); if (t.kind === 'nade') t.m.material.dispose(); thrown.splice(i, 1); }
  const p = new THREE.Vector3(...s.p);
  if (s.kind === 'smoke') deploySmoke(p, s.el); else detonate(p, s.el);
}
function deploySmoke(pos, foeEl) {
  const g = new THREE.Group();
  for (let k = 0; k < 18; k++) {
    const tint = new THREE.Color(k % 2 ? 0xd8d4dc : 0xb8b2c0).lerp(new THREE.Color(foeEl ? ELEMENTS[foeEl].color : EC()), 0.25);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: tint, transparent: true, opacity: 0, depthWrite: false }));
    const a = rand(0, 6.28), r = rand(0, 2.6);
    s.position.set(Math.cos(a) * r, rand(0.4, 3.6), Math.sin(a) * r);
    const sc = rand(3.8, 6.2); s.scale.set(sc, sc, 1);
    s.userData.spin = rand(-0.2, 0.2);
    g.add(s);
  }
  g.position.set(pos.x, Math.max(0, pos.y - 0.3), pos.z);
  scene.add(g);
  smokes.push({ g, x: pos.x, y: g.position.y + 1.8, z: pos.z, R: 4.3, t: 9, max: 9, grow: 0 });
  sfx.smoke();
}

// ---------- hooks the drones use ----------
G.inSmoke = p => smokes.some(s => (p.x - s.x) ** 2 + (p.y - s.y) ** 2 + (p.z - s.z) ** 2 < (s.R * 0.95 * s.grow) ** 2);
G.visionBlocked = (A, B) => {
  for (const w of walls) {
    const [aA, bA] = local(w, A.x, A.z), [aB, bB] = local(w, B.x, B.z);
    if ((bA > 0) === (bB > 0)) continue;
    const t = bA / (bA - bB), a = aA + (aB - aA) * t, y = A.y + (B.y - A.y) * t;
    if (Math.abs(a) < w.hw && y > w.y0 && y < w.y0 + w.h) return true;
  }
  for (const s of smokes) {
    const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z, l2 = abx * abx + aby * aby + abz * abz || 1;
    const t = clamp(((s.x - A.x) * abx + (s.y - A.y) * aby + (s.z - A.z) * abz) / l2, 0, 1);
    const dx = A.x + abx * t - s.x, dy = A.y + aby * t - s.y, dz = A.z + abz * t - s.z;
    if (dx * dx + dy * dy + dz * dz < (s.R * s.grow) ** 2) return true;
  }
  return false;
};
G.boltBlockers.push((p, dmg) => {
  for (const w of walls) {
    if (p.y < w.y0 || p.y > w.y0 + w.h) continue;
    const [a, b] = local(w, p.x, p.z);
    if (Math.abs(a) < w.hw && Math.abs(b) < w.ht + 0.2) {
      w.hp -= dmg; w.flash = 1; sfx.barrierHit();
      sparks(p, 6, [w.m.material.color.getHex(), 0xffffff], 4, 0.3);
      if (w.hp <= 0) w.t = Math.min(w.t, 0.3);
      return true;
    }
  }
  return false;
});
G.pushWalls = (p, r) => {
  for (const w of walls) {
    if (p.y > w.y0 + w.h + r) continue;
    const [a, b] = local(w, p.x, p.z);
    if (Math.abs(a) < w.hw + r && Math.abs(b) < w.ht + r) {
      const push = (w.ht + r - Math.abs(b)) * (b >= 0 ? 1 : -1);
      p.x += w.nx * push; p.z += w.nz * push;
    }
  }
};

// ---------- update ----------
export function updateAbilities(dt) {
  for (let i = 0; i < 4; i++) {
    if (AB.cd[i] > 0) { AB.cd[i] -= dt; if (AB.cd[i] <= 0) { AB.cd[i] = 0; sfx.ready(); } }
  }
  if (G.duel) pushFromFoeWalls();
  for (let i = rifts.length - 1; i >= 0; i--) {
    const r = rifts[i]; r.t -= dt;
    const fade = Math.min(1, r.t, (r.max - r.t) * 4);
    r.ring.material.opacity = (0.4 + 0.2 * Math.sin(G.time * 5)) * fade;
    r.disc.material.opacity = 0.07 * fade;
    r.col.material.opacity = 0.045 * fade;
    r.ring.rotation.z += dt * 0.5;
    const gp = r.g.position;
    if (!r.foe && P.hp > 0 && Math.hypot(P.pos.x - gp.x, P.pos.z - gp.z) < 3.4 && P.pos.y > gp.y - 0.5 && P.pos.y < gp.y + 3) {
      P.hp = Math.min(G.mods.maxHp, P.hp + 15 * dt);
    }
    r.tick -= dt;
    if (r.tick <= 0) {
      r.tick = 0.06;
      const a = rand(0, 6.28), d = rand(0, 3.2);
      sparks({ x: gp.x + Math.cos(a) * d, y: gp.y + 0.1, z: gp.z + Math.sin(a) * d }, 1, [r.light, 0xffffff], 6, 0.6, 9);
    }
    if (r.t <= 0) { scene.remove(r.g); r.g.traverse(o => o.material && o.material.dispose()); rifts.splice(i, 1); }
  }
  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i]; w.t -= dt;
    w.grow = Math.min(1, w.grow + dt * 5);
    w.flash = Math.max(0, w.flash - dt * 5);
    const fade = Math.min(1, w.t * 2);
    w.m.material.opacity = (0.3 + 0.5 * w.flash) * fade * w.grow;
    w.m.scale.set(1, w.grow, 1);
    hexTex.offset.y = G.time * 0.1;
    if (w.t <= 0) { scene.remove(w.m); w.m.material.dispose(); walls.splice(i, 1); }
  }
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i]; s.t -= dt;
    s.grow = Math.min(1, s.grow + dt * 2.5);
    const op = 0.88 * Math.min(s.grow, s.t / 1.2);
    for (const c of s.g.children) { c.material.opacity = Math.max(0, op); c.material.rotation += c.userData.spin * dt; }
    if (s.t <= 0) { scene.remove(s.g); s.g.children.forEach(c => c.material.dispose()); smokes.splice(i, 1); }
  }
  for (let i = thrown.length - 1; i >= 0; i--) {
    const t = thrown[i], p = t.m.position;
    t.fuse -= dt; t.v.y -= 20 * dt;
    const nx = p.x + t.v.x * dt, nz = p.z + t.v.z * dt;
    let ny = p.y + t.v.y * dt, hit = false;
    if (heightAt(nx, nz) > ny) {
      hit = true;
      if (heightAt(nx, p.z) > ny) t.v.x *= -0.45; else p.x = nx;
      if (heightAt(p.x, nz) > ny) t.v.z *= -0.45; else p.z = nz;
      if (heightAt(p.x, p.z) > ny) { ny = heightAt(p.x, p.z) + 0.16; t.v.y = Math.abs(t.v.y) * 0.4; }
    } else { p.x = nx; p.z = nz; }
    if (ny < 0.16) { ny = 0.16; t.v.y *= -0.45; t.v.x *= 0.7; t.v.z *= 0.7; hit = true; }
    p.y = ny;
    if (hit && t.kind === 'nade' && t.bounces++ < 4) sfx.bounce();
    let go = false;
    if (t.foe) { if (t.fuse <= 0) { scene.remove(t.m); if (t.kind === 'nade') t.m.material.dispose(); thrown.splice(i, 1); } continue; }
    if (t.kind === 'smoke') go = hit || t.fuse <= 0;
    else go = t.fuse <= 0 || drones.some(d => !d.dead && !d.demo && d.c.distanceTo(p) < d.r + 0.6);
    if (!go && G.duel) go = G.foeWallAt(p);
    if (go) {
      G.send('land', { id: t.id, kind: t.kind, p: p.toArray() });
      scene.remove(t.m); thrown.splice(i, 1);
      if (t.kind === 'smoke') deploySmoke(p.clone());
      else { t.m.material.dispose(); detonate(p.clone()); }
    }
  }
  for (let i = vortices.length - 1; i >= 0; i--) {
    const v = vortices[i]; v.t -= dt;
    v.m.rotation.y += dt * 4; v.m.scale.setScalar(1 + 0.15 * Math.sin(G.time * 12));
    v.acc += dt;
    if (v.foe) { // theirs pulls you in
      const dx = v.p.x - P.pos.x, dz = v.p.z - P.pos.z, dd = Math.hypot(dx, dz);
      if (P.hp > 0 && dd < 6.5 && dd > 0.6) { P.vel.x += dx / dd * dt * 40; P.vel.z += dz / dd * dt * 40; }
    } else for (const d of drones) {
      if (d.dead || d.demo || d.type === 'boss' || d.type === 'bell') continue;
      const gp = d.g.position, dx = v.p.x - gp.x, dz = v.p.z - gp.z, dd = Math.hypot(dx, dz);
      if (!d.remote && dd < 6.5 && dd > 0.6) { gp.x += dx / dd * dt * 5; gp.z += dz / dd * dt * 5; d.slowT = 0.5; }
      if (dd < 6.5 && v.acc > 0.4) damageDrone(d, 0.7 * G.mods.dmg, { src: 'nade', el: 'null', point: d.c });
    }
    if (v.acc > 0.4) v.acc = 0;
    if (Math.random() < 0.7) sparks({ x: v.p.x + rand(-3, 3), y: v.p.y + rand(0, 2), z: v.p.z + rand(-3, 3) }, 1, [ELEMENTS.null.color, 0xffffff], 2, 0.4);
    if (v.t <= 0) {
      scene.remove(v.m); v.m.material.dispose(); vortices.splice(i, 1);
      explode(v.p, 3.5, 0, { hurtsPlayer: false, droneDmg: 4 * G.mods.dmg, color: ELEMENTS.null.color, size: 1.8, el: 'null', src: 'nade', visual: v.foe });
    }
  }
}

// Grenades take on your attunement.
const vortexGeo = new THREE.TorusKnotGeometry(0.5, 0.12, 48, 6);
function detonate(p, foeEl) {
  const foe = !!foeEl, el = foeEl || EL(), c = ELEMENTS[el].color;
  explode(p, 4.4, 0, { hurtsPlayer: false, droneDmg: (el === 'null' ? 3 : 7) * G.mods.dmg, size: 2, color: c, el, src: 'nade', visual: foe });
  if (foe && el !== 'null') return;
  if (el === 'spark') {
    for (const d of nearest(p, 3, 10)) { arc(p, d.c, c); damageDrone(d, 2.5 * G.mods.dmg, { el, src: 'nade', point: d.c }); }
  } else if (el === 'flare') {
    for (const d of drones) if (!d.dead && !d.demo && d.c.distanceTo(p) < 5.5) { d.burn = Math.max(d.burn, 4); d.burnDps = 1.5 * G.mods.dmg; }
  } else {
    const m = new THREE.Mesh(vortexGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(p); m.position.y = Math.max(1, p.y);
    scene.add(m);
    vortices.push({ foe, m, p: m.position, t: 2.2, acc: 0 });
    sfx.vortex();
  }
}
