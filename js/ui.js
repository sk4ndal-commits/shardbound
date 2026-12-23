// HUD and menus. Text from the shared board is set with textContent only.
import { $, G, ELEMENTS, camera, clamp, isTouch } from './core.js';
import { P, dashMax } from './player.js';
import { W, WEAPONS, SKINS, scoped, item } from './weapons.js';
import { ABILITIES, AB, cdMax } from './abilities.js';
import { liveCount, drones } from './enemies.js';
import { profile, owns } from './save.js';
import { ARENAS } from './level.js';
import { SUPERS, SU, superDef, MELEE_CD } from './super.js';
import { icon } from './icons.js';
import { RARITY, PERKS, BASE_NAMES, equipped } from './loot.js';

let bannerTimer = 0;
export function banner(title, sub) {
  const b = $('banner');
  b.textContent = title;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), sub ? 2600 : 1700);
}

export function showCard(kind) {
  $('menu').classList.add('on'); $('hud').classList.remove('on'); $('touch').hidden = true;
  for (const id of ['start', 'paused', 'upgrade', 'over', 'duel', 'dmenu', 'dover']) $(id).hidden = id !== kind;
  $({ paused: 'optsSlot', dmenu: 'optsSlot2' }[kind] || 'tab-opts').appendChild($('opts'));
  const focus = { start: 'go', paused: 'resume', over: 'again', dmenu: 'dresume' }[kind];
  if (focus) setTimeout(() => $(focus).focus({ preventScroll: true }), 30);
}
export function hideMenu(touch) {
  $('menu').classList.remove('on'); $('hud').classList.add('on');
  $('touch').hidden = !touch;
}

// ---------- HUD ----------
const cache = {};
const text = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const css = (id, prop, v) => {
  const k = id + prop;
  if (cache[k] === v) return;
  cache[k] = v;
  if (prop.startsWith('--')) $(id).style.setProperty(prop, v); else $(id).style[prop] = v;
};
let slotKey = null, superKey = '';

