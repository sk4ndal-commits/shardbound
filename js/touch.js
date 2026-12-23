// Phone and tablet controls: a stick on the left, drag anywhere else to look, buttons on the right.
import { G, $, isTouch } from './core.js';

export function initTouch(actions) {
  if (!isTouch) return false;
  const stick = $('stick'), knob = $('knob');
  let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;

  addEventListener('pointerdown', e => {
    if (G.state !== 'play' || e.pointerType === 'mouse') return;
    if (e.target.closest('.tb')) return;
    if (e.clientX < innerWidth * 0.45 && stickId === null) {
      stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
      stick.style.left = (sx - 65) + 'px'; stick.style.top = (sy - 65) + 'px'; stick.style.bottom = 'auto';
    } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
  });
  addEventListener('pointermove', e => {
    if (e.pointerId === stickId) {
      let dx = (e.clientX - sx) / 55, dy = (e.clientY - sy) / 55;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      G.touch.mx = dx; G.touch.my = -dy;
      knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
    } else if (e.pointerId === lookId) {
      G.touch.lx += e.clientX - lx; G.touch.ly += e.clientY - ly; lx = e.clientX; ly = e.clientY;
    }
  });
  const end = e => {
    if (e.pointerId === stickId) { stickId = null; G.touch.mx = G.touch.my = 0; knob.style.transform = ''; stick.style.left = ''; stick.style.top = ''; stick.style.bottom = ''; }
    if (e.pointerId === lookId) lookId = null;
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  for (const b of document.querySelectorAll('#touch .tb')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (act === 'fire') G.touch.fire = true;
      else if (act in G.touch) G.touch[act] = true;
      else actions[act] && actions[act]();
    });
    const up = () => { if (act === 'fire') G.touch.fire = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
  return true;
}
