// Loot: weapon cores with a rarity, an element and random perks. Kept in a vault between runs.
import { G, scene, rand, ELEMENTS, ELEM_IDS } from './core.js';
import { profile, save } from './save.js';
import { P } from './player.js';
import { heightAt, PLAT } from './level.js';
import { sfx } from './audio.js';
import { sparks } from './fx.js';

export const BASE_NAMES = ['Rivet gun', 'Pistol', 'Shotgun', 'Sniper', 'Rail'];
export const RARITY = [
  { name: 'Common', css: '#e8e4da', hex: 0xe8e4da, perks: 0, mult: 1, scrap: 5 },
  { name: 'Uncommon', css: '#6cc77a', hex: 0x6cc77a, perks: 1, mult: 1.06, scrap: 10 },
  { name: 'Rare', css: '#5a9bff', hex: 0x5a9bff, perks: 2, mult: 1.12, scrap: 20 },
  { name: 'Legendary', css: '#b06cff', hex: 0xb06cff, perks: 3, mult: 1.2, scrap: 40 },
  { name: 'Mythic', css: '#ffc94a', hex: 0xffc94a, perks: 3, mult: 1.25, scrap: 80 },
];
export const PERKS = {
  hotswap: { name: 'Hot swap', desc: 'Kills put 30% of the magazine back.' },
  frenzy: { name: 'Frenzy', desc: '+25% damage for 4 s after a kill.' },
  burst: { name: 'Burst core', desc: 'Eye-shot kills explode in this weapon’s element.' },
  fifth: { name: 'Fifth round', desc: 'Every 5th shot deals triple damage.' },
  steady: { name: 'Steady', desc: '40% less spread.' },
  bigmag: { name: 'Big magazine', desc: '+40% magazine.' },
  light: { name: 'Light frame', desc: 'Move 10% faster while it’s out.' },
  feedback: { name: 'Feedback', desc: 'Hits charge your super 50% faster.' },
  siphon: { name: 'Siphon', desc: 'Eye-shot kills repair 10 hull.' },
  carom: { name: 'Carom', desc: 'Shots bounce off walls once.' },
  breaker: { name: 'Breaker', desc: 'Double damage to shields.' },
  arcing: { name: 'Arcing', desc: '1 hit in 5 jumps to a nearby enemy.' },
};
// one unique perk per weapon, only on Mythic cores
export const UNIQUE = [
  { id: 'endless', name: 'Endless', desc: 'The magazine refills itself after a second without firing.' },
  { id: 'twinfang', name: 'Twin Fang', desc: 'Every click fires two shots.' },
  { id: 'dragonmouth', name: 'Dragonmouth', desc: 'Pellets set enemies on fire.' },
  { id: 'secondsight', name: 'Second Sight', desc: 'Eye hits put the round back in the magazine.' },
  { id: 'overload', name: 'Overload', desc: 'A full charge chains lightning to 4 more enemies.' },
];
for (const u of UNIQUE) PERKS[u.id] = { name: u.name, desc: u.desc, unique: true };
const PERK_POOL = Object.keys(PERKS).filter(k => !PERKS[k].unique);
const ADJ = ['Quiet', 'Hollow', 'Ninth', 'Glass', 'Ashen', 'Bright', 'Last', 'Silver', 'Low', 'Wandering', 'Distant', 'Crowned', 'Broken', 'Sable', 'Patient', 'Burning', 'Northern', 'Sunken'];
const NOUN = ['Psalm', 'Lantern', 'Ember', 'Verse', 'Tide', 'Oath', 'Comet', 'Vigil', 'Hymn', 'Spire', 'Gale', 'Wake', 'Harbor', 'Echo', 'Meridian', 'Cinder', 'Requiem', 'Augur'];
const pick = a => a[(Math.random() * a.length) | 0];
const STARTER_ELEM = ['spark', 'flare', 'null', 'flare', 'spark'];

