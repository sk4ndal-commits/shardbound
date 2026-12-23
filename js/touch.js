// Phone and tablet controls: a stick on the left, drag anywhere else to look, buttons on the right.
// Phones sometimes never report that a finger was lifted (a notification, a system swipe, switching apps),
// so held fingers are checked against the browser's own list and a new touch always takes over.
import { G, $, isTouch } from './core.js';
import { icon } from './icons.js';

const ICON = { fire: 'fire', reload: 'reload', aim: 'aim', jump: 'jump', swap: 'rivet', slide: 'slide', dash: 'dash', melee: 'melee', ab0: 'rift', ab1: 'wall', ab2: 'smoke', ab3: 'nade', super: 'maul' };

export function initTouch(actions) {
  if (!isTouch) return false;
  document.body.classList.add('touch');
  // icons on the buttons, and what they mean in "How to play"
  for (const b of document.querySelectorAll('#tbtns .tb')) {
    b.innerHTML = '<i></i><span>' + icon(ICON[b.dataset.act]) + '</span>';
    const row = document.createElement('span'); row.innerHTML = icon(ICON[b.dataset.act]) + b.getAttribute('aria-label');
    $('touchkeys').append(row);
  }
  $('touchkeys').hidden = false;
  const stick = $('stick'), knob = $('knob');
  let stickId = null, lookId = null, fireId = null, lastId = null, sx = 0, sy = 0, lx = 0, ly = 0;

  const dropStick = () => { stickId = null; G.touch.mx = G.touch.my = 0; knob.style.transform = ''; stick.style.left = stick.style.top = stick.style.bottom = ''; };
  const dropFire = () => { fireId = null; G.touch.fire = false; };
  // let go of everything except the finger `keep`
  const release = keep => {
    if (stickId !== null && stickId !== keep) dropStick();
    if (lookId !== keep) lookId = null;
    if (fireId !== null && fireId !== keep) dropFire();
  };
  const startLook = e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; };

  addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') lastId = e.pointerId; }, true);
  addEventListener('touchstart', e => { if (e.touches.length === 1) release(lastId); }, { passive: true });
  const ended = e => { if (e.touches.length === 0) release(null); };
  addEventListener('touchend', ended, { passive: true }); addEventListener('touchcancel', ended, { passive: true });
  addEventListener('blur', () => release(null));
  document.addEventListener('visibilitychange', () => release(null));

  addEventListener('pointerdown', e => {
    if (G.state !== 'play' || e.pointerType === 'mouse') return;
    if (e.target.closest('.tb')) return;
    if (e.clientX < innerWidth * 0.45) {
      dropStick();
      stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
      stick.style.left = (sx - 55) + 'px'; stick.style.top = (sy - 55) + 'px'; stick.style.bottom = 'auto';
    } else startLook(e);
  });
  addEventListener('pointermove', e => {
    if (e.pointerId === stickId) {
      let dx = (e.clientX - sx) / 55, dy = (e.clientY - sy) / 55;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      G.touch.mx = dx; G.touch.my = -dy;
      knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`;
    } else if (e.pointerId === lookId) {
      G.touch.lx += e.clientX - lx; G.touch.ly += e.clientY - ly; lx = e.clientX; ly = e.clientY;
    }
  });
  const end = e => {
    if (e.pointerId === stickId) dropStick();
    if (e.pointerId === lookId) lookId = null;
    if (e.pointerId === fireId) dropFire();
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  for (const b of document.querySelectorAll('#touch .tb')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (act !== 'pause' && lookId === null && e.clientX > innerWidth * 0.45) startLook(e); // the buttons cover your thumb's spot, so dragging from one aims too
      if (act === 'fire') { G.touch.fire = true; fireId = e.pointerId; }
      else if (act in G.touch) G.touch[act] = true;
      else actions[act] && actions[act]();
    });
  }
  return true;
}
