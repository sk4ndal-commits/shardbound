// The player's profile in this browser: best score, scrap, unlocks, settings.
const KEY = 'scrapyard-profile';
const defaults = {
  best: 0, scrap: 0, runs: 0, skin: 'rust', arena: 'yard', super: 'maul', attune: 'spark',
  owned: ['rivet', 'yard', 'rust'],
  name: '', duelArena: 'crucible', duelRules: null,
  vault: [], equip: [null, null, null, null, null],
  settings: { sens: 1, fov: 78, vol: 70, music: 50, glow: !matchMedia('(pointer: coarse)').matches },
  daily: { day: '', best: 0 },
};

function load() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  try { // carry over the best score saved by the first version of the game
    const old = +localStorage.getItem('scrapyard-best') || 0;
    if (old > (p.best || 0)) p.best = old;
  } catch (e) {}
  return {
    ...defaults, ...p,
    settings: { ...defaults.settings, ...(p.settings || {}) },
    daily: { ...defaults.daily, ...(p.daily || {}) },
    owned: [...new Set([...defaults.owned, ...(p.owned || [])])],
    vault: Array.isArray(p.vault) ? p.vault : [],
    equip: Array.isArray(p.equip) && p.equip.length === 5 ? p.equip : [null, null, null, null, null],
  };
}

export const profile = load();
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
    localStorage.setItem('scrapyard-best', String(profile.best));
  } catch (e) {}
}
export const owns = id => profile.owned.includes(id);
