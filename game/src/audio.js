// audio.js — procedural WebAudio: engine hum, pickup chime, boost whoosh,
// spin thud, countdown beeps and a little finish fanfare. No audio files.

let ctx = null, engineOsc = null, engineGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch { ctx = null; }
}

export function setEngine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(62 + Math.abs(speedRatio) * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(muted || !racing ? 0 : 0.028 + Math.abs(speedRatio) * 0.03, t, 0.09);
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  pickup: () => { tone(880, 0.12, 'sine', 0.12); tone(1318, 0.16, 'sine', 0.1, null, 0.07); },
  boost: () => tone(240, 0.5, 'sawtooth', 0.07, 980),
  pad: () => tone(520, 0.32, 'triangle', 0.1, 1240),
  fire: () => tone(700, 0.18, 'square', 0.06, 220),
  spin: () => tone(420, 0.55, 'triangle', 0.13, 90),
  shield: () => { tone(660, 0.2, 'sine', 0.1); tone(990, 0.28, 'sine', 0.08, null, 0.08); },
  scrape: () => tone(1800, 0.09, 'square', 0.025, 900),
  beep: (go) => tone(go ? 1046 : 587, go ? 0.5 : 0.22, 'sine', 0.14),
  lap: () => { tone(784, 0.14, 'triangle', 0.12); tone(1046, 0.2, 'triangle', 0.12, null, 0.1); },
  fanfare: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.13, null, i * 0.15)),
};

export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;
