// Player movement: run and sprint, crouch and slide, jump, double jump and glide, mantling onto ledges,
// dash (with a moment of invulnerability), rune pads.
import { G, clamp, rand } from './core.js';
import { L, S } from './level.js';
import { sfx } from './audio.js';
import { sparks } from './fx.js';

export const EYE = 1.6, PR = 0.45;
export const P = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0,
  hp: 100, onGround: true, bobT: 0, crouch: 0,
  dashCd: 0, dashT: 0, dashDir: new THREE.Vector3(), iframes: 0,
  slideT: 0, slideCd: 0, padCd: 0, moving: false, air2: false, jumpHeld: false, gliding: false,
  sprint: false, sprintT: 0, crouching: false, cHeld: false, mantle: null,
};

export function resetPlayer() {
  P.pos.set(L.start.x, 0, L.start.z); P.vel.set(0, 0, 0); P.vy = 0;
  P.yaw = 0; P.pitch = 0; P.hp = G.mods.maxHp; P.sinceHurt = 0; P.onGround = true;
  P.dashCd = P.dashT = P.iframes = P.slideT = P.slideCd = P.padCd = P.crouch = 0;
  P.air2 = P.gliding = P.sprint = P.crouching = P.cHeld = false; P.sprintT = 0; P.mantle = null;
}
export const eyeY = () => P.pos.y + EYE - P.crouch * 0.75;
export const eyePos = (v = new THREE.Vector3()) => v.set(P.pos.x, eyeY(), P.pos.z);
export const dashMax = () => 1.1 * G.mods.dashCd;

function resolve(p) {
  let ground = 0;
  for (const b of L.boxes) {
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= PR * PR) continue;
    if (p.y >= b.h - 0.4) { ground = Math.max(ground, b.h); continue; }
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (PR - d) / d; p.x += dx * k; p.z += dz * k; }
    else {
      const l = p.x - b.x0, r = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z, m = Math.min(l, r, t, bt);
      if (m === l) p.x = b.x0 - PR; else if (m === r) p.x = b.x1 + PR; else if (m === t) p.z = b.z0 - PR; else p.z = b.z1 + PR;
    }
  }
  return ground;
}

// Can you climb onto something just ahead? Returns the spot on top of it.
const mv = new THREE.Vector3();
function ledgeAhead(dx, dz) {
  for (const reach of [0.75, 1.05]) {
    const ax = P.pos.x + dx * reach, az = P.pos.z + dz * reach;
    let top = 0;
    for (const b of L.boxes) if (ax + 0.2 > b.x0 && ax - 0.2 < b.x1 && az + 0.2 > b.z0 && az - 0.2 < b.z1) top = Math.max(top, b.h);
    const rise = top - P.pos.y;
    if (rise < 0.3 || rise > 1.9) continue;
    // room to stand: nothing taller where you would land
    const tx = P.pos.x + dx * (reach + 0.35), tz = P.pos.z + dz * (reach + 0.35);
    let clear = !G.duel || (tx > L.ox + S && tx < L.ox + (L.W - 1) * S && tz > L.oz + S && tz < L.oz + (L.D - 1) * S);
    for (const b of L.boxes) if (b.h > top + 0.45 && tx + PR > b.x0 && tx - PR < b.x1 && tz + PR > b.z0 && tz - PR < b.z1) { clear = false; break; }
    if (clear) return mv.set(tx, top, tz);
  }
  return null;
}

