// The rules of a duel: what the host can set, the presets, and a check for rules sent by the other game.
export const RULES = [
  { id: 'win', name: 'Kills to win', opts: [[5, '5'], [10, '10'], [15, '15'], [20, '20']], say: v => 'First to ' + v },
  { id: 'time', name: 'Time limit', opts: [[0, 'None'], [3, '3 min'], [5, '5 min'], [10, '10 min']], say: v => (v ? v + ' minutes' : '') },
  { id: 'guns', name: 'Weapons', opts: [['all', 'All'], ['game', 'Gun game'], ['sniper', 'Sniper'], ['shotgun', 'Shotgun'], ['pistol', 'Pistol']], say: v => ({ all: '', game: 'Gun game', sniper: 'Snipers only', shotgun: 'Shotguns only', pistol: 'Pistols only' }[v]) },
  { id: 'powers', name: 'Supers and abilities', opts: [['on', 'On'], ['fast', 'Fast supers'], ['off', 'Off']], say: v => ({ on: '', fast: 'Fast supers', off: 'No supers or abilities' }[v]) },
  { id: 'regen', name: 'Health regeneration', opts: [[true, 'On'], [false, 'Off']], say: v => (v ? '' : 'No regeneration') },
  { id: 'lowGrav', name: 'Gravity', opts: [[false, 'Normal'], [true, 'Low']], say: v => (v ? 'Low gravity' : '') },
  { id: 'radar', name: 'Rival on the map', opts: [['on', 'Always'], ['shots', 'When shooting'], ['off', 'Never']], say: v => ({ on: '', shots: 'Rival on the map only when shooting', off: 'Rival not on the map' }[v]) },
];
const CLASSIC = { win: 10, time: 0, guns: 'all', powers: 'on', regen: true, lowGrav: false, radar: 'on' };
export const PRESETS = [
  { name: 'Classic', desc: 'Everything on.', rules: CLASSIC },
  { name: 'Pure aim', desc: 'Only guns and melee.', rules: { ...CLASSIC, powers: 'off', regen: false } },
  { name: 'Chaos', desc: 'Gun game, low gravity, fast supers.', rules: { ...CLASSIC, guns: 'game', powers: 'fast', lowGrav: true } },
];
// anything unknown falls back to the classic value
export const cleanRules = o => Object.fromEntries(RULES.map(r => [r.id, r.opts.some(([v]) => v === (o || {})[r.id]) ? o[r.id] : CLASSIC[r.id]]));
export const describe = o => RULES.map(r => r.say(o[r.id])).filter(Boolean).join(' · ');
export const samePreset = o => PRESETS.findIndex(p => RULES.every(r => p.rules[r.id] === o[r.id]));
// which weapon you must use with this many kills: an index into WEAPONS, or -1 for a free choice
const ORDER = [0, 1, 2, 4, 3];
export const gunFor = (rules, kills) => (rules.guns === 'all' ? -1 : rules.guns === 'game' ? ORDER[kills % ORDER.length] : { pistol: 1, shotgun: 2, sniper: 3 }[rules.guns]);
