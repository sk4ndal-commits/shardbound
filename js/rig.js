// Jointed low-poly bodies, posed in code: used by the Choir's walkers and by your own character.
// A rig faces +z. Its right side is -x, so arms[0] is the right arm and arms[1] the left.
const geoCache = {};
const cyl = (rt, rb, len, seg = 7) => geoCache[`c${rt}_${rb}_${len}_${seg}`] || (geoCache[`c${rt}_${rb}_${len}_${seg}`] = new THREE.CylinderGeometry(rt, rb, len, seg));
const boxG = (x, y, z) => geoCache[`b${x}_${y}_${z}`] || (geoCache[`b${x}_${y}_${z}`] = new THREE.BoxGeometry(x, y, z));
export const G3 = () => new THREE.Group();
export function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
export const box = (parent, sx, sy, sz, mat, x, y, z) => part(parent, boxG(sx, sy, sz), mat, x, y, z);
export const tube = (parent, rt, rb, len, mat, x, y, z, seg) => part(parent, cyl(rt, rb, len, seg), mat, x, y, z);
const limb = (parent, len, rt, rb, mat) => tube(parent, rt, rb, len, mat, 0, -len / 2, 0);

// d: leg (hip height), thigh, shin, hipW, torso, shW, upper, fore, headR, limbR
// M: body, limb, dark (materials)
export function makeRig(d, M) {
  const root = G3(), hips = G3();
  hips.position.y = d.leg; root.add(hips);
  box(hips, d.hipW * 2 + d.limbR * 2.4, 0.2, d.limbR * 3.4, M.body, 0, 0, 0);
  const legs = [-1, 1].map(s => {
    const hip = G3(); hip.position.set(s * d.hipW, -0.05, 0); hips.add(hip);
    limb(hip, d.thigh, d.limbR * 1.2, d.limbR, M.limb);
    const knee = G3(); knee.position.y = -d.thigh; hip.add(knee);
    limb(knee, d.shin, d.limbR, d.limbR * 0.8, M.limb);
    box(knee, d.limbR * 2.2, 0.09, d.limbR * 4, M.dark, 0, -d.shin + 0.02, d.limbR);
    return { hip, knee };
  });
  const spine = G3(); spine.position.y = 0.06; hips.add(spine);
  const chest = box(spine, d.shW * 2, d.torso, d.limbR * 4.2, M.body, 0, d.torso / 2, 0);
  const neck = G3(); neck.position.y = d.torso; spine.add(neck);
  const head = G3(); head.position.y = 0.05 + d.headR; neck.add(head);
  const arms = [-1, 1].map(s => {
    const sh = G3(); sh.rotation.order = 'YXZ'; sh.position.set(s * (d.shW + d.limbR * 0.6), d.torso - 0.07, 0); spine.add(sh);
    limb(sh, d.upper, d.limbR, d.limbR * 0.9, M.limb);
    const el = G3(); el.position.y = -d.upper; sh.add(el);
    limb(el, d.fore, d.limbR * 0.9, d.limbR * 0.8, M.limb);
    const hand = G3(); hand.position.y = -d.fore; el.add(hand);
    box(hand, d.limbR * 1.6, d.limbR * 1.8, d.limbR * 1.6, M.dark, 0, -d.limbR * 0.6, 0);
    return { sh, el, hand };
  });
  return { root, hips, spine, chest, neck, head, legs, arms, d, phase: Math.random() * 6 };
}

const lerp = (a, b, t) => a + (b - a) * t;
// p: walk (0..1.4), phase, hold ('rifle'|'staff'|'cannon'|'none'|'shield'), pitch, lean, flinch, knock,
//    crouch, air, fall, fallDir, t (time), and optional overrides armR/armL: [shoulderX, shoulderY, elbowX]
export function poseRig(r, p) {
  const w = Math.min(1.4, p.walk || 0), ph = p.phase || 0, cr = p.crouch || 0, air = p.air || 0, fall = p.fall || 0;
  for (let k = 0; k < 2; k++) {
    const o = k ? Math.PI : 0, sw = Math.sin(ph + o);
    const L = r.legs[k];
    L.hip.rotation.x = lerp(-sw * 0.62 * w - cr * 1.0, -0.7 + k * 0.5, air);
    L.knee.rotation.x = lerp((0.08 + 0.95 * Math.max(0, Math.cos(ph + o + 0.5))) * w + cr * 1.7, 1.1 - k * 0.4, air) + fall * 1.3;
    L.hip.rotation.z = 0;
  }
  const breathe = Math.sin((p.t || 0) * 2.1) * 0.02;
  r.hips.position.y = r.d.leg * (1 - 0.3 * cr) - Math.abs(Math.cos(ph)) * 0.05 * w - fall * r.d.leg * 0.45;
  r.hips.rotation.y = Math.sin(ph) * 0.12 * w;
  r.spine.rotation.x = 0.1 * w + (p.lean || 0) - (p.flinch || 0) * 0.5 + cr * 0.35 + breathe;
  r.spine.rotation.y = -r.hips.rotation.y;
  r.neck.rotation.x = -(p.knock || 0) * 0.8 - r.spine.rotation.x * 0.6 - (p.pitch || 0) * 0.4;
  const R = r.arms[0], Lf = r.arms[1], pitch = p.pitch || 0, swing = Math.sin(ph) * 0.55 * w;
  let rs, ls;
  switch (p.hold) {
    case 'rifle': rs = [1.45 + pitch, 0.18, -0.35]; ls = [1.35 + pitch, -0.6, -0.75]; break;
    case 'staff': rs = [1.4 + pitch, 0.1, -0.25]; ls = [0.5 - swing, 0, -0.4]; break;
    case 'cannon': rs = [1.5 + pitch, 0.08, -0.1]; ls = [0.25 - swing, -0.1, -0.5]; break;
    case 'shield': rs = [1.4 + pitch, 0.12, -0.2]; ls = [1.0, -0.7, -1.2]; break;
    default: rs = [-swing, 0.05, -0.2 - w * 0.3]; ls = [swing, -0.05, -0.2 - w * 0.3];
  }
  if (p.armR) rs = p.armR;
  if (p.armL) ls = p.armL;
  R.sh.rotation.set(-rs[0], rs[1], 0); R.el.rotation.x = rs[2];
  Lf.sh.rotation.set(-ls[0], ls[1], 0); Lf.el.rotation.x = ls[2];
  r.root.rotation.x = -fall * 1.42 * (p.fallDir || 1);
}
