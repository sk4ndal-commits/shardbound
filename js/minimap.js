// The round map in the corner: you stay in the middle and up is where you look.
import { $, G } from './core.js';
import { P } from './player.js';
import { L } from './level.js';
import { drones } from './enemies.js';

// also the colours of the arena pictures in the duel menu
export const TILE = { '#': '#5d567e', C: '#cfc6b4', p: '#8d8698', '=': '#b8904a', '<': '#7d6638', '>': '#7d6638', '^': '#7d6638', v: '#7d6638', b: '#ff8a3a', j: '#6fd3ff', A: '#9bffd8', B: '#ff4a6a' };
const RANGE = 27, PX = 6; // metres from you to the rim, and pixels per metre in the stored picture
const box = $('map'), g = box.getContext('2d'), plan = document.createElement('canvas');
let drawn = null, size = 0;
export const blips = []; // what is on the map right now, in map pixels from the middle
addEventListener('resize', () => { size = 0; });

// the stone never moves, so each arena is drawn once
function drawPlan() {
  drawn = L.group;
  plan.width = L.W * 4 * PX; plan.height = L.D * 4 * PX;
  const c = plan.getContext('2d'), s = 4 * PX;
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, 0, plan.width, plan.height);
  L.arena.map.forEach((row, j) => [...row].forEach((ch, i) => {
    if (!'#Cp=<>^vj'.includes(ch)) return;
    c.fillStyle = TILE[ch];
    if (ch === 'j') { c.beginPath(); c.arc((i + 0.5) * s, (j + 0.5) * s, s * 0.3, 0, 7); c.fill(); } else c.fillRect(i * s, j * s, s, s);
  }));
}
// In a duel the rules decide when your rival shows up. Smoke always hides them.
const shown = d => !d.dead && (!d.remote || (d.seen && !G.inSmoke(d.c) && (G.duel.rules.radar === 'on' || (G.duel.rules.radar === 'shots' && (d.ping > 0 || d.beaming)))));

export function drawMap() {
  if (drawn !== L.group) drawPlan();
  if (!size) { size = Math.round(box.clientWidth * Math.min(devicePixelRatio, 2)); box.width = box.height = size; }
  const h = size / 2, k = h / RANGE, sin = Math.sin(P.yaw), cos = Math.cos(P.yaw), u = size / 100;
  const spot = (x, z) => { const dx = (x - P.pos.x) * k, dz = (z - P.pos.z) * k; return [dx * cos - dz * sin, dx * sin + dz * cos]; };
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size, size);
  g.translate(h, h);
  g.save(); g.rotate(P.yaw); g.scale(k, k); g.translate(-P.pos.x, -P.pos.z);
  g.drawImage(plan, L.ox, L.oz, L.W * 4, L.D * 4); g.restore();
  for (const b of L.barrels) if (b.alive) dot(...spot(b.pos.x, b.pos.z), 2 * u, TILE.b);
  blips.length = 0;
  for (const d of drones) {
    if (!shown(d)) continue;
    let [x, y] = spot(d.g.position.x, d.g.position.z);
    const r = (d.remote ? 4.5 : d === G.boss ? 6 : 3) * u, l = Math.hypot(x, y), max = h - r - 2 * u, far = l > max;
    if (far) { x *= max / l; y *= max / l; } // too far away: on the rim, in the right direction
    dot(x, y, r + 1.2 * u, 'rgba(13,11,26,.85)'); dot(x, y, r, '#ff4a6a');
    blips.push({ x, y, far });
  }
  g.fillStyle = '#9bffd8'; g.strokeStyle = 'rgba(13,11,26,.85)'; g.lineWidth = 2 * u; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -7 * u); g.lineTo(5 * u, 5.5 * u); g.lineTo(0, 2.8 * u); g.lineTo(-5 * u, 5.5 * u); g.closePath(); g.stroke(); g.fill();
}
