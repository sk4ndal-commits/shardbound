// Arenas: ancient alien ruins under a giant planet. Layouts, textures, instanced stone,
// volatile crystals, rune pads, the falling star, floating rocks and the sky.
import { scene, canvasTex, speckle, mulberry32, G } from './core.js';

export const S = 4, WALL_H = 6;
// # wall  C monolith  p dais  b volatile crystal  j rune pad  P player start
// = raised terrace  < > ^ v stairs (the arrow points uphill)
// ids stay as they were so saved progress keeps working
export const ARENAS = [
  {
    id: 'yard', name: 'The Shattered Court', desc: 'Monoliths and two raised galleries at dusk.', cost: 0,
    map: [
      '#######################',
      '#.....b.........b.....#',
      '#..====<.......>====..#',
      '#..====.........====..#',
      '#......C..p.p..C......#',
      '#.b.................b.#',
      '#....C...........C....#',
      '#.p.......C.C.......p.#',
      '#.....j....P....j.....#',
      '#.p.......C.C.......p.#',
      '#....C...........C....#',
      '#.b.................b.#',
      '#......C..p.p..C......#',
      '#..====.........====..#',
      '#..====<.......>====..#',
      '#.....................#',
      '#.........#.#.........#',
      '#.........#.#.........#',
      '#######################',
    ],
    sky: ['#14203f', '#4d5f92', '#f3a47a'], fog: 0xb98a86, stone: '#b39c7c', slab: '#9c8a70', floor: '#a8906e',
    rune: 0x6fd3ff, hemi: [0xb8c8ff, 0x6a5040, 0.62], sun: [0xffc89a, 0.92, 40, 30, -20], stars: 0.5,
    planet: { color: '#9fc7c9', band: '#5f8f9a', r: 170, at: [-260, 120, -420] }, moon: { at: [380, 170, -200], r: 30, tilt: 0.5 },
  },
  {
    id: 'crusher', name: 'Ember Basin', desc: 'A raised altar, rune pads, crystals, and stars that fall on you.', cost: 300,
    map: [
      '#######################',
      '#b.........j.........b#',
      '#..CC.............CC..#',
      '#..C......===......C..#',
      '#....p....===....p....#',
      '#.........=^=.........#',
      '#.....b.........b.....#',
      '#.j.......C.C.......j.#',
      '#.....................#',
      '#..p.......P.......p..#',
      '#.....................#',
      '#.j.......C.C.......j.#',
      '#.....b.........b.....#',
      '#.........=v=.........#',
      '#....p....===....p....#',
      '#..C......===......C..#',
      '#..CC.............CC..#',
      '#b.........j.........b#',
      '#######################',
    ],
    sky: ['#1e0c18', '#6e2626', '#ff8848'], fog: 0x9a4a36, stone: '#5a4c48', slab: '#3e3434', floor: '#5c4a42',
    rune: 0xff7a2a, hemi: [0xffb898, 0x40281e, 0.65], sun: [0xff9a62, 1.1, 50, 24, 10], stars: 0.35,
    planet: { color: '#e0805a', band: '#8a3a2a', r: 210, at: [200, 60, -460] }, moon: null, crane: true,
  },
  {
    id: 'docks', name: 'Sunken Terraces', desc: 'Terraces and tight lanes at night. Watchers love it.', cost: 600,
    map: [
      '#######################',
      '#===<.....j.......>===#',
      '#===..CC.....CC....===#',
      '#==.......b.........==#',
      '#.....p.......p.......#',
      '#.CC.....=====.....CC.#',
      '#........=====........#',
      '#..b.....^...^.....b..#',
      '#.j.................j.#',
      '#....C.....P.....C....#',
      '#.....................#',
      '#..b.....v...v.....b..#',
      '#........=====........#',
      '#.CC.....=====.....CC.#',
      '#.....p.......p.......#',
      '#==.......b.........==#',
      '#===..CC.....CC....===#',
      '#===<.....j.......>===#',
      '#######################',
    ],
    sky: ['#03060f', '#10264a', '#3f6f96'], fog: 0x24405e, stone: '#aeb0c2', slab: '#6c6f86', floor: '#7a7c8e',
    rune: 0xb58cff, hemi: [0x9ab8ff, 0x2a2a3a, 0.8], sun: [0xc8d8ff, 0.85, -30, 50, 30], stars: 1,
    planet: { color: '#c8c2e8', band: '#7a72a8', r: 140, at: [320, 200, -380] }, moon: { at: [-360, 110, -260], r: 36, tilt: -0.4 },
  },
];