// the phone buttons show the current gun, cooldowns and the super's charge
function touchHud(sd, ready) {
  const gun = WEAPONS[W.cur].id;
  if (cache.tgun !== gun) { cache.tgun = gun; $('t-swap').lastChild.innerHTML = icon(gun); }
  if (cache.tsuper !== sd.id) { cache.tsuper = sd.id; $('t-super').lastChild.innerHTML = icon(sd.id); }
  const fill = (id, f, on) => { css(id, '--f', (clamp(f, 0, 1) * 100).toFixed(0) + '%'); $(id).classList.toggle('ready', on); };
  ABILITIES.forEach((a, i) => fill('t-ab' + i, AB.cd[i] / cdMax(i), AB.cd[i] <= 0));
  fill('t-melee', SU.meleeCd / (MELEE_CD * G.mods.meleeCd), SU.meleeCd <= 0);
  fill('t-super', SU.active ? SU.t / SU.active.dur : SU.charge, ready || !!SU.active);
  css('t-super', '--e', ELEMENTS[sd.element].css);
  fill('t-dash', P.dashCd / dashMax(), P.dashCd <= 0);
  $('t-aim').classList.toggle('on', G.aim);
}
export function updateHud(dt) {
  if (!$('abil').children.length) {
    const ab = i => `<div class="ab" id="ab${i}" title="${ABILITIES[i].full}"><i></i><b>${ABILITIES[i].key}</b>${icon(ABILITIES[i].id, ABILITIES[i].full)}</div>`;
    $('abil').innerHTML = ab(0) + ab(1)
      + '<div id="melee" title="Melee"><i id="meleefill"></i><b>X</b>' + icon('melee', 'Melee') + '</div>'
      + '<div id="super" title="Super"><i id="superfill"></i><b>V</b><span id="superic"></span><span id="supert"></span></div>'
      + ab(2) + ab(3);
  }
  G.hitT = Math.max(0, G.hitT - dt * 5);
  G.hurtT = Math.max(0, G.hurtT - dt * 1.8);
  G.hurtDirT = Math.max(0, G.hurtDirT - dt * 1.2);
  css('hit', 'opacity', G.hitT.toFixed(2));
  $('hit').classList.toggle('crit', G.crit);
  const max = G.mods.maxHp, low = P.hp < max * 0.3;
  css('hurt', 'opacity', Math.max(G.hurtT * 0.9, low ? 0.25 + Math.sin(G.time * 4) * 0.1 : 0).toFixed(2));
  css('dmgdir', 'opacity', G.hurtDirT.toFixed(2));
  css('dmgdir', 'transform', `rotate(${G.hurtDir.toFixed(2)}rad)`);
  text('hp', String(Math.ceil(P.hp)));
  text('maxhp', String(max));
  css('hpbar', 'width', (P.hp / max * 100).toFixed(1) + '%');
  $('bar').classList.toggle('low', low);
  $('bar').classList.toggle('healing', !!(G.duel && G.duel.healing));
  css('dashbar', 'width', ((1 - P.dashCd / dashMax()) * 100).toFixed(0) + '%');

  const w = WEAPONS[W.cur];
  text('ammo', String(W.mags[W.cur]));
  text('res', w.cost ? String(W.reserve) : '∞');
  text('rel', W.reloading > 0 ? 'Reloading…'
    : W.charge > 0 ? 'Charge ' + Math.round(W.charge * 100) + '%'
    : W.mags[W.cur] === 0 && W.reserve < w.cost ? 'Out of ammo'
    : W.mags[W.cur] <= Math.ceil(w.mag * 0.25) ? 'R to reload' : '');
  const lock = G.duel ? G.duel.lock : -1, key = W.cur * 10 + lock;
  if (slotKey !== key) {
    slotKey = key;
    $('slots').innerHTML = WEAPONS.map((x, i) => {
      if (lock >= 0 && i !== lock) return '';
      const it = item(i), r = it ? RARITY[it.rarity] : RARITY[0], e = ELEMENTS[it ? it.element : 'spark'];
      return `<span class="${i === W.cur ? 'on' : ''}" style="--r:${r.css};--e:${e.css}" title="${x.name}"><i></i>${i + 1}<b> ${x.short}</b></span>`;
    }).join('');
    const it = item();
    text('wname', it ? it.name : '');
    css('wname', 'color', it ? RARITY[it.rarity].css : '#fff');
  }
  // super and melee
  const sd = superDef(), ready = SU.charge >= 1 && !SU.active;
  css('superfill', 'height', ((SU.active ? Math.min(1, Math.max(0, SU.t / SU.active.dur)) : SU.charge) * 100).toFixed(1) + '%');
  css('super', '--e', ELEMENTS[sd.element].css);
  $('super').classList.toggle('ready', ready);
  $('super').classList.toggle('active', !!SU.active);
  if (superKey !== sd.id) { superKey = sd.id; $('superic').innerHTML = icon(sd.id, sd.name); $('super').title = sd.name; }
  text('supert', SU.active ? Math.ceil(Math.min(SU.t, SU.active.dur)) + 's' : '');
  if (isTouch) touchHud(sd, ready);
  css('meleefill', 'height', (SU.meleeCd / (MELEE_CD * G.mods.meleeCd) * 100).toFixed(0) + '%');
  $('melee').classList.toggle('ready', SU.meleeCd <= 0);
  css('melee', '--e', ELEMENTS[sd.element].css);
  const sc = scoped();
  $('scope').hidden = !sc;
  css('cross', 'opacity', sc ? '0' : P.sprintT > 0.5 ? '0.25' : '1');
  // the crosshair opens up as your shots spread
  const gap = 3 + W.spreadNow / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2;
  css('cross', '--g', Math.min(60, gap).toFixed(1) + 'px');
  ABILITIES.forEach((a, i) => {
    const f = AB.cd[i] / cdMax(i);
    $('ab' + i).classList.toggle('ready', f <= 0);
    const bar = $('ab' + i).firstChild;
    const h = (Math.max(0, f) * 100).toFixed(0) + '%';
    if (bar.style.height !== h) bar.style.height = h;
  });
  text('wave', String(G.wave));
  text('left', String(liveCount() + (G.queueCount ? G.queueCount() : 0)));
  text('score', G.score.toLocaleString());
  text('combo', G.combo > 1 ? '×' + G.combo : '');
  $('boss').hidden = !G.boss;
  if (G.boss) {
    css('bosshp', 'width', Math.max(0, G.boss.hp / G.boss.maxHp * 100).toFixed(1) + '%');
    const b = G.boss;
    const bells = b.immune ? drones.filter(d => d.type === 'bell' && !d.dead).length : 0;
    css('bossward', 'width', b.immune ? (bells / 3 * 100).toFixed(1) + '%' : '0%');
    css('bossward', 'background', '#ffe2a0');
    text('bossname', b.T.name + (b.immune ? ' · warded, ' + bells + (bells === 1 ? ' bell' : ' bells') + ' left' : b.mode === 'kneel' ? ' · exposed' : ''));
  }
  css('charge', 'opacity', W.charge > 0 ? '1' : '0');
  $('chargearc').setAttribute('stroke-dashoffset', (151 * (1 - W.charge)).toFixed(1));
}

