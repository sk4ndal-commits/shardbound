// Small one-colour pictures for the kill feed and the ability bar. Guns are 48x20, the rest 24x24.
const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
const fill = d => `<path d="${d}" fill-rule="evenodd"/>`;
const GUNS = {
  rivet: fill('M2 6h7l2-2h20v2h13v3H31v2h-5l1 7h-5l-1-7h-4l-2 6h-5l1-6H8l-3 3H2z'),
  pistol: fill('M12 4h25v5H25l-1 3h-4l-2 7h-7l3-10h-2z'),
  shotgun: fill('M1 9l10-5h36v2.5H19v1.2h27v2.5H18l-3 2h-4l-7 5H1zM25 11.5h12v3.5H25z'),
  sniper: fill('M1 9h8l3-1.5h16V9h19v1.8H29V13h-7l-1.5 5h-4l1-5h-4L8 15.5H1zM13 2h15v3.4h-4v2h-2v-2h-3v2h-2v-2h-4z'),
  rail: fill('M2 7h8V3h36v3H19v5h27v3H18l-2 5h-5l1-5H2zM23 7h3v3h-3zM30 7h3v3h-3zM37 7h3v3h-3z'),
};
const ICONS = {
  melee: fill('M4 6.7a1.7 1.7 0 0 1 3.4 0V11H4zM8.2 5.2a1.7 1.7 0 0 1 3.4 0V11H8.2zM12.4 5.2a1.7 1.7 0 0 1 3.4 0V11h-3.4zM16.6 6.7a1.7 1.7 0 0 1 3.4 0V11h-3.4zM4 12h16v3.5L17.5 18v3.5h-10V18L4 15z'),
  nade: fill('M9.5 3H16l4.5 5-1.6 1.3L15 6v2.2a7 7 0 1 1-5.5 0z'),
  maul: fill('M4 2.5h16l1 2v5l-1 2h-6.6V22h-2.8V11.5H4l-1-2v-5z'),
  lance: fill('M8 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM13.8 10.3H24v3.4H13.8zM7 1.5h2V5.5H7zM7 18.5h2v4H7zM0 11h2.5v2H0zM1.7 4.3l1.4-1.4 2.4 2.4-1.4 1.4zM4.1 17.3l1.4 1.4-2.4 2.4-1.4-1.4z'),
  dome: line('M2 19a10 11 0 0 1 20 0zM8 19c0-5 1.5-9 4-11 2.5 2 4 6 4 11M4 13h16'),
  burn: fill('M12.5 1.5c.5 4.5 6.5 6.5 6.5 13a7 7 0 0 1-14 0c0-3.5 2.3-5 2.5-8 1.8 1 2.8 2.3 3 4.2 1.7-2.2 2.5-5.5 2-9.2z'),
  cast: fill('M12 1l2.3 6.5 6.2-3-3 6.2L24 12l-6.5 2.3 3 6.2-6.2-3L12 24l-2.3-6.5-6.2 3 3-6.2L0 12l6.5-1.3-3-6.2 6.2 3z'),
  barrel: fill('M12 1l4 6-1.5 15h-5L8 7zM5.5 9l1.6 2.5L8 22H4.5L3 12zM18.5 9l2.5 3-1.5 10H16l.9-10.5z'),
  rift: line('M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 7.5v9M7.5 12h9'),
  wall: line('M2.5 5h19v14h-19zM2.5 9.7h19M2.5 14.3h19M9 5v4.7M16 5v4.7M12.5 9.7v4.6M6 9.7v4.6M9 14.3V19M16 14.3V19'),
  smoke: fill('M6.5 19.5a5 5 0 0 1-.6-9.9 6.5 6.5 0 0 1 12.3-.6 5.3 5.3 0 0 1-.7 10.5z'),
  fire: fill('M12 1a2 2 0 0 1 1.2.4C15 3 16 5.5 16 8.5V15H8V8.5C8 5.5 9 3 10.8 1.4A2 2 0 0 1 12 1zM8 16.5h8V20H8zM7 21h10v2H7z'),
  jump: line('M5 12l7-7 7 7M12 5.5V20'),
  dash: line('M4 5l7 7-7 7M12.5 5l7 7-7 7'),
  slide: line('M5 5l7 7 7-7M4 19h16'),
  reload: line('M19.5 12a7.5 7.5 0 1 1-2.5-5.6M17.5 2.5v4.3h-4.3'),
  aim: line('M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1.5V8M12 16v6.5M1.5 12H8M16 12h6.5'),
  eye: fill('M1 12c3-5 6.7-7.5 11-7.5S20 7 23 12c-3 5-6.7 7.5-11 7.5S4 17 1 12zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'),
  skull: fill('M12 2a8.5 8.5 0 0 0-8.5 8.5c0 3 1.5 5 3.5 6V21h10v-4.5c2-1 3.5-3 3.5-6A8.5 8.5 0 0 0 12 2zM8.7 9a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM15.3 9a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z'),
};
// `id` must be one of ours, never text from the other player: this goes into innerHTML.
export function icon(id, label = '') {
  const gun = Object.hasOwn(GUNS, id), art = gun ? GUNS[id] : Object.hasOwn(ICONS, id) ? ICONS[id] : ICONS.skull;
  return `<svg class="ic${gun ? ' gun' : ''}" viewBox="0 0 ${gun ? 48 : 24} ${gun ? 20 : 24}" fill="currentColor" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${art}</svg>`;
}
