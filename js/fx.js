// Visual effects: instanced sparks that bounce off walls, scorch marks, explosions, shockwaves, tracers.
import { scene, canvasTex, rand } from './core.js';
import { heightAt } from './level.js';

const dummy = new THREE.Object3D(), col = new THREE.Color();

// ---- sparks ----
const MAXP = 800;
const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial(), MAXP);
pm.frustumCulled = false;
pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const P = [];
dummy.scale.setScalar(0); dummy.updateMatrix();
for (let i = 0; i < MAXP; i++) {
  P.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, s: 0, on: false });
  pm.setMatrixAt(i, dummy.matrix); pm.setColorAt(i, col.setHex(0xffffff));
}
scene.add(pm);
let pi = 0, liveP = 0;

export function sparks(pos, n, colors, speed, life, up = 1.2) {
  for (let k = 0; k < n; k++) {
    const p = P[pi], idx = pi; pi = (pi + 1) % MAXP;
    if (!p.on) liveP++;
    let vx = rand(-1, 1), vy = rand(0, up), vz = rand(-1, 1);
    const l = Math.hypot(vx, vy, vz) || 1, sp = speed * rand(0.4, 1.2) / l;
    Object.assign(p, { x: pos.x, y: pos.y, z: pos.z, vx: vx * sp, vy: vy * sp, vz: vz * sp, t: 0, life: life * rand(0.6, 1.2), s: rand(0.6, 2), on: true });
    pm.setColorAt(idx, col.setHex(colors[k % colors.length]));
  }
  pm.instanceColor.needsUpdate = true;
}

function updateSparks(dt) {
  if (!liveP) return;
  for (let i = 0; i < MAXP; i++) {
    const p = P[i];
    if (!p.on) continue;
    p.t += dt;
    if (p.t >= p.life) {
      p.on = false; liveP--;
      dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix);
      continue;
    }
    p.vy -= 14 * dt;
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    let ny = p.y + p.vy * dt;
    if (heightAt(nx, nz) > ny) { // bounce off walls, crates and pallets
      if (heightAt(nx, p.z) > ny) p.vx *= -0.5; else p.x = nx;
      if (heightAt(p.x, nz) > ny) p.vz *= -0.5; else p.z = nz;
    } else { p.x = nx; p.z = nz; }
    if (ny < 0.06) { ny = 0.06; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
    p.y = ny;
    dummy.position.set(p.x, p.y, p.z);
    dummy.scale.setScalar(p.s * (1 - p.t / p.life));
    dummy.rotation.set(p.t * 9, p.t * 7, 0);
    dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix);
  }
  pm.instanceMatrix.needsUpdate = true;
}

// ---- scorch marks ----
const MAXD = 120;
const scorchTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(20,12,8,.9)'); gr.addColorStop(0.5, 'rgba(30,18,10,.55)'); gr.addColorStop(1, 'rgba(30,18,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
const dm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAXD);
dm.frustumCulled = false;
scene.add(dm);
let di = 0;
const Z = new THREE.Vector3(0, 0, 1);
export function scorch(point, normal, size) {
  dummy.position.copy(point).addScaledVector(normal, 0.02);
  dummy.quaternion.setFromUnitVectors(Z, normal);
  dummy.rotateZ(Math.random() * 6.28);
  dummy.scale.setScalar(size);
  dummy.updateMatrix();
  dm.setMatrixAt(di, dummy.matrix); di = (di + 1) % MAXD;
  dm.instanceMatrix.needsUpdate = true;
  dummy.rotation.set(0, 0, 0);
}
function clearScorch() {
  dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
  for (let i = 0; i < MAXD; i++) dm.setMatrixAt(i, dummy.matrix);
  dm.instanceMatrix.needsUpdate = true;
}

// ---- explosions, shockwaves, tracers ----
const blobs = [];
const sphere = new THREE.SphereGeometry(1, 16, 12);
const torus = new THREE.TorusGeometry(1, 0.08, 6, 40);
const beam = new THREE.BoxGeometry(1, 1, 1);
const addMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

export function boom(pos, size, color = 0xffb04a) {
  const m = new THREE.Mesh(sphere, addMat(color)); m.position.copy(pos); scene.add(m);
  blobs.push({ m, t: 0, dur: 0.4, kind: 'boom', size });
  sparks(pos, Math.round(14 + size * 8), [0xff8a2a, 0x3a3330, 0xe0a83f, 0xffe0a0], 6 + size * 2.5, 1.1);
}
export function shockwave(pos, radius, color = 0xffe0a0) {
  const m = new THREE.Mesh(torus, addMat(color));
  m.position.set(pos.x, 0.25, pos.z); m.rotation.x = Math.PI / 2; scene.add(m);
  blobs.push({ m, t: 0, dur: 0.45, kind: 'ring', size: radius });
}
export function tracer(a, b, color = 0xffe0a0, width = 0.035, dur = 0.07) {
  const len = a.distanceTo(b); if (len < 0.05) return;
  const m = new THREE.Mesh(beam, addMat(color));
  m.position.copy(a).lerp(b, 0.5); m.lookAt(b); m.scale.set(width, width, len);
  scene.add(m);
  blobs.push({ m, t: 0, dur, kind: 'beam', size: width });
}

// A jagged lightning line between two points.
export function arc(a, b, color = 0x6fd3ff, dur = 0.16) {
  const pts = [], n = 9;
  for (let k = 0; k <= n; k++) {
    const t = k / n, j = k === 0 || k === n ? 0 : 0.35;
    pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t + rand(-j, j), a.y + (b.y - a.y) * t + rand(-j, j), a.z + (b.z - a.z) * t + rand(-j, j)));
  }
  const m = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(m);
  blobs.push({ m, t: 0, dur, kind: 'line', size: 1 });
  tracer(a, b, color, 0.05, dur * 0.6);
}

function updateBlobs(dt) {
  for (let i = blobs.length - 1; i >= 0; i--) {
    const b = blobs[i]; b.t += dt;
    const k = b.t / b.dur;
    if (b.kind === 'boom') b.m.scale.setScalar(b.size * (0.4 + k));
    else if (b.kind === 'ring') b.m.scale.set(b.size * k, b.size * k, 1 + k * 4);
    else if (b.kind === 'beam') { b.m.scale.x = b.m.scale.y = b.size * (1 - k); }
    b.m.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) { scene.remove(b.m); b.m.material.dispose(); if (b.kind === 'line') b.m.geometry.dispose(); blobs.splice(i, 1); }
  }
}

export function updateFx(dt) { updateSparks(dt); updateBlobs(dt); }
export function clearFx() {
  for (const b of blobs) { scene.remove(b.m); b.m.material.dispose(); if (b.kind === 'line') b.m.geometry.dispose(); }
  blobs.length = 0;
  for (let i = 0; i < MAXP; i++) P[i].on = false;
  liveP = 0;
  dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
  for (let i = 0; i < MAXP; i++) pm.setMatrixAt(i, dummy.matrix);
  pm.instanceMatrix.needsUpdate = true;
  clearScorch();
}
clearScorch();