export function updatePlayer(dt) {
  const k = G.keys, T = G.touch;
  if (k.ArrowLeft) P.yaw += 2.4 * dt;
  if (k.ArrowRight) P.yaw -= 2.4 * dt;
  let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + T.my;
  let s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + T.mx;
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  let wx = -sy * f + cy * s, wz = -cy * f - sy * s;
  const len = Math.hypot(wx, wz);
  if (len > 1) { wx /= len; wz /= len; }
  P.moving = len > 0.1;

  // mantling: a short climb that takes over movement
  if (P.mantle) {
    const m = P.mantle; m.t += dt;
    const u = Math.min(1, m.t / 0.35), up = Math.min(1, u / 0.6), fw = Math.max(0, (u - 0.4) / 0.6);
    P.pos.set(m.fx + (m.tx - m.fx) * fw, m.fy + (m.ty - m.fy) * (1 - (1 - up) * (1 - up)), m.fz + (m.tz - m.fz) * fw);
    P.vel.set(0, 0, 0); P.vy = 0;
    if (u >= 1) { P.mantle = null; P.onGround = true; P.air2 = false; P.pos.y = m.ty; P.vel.set(m.dx * 4, 0, m.dz * 4); }
    P.crouch += (0 - P.crouch) * Math.min(1, dt * 14);
    P.iframes = Math.max(0, P.iframes - dt);
    return;
  }

  // sprint: hold Shift while moving forward; firing or aiming stops it
  const shift = k.ShiftLeft || k.ShiftRight || T.my > 0.92;
  P.sprint = shift && f > 0.5 && P.slideT <= 0 && P.dashT <= 0 && !G.firing && !G.aim && !P.crouching && G.superBlocks !== 'lance';
  P.sprintT += ((P.sprint ? 1 : 0) - P.sprintT) * Math.min(1, dt * 8);
  const speed = 7 * G.mods.speed * G.moveMul * G.slowMul * (P.sprint ? 1.55 : 1) * (P.crouching ? 0.55 : 1);

  // dash (Alt, a double tap of Shift, or the touch button)
  P.dashCd = Math.max(0, P.dashCd - dt);
  if ((G.dashReq || T.dash) && P.dashCd <= 0) {
    if (P.moving) P.dashDir.set(wx, 0, wz).normalize(); else P.dashDir.set(-sy, 0, -cy);
    P.dashT = 0.17; P.dashCd = dashMax(); P.iframes = 0.3; P.slideT = 0;
    G.fovKick = 1; sfx.dash();
  }
  G.dashReq = false; T.dash = false;
  // C: slide out of a sprint, otherwise crouch while held
  P.slideCd = Math.max(0, P.slideCd - dt);
  const cNow = !!(k.KeyC || T.slide), cPress = cNow && !P.cHeld;
  P.cHeld = cNow; T.slide = false;
  const fast = Math.hypot(P.vel.x, P.vel.z) > 8.2;
  if (cPress && P.onGround && P.moving && (P.sprint || fast || T.my !== 0) && P.slideT <= 0 && P.slideCd <= 0 && P.dashT <= 0) {
    P.slideT = 0.8; P.slideCd = 0.9;
    const sp = Math.max(7 * G.mods.speed * 1.95, Math.hypot(P.vel.x, P.vel.z) * 1.15);
    const d = Math.hypot(wx, wz) || 1;
    P.vel.x = wx / d * sp; P.vel.z = wz / d * sp; sfx.slide(); P.sprint = false;
  }
  P.crouching = cNow && P.slideT <= 0 && P.onGround && !T.my;

  if (P.dashT > 0) {
    P.dashT -= dt;
    P.vel.x = P.dashDir.x * 26; P.vel.z = P.dashDir.z * 26;
    if (P.dashT <= 0) { P.vel.x *= 0.35; P.vel.z *= 0.35; }
  } else if (P.slideT > 0) {
    P.slideT -= dt;
    const fr = Math.max(0, 1 - dt * 1.5);
    P.vel.x *= fr; P.vel.z *= fr;
    P.vel.x += wx * speed * dt * 1.2; P.vel.z += wz * speed * dt * 1.2;
    if (Math.random() < dt * 30) sparks({ x: P.pos.x + rand(-0.3, 0.3), y: P.pos.y + 0.05, z: P.pos.z + rand(-0.3, 0.3) }, 1, [0xc8b090, 0xffe2a0], 2, 0.35, 0.8);
    if (!P.onGround) P.slideT = 0;
  } else {
    const a = Math.min(1, dt * (P.onGround ? 12 : P.gliding ? 6 : 4.5));
    P.vel.x += (wx * speed - P.vel.x) * a; P.vel.z += (wz * speed - P.vel.z) * a;
  }
  P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;

  const jd = !!(k.Space || T.jump), pressed = jd && !P.jumpHeld;
  P.jumpHeld = jd; T.jump = false;
  if (pressed && P.onGround) {
    P.vy = 8; P.onGround = false;
    if (P.slideT > 0) { P.slideT = 0; P.vy = 8.5; }
    sfx.jump();
  } else if (pressed && !P.air2 && P.dashT <= 0) { // a second jump in the air
    P.air2 = true; P.vy = 8.5; sfx.doubleJump();
    sparks({ x: P.pos.x, y: P.pos.y, z: P.pos.z }, 12, [0xffe2a0, 0xffffff], 4, 0.4, 2);
  }
  P.vy -= 24 * G.grav * dt;
  // holding jump while falling after the double jump glides
  P.gliding = !P.onGround && P.air2 && jd && P.vy < 0;
  if (P.gliding) P.vy = Math.max(P.vy, -1.8 * G.grav);
  if (P.dashT > 0 && P.vy < 0) P.vy *= 0.5;
  P.pos.y += P.vy * dt;
  if (G.duel) { // nobody leaves a duel over the walls
    P.pos.x = clamp(P.pos.x, L.ox + S + PR, L.ox + (L.W - 1) * S - PR);
    P.pos.z = clamp(P.pos.z, L.oz + S + PR, L.oz + (L.D - 1) * S - PR);
  }
  const ground = resolve(P.pos);
  if (P.pos.y <= ground) { P.pos.y = ground; P.vy = 0; P.onGround = true; P.air2 = false; } else P.onGround = false;

  // in the air, pushing forward into a ledge: climb it
  if (!P.onGround && f > 0.4 && P.vy < 5 && P.dashT <= 0) {
    const fl = Math.hypot(wx, wz) || 1, dx = -sy, dz = -cy;
    if ((wx * dx + wz * dz) / fl > 0.6) {
      const top = ledgeAhead(dx, dz);
      if (top) {
        P.mantle = { t: 0, fx: P.pos.x, fy: P.pos.y, fz: P.pos.z, tx: top.x, ty: top.y, tz: top.z, dx, dz };
        P.slideT = 0; P.gliding = false; sfx.jump(); G.gesture = { kind: 'mantle', t: 0 };
      }
    }
  }

  // jump pads
  P.padCd = Math.max(0, P.padCd - dt);
  if (P.onGround && P.padCd <= 0 && P.pos.y < 0.3) {
    for (const pad of L.pads) {
      if (Math.hypot(pad.x - P.pos.x, pad.z - P.pos.z) < 1.25) {
        P.vy = G.grav < 1 ? 12 : 15.5; P.onGround = false; P.padCd = 0.5; P.air2 = false; sfx.pad();
        sparks({ x: pad.x, y: 0.3, z: pad.z }, 14, [L.arena.rune, 0xffffff], 6, 0.5, 3);
        break;
      }
    }
  }

  P.crouch += ((P.slideT > 0 ? 1 : P.crouching ? 0.6 : 0) - P.crouch) * Math.min(1, dt * 14);
  P.iframes = Math.max(0, P.iframes - dt);
  if (P.onGround && P.moving && P.slideT <= 0) P.bobT += dt * (P.sprint ? 13 : 10) * G.mods.speed;
}

export function hurtPlayer(n, from) {
  if (G.state !== 'play' || P.iframes > 0 || P.hp <= 0) return false;
  n *= G.playerDmgMul();
  P.hp = Math.max(0, P.hp - n); P.sinceHurt = 0;
  G.hurtT = 1; G.shake = Math.max(G.shake, 0.25 + n / 80); sfx.hurt();
  if (from) {
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    G.hurtDir = Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy);
    G.hurtDirT = 1;
  }
  if (P.hp <= 0) G.onDeath();
  return true;
}
