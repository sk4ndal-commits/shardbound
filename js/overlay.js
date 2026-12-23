// A 2D layer over the game: damage numbers, and health bars over the Choir.
import { $, G, camera, ELEMENTS } from './core.js';
import { drones } from './enemies.js';
import { P } from './player.js';

const cv = $('fx2d'), g = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
export function resizeOverlay(w, h) {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = w; H = h; cv.width = w * dpr; cv.height = h * dpr;
}
const nums = [];
G.onDamage = (pos, amt, crit, color, d) => {
  if (G.state !== 'play') return;
  const last = d && nums.find(n => n.d === d && n.t < 0.22 && n.crit === crit && n.color === color);
  if (last) { last.amt += amt; last.t = 0; last.x = pos.x; last.y = pos.y; last.z = pos.z; return; }
  nums.push({ x: pos.x, y: pos.y, z: pos.z, amt, crit, color, t: 0, d, jx: (Math.random() - 0.5) * 30 });
  if (nums.length > 60) nums.shift();
  if (d) d.shown = 2.5;
};
export function clearOverlay() { nums.length = 0; g.clearRect(0, 0, cv.width, cv.height); }

const v = new THREE.Vector3();
function project(x, y, z) {
  v.set(x, y, z).project(camera);
  if (v.z > 1 || v.z < -1) return null;
  return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H];
}
const TIER = { minor: '#ff5a4a', elite: '#ffc94a' };
export function drawOverlay(dt, playing) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!playing) return;
  // health bars
  g.textAlign = 'center';
  for (const d of drones) {
    if (d.dead || d.demo || d.emerge > 0 || d.type === 'boss') continue;
    d.shown = Math.max(0, d.shown - dt);
    const elite = d.T.tier === 'elite';
    const dist = d.c.distanceTo(P.pos);
    if (dist > 42 || !(d.los || d.shown > 0)) continue;
    if (!elite && !d.shield && d.hp >= d.maxHp && d.shown <= 0 && d.burn <= 0) continue;
    const p = project(d.c.x, d.barY, d.c.z);
    if (!p) continue;
    const bw = elite ? 70 : 46, bh = elite ? 6 : 5, x = p[0] - bw / 2, y = p[1];
    g.globalAlpha = Math.min(1, (42 - dist) / 8);
    g.fillStyle = 'rgba(8,6,14,.75)'; g.fillRect(x - 1, y - 1, bw + 2, bh + 2);
    g.fillStyle = TIER[d.T.tier]; g.fillRect(x, y, bw * Math.max(0, d.hp / d.maxHp), bh);
    if (d.burn > 0) { g.fillStyle = ELEMENTS.flare.css; g.fillRect(x, y + bh - 1, bw * Math.max(0, d.hp / d.maxHp), 1); }
    if (d.shield) {
      g.fillStyle = 'rgba(8,6,14,.75)'; g.fillRect(x - 1, y - 6, bw + 2, 5);
      g.fillStyle = ELEMENTS[d.shieldEl].css; g.fillRect(x, y - 5, bw * Math.max(0, d.shieldHp / d.shieldMax), 3);
    }
    if (elite) {
      g.font = '600 11px "Chakra Petch", system-ui, sans-serif';
      g.fillStyle = '#ffe9b8'; g.fillText(d.T.name.toUpperCase(), p[0], y - (d.shield ? 9 : 4));
    }
  }
  // damage numbers
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i]; n.t += dt;
    if (n.t > 0.9) { nums.splice(i, 1); continue; }
    const p = project(n.x, n.y + 0.4, n.z);
    if (!p) continue;
    const up = n.t * 46, pop = n.t < 0.08 ? 1.35 - n.t * 4 : 1;
    const size = (n.crit ? 22 : 16) * pop;
    g.globalAlpha = Math.min(1, (0.9 - n.t) * 4);
    g.font = `700 ${size.toFixed(0)}px "Chakra Petch", system-ui, sans-serif`;
    const txt = String(Math.max(1, Math.round(n.amt * 10)));
    g.lineWidth = 3; g.strokeStyle = 'rgba(10,6,16,.8)';
    g.strokeText(txt, p[0] + n.jx * n.t, p[1] - up);
    g.fillStyle = n.color || (n.crit ? '#ffd23a' : '#ffffff');
    g.fillText(txt, p[0] + n.jx * n.t, p[1] - up);
  }
  g.globalAlpha = 1;
}
