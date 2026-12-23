// Light aim assist, always on. Turning slows down a little near an enemy, and while you move or aim
// the view follows part of their sideways movement. It never bends shots and never moves up to the head.
import { G, isTouch, camera } from './core.js';
import { profile } from './save.js';
import { P, eyePos } from './player.js';
import { W, WEAPONS } from './weapons.js';
import { drones } from './enemies.js';
import { losClear } from './level.js';

const CONE = 3 * Math.PI / 180, RANGE = 40; // how far outside the body it reaches (at normal zoom), and how far away
const SLOW = isTouch ? 0.6 : 0.35, PULL = isTouch ? 0.4 : 0.2;
const NO_PULL = ['sniper', 'rail'];
const to = new THREE.Vector3(), aim = new THREE.Vector3();
let target = null, px = 0, pz = 0, lookT = 0;

G.aimSlow = 1;
export const looked = () => { lookT = 0.25; };
export function resetAssist() { target = null; G.aimSlow = 1; }

export function updateAssist(dt) {
  lookT = Math.max(0, lookT - dt);
  const eye = eyePos(), cp = Math.cos(P.pitch), cone = CONE * camera.fov / profile.settings.fov;
  aim.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
  let best = null, k = 0;
  for (const d of drones) {
    if (d.dead || d.demo) continue;
    const dist = to.subVectors(d.c, eye).length();
    if (dist > RANGE || dist < 0.5) continue;
    const off = Math.max(0, aim.angleTo(to) - Math.atan(d.r / dist)), n = 1 - off / cone;
    if (n > k && losClear(eye, d.c) && !G.visionBlocked(eye, d.c)) { best = d; k = n; }
  }
  G.aimSlow += (1 - SLOW * k - G.aimSlow) * Math.min(1, dt * 15);
  if (best && best === target && !NO_PULL.includes(WEAPONS[W.cur].id) && (P.moving || lookT > 0 || W.aimT > 0.5)) {
    const jump = Math.hypot(best.c.x - px, best.c.z - pz); // a blink or a respawn is not something to follow
    let turn = Math.atan2(eye.x - best.c.x, eye.z - best.c.z) - Math.atan2(eye.x - px, eye.z - pz);
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (jump < 1) P.yaw += turn * PULL * k;
  }
  target = best;
  if (best) { px = best.c.x; pz = best.c.z; }
}
