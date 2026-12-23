// Synthesised sound effects and a generated soundtrack that follows the action.
import { profile } from './save.js';

let ac = null, master, sfxBus, musicBus, noiseBuf;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolume();
  } catch (e) { ac = null; }
}
export function applyVolume() {
  if (!ac) return;
  master.gain.value = 0.9;
  sfxBus.gain.value = (profile.settings.vol / 100) * 0.45;
  if (musicOn) musicBus.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.1);
}
const musicLevel = () => (profile.settings.music / 100) * 0.32;

function tone(f, f2, type, dur, vol, delay = 0, bus = sfxBus, at) {
  if (!ac) return;
  const t = at ?? ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol * volMul, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, delay = 0, type = 'lowpass', bus = sfxBus, at, sweep = true) {
  if (!ac) return;
  const t = at ?? ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.12), t + dur);
  g.gain.setValueAtTime(vol * volMul, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.08); s.stop(t + dur + 0.02);
}

// Play a sound quieter, for things that happen away from you.
let volMul = 1;
export function sfxAt(name, v, arg) {
  if (!sfx[name] || v <= 0.02) return;
  volMul = v;
  try { sfx[name](arg); } finally { volMul = 1; }
}
export const sfx = {
  rivet() { noise(0.12, 0.5, 3200); tone(170, 45, 'triangle', 0.13, 0.5); },
  scatter() { noise(0.3, 0.8, 1800); tone(110, 35, 'triangle', 0.25, 0.7); },
  rail(k) { tone(1800, 120, 'sawtooth', 0.35, 0.25 + 0.25 * k); noise(0.4, 0.5, 5000, 0, 'highpass', sfxBus, undefined, false); tone(80, 30, 'sine', 0.4, 0.6); },
  charge(k) { tone(300 + 900 * k, 320 + 900 * k, 'sine', 0.06, 0.05 + 0.05 * k); },
  empty() { tone(900, 700, 'square', 0.04, 0.1); },
  reload() { tone(320, 200, 'square', 0.05, 0.12); tone(520, 640, 'square', 0.06, 0.14, 0.6); },
  swap() { tone(240, 360, 'square', 0.05, 0.08); },
  hit() { tone(1500, 900, 'square', 0.05, 0.1); },
  crit() { tone(2200, 1400, 'square', 0.07, 0.14); tone(3300, 2600, 'sine', 0.08, 0.1); },
  shield() { tone(2600, 2400, 'sine', 0.08, 0.12); noise(0.05, 0.2, 6000, 0, 'highpass'); },
  zap(v) { tone(760, 240, 'sawtooth', 0.18, 0.12 * v); },
  snipeCharge(v) { tone(400, 1600, 'sine', 1.2, 0.08 * v); },
  snipe(v) { tone(2400, 300, 'sawtooth', 0.25, 0.25 * v); },
  beep(v) { tone(1300, 1300, 'square', 0.05, 0.12 * v); },
  boom(v = 1) { noise(0.6, 0.7 * v, 800); tone(95, 30, 'sine', 0.5, 0.6 * v); },
  slam(v = 1) { noise(0.8, 0.9 * v, 500); tone(60, 25, 'sine', 0.7, 0.9 * v); },
  hurt() { tone(230, 80, 'sawtooth', 0.22, 0.3); },
  pick() { tone(600, 1250, 'triangle', 0.16, 0.25); },
  wave() { tone(440, 880, 'triangle', 0.25, 0.2); tone(660, 1320, 'triangle', 0.3, 0.16, 0.18); },
  upgrade() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 'triangle', 0.18, 0.18, i * 0.07)); },
  dash() { noise(0.22, 0.35, 2500, 0, 'bandpass'); },
  slide() { noise(0.5, 0.2, 900, 0, 'bandpass'); },
  pad() { tone(200, 900, 'sine', 0.3, 0.3); },
  jump() { tone(300, 420, 'triangle', 0.08, 0.08); },
  bossRoar() { tone(90, 50, 'sawtooth', 1.2, 0.4); tone(93, 48, 'square', 1.2, 0.15); },
  barrel() { noise(0.9, 1, 900); tone(70, 25, 'sine', 0.7, 0.8); },
  pistol() { noise(0.08, 0.45, 4200); tone(260, 80, 'triangle', 0.1, 0.45); },
  sniper() { noise(0.55, 0.9, 5000); tone(130, 28, 'sine', 0.6, 0.9); tone(2600, 900, 'square', 0.05, 0.12); },
  shieldBreak() { noise(0.5, 0.6, 9000, 0, 'highpass', sfxBus, undefined, false); [1800, 2400, 3100].forEach((f, i) => tone(f, f * 0.6, 'sine', 0.3, 0.12, i * 0.04)); },
  throwIt() { noise(0.15, 0.25, 1800, 0, 'bandpass'); },
  bounce() { tone(900, 600, 'square', 0.03, 0.06); },
  barrier() { tone(200, 600, 'sine', 0.4, 0.25); tone(300, 900, 'triangle', 0.4, 0.12, 0.05); },
  barrierHit() { tone(1200, 700, 'sine', 0.08, 0.1); },
  rift() { [392, 523, 659, 784].forEach((f, i) => tone(f, f, 'sine', 0.6, 0.12, i * 0.06)); },
  smoke() { noise(1.4, 0.5, 1400, 0, 'bandpass'); },
  ready() { tone(880, 1320, 'sine', 0.1, 0.08); },
  melee() { noise(0.18, 0.5, 2200, 0, 'bandpass'); tone(180, 60, 'triangle', 0.15, 0.4); },
  doubleJump() { tone(420, 700, 'sine', 0.12, 0.12); noise(0.12, 0.15, 3000, 0, 'highpass'); },
  superReady() { [523, 784, 1046].forEach((f, i) => tone(f, f * 1.01, 'sine', 0.5, 0.12, i * 0.09)); },
  superCast() { tone(110, 440, 'sawtooth', 0.6, 0.25); noise(0.8, 0.5, 4000, 0, 'bandpass'); [262, 330, 392, 523].forEach((f, i) => tone(f, f, 'triangle', 0.7, 0.1, i * 0.05)); },
  maul() { noise(0.2, 0.4, 5000, 0, 'highpass'); tone(600, 200, 'sawtooth', 0.15, 0.15); },
  lance(v) { tone(140, 150, 'sawtooth', 0.12, 0.08 * v); noise(0.12, 0.1 * v, 3000, 0, 'bandpass'); },
  dome() { tone(80, 160, 'sine', 1.2, 0.4); [392, 466, 587].forEach((f, i) => tone(f, f, 'sine', 1, 0.08, i * 0.1)); },
  arc() { noise(0.1, 0.3, 7000, 0, 'highpass', sfxBus, undefined, false); tone(2200, 500, 'square', 0.06, 0.06); },
  burn() { noise(0.25, 0.12, 1200, 0, 'bandpass'); },
  vortex() { tone(300, 60, 'sine', 1.1, 0.3); },
  loot(r) { const base = 523 + r * 60; [0, 4, 7, 12].slice(0, 2 + Math.min(2, r)).forEach((s, i) => tone(base * Math.pow(2, s / 12), base * Math.pow(2, s / 12), 'triangle', 0.3, 0.12 + r * 0.03, i * 0.07)); },
};

