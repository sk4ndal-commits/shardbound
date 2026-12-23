// Shared renderer, scene, camera, game state and small helpers.
export const $ = id => document.getElementById(id);
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
export const Y = new THREE.Vector3(0, 1, 0);

// Our three damage elements. Matching a shield's element breaks it fast.
export const ELEMENTS = {
  spark: { name: 'Spark', color: 0x6fd3ff, css: '#6fd3ff' },
  flare: { name: 'Flare', color: 0xff8a3a, css: '#ff8a3a' },
  null: { name: 'Null', color: 0xb58cff, css: '#b58cff' },
};
export const ELEM_IDS = ['spark', 'flare', 'null'];

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export const canvas = $('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc89a86, 40, 240);
export const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 1500);
camera.rotation.order = 'YXZ';
scene.add(camera);

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export function speckle(g, w, h, n, cols, rng = Math.random) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length]; g.globalAlpha = rng() * 0.28;
    g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 3);
  }
  g.globalAlpha = 1;
}

export const baseMods = () => ({
  dmg: 1, rate: 1, mag: 1, reload: 1, pierce: 0, bounce: 0, explosive: 0, leech: 0,
  crit: 1, maxHp: 100, speed: 1, dashCd: 1, magnet: 1, charge: 1, abilityCd: 1, sniperDmg: 1, superGain: 1, meleeCd: 1,
});

// One object every module reads and writes. main.js sets the hooks.
export const G = {
  state: 'loading', time: 0, wave: 0, score: 0, combo: 1, comboT: 0,
  rng: Math.random, daily: null, arena: 0,
  mods: baseMods(), picked: {},
  swarm: 1, scoreMul: 1, ammoMul: 1, enemySpeed: 1,
  hitStop: 0, shake: 0, hurtT: 0, hitT: 0, crit: false, hurtDir: 0, hurtDirT: 0, fovKick: 0,
  boss: null, keys: {}, aim: false,
  touch: { mx: 0, my: 0, lx: 0, ly: 0, fire: false, jump: false, dash: false, slide: false },
  addScore: () => {}, onDeath: () => {}, banner: () => {},
  // filled in by abilities.js, super.js and loot.js so the drones can react without import cycles
  visionBlocked: () => false, inSmoke: () => false, pushWalls: () => {},
  boltBlockers: [], boltBlocked: (p, d) => G.boltBlockers.some(f => f(p, d)),
  speedMulAt: () => 1, playerDmgMul: () => 1, moveMul: 1,
  // set by duel.js while a 1v1 match is running; send() goes to the other player
  duel: null, duelMenu: false, halt: false, grav: 1, slowMul: 1, shotEnds: null, send: () => {}, hitRemote: () => false, foeWalls: () => [],
  onDamage: () => {}, onKill: () => {}, addSuper: () => {}, dropLoot: () => {}, onLoot: () => {}, runLoot: [],
};
export const grand = (a, b) => a + G.rng() * (b - a);