export function makeItem(base, rarity, element) {
  const perks = [];
  const pool = PERK_POOL.slice();
  for (let k = 0; k < RARITY[rarity].perks; k++) perks.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  if (rarity === 4) perks.push(UNIQUE[base].id);
  return {
    id: Math.random().toString(36).slice(2, 10), base, rarity, element, perks,
    name: rarity === 4 ? UNIQUE[base].name : rarity === 0 ? 'Standard issue' : pick(ADJ) + ' ' + pick(NOUN),
    at: Date.now(),
  };
}
export const itemById = id => profile.vault.find(x => x.id === id);
export const equipped = b => itemById(profile.equip[b]);
export function ensureVault() {
  for (let b = 0; b < 5; b++) {
    if (!profile.vault.some(x => x.base === b)) profile.vault.push(makeItem(b, 0, STARTER_ELEM[b]));
    const e = equipped(b);
    if (!e || e.base !== b) profile.equip[b] = profile.vault.find(x => x.base === b).id;
  }
  save();
}
export function equip(item) { profile.equip[item.base] = item.id; save(); }
export function addToVault(item) {
  profile.vault.push(item);
  while (profile.vault.length > 40) { // drop the weakest, oldest unequipped core
    const spare = profile.vault.filter(x => !profile.equip.includes(x.id)).sort((a, b) => a.rarity - b.rarity || a.at - b.at)[0];
    if (!spare) break;
    profile.vault.splice(profile.vault.indexOf(spare), 1);
  }
  save();
}
export function dismantle(id) {
  const it = itemById(id);
  if (!it || profile.equip.includes(id)) return 0;
  profile.vault.splice(profile.vault.indexOf(it), 1);
  profile.scrap += RARITY[it.rarity].scrap;
  save();
  return RARITY[it.rarity].scrap;
}
export function rollRarity(wave, min = 0) {
  const w = [55, 28, 12 + wave, 4 + wave * 0.6, 1 + wave * 0.25];
  for (let i = 0; i < min; i++) w[i] = 0;
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 5; i++) { r -= w[i]; if (r <= 0) return i; }
  return 4;
}

// ---------- drops in the world ----------
const drops = [];
const coreGeo = new THREE.OctahedronGeometry(0.32, 0);
const beamGeo = new THREE.CylinderGeometry(0.06, 0.06, 7, 8, 1, true);
G.dropLoot = (pos, tier) => {
  const chance = tier === 'boss' ? 1 : tier === 'elite' ? 0.3 : 0.05;
  const n = tier === 'boss' ? 2 : 1;
  for (let k = 0; k < n; k++) {
    if (Math.random() > chance) continue;
    const rarity = rollRarity(G.wave, tier === 'boss' ? 3 : tier === 'elite' ? 1 : 0);
    const item = makeItem((Math.random() * 5) | 0, rarity, pick(ELEM_IDS));
    const R = RARITY[rarity];
    const g = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({ color: R.hex, emissive: R.hex, emissiveIntensity: 1.4, flatShading: true }));
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: R.hex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.y = 3.5;
    g.add(core, beam);
    const x = pos.x + rand(-1, 1) * (n > 1), z = pos.z + rand(-1, 1) * (n > 1), h = heightAt(x, z);
    const base = h < PLAT + 0.1 ? h : 0;
    g.position.set(x, base + 0.9, z);
    scene.add(g);
    drops.push({ g, core, beam, item, t: rand(0, 6), base });
  }
};
export function updateDrops(dt) {
  const pull = 3 * G.mods.magnet;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i], gp = d.g.position; d.t += dt;
    d.core.rotation.y += dt * 2.5; d.core.position.y = Math.sin(d.t * 3) * 0.15;
    d.beam.material.opacity = 0.25 + 0.15 * Math.sin(d.t * 4);
    const dx = P.pos.x - gp.x, dz = P.pos.z - gp.z, dd = Math.hypot(dx, dz);
    if (dd < pull && dd > 0.01 && Math.abs(P.pos.y - d.base) < 1.5) { gp.x += dx / dd * dt * 7; gp.z += dz / dd * dt * 7; }
    if (dd < 1.4 && Math.abs(P.pos.y - d.base) < 2) {
      addToVault(d.item);
      G.runLoot.push(d.item);
      G.onLoot(d.item);
      sfx.loot(d.item.rarity);
      sparks(gp, 16, [RARITY[d.item.rarity].hex, 0xffffff], 5, 0.6, 3);
      remove(d); drops.splice(i, 1);
    }
  }
}
function remove(d) { scene.remove(d.g); d.core.material.dispose(); d.beam.material.dispose(); }
export function clearDrops() { drops.forEach(remove); drops.length = 0; }
export const elemName = e => ELEMENTS[e] ? ELEMENTS[e].name : '';