// Small arenas for duels only. Each is the same when turned half way round, so neither side has an edge.
// A and B are the two opening spots.
const { crane, ...EMBER } = ARENAS[1];
export const DUELS = [
  {
    ...ARENAS[0], id: 'crucible', name: 'The Crucible', desc: 'Fight over the high ground.', cost: 0, rune: 0x7dffcf,
    map: [
      '###############',
      '#A..C......b..#',
      '#...C...C.....#',
      '#.....C....CC.#',
      '#.CC..p.v.....#',
      '#.....===...j.#',
      '#b.C..===..C.b#',
      '#.j...===.....#',
      '#.....^.p..CC.#',
      '#.CC....C.....#',
      '#.....C...C...#',
      '#..b......C..B#',
      '###############',
    ],
  },
  {
    ...EMBER, id: 'causeway', name: 'Ash Causeway', desc: 'Long lanes for a steady aim.', cost: 0,
    map: [
      '###################',
      '#A...C....b...C...#',
      '#....C..C...C.....#',
      '#.C........>===.j.#',
      '#...p..C..........#',
      '#b.....C.p.C.....b#',
      '#..........C..p...#',
      '#.j.===<........C.#',
      '#.....C...C..C....#',
      '#...C...b....C...B#',
      '###################',
    ],
  },
  {
    ...ARENAS[2], id: 'galleries', name: 'Twin Galleries', desc: 'Two balconies over a tight court.', cost: 0,
    map: [
      '#################',
      '#A....C...>=====#',
      '#.........C.====#',
      '#..C..b......^..#',
      '#.C....p..C.....#',
      '#j...C..C..C...j#',
      '#.....C..p....C.#',
      '#..v......b..C..#',
      '#====.C.........#',
      '#=====<...C....B#',
      '#################',
    ],
  },
];
export const ALL_ARENAS = [...ARENAS, ...DUELS]; // what build() counts through

// ---- lights ----
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -54, right: 54, top: 54, bottom: -54, near: 1, far: 190 });
sun.shadow.bias = -0.0005;
scene.add(hemi, sun);

