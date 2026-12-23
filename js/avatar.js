// Your Wayfarer: an armored figure with a cape. Seen on the menu and from behind during supers.
import { G, scene, ELEMENTS } from './core.js';
import { L, groundUnder } from './level.js';
import { P } from './player.js';
import { makeRig, poseRig, part, box, tube } from './rig.js';

const armor = new THREE.MeshStandardMaterial({ color: 0x8a909c, metalness: 0.45, roughness: 0.45, emissive: 0x16181e });
const cloth = new THREE.MeshStandardMaterial({ color: 0x3a3844, roughness: 0.95 });
const dark = new THREE.MeshStandardMaterial({ color: 0x17161c, roughness: 0.8 });
const gold = new THREE.MeshStandardMaterial({ color: 0xc9a45a, metalness: 0.8, roughness: 0.35 });
const accentBase = new THREE.MeshStandardMaterial({ color: 0xb8502a, metalness: 0.35, roughness: 0.5 });
const visorBase = new THREE.MeshBasicMaterial({ color: 0x6fd3ff });
const capeBase = new THREE.MeshStandardMaterial({ color: 0x8a3040, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x1a0608 });
const sphere = (r, ws = 14, hs = 10, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, ts, tl);

// Everyone gets their own accent, visor and cape colors.
export function makeWayfarer() {
  const accent = accentBase.clone(), visor = visorBase.clone(), capeM = capeBase.clone();
  const root = new THREE.Group();
  const rig = makeRig({ leg: 0.95, thigh: 0.48, shin: 0.47, hipW: 0.13, torso: 0.6, shW: 0.21, upper: 0.31, fore: 0.29, headR: 0.15, limbR: 0.078 }, { body: armor, limb: cloth, dark });
  root.add(rig.root);
  // chest plate, belt and a sash in your finish color
  box(rig.spine, 0.5, 0.36, 0.38, armor, 0, 0.42, 0.01);
  box(rig.spine, 0.3, 0.2, 0.04, accent, 0, 0.44, 0.2);
  box(rig.spine, 0.06, 0.05, 0.03, visor, 0, 0.36, 0.22);
  tube(rig.spine, 0.22, 0.24, 0.08, gold, 0, 0.06, 0, 10);
  box(rig.hips, 0.16, 0.34, 0.04, cloth, 0, -0.2, 0.17).rotation.x = 0.08;
  // pauldrons
  for (const a of rig.arms) {
    const s = a === rig.arms[0] ? -1 : 1;
    const pd = part(a.sh, sphere(0.15, 12, 8, 0, Math.PI / 2), armor, s * 0.02, 0.04, 0); pd.scale.set(1.05, 0.8, 1.1);
    box(a.sh, 0.2, 0.03, 0.2, accent, s * 0.03, 0.01, 0);
    box(a.el, 0.11, 0.18, 0.11, armor, 0, -0.14, 0);
  }
  // shins and boots
  for (const lg of rig.legs) box(lg.knee, 0.13, 0.26, 0.14, armor, 0, -0.2, 0.02);
  // helmet: dome, faceplate, visor, a gold crest
  const helm = part(rig.head, sphere(0.17), armor, 0, 0.02, 0); helm.scale.set(1, 1.05, 1.08);
  box(rig.head, 0.24, 0.16, 0.08, armor, 0, -0.04, 0.12);
  const vis = box(rig.head, 0.2, 0.045, 0.03, visor, 0, 0.0, 0.17);
  box(rig.head, 0.025, 0.12, 0.2, gold, 0, 0.16, -0.02);
  box(rig.head, 0.18, 0.1, 0.12, dark, 0, -0.12, 0.02);
  // a short rifle
  const gun = new THREE.Group();
  box(gun, 0.07, 0.1, 0.55, dark, 0, 0, 0.12);
  box(gun, 0.06, 0.06, 0.2, accent, 0, 0.06, 0.05);
  box(gun, 0.05, 0.14, 0.06, dark, 0, -0.1, -0.02);
  gun.position.set(0, -0.08, 0.05);
  rig.arms[0].hand.add(gun);
  // cape: three hinged panels from the shoulders
  const cape = [];
  let parent = rig.spine;
  for (let k = 0; k < 3; k++) {
    const hinge = new THREE.Group();
    hinge.position.set(0, k === 0 ? 0.56 : -0.36, k === 0 ? -0.2 : 0);
    parent.add(hinge);
    const w = 0.46 + k * 0.05;
    const pnl = box(hinge, w, 0.37, 0.02, capeM, 0, -0.18, 0);
    if (k === 2) box(hinge, w, 0.03, 0.025, gold, 0, -0.35, 0);
    void pnl;
    cape.push(hinge); parent = hinge;
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  root.visible = false;
  scene.add(root);
  return { root, rig, gun, cape, accent, visor, capeM, speedS: 0, capeLag: 0, throwT: 0, lastYaw: 0, show: false };
}
export const avatar = makeWayfarer();
const { root, rig, gun } = avatar;
export const throwSwing = (w = avatar) => { w.throwT = 0.35; };

export function setLook(attune, finishHex, w = avatar) {
  w.visor.color.setHex(ELEMENTS[attune] ? ELEMENTS[attune].color : 0x6fd3ff);
  if (finishHex != null) w.accent.color.setHex(finishHex);
}

const hv = new THREE.Vector3();
export function handWorld(out = hv, w = avatar) {
  w.root.updateMatrixWorld(true);
  return w.rig.arms[0].hand.getWorldPosition(out);
}

// mode: 'menu' | 'third' | 'hidden'; pose: 'run' | 'cast' | 'maul' | 'lance'
export function updateAvatar(dt, mode, pose = 'run') {
  root.visible = mode !== 'hidden';
  if (!root.visible) return;
  const t = G.time;
  if (mode === 'menu') {
    root.position.set(L.start.x, groundUnder(L.start.x, L.start.z, 0.4), L.start.z);
    root.rotation.y = 0.35;
    gun.visible = true;
    poseRig(rig, { hold: 'none', t, armR: [0.55, 0.15, -0.9], armL: [0.12, -0.08, -0.35], pitch: -0.1 });
    rig.spine.rotation.x = 0.02 + Math.sin(t * 1.4) * 0.015;
    rig.head.rotation.y = Math.sin(t * 0.4) * 0.25;
    capeSway(avatar, dt, 0);
    return;
  }
  poseWayfarer(avatar, dt, P, pose);
}
// s is anything shaped like the player: pos, vel, yaw, pitch, onGround, crouch, slideT, sprint, and fall (0 to 1) when beaten
export function poseWayfarer(w, dt, s, pose = 'run') {
  const { root, rig, gun } = w, t = G.time;
  rig.head.rotation.y = 0;
  root.position.copy(s.pos);
  root.rotation.y = s.yaw + Math.PI;
  const spd = Math.hypot(s.vel.x, s.vel.z);
  w.speedS += (spd - w.speedS) * Math.min(1, dt * 8);
  // walk forward or back depending on which way you move relative to where you face
  const fwd = -Math.sin(s.yaw) * s.vel.x - Math.cos(s.yaw) * s.vel.z;
  rig.phase += (fwd >= -0.5 ? 1 : -1) * w.speedS * dt * 2.2 / rig.d.leg;
  w.throwT = Math.max(0, w.throwT - dt);
  const pitch = s.pitch;
  const o = {
    walk: Math.min(1.4, w.speedS / 7), phase: rig.phase, t, pitch: pitch * 0.6,
    air: s.onGround ? 0 : 1, crouch: s.slideT > 0 ? 1 : s.crouch * 0.6, lean: s.slideT > 0 ? -0.35 : s.sprint ? 0.2 : 0,
  };
  gun.visible = pose === 'run';
  if (pose === 'cast') { o.armR = [2.7, 0.3, -0.2]; o.armL = [2.7, -0.3, -0.2]; o.walk = 0; o.lean = -0.15; }
  else if (pose === 'maul') {
    const sw = w.throwT > 0 ? w.throwT / 0.35 : 0;
    o.armR = sw > 0 ? [1.2 + sw * 1.9, 0.2, -0.3 - sw * 0.6] : [2.4, 0.35, -1.2];
    o.armL = [1.1 + pitch, -0.5, -0.6];
  } else if (pose === 'lance') { o.armR = [1.55 + pitch, 0.1, -0.05]; o.armL = [1.5 + pitch, -0.35, -0.3]; o.lean = 0.12; }
  else o.hold = 'rifle';
  if (s.fall) { o.fall = s.fall; o.air = 0; o.walk = 0; }
  poseRig(rig, o);
  const turn = s.yaw - w.lastYaw; w.lastYaw = s.yaw;
  capeSway(w, dt, w.speedS + Math.abs(turn) * 30 + (s.onGround ? 0 : 4));
}
function capeSway(w, dt, energy) {
  w.capeLag += (energy - w.capeLag) * Math.min(1, dt * 4);
  const { cape } = w, t = G.time, e = Math.min(10, w.capeLag);
  cape[0].rotation.x = 0.08 + e * 0.06 + Math.sin(t * 2.2) * 0.03;
  cape[1].rotation.x = 0.05 + e * 0.035 + Math.sin(t * 2.6 + 1) * 0.05;
  cape[2].rotation.x = 0.04 + e * 0.025 + Math.sin(t * 3.1 + 2) * 0.07;
  cape[1].rotation.z = Math.sin(t * 1.7) * 0.03;
}