// ---- music: a 4-bar loop in A minor whose layers come in as the fight heats up ----
let musicOn = false, nextT = 0, step = 0, intensity = 0, target = 0;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const BASS = [33, 29, 36, 31];          // A F C G
const ARP = [[57, 60, 64, 67], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67]];

export function setIntensity(v) { target = Math.max(0, Math.min(1, v)); }
export function music(on) {
  if (on === musicOn) return;
  musicOn = on;
  if (!ac) return;
  musicBus.gain.setTargetAtTime(on ? musicLevel() : 0, ac.currentTime, 0.25);
  if (on) nextT = ac.currentTime + 0.05;
}
export function musicTick() {
  if (!ac || !musicOn) return;
  intensity += (target - intensity) * 0.02;
  const sixteenth = 60 / 116 / 4;
  if (nextT < ac.currentTime - 0.2) nextT = ac.currentTime + 0.02;
  while (nextT < ac.currentTime + 0.15) {
    playStep(step, nextT);
    nextT += sixteenth; step = (step + 1) % 64;
  }
}
function playStep(s, t) {
  const bar = (s / 16) | 0, b = s % 16, I = intensity;
  if (b % 4 === 0) tone(150, 40, 'sine', 0.16, 0.55 + 0.25 * I, 0, musicBus, t);
  if (I > 0.25 && b % 8 === 4) noise(0.14, 0.25 + 0.2 * I, 2400, 0, 'bandpass', musicBus, t, false);
  if (I > 0.12 && b % 2 === 0) noise(0.04, 0.08 + 0.1 * I, 8000, 0, 'highpass', musicBus, t, false);
  if (b % 2 === 0 && (b % 4 === 2 || I > 0.45)) {
    const m = BASS[bar] + (b === 14 && I > 0.6 ? 12 : 0);
    tone(mtof(m), mtof(m), 'sawtooth', 0.14, 0.11 + 0.06 * I, 0, musicBus, t);
  }
  if (I > 0.6 && b % 2 === 0) {
    const n = ARP[bar][(b / 2) % 4];
    tone(mtof(n + 12), mtof(n + 12), 'square', 0.09, 0.035 + 0.03 * I, 0, musicBus, t);
  }
  if (b === 0) tone(mtof(BASS[bar] + 24), mtof(BASS[bar] + 24), 'triangle', 1.6, 0.04, 0, musicBus, t);
}