// ---- textures ----
function stoneTex(base, w = 256, h = 384, seed = 1) {
  const rng = mulberry32(seed);
  return canvasTex(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) { // block courses
      let x = -rng() * 60;
      while (x < w) {
        const bw = 70 + rng() * 70;
        g.fillStyle = `rgba(${rng() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rng() * 0.07})`;
        g.fillRect(x + 2, y + 2, bw - 4, 60);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, 3, 64);
        x += bw;
      }
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y, w, 3);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, y + 3, w, 2);
    }
    for (let i = 0; i < 10; i++) { // cracks
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1 + rng();
      g.beginPath(); let x = rng() * w, y = rng() * h; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 30; y += rng() * 25; g.lineTo(x, y); }
      g.stroke();
    }
    speckle(g, w, h, 3000, ['rgba(0,0,0,.8)', 'rgba(255,255,255,.7)'], rng);
  });
}
function glyph(g, x, y, s, rng) {
  g.beginPath();
  const k = (rng() * 5) | 0;
  if (k === 0) { g.arc(x, y, s * 0.45, 0, Math.PI * 2); g.moveTo(x, y - s * 0.5); g.lineTo(x, y + s * 0.5); }
  if (k === 1) { g.moveTo(x - s * 0.4, y + s * 0.4); g.lineTo(x, y - s * 0.5); g.lineTo(x + s * 0.4, y + s * 0.4); g.moveTo(x - s * 0.2, y); g.lineTo(x + s * 0.2, y); }
  if (k === 2) { g.rect(x - s * 0.3, y - s * 0.4, s * 0.6, s * 0.8); g.moveTo(x - s * 0.3, y); g.lineTo(x + s * 0.3, y); }
  if (k === 3) { g.arc(x, y, s * 0.4, Math.PI * 0.2, Math.PI * 1.8); g.moveTo(x + s * 0.1, y); g.arc(x, y, s * 0.1, 0, Math.PI * 2); }
  if (k === 4) { g.moveTo(x - s * 0.4, y - s * 0.4); g.lineTo(x + s * 0.4, y + s * 0.4); g.moveTo(x + s * 0.4, y - s * 0.4); g.lineTo(x - s * 0.4, y + s * 0.4); g.moveTo(x, y - s * 0.5); g.lineTo(x, y + s * 0.5); }
  g.stroke();
}
// emissive maps: black means no glow
const runeWall = canvasTex(256, 384, (g, w, h) => {
  const rng = mulberry32(7);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.shadowColor = '#fff'; g.shadowBlur = 6;
  g.fillStyle = '#fff'; g.fillRect(0, 262, w, 3); g.fillRect(0, 300, w, 3);
  for (let x = 18; x < w; x += 36) glyph(g, x, 282, 22, rng);
  for (let y = 40; y < 230; y += 34) if (rng() < 0.7) glyph(g, 128, y, 20, rng);
});
const runeSlab = canvasTex(256, 256, (g, w, h) => {
  const rng = mulberry32(11);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.shadowColor = '#fff'; g.shadowBlur = 8;
  g.strokeRect(22, 22, w - 44, h - 44);
  g.beginPath(); g.arc(128, 128, 46, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; glyph(g, 128, 128, 40, rng);
});
const runeDais = canvasTex(128, 128, (g, w) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.shadowColor = '#fff'; g.shadowBlur = 5;
  g.strokeRect(10, 10, w - 20, w - 20);
});
const padTex = canvasTex(128, 128, (g, w) => {
  const rng = mulberry32(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.shadowColor = '#fff'; g.shadowBlur = 8;
  g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3;
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; glyph(g, 64 + Math.cos(a) * 45, 64 + Math.sin(a) * 45, 12, rng); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 8, 0, Math.PI * 2); g.fill();
});
const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());
function floorTex(a) {
  return once('floor' + a.id, () => {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = a.floor; g.fillRect(0, 0, w, h);
      for (const [x, y, s] of [[0, 0, 128], [128, 0, 128], [0, 128, 128], [128, 128, 128]]) {
        g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + Math.random() * 0.06})`;
        g.fillRect(x + 3, y + 3, s - 6, s - 6);
      }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 126, w, 4); g.fillRect(126, 0, 4, h); g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
      speckle(g, w, h, 3500, ['rgba(0,0,0,.6)', 'rgba(255,255,255,.6)']);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  });
}
function skyTex(a) {
  return once('sky' + a.id, () => canvasTex(2, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, a.sky[0]); gr.addColorStop(0.55, a.sky[1]); gr.addColorStop(0.92, a.sky[2]); gr.addColorStop(1, a.sky[2]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }));
}
const puff = canvasTex(128, 64, (g, w, h) => {
  for (let i = 0; i < 14; i++) {
    const x = 20 + Math.random() * 88, y = 26 + Math.random() * 14, r = 10 + Math.random() * 18;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
});
const halo = canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(64, 64, 40, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
function planetTex(p) {
  return canvasTex(512, 256, (g, w, h) => {
    const rng = mulberry32(3);
    g.fillStyle = p.color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = i % 2 ? p.band : 'rgba(255,255,255,.12)'; g.globalAlpha = 0.15 + rng() * 0.3;
      const y = rng() * h; g.fillRect(0, y, w, 3 + rng() * 14);
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2;
      g.beginPath(); g.arc(rng() * w, rng() * h, 2 + rng() * 10, 0, Math.PI * 2); g.stroke();
    }
  });
}
const ringTex = canvasTex(256, 256, (g, w) => {
  for (let r = 128; r > 75; r -= 2) {
    g.strokeStyle = `rgba(230,220,200,${0.15 + Math.random() * 0.45})`; g.lineWidth = 2;
    g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke();
  }
});

// ---- level state ----
export const L = {
  W: 0, D: 0, ox: 0, oz: 0, arena: null, group: null, mats: [],
  boxes: [], solids: [], blocked: null, hgt: null, floorCells: [], start: { x: 0, z: 0 }, spawns: {},
  barrels: [], pads: [], crane: null, floaters: [], runeMats: [],
  level: null, stair: null, cover: [],
};
export const PLAT = 2.4, STEP = 0.4;
const DIRS = { '>': [1, 0], '<': [-1, 0], 'v': [0, 1], '^': [0, -1] };
const DIRV = [null, [1, 0], [-1, 0], [0, 1], [0, -1]];
export const cellX = i => L.ox + i * S + S / 2;
export const cellZ = j => L.oz + j * S + S / 2;
export const cellOf = (x, z) => [Math.floor((x - L.ox) / S), Math.floor((z - L.oz) / S)];
export function heightAt(x, z) {
  const i = Math.floor((x - L.ox) / S), j = Math.floor((z - L.oz) / S);
  if (i < 0 || j < 0 || i >= L.W || j >= L.D) return 99;
  const k = j * L.W + i, st = L.stair[k];
  if (st) {
    const [dx, dz] = DIRV[st], fx = (x - L.ox) / S - i, fz = (z - L.oz) / S - j;
    const t = dx ? (dx > 0 ? fx : 1 - fx) : (dz > 0 ? fz : 1 - fz);
    return STEP * Math.min(6, Math.floor(t * 6) + 1);
  }
  return L.hgt[k];
}
// ---- walking: what the Choir's walkers may step between ----
export const walkable = k => L.level[k] >= 0;
// a stair connects the floor at its low end to the terrace at its high end
export function canMove(a, b) {
  if (L.level[a] < 0 || L.level[b] < 0) return false;
  const W = L.W, ai = a % W, aj = (a / W) | 0, bi = b % W, bj = (b / W) | 0, dx = bi - ai, dz = bj - aj;
  const sa = L.stair[a], sb = L.stair[b];
  if (sa) { const [ux, uz] = DIRV[sa]; return (dx === ux && dz === uz && L.level[b] > 1 && !sb) || (dx === -ux && dz === -uz && L.level[b] < 1 && !sb); }
  if (sb) { const [ux, uz] = DIRV[sb]; return (dx === ux && dz === uz && L.level[a] < 1) || (dx === -ux && dz === -uz && L.level[a] > 1); }
  return L.level[a] >= L.level[b]; // you can always drop down off a terrace
}
// highest surface under a circle that a walker standing at height y could be on (steps up to 0.5 m)
export function groundUnder(x, z, y, r = 0.3) {
  let g = 0;
  for (const b of L.boxes) {
    if (b.h > y + 0.5 || b.h <= g) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.h;
  }
  return g;
}
// push a walker out of anything taller than it can step onto
export function collide(p, r, y) {
  for (const b of L.boxes) {
    if (b.h <= y + 0.5) continue;
    const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 < 1e-8) { p.x += r; continue; }
    const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k;
  }
}
// Cheap line-of-sight on the height grid (used by the drones).
export function losClear(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dz);
  const n = Math.ceil(len / 0.5);
  for (let k = 1; k < n; k++) {
    const t = k / n;
    if (heightAt(a.x + dx * t, a.z + dz * t) > a.y + dy * t) return false;
  }
  return true;
}

const v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), col = new THREE.Color();
function instanced(list, mat, colors, solid = true) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length);
  list.forEach((b, k) => {
    m4.compose(v3.set((b.x0 + b.x1) / 2, (b.y || 0) + b.h / 2, (b.z0 + b.z1) / 2), b.q || q0, s3.set(b.x1 - b.x0, b.h, b.z1 - b.z0));
    im.setMatrixAt(k, m4);
    if (colors) im.setColorAt(k, col.set(colors[k]));
  });
  im.castShadow = im.receiveShadow = true;
  im.frustumCulled = false;
  L.group.add(im); if (solid) L.solids.push(im);
  return im;
}
function mat(opts) { const m = new THREE.MeshStandardMaterial(opts); L.mats.push(m); return m; }
function rune(opts) { const m = mat(opts); L.runeMats.push(m); m.userData.base = opts.emissiveIntensity || 1; return m; }

export function build(idx) {
  if (L.group) {
    scene.remove(L.group);
    L.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    L.mats.forEach(m => m.dispose());
  }
  const A = ALL_ARENAS[idx], M = A.map, W = M[0].length, D = M.length;
  Object.assign(L, {
    arena: A, W, D, ox: -W * S / 2, oz: -D * S / 2, group: new THREE.Group(), mats: [], runeMats: [],
    boxes: [], solids: [], blocked: new Uint8Array(W * D), hgt: new Float32Array(W * D),
    floorCells: [], barrels: [], pads: [], crane: null, floaters: [], spawns: {},
    level: new Float32Array(W * D), stair: new Int8Array(W * D), cover: [],
  });
  scene.add(L.group);
  scene.background = skyTex(A);
  scene.fog.color.setHex(A.fog);
  hemi.color.setHex(A.hemi[0]); hemi.groundColor.setHex(A.hemi[1]); hemi.intensity = A.hemi[2];
  sun.color.setHex(A.sun[0]); sun.intensity = A.sun[1]; sun.position.set(A.sun[2], A.sun[3], A.sun[4]);

  const wallM = rune({ map: once('wall' + A.id, () => stoneTex(A.stone, 256, 384, idx + 1)), emissiveMap: runeWall, emissive: A.rune, emissiveIntensity: 1.05, roughness: 0.92 });
  const slabM = rune({ map: once('slab' + A.id, () => stoneTex(A.slab, 256, 256, idx + 9)), emissiveMap: runeSlab, emissive: A.rune, emissiveIntensity: 1.1, roughness: 0.85 });
  const daisM = rune({ map: once('dais' + A.id, () => stoneTex(A.slab, 128, 128, idx + 17)), emissiveMap: runeDais, emissive: A.rune, emissiveIntensity: 1, roughness: 0.9 });
  const crystalM = mat({ color: 0xffb070, emissive: 0xff6a1a, emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.1, flatShading: true });
  const padM = rune({ color: 0x222222, emissiveMap: padTex, emissive: A.rune, emissiveIntensity: 2, roughness: 0.6 });

  const at = (i, j) => (M[j] && M[j][i]) || '#';
  const walls = [], slabs = [], slabCols = [], dais = [], terr = [], steps = [];
  const crystalGeo = new THREE.OctahedronGeometry(0.62, 0);
  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const padGeo = new THREE.CylinderGeometry(1.2, 1.3, 0.14, 24);
  const tint = new THREE.Color(A.slab);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const ch = at(i, j), x = cellX(i), z = cellZ(j), x0 = x - S / 2, x1 = x + S / 2, z0 = z - S / 2, z1 = z + S / 2;
    const k = j * W + i;
    if (ch === '#') {
      const b = { x0, x1, z0, z1, h: WALL_H }; walls.push(b); L.boxes.push(b);
      L.blocked[k] = 1; L.hgt[k] = WALL_H; L.level[k] = -1; continue;
    }
    L.floorCells.push([i, j]);
    if (ch === '=') {
      const b = { x0, x1, z0, z1, h: PLAT }; terr.push(b); L.boxes.push(b);
      L.hgt[k] = PLAT; L.level[k] = PLAT; continue;
    }
    if (DIRS[ch]) {
      const [dx, dz] = DIRS[ch];
      L.stair[k] = 1 + ['>', '<', 'v', '^'].indexOf(ch); L.hgt[k] = PLAT / 2;
      for (let n = 0; n < 6; n++) {
        const a0 = n / 6, a1 = (n + 1) / 6, h = STEP * (n + 1);
        const sx0 = dx > 0 ? x0 + S * a0 : dx < 0 ? x1 - S * a1 : x0, sx1 = dx > 0 ? x0 + S * a1 : dx < 0 ? x1 - S * a0 : x1;
        const sz0 = dz > 0 ? z0 + S * a0 : dz < 0 ? z1 - S * a1 : z0, sz1 = dz > 0 ? z0 + S * a1 : dz < 0 ? z1 - S * a0 : z1;
        const b = { x0: sx0, x1: sx1, z0: sz0, z1: sz1, h }; steps.push(b); L.boxes.push(b);
      }
      continue;
    }
    if (ch === 'C') {
      const isC = (u, v) => at(u, v) === 'C';
      const b = {
        x0: x0 + (isC(i - 1, j) ? 0 : 0.4), x1: x1 - (isC(i + 1, j) ? 0 : 0.4),
        z0: z0 + (isC(i, j - 1) ? 0 : 0.4), z1: z1 - (isC(i, j + 1) ? 0 : 0.4), h: 3.2,
      };
      slabs.push(b); slabCols.push('#' + col.setRGB(1, 1, 1).lerp(tint, ((i * 7 + j * 13) % 5) / 12).getHexString()); L.boxes.push(b);
      L.blocked[k] = 1; L.hgt[k] = 3.2; L.level[k] = -1;
    } else if (ch === 'p') {
      const b = { x0: x - 1.5, x1: x + 1.5, z0: z - 1.5, z1: z + 1.5, h: 1.2 };
      dais.push(b); L.boxes.push(b); L.hgt[k] = 1.2; L.level[k] = -1;
    } else if (ch === 'b') {
      const m = new THREE.Mesh(crystalGeo, crystalM);
      m.scale.set(0.8, 1.5, 0.8); m.position.set(x, 1.0, z); m.rotation.y = i + j; m.castShadow = true;
      const base = new THREE.Mesh(rockGeo, slabM); base.position.set(x, 0.2, z); base.scale.set(1, 0.45, 1); base.castShadow = base.receiveShadow = true;
      const box = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6, h: 1.8 };
      const barrel = { mesh: m, base, box, alive: true, pos: m.position };
      m.userData.barrel = barrel;
      L.group.add(m, base); L.solids.push(m); L.boxes.push(box); L.barrels.push(barrel);
    } else if (ch === 'j') {
      const m = new THREE.Mesh(padGeo, padM); m.position.set(x, 0.07, z); m.receiveShadow = true;
      L.group.add(m); L.pads.push({ x, z, ring: m });
    } else if (ch === 'P') L.start = { x, z };
    else if (ch === 'A' || ch === 'B') { L.spawns[ch] = { x, z }; if (ch === 'A') L.start = { x, z }; }
  }
  instanced(walls, wallM);
  instanced(slabs, slabM, slabCols);
  instanced(dais, daisM);
  instanced(terr, wallM);
  instanced(steps, daisM);
  findCover(at);

  const ft = floorTex(A); ft.repeat.set(W, D);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * S, D * S), mat({ map: ft, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  L.group.add(floor); L.solids.push(floor);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), mat({ color: new THREE.Color(A.floor).multiplyScalar(0.75), roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.03; L.group.add(outer);

  decorate(A, idx, slabM, wallM);
  sky(A);
  if (A.crane) buildStar();
}

// Spots next to monoliths, walls and terrace sides where a walker can hide from you.
function findCover(at) {
  const tall = (i, j) => { const c = at(i, j); return c === '#' || c === 'C'; };
  for (let j = 1; j < L.D - 1; j++) for (let i = 1; i < L.W - 1; i++) {
    const k = j * L.W + i;
    if (L.level[k] < 0 || L.stair[k]) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (j + dz) * L.W + i + dx;
      const ok = L.level[k] === 0 ? tall(i + dx, j + dz) || (L.level[n] > 1 && !L.stair[n]) : at(i + dx, j + dz) === '#';
      if (!ok) continue;
      L.cover.push({ x: cellX(i) + dx * (S / 2 - 0.8), z: cellZ(j) + dz * (S / 2 - 0.8), y: L.level[k], dx, dz, taken: null });
    }
  }
}

function decorate(A, idx, slabM, wallM) {
  const rng = mulberry32(idx * 977 + 13), R = (a, b) => a + rng() * (b - a);
  const edge = Math.max(L.W, L.D) * S / 2 + 6;
  // broken pillars and arches just outside the walls
  const pillars = [];
  for (let k = 0; k < 34; k++) {
    const a = k / 34 * Math.PI * 2 + R(-0.05, 0.05), r = R(edge + 4, edge + 50), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = R(2, 4.5), h = R(8, 26);
    pillars.push({ x0: x - w / 2, x1: x + w / 2, z0: z - w / 2, z1: z + w / 2, h, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R(-0.12, 0.12), R(0, 3), R(-0.12, 0.12))) });
    if (rng() < 0.3) pillars.push({ x0: x - w / 2, x1: x + w / 2 + 9, z0: z - w / 2, z1: z + w / 2, h: 2.2, y: h - 1, q: pillars[pillars.length - 1].q });
  }
  instanced(pillars, wallM, null, false);
  // distant spires
  const spireM = mat({ color: new THREE.Color(A.stone).multiplyScalar(0.55), roughness: 1, flatShading: true });
  for (let k = 0; k < 22; k++) {
    const a = R(0, Math.PI * 2), r = R(150, 320), h = R(40, 140);
    const m = new THREE.Mesh(new THREE.ConeGeometry(R(6, 16), h, 5), spireM);
    m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); m.rotation.y = R(0, 3);
    L.group.add(m);
  }
  // floating rocks that drift
  const rockM = mat({ color: new THREE.Color(A.slab).multiplyScalar(0.8), roughness: 1, flatShading: true });
  for (let k = 0; k < 18; k++) {
    const a = R(0, Math.PI * 2), r = R(55, 220), s = R(2, 10);
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockM);
    m.scale.y = R(0.45, 0.8);
    m.position.set(Math.cos(a) * r, R(18, 70), Math.sin(a) * r);
    L.group.add(m); L.floaters.push({ m, y: m.position.y, p: R(0, 6), s: R(0.1, 0.3) });
  }
}

function sky(A) {
  const g = L.group;
  // planet with a soft atmosphere
  const p = A.planet;
  const planet = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat({ map: once('planet' + A.id, () => planetTex(p)), emissive: new THREE.Color(p.color).multiplyScalar(0.18), roughness: 1, fog: false }));
  planet.position.set(...p.at); planet.rotation.z = 0.3;
  const atmo = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: p.color, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  atmo.scale.setScalar(p.r * 2.5); atmo.position.copy(planet.position);
  g.add(planet, atmo);
  if (A.moon) {
    const mo = A.moon;
    const moon = new THREE.Mesh(new THREE.SphereGeometry(mo.r, 32, 24), mat({ color: 0xb4aea4, emissive: 0x1a1814, roughness: 1, fog: false }));
    moon.position.set(...mo.at);
    const ring = new THREE.Mesh(new THREE.RingGeometry(mo.r * 1.35, mo.r * 2.3, 64), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    L.mats.push(ring.material);
    ring.position.copy(moon.position); ring.rotation.set(Math.PI / 2 - 0.35, 0, mo.tilt);
    g.add(moon, ring);
  }
  // stars
  const n = 1400, pos = new Float32Array(n * 3), rng = mulberry32(99);
  for (let k = 0; k < n; k++) {
    const u = rng() * 2 - 1, a = rng() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s * 1000, Math.abs(u) * 1000 + 30, Math.sin(a) * s * 1000], k * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: A.stars, fog: false, depthWrite: false }));
  L.mats.push(stars.material);
  g.add(stars);
  // glowing clouds low on the horizon
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + rng(), r = 260 + rng() * 160;
    const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: new THREE.Color(A.sky[2]).lerp(new THREE.Color(0xffffff), 0.3), transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    L.mats.push(c.material);
    c.scale.set(180 + rng() * 140, 50 + rng() * 30, 1);
    c.position.set(Math.cos(a) * r, 25 + rng() * 45, Math.sin(a) * r);
    g.add(c);
  }
}

// Ember Basin: a falling star that slams down where you stand.
function buildStar() {
  const hook = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), mat({ color: 0xffb070, emissive: 0xff5a1a, emissiveIntensity: 2.2, flatShading: true }));
  rock.castShadow = true; hook.add(rock);
  const trail = new THREE.Mesh(new THREE.ConeGeometry(1.3, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  L.mats.push(trail.material);
  trail.position.y = 7.5; hook.add(trail);
  hook.position.set(0, 60, 0);
  const marker = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.4, 32), new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  L.mats.push(marker.material);
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.05; marker.visible = false;
  L.group.add(hook, marker);
  L.crane = { hook, rock, marker, phase: 'idle', t: 9, x: 0, z: 0 };
}

export function removeBarrel(b) {
  b.alive = false;
  L.group.remove(b.mesh, b.base);
  L.solids.splice(L.solids.indexOf(b.mesh), 1);
  L.boxes.splice(L.boxes.indexOf(b.box), 1);
}

export function updateLevel(dt) {
  for (const f of L.floaters) { f.m.position.y = f.y + Math.sin(G.time * f.s + f.p) * 1.5; f.m.rotation.y += dt * f.s * 0.2; }
  const pulse = 0.8 + 0.25 * Math.sin(G.time * 1.7);
  for (const m of L.runeMats) m.emissiveIntensity = m.userData.base * pulse;
  for (const b of L.barrels) if (b.alive) b.mesh.rotation.y += dt * 0.4;
}