// ---------- menus ----------
export function renderStats() {
  $('best').textContent = $('best2').textContent = profile.best.toLocaleString();
  $('scrap1').textContent = $('scrap2').textContent = profile.scrap.toLocaleString();
}

export function renderArenas(sel, onPick) {
  const box = $('arenas');
  box.innerHTML = ARENAS.map((a, i) => {
    const own = owns(a.id);
    return `<button data-i="${i}" class="${i === sel ? 'on' : ''} ${own ? '' : 'locked'}"><b>${a.name}</b>${own ? a.desc : 'Unlock for ' + a.cost + ' shards'}</button>`;
  }).join('');
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => onPick(+b.dataset.i)));
}

export function renderShop(onBuy, onEquip) {
  const rows = [
    ...ARENAS.slice(1).map(a => ({ id: a.id, name: a.name, desc: 'Arena · ' + a.desc, price: a.cost })),
    ...SKINS.map(s => ({ id: s.id, name: s.name + ' finish', desc: 'Weapon finish', price: s.price, skin: s })),
  ];
  $('shop').innerHTML = rows.map(r => {
    const own = owns(r.id);
    let btn;
    if (r.skin && own) btn = profile.skin === r.id ? '<button disabled>Equipped</button>' : `<button class="alt" data-equip="${r.id}">Equip</button>`;
    else if (own) btn = '<button disabled>Owned</button>';
    else btn = `<button data-buy="${r.id}" data-price="${r.price}" ${profile.scrap < r.price ? 'disabled' : ''}>${r.price} shards</button>`;
    const sw = r.skin ? `<span class="swatch" style="background:#${r.skin.color.toString(16).padStart(6, '0')}"></span>` : '';
    return `<div class="item">${sw}<div><b>${r.name}</b><small>${r.desc}</small></div>${btn}</div>`;
  }).join('');
  $('shop').querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => onBuy(b.dataset.buy, +b.dataset.price)));
  $('shop').querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', () => onEquip(b.dataset.equip)));
}

export function renderBoard(rows, note, myId) {
  const ol = $('rows');
  ol.textContent = '';
  for (const r of rows || []) {
    const li = document.createElement('li');
    if (myId && r.id === myId) li.className = 'me';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = r.name;
    const w = document.createElement('span'); w.className = 'w'; w.textContent = 'wave ' + r.wave;
    const s = document.createElement('span'); s.className = 's'; s.textContent = r.score.toLocaleString();
    li.append(n, w, s); ol.appendChild(li);
  }
  $('boardnote').textContent = note;
}

export function renderPicks(UPGRADES) {
  const list = Object.entries(G.picked).map(([id, n]) => {
    const u = UPGRADES.find(x => x.id === id);
    return u ? u.name + (n > 1 ? ' ×' + n : '') : '';
  }).filter(Boolean);
  $('picks').textContent = list.length ? 'Upgrades: ' + list.join(', ') : 'No upgrades yet.';
}

export function renderUpgrades(options, onPick) {
  $('cards').innerHTML = options.map((u, i) => {
    const n = G.picked[u.id] || 0;
    return `<button data-i="${i}"><span class="k">${i + 1}</span><span class="t">${u.name}</span><span class="d">${u.desc}</span><span class="lv">${n ? 'Level ' + n + ' → ' + (n + 1) : 'New'} · max ${u.max}</span></button>`;
  }).join('');
  $('cards').querySelectorAll('button').forEach(b => b.addEventListener('click', () => onPick(+b.dataset.i)));
}

// ---------- loot ----------
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function coreHtml(it, extra = '') {
  const r = RARITY[it.rarity], e = ELEMENTS[it.element];
  const perks = it.perks.map(p => `<span class="perk${PERKS[p].unique ? ' u' : ''}" title="${esc(PERKS[p].desc)}">${esc(PERKS[p].name)}</span>`).join('');
  return `<div class="core" style="--r:${r.css};--e:${e.css}"><div class="ch"><b>${esc(it.name)}</b><small>${r.name} ${BASE_NAMES[it.base]} · <em>${e.name}</em></small></div><div class="perks">${perks || '<span class="perk none">No perks</span>'}</div>${extra}</div>`;
}
let toastT = 0;
export function lootToast(it) {
  const box = $('loot');
  const div = document.createElement('div');
  div.innerHTML = coreHtml(it);
  box.prepend(div.firstChild);
  while (box.children.length > 3) box.lastChild.remove();
  clearTimeout(toastT);
  toastT = setTimeout(() => { box.textContent = ''; }, 4200);
}
// ---------- duels ----------
let names = ['You', 'Rival']; // the second one comes from the other player: textContent only
export function setNames(me, foe) { names = [me, foe]; $('dmename').textContent = me; $('dfoename').textContent = foe; }
// a small plan of an arena
function plan(map) {
  const c = { '#': '#5d567e', C: '#cfc6b4', p: '#8d8698', '=': '#b8904a', '<': '#7d6638', '>': '#7d6638', '^': '#7d6638', v: '#7d6638', b: '#ff8a3a', j: '#6fd3ff', A: '#9bffd8', B: '#ff4a6a' };
  const r = map.flatMap((row, y) => [...row].map((ch, x) => (c[ch] ? `<rect x="${x}" y="${y}" width="1.03" height="1.03" fill="${c[ch]}"/>` : ''))).join('');
  return `<svg viewBox="0 0 ${map[0].length} ${map.length}" aria-hidden="true">${r}</svg>`;
}
export function renderDuelArenas(list, sel, onPick) {
  const box = $('dpick');
  box.innerHTML = list.map(a => `<button data-a="${a.id}" class="${a.id === sel ? 'on' : ''}" aria-pressed="${a.id === sel}">${plan(a.map)}<b>${a.name}</b>${a.desc}</button>`).join('');
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => onPick(b.dataset.a)));
}
// one row of buttons per rule, and the presets on top
export function renderDuelRules(table, presets, now, preset, onSet) {
  const box = $('drules');
  $('dpresets').innerHTML = presets.map((p, i) => `<button data-p="${i}" class="${i === preset ? 'on' : ''}" aria-pressed="${i === preset}"><b>${p.name}</b>${p.desc}</button>`).join('');
  box.innerHTML = table.map(r => `<div class="rule" role="group" aria-label="${r.name}"><span>${r.name}</span><div>${r.opts.map(([v, label], i) => `<button data-r="${r.id}" data-i="${i}" class="${now[r.id] === v ? 'on' : ''}" aria-pressed="${now[r.id] === v}">${label}</button>`).join('')}</div></div>`).join('');
  $('dpresets').querySelectorAll('button').forEach(b => b.addEventListener('click', () => onSet({ ...presets[+b.dataset.p].rules })));
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => onSet({ ...now, [b.dataset.r]: table.find(r => r.id === b.dataset.r).opts[+b.dataset.i][0] })));
}
export function renderDuelSupers(onPick) {
  $('dsupers').innerHTML = SUPERS.map(s => `<button data-s="${s.id}" class="${profile.super === s.id ? 'on' : ''}" aria-pressed="${profile.super === s.id}" style="--e:${ELEMENTS[s.element].css}">${icon(s.id)}<b>${s.name}</b></button>`).join('');
  $('dsupers').querySelectorAll('button').forEach(b => b.addEventListener('click', () => onPick(b.dataset.s)));
}
export const setText = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
// rows: [label, mine, theirs]; a value of { icon, name } draws a picture
export function renderDuelStats(rows) {
  const box = $('dstats'); box.textContent = '';
  const cell = (v, cls) => { const e = document.createElement('span'); e.className = cls; if (v && v.icon) e.innerHTML = icon(v.icon, v.name); else e.textContent = v; box.append(e); };
  for (const [label, me, foe] of [['', ...names], ...rows]) { cell(me, 'you'); cell(label, 'k'); cell(foe, 'rival'); }
}
// `src` is a key of NAMES in duel.js ('' if unknown), `name` its readable name.
export function killFeed(mine, src, name, eye, self) {
  const box = $('feed'), row = document.createElement('div');
  const who = me => { const b = document.createElement('b'); b.className = me ? 'you' : 'rival'; b.textContent = names[me ? 0 : 1]; return b; };
  row.className = mine ? 'win' : 'loss';
  row.innerHTML = icon(src || 'skull', name || 'Defeated') + (eye ? icon('eye', 'Eye shot') : '');
  if (!self) row.prepend(who(mine)); // no killer: their own crystal
  row.append(who(!mine));
  box.append(row);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => row.remove(), 7000);
}
export function clearKills() { $('feed').textContent = ''; }
export function renderRunLoot(list) {
  $('runloot').innerHTML = list.length ? '<h3>Cores found</h3>' + list.map(it => coreHtml(it)).join('') : '';
}
export function renderLoadout(onSuper, onEquip, onDismantle) {
  $('supers').innerHTML = SUPERS.map(s => `<button data-s="${s.id}" class="${profile.super === s.id ? 'on' : ''}" style="--e:${ELEMENTS[s.element].css}"><b>${s.name}</b><em>${ELEMENTS[s.element].name}</em>${s.desc}</button>`).join('');
  $('supers').querySelectorAll('button').forEach(b => b.addEventListener('click', () => onSuper(b.dataset.s)));
  $('vault').innerHTML = BASE_NAMES.map((n, b) => {
    const eq = equipped(b);
    const others = profile.vault.filter(x => x.base === b && x !== eq).sort((x, y) => y.rarity - x.rarity || y.at - x.at);
    return `<section><h3>${b + 1} · ${n}</h3>${eq ? coreHtml(eq, '<span class="tag">Equipped</span>') : ''}${others.map(x => coreHtml(x, `<span class="acts"><button class="alt" data-eq="${x.id}">Equip</button><button class="ghost" data-dis="${x.id}" title="Break it down for ${RARITY[x.rarity].scrap} shards">+${RARITY[x.rarity].scrap}</button></span>`)).join('')}</section>`;
  }).join('');
  $('vault').querySelectorAll('[data-eq]').forEach(b => b.addEventListener('click', () => onEquip(profile.vault.find(x => x.id === b.dataset.eq))));
  $('vault').querySelectorAll('[data-dis]').forEach(b => b.addEventListener('click', () => onDismantle(b.dataset.dis)));
  $('vaultcount').textContent = profile.vault.length + ' / 40 cores';
}

export function initSettings(onChange) {
  const gl = $('o-glow');
  gl.checked = !!profile.settings.glow;
  gl.addEventListener('change', () => { profile.settings.glow = gl.checked; onChange('glow'); });
  const fmt = { sens: v => (+v).toFixed(2) + '×', fov: v => v + '°', vol: v => v + '%', music: v => v + '%' };
  for (const k of ['sens', 'fov', 'vol', 'music']) {
    const inp = $('o-' + k);
    inp.value = profile.settings[k];
    $('v-' + k).textContent = fmt[k](profile.settings[k]);
    inp.addEventListener('input', () => {
      profile.settings[k] = +inp.value;
      $('v-' + k).textContent = fmt[k](inp.value);
      onChange(k);
    });
  }
}
